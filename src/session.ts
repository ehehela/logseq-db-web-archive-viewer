import { getAnnotationSource, listAnnotations } from './annotations'
import { getArchive, readArchive, type Archive } from './archive'
import { closeNativePdf } from './native-pdf'
import { createHtmlParser, createMhtmlParser, type Parser } from './parser'
import { setReaderDockOpen } from './reader-layout'
import { useViewerStore, type View } from './store/viewer'

let controller: AbortController | undefined
let parser: Parser | undefined

function releaseSession() {
  controller?.abort()
  controller = undefined
  parser?.destroy()
  parser = undefined
}

export function closeViewer(hide = true) {
  releaseSession()
  useViewerStore.setState({ view: { type: 'closed' }, jumpTarget: undefined, annotations: [], presentation: 'docked' })
  if (import.meta.env.VITE_IS_MOCK) return
  setReaderDockOpen(false)
  if (hide && logseq.isMainUIVisible) logseq.hideMainUI()
}

function beginRequest() {
  controller?.abort()
  controller = new AbortController()
  return controller.signal
}

function present(view: View) {
  useViewerStore.setState({ view, jumpTarget: undefined, annotations: [] })
  if (import.meta.env.VITE_IS_MOCK) return
  if (useViewerStore.getState().presentation === 'external') return
  closeNativePdf(window.parent.document)
  setReaderDockOpen(true)
  if (!logseq.isMainUIVisible) logseq.showMainUI({ autoFocus: true })
}

export function errorMessage(error: unknown): string {
  if (typeof error === 'string') return error
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') {
    return error.message
  }
  return 'Logseq could not complete the web archive operation.'
}

function parseArchive(archive: Archive, content: ArrayBuffer) {
  return archive.format === 'mhtml' ? createMhtmlParser(content) : createHtmlParser(content)
}

async function openArchive(archive: Archive, signal: AbortSignal, target?: string) {
  const { view, annotations: currentAnnotations } = useViewerStore.getState()
  if (target && view.type === 'ready' && view.archive.id === archive.id && view.archive.uuid === archive.uuid) {
    if (!currentAnnotations.some(annotation => annotation.id === target)) {
      const annotations = await listAnnotations(archive)
      if (signal.aborted) return
      useViewerStore.setState({ annotations, jumpTarget: { id: target } })
    } else {
      useViewerStore.setState({ jumpTarget: { id: target } })
    }
    return
  }

  parser?.destroy()
  parser = undefined
  present({ type: 'loading', archive })
  try {
    const [content, annotations] = await Promise.all([
      readArchive(archive, signal), listAnnotations(archive)
    ])
    if (signal.aborted) return

    const nextParser = await parseArchive(archive, content)
    if (signal.aborted) {
      nextParser.destroy()
      return
    }

    parser = nextParser
    useViewerStore.setState({
      view: { type: 'ready', archive, parser },
      jumpTarget: target ? { id: target } : undefined,
      annotations
    })
  } catch (error) {
    if (signal.aborted) return
    present({ type: 'error', message: errorMessage(error), retry: () => {
      void openArchive(archive, beginRequest(), target)
    } })
  }
}

async function openFromBlock(resolve: (signal: AbortSignal) => Promise<void>) {
  const signal = beginRequest()
  try {
    const isDb = await logseq.App.checkCurrentIsDbGraph()
    if (signal.aborted) return
    if (!isDb) {
      closeViewer()
      return
    }
    await resolve(signal)
  } catch (error) {
    if (signal.aborted) return
    closeViewer()
    await logseq.UI.showMsg(errorMessage(error), 'error')
  }
}

export function openLinkedArchive(resolve: () => Promise<Archive | null>) {
  if (useViewerStore.getState().presentation !== 'external') closeViewer(false)
  return openFromBlock(async (signal) => {
    const archive = await resolve()
    if (signal.aborted) return
    if (!archive) throw new Error('Could not identify the selected web archive in this block.')
    await openArchive(archive, signal)
  })
}

export function locateBlockAnnotation(uuid: string) {
  return openFromBlock(async (signal) => {
    const source = await getAnnotationSource(uuid)
    if (!source) throw new Error('This block is not a web archive annotation.')
    if (signal.aborted) return
    const asset = await logseq.Editor.getBlock(source)
    const archive = asset ? await getArchive(asset) : null
    if (!archive) throw new Error('The original archive is missing from this graph.')
    if (!signal.aborted) await openArchive(archive, signal, uuid)
  })
}

export function assertOpenArchive(view: View) {
  if (useViewerStore.getState().view !== view) throw new Error('The archive is no longer open.')
}

export async function previewLocalFile(file: File) {
  const format = /\.(html|mhtml)$/i.exec(file.name)?.[1].toLowerCase()
  if (format !== 'html' && format !== 'mhtml') return
  const archive: Archive = { id: 0, uuid: '', title: file.name, format }
  releaseSession()
  const signal = beginRequest()
  present({ type: 'loading', archive })
  try {
    const nextParser = await parseArchive(archive, await file.arrayBuffer())
    if (signal.aborted) nextParser.destroy()
    else {
      parser = nextParser
      present({ type: 'ready', archive, parser })
    }
  } catch (error) {
    if (!signal.aborted) present({ type: 'error', message: errorMessage(error) })
  }
}
