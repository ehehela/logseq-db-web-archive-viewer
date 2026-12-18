type TextPosition = {
  node: Text
  start: number
  end: number
}

export interface SearchIndex {
  text: string
  positions: Array<TextPosition | null>
}

interface HighlightCapableWindow extends Window {
  CSS?: typeof CSS
  Highlight?: typeof Highlight
}

const matchHighlightName = 'archive-find-match'
const currentHighlightName = 'archive-find-current'
const ignoredElements = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'TEXTAREA', 'SELECT', 'OPTION'])
const ignoredCharacters = /[\u00ad\u200b-\u200d\u2060\ufeff]/gu
const combiningMarks = /\p{M}/gu
const whitespace = /\s/u

function elementVisible(element: Element) {
  const checkVisibility = (element as Element & {
    checkVisibility?: (options?: Record<string, boolean>) => boolean
  }).checkVisibility
  if (checkVisibility) {
    try {
      return checkVisibility.call(element, { checkVisibilityCSS: true })
    } catch {
      // Fall back to computed styles for host versions without this option.
    }
  }
  const style = element.ownerDocument.defaultView?.getComputedStyle(element)
  return !style || (style.display !== 'none' && style.visibility !== 'hidden' && style.visibility !== 'collapse' &&
    style.contentVisibility !== 'hidden')
}

function normalizeCharacter(character: string, caseSensitive: boolean) {
  let normalized = character.normalize('NFD').replace(combiningMarks, '')
  if (!caseSensitive) normalized = normalized.toLowerCase()
  return normalized.replace(ignoredCharacters, '')
}

export function normalizeFindQuery(query: string, caseSensitive: boolean) {
  let normalized = ''
  let pendingSpace = false
  for (const character of query) {
    if (whitespace.test(character)) {
      if (normalized) pendingSpace = true
      continue
    }
    const fold = normalizeCharacter(character, caseSensitive)
    if (!fold) continue
    if (pendingSpace) {
      normalized += ' '
      pendingSpace = false
    }
    normalized += fold
  }
  return normalized
}

function buildSearchIndex(document: Document, caseSensitive: boolean): SearchIndex {
  const root = document.body
  const positions: Array<TextPosition | null> = []
  let text = ''
  if (!root) return { text, positions }

  const append = (value: string, position: TextPosition | null) => {
    text += value
    positions.push(position)
  }
  const appendBoundary = () => {
    if (text && !text.endsWith('\n')) append('\n', null)
  }
  const appendLineBreak = () => {
    if (text && !text.endsWith(' ') && !text.endsWith('\n')) append(' ', null)
  }
  const appendText = (node: Text) => {
    const raw = node.data
    let index = 0
    while (index < raw.length) {
      const codePoint = raw.codePointAt(index)!
      const character = String.fromCodePoint(codePoint)
      const end = index + character.length
      if (whitespace.test(character)) {
        const start = index
        index = end
        while (index < raw.length) {
          const nextCodePoint = raw.codePointAt(index)!
          const next = String.fromCodePoint(nextCodePoint)
          if (!whitespace.test(next)) break
          index += next.length
        }
        if (text && !text.endsWith(' ') && !text.endsWith('\n')) {
          append(' ', { node, start, end: index })
        } else if (text.endsWith(' ')) {
          const previous = positions[positions.length - 1]
          if (previous?.node === node) previous.end = index
        }
        continue
      }
      const normalized = normalizeCharacter(character, caseSensitive)
      for (let offset = 0; offset < normalized.length; offset++) {
        append(normalized[offset], { node, start: index, end })
      }
      index = end
    }
  }

  const walk = (node: Node) => {
    if (node.nodeType === 3) {
      appendText(node as Text)
      return
    }
    if (node.nodeType !== 1) return
    const element = node as Element
    if (ignoredElements.has(element.tagName) || !elementVisible(element)) return
    if (element.tagName === 'BR') {
      appendLineBreak()
      return
    }
    const display = element === root ? 'block' : element.ownerDocument.defaultView?.getComputedStyle(element).display
    const block = element !== root && display !== 'inline' && display !== 'contents'
    if (block) appendBoundary()
    for (let child = element.firstChild; child; child = child.nextSibling) walk(child)
    if (block) appendBoundary()
  }

  walk(root)
  return { text, positions }
}

function findRanges(index: SearchIndex, query: string) {
  const ranges: Range[] = []
  if (!query) return ranges
  let from = 0
  for (;;) {
    const match = index.text.indexOf(query, from)
    if (match < 0) break
    const start = index.positions[match]
    const end = index.positions[match + query.length - 1]
    from = match + query.length
    if (!start || !end || !start.node.isConnected || !end.node.isConnected) continue
    const range = start.node.ownerDocument.createRange()
    range.setStart(start.node, start.start)
    range.setEnd(end.node, end.end)
    ranges.push(range)
  }
  return ranges
}

export function createSearchIndex(document: Document, caseSensitive: boolean) {
  return buildSearchIndex(document, caseSensitive)
}

export function findInSearchIndex(index: SearchIndex, query: string, caseSensitive: boolean) {
  const normalized = normalizeFindQuery(query, caseSensitive)
  return normalized ? findRanges(index, normalized) : []
}

export function clearFindHighlights(view: Window | null | undefined) {
  const registry = (view as HighlightCapableWindow | null | undefined)?.CSS?.highlights
  if (!registry) return
  registry.delete(matchHighlightName)
  registry.delete(currentHighlightName)
}

export function applyFindHighlights(view: Window | null | undefined, ranges: Range[], activeIndex: number) {
  const HighlightType = view as HighlightCapableWindow | null | undefined
  const registry = HighlightType?.CSS?.highlights
  const HighlightConstructor = HighlightType?.Highlight
  if (!registry || !HighlightConstructor) return

  const matches = new HighlightConstructor()
  for (let index = 0; index < ranges.length; index++) {
    if (index !== activeIndex) matches.add(ranges[index])
  }
  if (matches.size) registry.set(matchHighlightName, matches)
  else registry.delete(matchHighlightName)

  const active = ranges[activeIndex]
  if (active) {
    const current = new HighlightConstructor()
    current.add(active)
    registry.set(currentHighlightName, current)
  } else registry.delete(currentHighlightName)
}

export function scrollToFindRange(range: Range) {
  const document = range.startContainer.ownerDocument
  if (!document) return
  const view = document.defaultView
  if (!view) return
  const rect = typeof range.getBoundingClientRect === 'function'
    ? range.getBoundingClientRect() : null
  if (!rect || (!rect.width && !rect.height)) {
    const element = range.startContainer.parentElement
    element?.scrollIntoView({ block: 'center', inline: 'nearest' })
    return
  }
  const top = rect.top + rect.height / 2 - view.innerHeight / 2
  const outsideHorizontally = rect.left < 0 || rect.right > view.innerWidth
  const left = outsideHorizontally ? rect.left + rect.width / 2 - view.innerWidth / 2 : 0
  view.scrollBy({ left, top, behavior: 'instant' })
}
