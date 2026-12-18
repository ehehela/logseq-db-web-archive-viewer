import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Marker } from '@notelix/web-marker'
import { createAnnotation, removeAnnotation, saveAnnotation, type Annotation, type SerializedRange } from './annotations'
import { ColorMap, Editor, HighlightColor, type EditorContent } from './editor'
import { FindBar } from './components/find-bar'
import { Toolbar, zoomLevels } from './components/toolbar'
import {
  applyFindHighlights, clearFindHighlights, createSearchIndex, findInSearchIndex, scrollToFindRange, type SearchIndex
} from './find'
import { resizeReader } from './reader-layout'
import { restoreReadingPosition, type ReadingMetrics, type ReadingSnapshot } from './reading-state'
import { applyScrollbarTheme } from './scrollbar-theme'
import { assertOpenArchive, closeViewer, errorMessage } from './session'
import { useViewerStore, type View } from './store/viewer'

type ReadingSession = Extract<View, { type: 'ready' }>
type FrameState = { marker: Marker; painted: Map<string, Annotation>; document: Document; dispose: () => void }
type Selection = { left: number; top: number } & (
  { annotationId: string } | { draft: Annotation }
)

function sameRange(left: Range, right: Range) {
  return left.startContainer === right.startContainer && left.startOffset === right.startOffset &&
    left.endContainer === right.endContainer && left.endOffset === right.endOffset
}

const frameStyle = `
  html {
    scrollbar-color: var(--archive-scrollbar-thumb, #11505f) var(--archive-scrollbar-track, #023643);
  }
  html::-webkit-scrollbar {
    background-color: var(--archive-scrollbar-track, #023643);
    height: 8px;
    width: var(--archive-scrollbar-width, 6px);
  }
  html::-webkit-scrollbar-thumb { background-color: var(--archive-scrollbar-thumb, #11505f); }
  html::-webkit-scrollbar-thumb:active { background-color: var(--archive-scrollbar-active, hsla(0, 0%, 100%, .2)); }
  html::-webkit-scrollbar-corner { background: transparent; }
  html[data-archive-theme="light"] { background-color: white; }
  html[data-archive-theme="warm"], html[data-archive-theme="warm"] body {
    background-color: #f6efdf !important;
  }
  html[data-archive-theme="dark"] {
    background-color: #dedbda;
    filter: invert(1) hue-rotate(180deg);
  }
  html[data-archive-theme="dark"] img, html[data-archive-theme="dark"] video,
  html[data-archive-theme="dark"] svg, html[data-archive-theme="dark"] canvas {
    filter: invert(1) hue-rotate(180deg);
  }
  [data-archive-target] { outline: 2px solid #ed8950; outline-offset: 2px; }
  ::highlight(archive-find-match) { background-color: rgba(255, 210, 64, 0.42); }
  ::highlight(archive-find-current) { background-color: #f59e0b; color: #18191b; }
`

function selectionPosition(bounds: DOMRect, iframe: HTMLIFrameElement) {
  const frame = iframe.getBoundingClientRect()
  const viewport = iframe.ownerDocument.defaultView ?? window
  const width = Math.min(284, viewport.innerWidth - 16)
  return {
    left: Math.max(8, Math.min(frame.left + bounds.left, viewport.innerWidth - width - 8)),
    top: frame.top + bounds.bottom + 54 > viewport.innerHeight
      ? Math.max(8, frame.top + bounds.top - 47)
      : frame.top + bounds.bottom + 7
  }
}

function readReadingMetrics(iframe: HTMLIFrameElement, document: Document, view: Window): ReadingMetrics {
  const root = document.documentElement
  return {
    viewportWidth: iframe.clientWidth,
    scrollLeft: view.scrollX,
    scrollTop: view.scrollY,
    scrollWidth: root.scrollWidth,
    scrollHeight: root.scrollHeight,
    clientWidth: root.clientWidth,
    clientHeight: root.clientHeight
  }
}

