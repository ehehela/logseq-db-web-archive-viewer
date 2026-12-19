import { listAnnotationSources, onAnnotationsChanged } from './annotations'
import { getArchive, getReferencedArchives, isUuid, type Archive } from './archive'
import { watchAnnotationJumps } from './host-annotation-jumps'
import { locateBlockAnnotation, openLinkedArchive } from './session'
import annotationJumpStyle from './style/annotation-jumps.css?raw'

const assetLinkSelector = 'a.asset-ref:not(.is-pdf)'
const blockSelector = '[blockid]'
const refSelector = 'a.page-ref[data-uuid]'

function linkTitle(link: Element) {
  return link.textContent?.trim().normalize('NFC') ?? ''
}

function archiveTitle(archive: Archive) {
  return `${archive.title}.${archive.format}`.normalize('NFC')
}

async function resolveArchive(blockId: string, label: string, linkIndex: number, linkCount: number) {
  const block = await logseq.Editor.getBlock(blockId)
  if (!block) return null
  const asset = await getArchive(block)
  if (asset && archiveTitle(asset) === label) return asset

  const matching = (await getReferencedArchives(block)).filter(archive => archiveTitle(archive) === label)
  if (matching.length <= 1) return matching[0] ?? null

  // Desktop Logseq's non-PDF asset anchors expose a filename but no target ID.
  // Match duplicate filenames by the rendered order of their UUID references.
  const byId = new Map(matching.map(archive => [archive.uuid.toLowerCase(), archive]))
  const references = Array.from((block.content ?? '').matchAll(/\[\[([0-9a-f-]{36})\]\]|\(\(([0-9a-f-]{36})\)\)/gi))
    .map(([, pageRef, blockRef]) => byId.get((pageRef ?? blockRef).toLowerCase()))
    .filter((archive): archive is Archive => Boolean(archive))
  return references.length === linkCount ? references[linkIndex] ?? null : null
}

function plainActivation(event: MouseEvent | KeyboardEvent) {
  return !event.defaultPrevented && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey
}

export function installHostLinks(host: Document) {
  const HostElement = host.defaultView!.Element
  const events = new AbortController()
  const options = { capture: true, signal: events.signal }
  logseq.provideStyle({ key: 'web-archive-annotation-jumps', style: annotationJumpStyle })
  const jumps = watchAnnotationJumps(host, id => { void locateBlockAnnotation(id) })
  let graphReady = false
  let annotationSources = new Map<string, string>()
  let revision = 0

  async function refreshAnnotations() {
    const request = ++revision
    const sources = await listAnnotationSources()
    if (request !== revision || events.signal.aborted) return
    annotationSources = sources
    jumps.update(sources)
  }

  async function refreshGraph() {
    graphReady = false
    annotationSources = new Map()
    jumps.update(annotationSources)
    const request = ++revision
    const isDb = await logseq.App.checkCurrentIsDbGraph()
    if (request !== revision || events.signal.aborted || !isDb) return
    graphReady = true
    await refreshAnnotations()
  }

  // The runtime SDK does not deliver host DB transactions through DB.onChanged.
  // Annotation writes made by this plugin refresh the jump-target index directly.
  const stopAnnotationChanges = onAnnotationsChanged(() => {
    if (graphReady) void refreshAnnotations().catch(console.error)
  })

  function annotationReference(target: EventTarget | null) {
    if (!(target instanceof HostElement)) return null
    const id = target.closest(refSelector)?.getAttribute('data-uuid')
    return isUuid(id) && annotationSources.has(id) ? id : null
  }

  function openAssetLink(target: Element) {
    const link = target.closest(assetLinkSelector)
    const block = link?.closest(blockSelector)
    const blockId = block?.getAttribute('blockid')
    if (!link || !block || !isUuid(blockId)) return false
    const label = linkTitle(link)
    if (!/\.(?:html|mhtml)$/i.test(label)) return false
    const matchingLinks = Array.from(block.querySelectorAll(assetLinkSelector))
      .filter(candidate => candidate.closest(blockSelector) === block && linkTitle(candidate) === label)
    void openLinkedArchive(() => resolveArchive(blockId, label, matchingLinks.indexOf(link), matchingLinks.length))
    return true
  }

  // Logseq starts navigation on pointerdown/up for node refs and on click for
  // asset anchors. Capture the annotation's pointerdown before native routing.
  host.addEventListener('pointerdown', event => {
    if (graphReady && event.button === 0 && plainActivation(event) && annotationReference(event.target)) {
      event.stopPropagation()
    }
  }, options)
  host.addEventListener('click', event => {
    if (!graphReady || event.button !== 0 || !plainActivation(event) || !(event.target instanceof HostElement)) return
    const asset = openAssetLink(event.target)
    const annotation = asset ? null : annotationReference(event.target)
    if (!asset && !annotation) return
    event.preventDefault()
    event.stopPropagation()
    if (annotation) void locateBlockAnnotation(annotation)
  }, options)
  host.addEventListener('keyup', event => {
    if (!graphReady || event.key !== 'Enter' || !plainActivation(event)) return
    const annotation = annotationReference(event.target)
    if (annotation) {
      event.preventDefault()
      event.stopPropagation()
      void locateBlockAnnotation(annotation)
    }
  }, options)

  return {
    refreshGraph: () => { void refreshGraph().catch(console.error) },
    dispose() {
      stopAnnotationChanges()
      jumps.dispose()
      events.abort()
    }
  }
}