export function Viewer({ session, presentation = 'docked', savedReadingState = null,
  onReadingStateChange, onToggleWindow, onClose = closeViewer }: {
  session: ReadingSession
  presentation?: 'docked' | 'external'
  savedReadingState?: ReadingSnapshot | null
  onReadingStateChange?: (state: ReadingSnapshot) => void
  onToggleWindow?: () => void
  onClose?: () => void
}) {
  const initialReadingState = useRef(savedReadingState).current
  const initialZoom = initialReadingState && Number.isInteger(initialReadingState.zoomIndex) &&
    initialReadingState.zoomIndex >= 0 && initialReadingState.zoomIndex < zoomLevels.length
    ? initialReadingState.zoomIndex : 2
  const iframe = useRef<HTMLIFrameElement>(null)
  const frame = useRef<FrameState | null>(null)
  const writing = useRef(false)
  const highlightMode = useRef(false)
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  const onReadingStateChangeRef = useRef(onReadingStateChange)
  onReadingStateChangeRef.current = onReadingStateChange
  const [enabled, setEnabled] = useState(false)
  const [loaded, bumpLoaded] = useState(0)
  const [zoomIndex, setZoom] = useState(initialZoom)
  const zoomIndexRef = useRef(zoomIndex)
  zoomIndexRef.current = zoomIndex
  const captureEnabled = useRef(false)
  const findInput = useRef<HTMLInputElement>(null)
  const findRanges = useRef<Range[]>([])
  const findIndex = useRef<{ document: Document; annotations: Annotation[]; caseSensitive: boolean; index: SearchIndex } | null>(null)
  const findActiveRef = useRef(-1)
  const findQueryKeyRef = useRef('')
  const findOpenRef = useRef(false)
  const openFindRef = useRef<() => void>(() => {})
  const handleFindEscapeRef = useRef<() => void>(() => {})
  const handleFindShortcutRef = useRef<(event: KeyboardEvent) => boolean>(() => false)
  const [findOpen, setFindOpen] = useState(false)
  const [findQuery, setFindQuery] = useState('')
  const [findCaseSensitive, setFindCaseSensitive] = useState(false)
  const [findTotal, setFindTotal] = useState(0)
  const [findActiveIndex, setFindActiveIndex] = useState(-1)
  const [selection, setSelection] = useState<Selection | null>(null)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const annotations = useViewerStore(state => state.annotations)
  const theme = useViewerStore(state => state.theme)
  const hostColors = useViewerStore(state => state.hostColors)
  const active = selection && 'annotationId' in selection
    ? annotations.find(annotation => annotation.id === selection.annotationId)
    : undefined

  const captureReadingState = useCallback((force = false) => {
    if (!force && !captureEnabled.current) return
    const element = iframe.current
    const view = element?.contentWindow
    const doc = frame.current?.document
    const notify = onReadingStateChangeRef.current
    if (!element || !view || !doc || !notify) return
    notify({ ...readReadingMetrics(element, doc, view), zoomIndex: zoomIndexRef.current })
  }, [])

  useEffect(() => () => frame.current?.dispose(), [])

  useEffect(() => {
    if (import.meta.env.VITE_IS_MOCK) return
    const host = window.parent.document
    const dismiss = () => setSelection(null)
    host.addEventListener('pointerdown', dismiss, true)
    return () => host.removeEventListener('pointerdown', dismiss, true)
  }, [])

  useEffect(() => {
    const ownerDocument = iframe.current?.ownerDocument
    if (!ownerDocument) return
    const onKeyDown = (event: KeyboardEvent) => { handleFindShortcutRef.current(event) }
    ownerDocument.addEventListener('keydown', onKeyDown, true)
    return () => ownerDocument.removeEventListener('keydown', onKeyDown, true)
  }, [])

  const onLoad = useCallback(() => {
    captureEnabled.current = false
    frame.current?.dispose()
    frame.current = null
    const element = iframe.current
    if (!element) return
    let contentDocument: Document | null | undefined
    try {
      contentDocument = element.contentDocument
    } catch {
      return
    }
    if (!contentDocument?.body) return
    const doc = contentDocument

    const style = doc.createElement('style')
    style.textContent = frameStyle
    doc.head.append(style)
    const painted = new Map<string, Annotation>()
    let draftRange: Range | null = null

    const marker = new Marker({
      rootElement: doc.body,
      eventHandler: {
        onHighlightClick(_context, highlight: HTMLElement) {
          // Saved highlights stay editable without enabling creation mode.
          // A drag that selects highlighted text is for copying, not editing.
          const browserSelection = doc.getSelection()
          if (browserSelection && !browserSelection.isCollapsed) return
          draftRange = null
          const annotationId = highlight.getAttribute('highlight-id')
          if (annotationId && painted.has(annotationId)) {
            setSelection({ annotationId, ...selectionPosition(highlight.getBoundingClientRect(), element) })
          }
        }
      },
      highlightPainter: {
        paintHighlight(context, highlight: HTMLElement) {
          const annotation = painted.get(context.serializedRange.uid)
          if (!annotation) return
          const color = ColorMap[annotation.color]
          if (annotation.underline) {
            highlight.style.textDecoration = `underline 2px ${color}`
          } else {
            highlight.style.backgroundColor = color
            highlight.style.color = '#18191b'
          }
        }
      }
    })
    marker.addEventListeners()

    const selectText = () => {
      if (writing.current || !highlightMode.current) return
      const browserSelection = element.contentWindow?.getSelection()
      if (!browserSelection?.rangeCount || browserSelection.isCollapsed) return
      const range = browserSelection.getRangeAt(0)
      if (!range.toString().trim()) return
      const position: SerializedRange = marker.serializeRange(range)
      const id = crypto.randomUUID()
      draftRange = range.cloneRange()
      setNotice('')
      setSelection({
        draft: { id, color: HighlightColor.Yellow, underline: false, position: { ...position, uid: id } },
        ...selectionPosition(range.getBoundingClientRect(), element)
      })
    }
    const dismissOnPointerDown = () => {
      draftRange = null
      setSelection(null)
    }
    const onSelectionChange = () => {
      const browserSelection = element.contentWindow?.getSelection()
      const selectedRange = browserSelection?.rangeCount && !browserSelection.isCollapsed
        ? browserSelection.getRangeAt(0) : null
      if (draftRange) {
        if (selectedRange && sameRange(selectedRange, draftRange)) return
        draftRange = null
        setSelection(current => current && 'draft' in current ? null : current)
      } else if (selectedRange) {
        // Keyboard selection changes also dismiss an open saved-highlight editor.
        setSelection(current => current && 'annotationId' in current ? null : current)
      }
    }
    const onFrameKeyDown = (event: KeyboardEvent) => {
      if (handleFindShortcutRef.current(event)) return
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      if (findOpenRef.current) handleFindEscapeRef.current()
      else closeRef.current()
    }
    // Same-document anchors stay usable. Other links cannot replace the archive frame.
    const keepDocument = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.('a[href]')
      const href = link?.getAttribute('href')
      if (href && !href.startsWith('#')) event.preventDefault()
    }
    doc.addEventListener('mouseup', selectText)
    doc.addEventListener('pointerdown', dismissOnPointerDown, true)
    doc.addEventListener('selectionchange', onSelectionChange)
    doc.addEventListener('keydown', onFrameKeyDown)
    doc.addEventListener('click', keepDocument, true)
    frame.current = {
      marker, painted, document: doc,
      dispose() {
        marker.removeEventListeners()
        doc.removeEventListener('mouseup', selectText)
        doc.removeEventListener('pointerdown', dismissOnPointerDown, true)
        doc.removeEventListener('selectionchange', onSelectionChange)
        doc.removeEventListener('keydown', onFrameKeyDown)
        doc.removeEventListener('click', keepDocument, true)
      }
    }
    bumpLoaded(value => value + 1)
  }, [captureReadingState])

  useEffect(() => {
    const doc = frame.current?.document
    if (!doc) return
    doc.documentElement.dataset.archiveTheme = theme
    doc.documentElement.style.setProperty('zoom', String(zoomLevels[zoomIndex] / 100))
    applyScrollbarTheme(doc, hostColors)
  }, [loaded, theme, zoomIndex, hostColors])

  useEffect(() => {
    const reader = frame.current
    if (!reader) return
    for (const [id, old] of reader.painted) {
      if (annotations.includes(old)) continue
      reader.marker.unpaint(old.position)
      reader.painted.delete(id)
    }
    for (const note of annotations) {
      if (reader.painted.has(note.id)) continue
      reader.painted.set(note.id, note)
      try {
        reader.marker.paint(note.position)
      } catch {
        reader.painted.delete(note.id)
        setNotice('A saved highlight could not be located in this archive.')
      }
    }
  }, [annotations, loaded])

  useEffect(() => {
    const view = iframe.current?.contentWindow
    const document = frame.current?.document
    if (!loaded || !findOpen || !view || !document) {
      findRanges.current = []
      if (!findOpen) findIndex.current = null
      findActiveRef.current = -1
      findQueryKeyRef.current = ''
      clearFindHighlights(view)
      setFindTotal(0)
      setFindActiveIndex(-1)
      return
    }

    let cached = findIndex.current
    if (!cached || cached.document !== document || cached.annotations !== annotations ||
      cached.caseSensitive !== findCaseSensitive) {
      cached = {
        document, annotations, caseSensitive: findCaseSensitive,
        index: createSearchIndex(document, findCaseSensitive)
      }
      findIndex.current = cached
    }
    const ranges = findInSearchIndex(cached.index, findQuery, findCaseSensitive)
    findRanges.current = ranges
    setFindTotal(ranges.length)
    const queryKey = `${findCaseSensitive ? 'case' : 'ignore'}:${findQuery}`
    const sameQuery = findQueryKeyRef.current === queryKey
    findQueryKeyRef.current = queryKey
    if (!ranges.length) {
      findActiveRef.current = -1
      setFindActiveIndex(-1)
      clearFindHighlights(view)
      return () => clearFindHighlights(view)
    }

    const active = sameQuery && findActiveRef.current >= 0
      ? Math.min(findActiveRef.current, ranges.length - 1) : 0
    findActiveRef.current = active
    setFindActiveIndex(active)
    applyFindHighlights(view, ranges, active)
    scrollToFindRange(ranges[active])
    return () => clearFindHighlights(view)
  }, [annotations, findCaseSensitive, findOpen, findQuery, loaded])

  useEffect(() => {
    const reader = frame.current
    if (!reader || !session.target || initialReadingState) return
    // The target is a validated DB block UUID.
    const element = reader.document.querySelector(`[highlight-id="${session.target}"]`)
    if (element) {
      element.setAttribute('data-archive-target', '')
      element.scrollIntoView({ block: 'center' })
    } else {
      setNotice('The original passage could not be located in this archive.')
    }
  }, [initialReadingState, loaded, session.target])

  useEffect(() => {
    if (!loaded) return
    const element = iframe.current
    const view = element?.contentWindow
    const doc = frame.current?.document
    if (!element || !view || !doc) return

    let cancelled = false
    let restoreTimer = 0
    captureEnabled.current = false
    const onViewportChange = () => captureReadingState()
    view.addEventListener('scroll', onViewportChange, { passive: true })
    view.addEventListener('resize', onViewportChange)

    restoreTimer = window.setTimeout(() => {
      if (cancelled) return
      if (initialReadingState) {
        const current = readReadingMetrics(element, doc, view)
        const position = restoreReadingPosition(initialReadingState, current)
        view.scrollTo({ left: position.left, top: position.top, behavior: 'instant' })
      }
      captureEnabled.current = true
      captureReadingState()
    }, 0)

    return () => {
      cancelled = true
      captureEnabled.current = false
      window.clearTimeout(restoreTimer)
      view.removeEventListener('scroll', onViewportChange)
      view.removeEventListener('resize', onViewportChange)
    }
  }, [captureReadingState, initialReadingState, loaded])

  useEffect(() => {
    if (!loaded || !captureEnabled.current) return
    const timer = window.setTimeout(captureReadingState, 0)
    return () => window.clearTimeout(timer)
  }, [captureReadingState, loaded, zoomIndex])

  async function changeHighlight(change: EditorContent) {
    if (writing.current || !selection) return
    const draft = 'draft' in selection ? selection.draft : undefined
    const current = active ?? draft
    if (!current) return

    writing.current = true
    setSaving(true)
    setNotice('')
    const assertCurrent = () => assertOpenArchive(session)
    try {
      const next = { ...current, ...change }
      if (draft) await createAnnotation(session.archive, next, assertCurrent)
      else if (change.color === HighlightColor.None) await removeAnnotation(current, assertCurrent)
      else await saveAnnotation(next, assertCurrent)

      assertCurrent()
      const previous = useViewerStore.getState().annotations
      const updated = previous.filter(annotation => annotation.id !== next.id)
      if (change.color !== HighlightColor.None) updated.push(next)
      useViewerStore.setState({ annotations: updated })
      iframe.current?.contentWindow?.getSelection()?.removeAllRanges()
      // A new draft closes once its text selection is consumed. Existing
      // highlights keep their editor open until the user dismisses it.
      if (draft || change.color === HighlightColor.None) setSelection(null)
      else setSelection({ annotationId: next.id, left: selection.left, top: selection.top })
    } catch (error) {
      if (useViewerStore.getState().view === session) setNotice(errorMessage(error))
    } finally {
      writing.current = false
      if (useViewerStore.getState().view === session) setSaving(false)
    }
  }

  function toggleHighlights() {
    highlightMode.current = !highlightMode.current
    setEnabled(highlightMode.current)
    setSelection(null)
  }

  function changeZoom(index: number) {
    zoomIndexRef.current = index
    setZoom(index)
    setSelection(null)
  }

  function openFind() {
    findOpenRef.current = true
    setFindOpen(true)
    window.setTimeout(() => {
      findInput.current?.focus()
      findInput.current?.select()
    }, 0)
  }

  function closeFind() {
    findOpenRef.current = false
    clearFindHighlights(iframe.current?.contentWindow)
    findRanges.current = []
    findActiveRef.current = -1
    findQueryKeyRef.current = ''
    setFindOpen(false)
    setFindQuery('')
    setFindCaseSensitive(false)
    setFindTotal(0)
    setFindActiveIndex(-1)
    window.setTimeout(() => iframe.current?.focus(), 0)
  }

  function clearFindQuery() {
    clearFindHighlights(iframe.current?.contentWindow)
    findRanges.current = []
    findActiveRef.current = -1
    findQueryKeyRef.current = ''
    setFindQuery('')
    setFindTotal(0)
    setFindActiveIndex(-1)
  }

  function toggleFind() {
    if (findOpenRef.current) closeFind()
    else openFind()
  }

  function changeFindQuery(value: string) {
    findActiveRef.current = -1
    setFindQuery(value)
  }

  function toggleFindCase() {
    findActiveRef.current = -1
    setFindCaseSensitive(value => !value)
  }

  function showFindMatch(index: number) {
    const ranges = findRanges.current
    if (!ranges.length) return
    const active = ((index % ranges.length) + ranges.length) % ranges.length
    findActiveRef.current = active
    setFindActiveIndex(active)
    applyFindHighlights(iframe.current?.contentWindow, ranges, active)
    scrollToFindRange(ranges[active])
  }

  function nextFindMatch() {
    if (!findRanges.current.length) return
    showFindMatch(findActiveRef.current + 1)
  }

  function previousFindMatch() {
    if (!findRanges.current.length) return
    showFindMatch(findActiveRef.current <= 0 ? findRanges.current.length - 1 : findActiveRef.current - 1)
  }

  function escapeFind() {
    if (findQuery) clearFindQuery()
    else closeFind()
  }

  function handleFindShortcut(event: KeyboardEvent) {
    const key = event.key.toLowerCase()
    const altFind = event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey
    const primaryFind = (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey
    if (key !== 'f' || (!altFind && !primaryFind)) return false
    event.preventDefault()
    event.stopPropagation()
    openFindRef.current()
    return true
  }

  findOpenRef.current = findOpen
  openFindRef.current = openFind
  handleFindEscapeRef.current = escapeFind
  handleFindShortcutRef.current = handleFindShortcut

  function openAsset() {
    const uuid = session.archive.uuid
    // Match Logseq's PDF annotations button: change the page behind the docked reader.
    logseq.App.pushState('page', { name: uuid })
  }

  function resize(event: React.PointerEvent<HTMLDivElement>) {
    if (import.meta.env.VITE_IS_MOCK) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function dismissOutsideSelection(event: React.PointerEvent<HTMLElement>) {
    // The reader can be portaled into a separate window with its own Element constructor.
    const ElementType = event.currentTarget.ownerDocument.defaultView?.Element
    const target = event.target
    if (!ElementType || !(target instanceof ElementType) || !target.closest('.archive-selection')) {
      setSelection(null)
    }
  }

  return <section className="archive-view" data-reading-theme={theme} data-window-mode={presentation}
    aria-label={session.archive.title}
    onPointerDown={dismissOutsideSelection}>
    <iframe ref={iframe} src={session.parser.getUrl()} onLoad={onLoad}
      sandbox="allow-same-origin" referrerPolicy="no-referrer" title={session.archive.title} />
    <Toolbar zoomIndex={zoomIndex} onZoom={changeZoom}
      highlightMode={enabled} onHighlightMode={toggleHighlights} onClose={onClose}
      findOpen={findOpen} onFind={toggleFind}
      findBar={findOpen ? <FindBar
        inputRef={findInput}
        query={findQuery}
        activeIndex={findActiveIndex}
        total={findTotal}
        caseSensitive={findCaseSensitive}
        onQueryChange={changeFindQuery}
        onCaseToggle={toggleFindCase}
        onPrevious={previousFindMatch}
        onNext={nextFindMatch}
        onEscape={escapeFind}
        onClose={closeFind}
      /> : undefined}
      windowMode={presentation}
      onToggleWindow={onToggleWindow && (() => { captureReadingState(true); onToggleWindow() })}
      onOpenAsset={session.archive.uuid ? openAsset : undefined} />
    <div className="archive-resize-handle" onPointerDown={resize} onPointerMove={event => {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        resizeReader(event.clientX + 2)
        setSelection(null)
      }
    }} onPointerUp={event => {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) resizeReader(event.clientX + 2, true)
    }} />
    {selection && <div className="archive-selection" style={{ left: selection.left, top: selection.top }}>
      <Editor color={active?.color} underline={active?.underline} saved={Boolean(active)}
        busy={saving} onChange={change => void changeHighlight(change)} />
    </div>}
    {notice && <div className="archive-notice" role="status">
      {notice}
      <button type="button" aria-label="Dismiss message" onClick={() => setNotice('')}>×</button>
    </div>}
  </section>
}
