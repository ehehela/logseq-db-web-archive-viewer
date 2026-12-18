import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { openExternalWindow } from './external-window'
import { closeNativePdf } from './native-pdf'
import { setReaderDockOpen } from './reader-layout'
import type { ReadingSnapshot } from './reading-state'
import { Viewer } from './viewer'
import { closeViewer, previewLocalFile } from './session'
import { useViewerStore } from './store/viewer'

interface PopupEntry {
  window: Window
  restoreOnClose: boolean
  onBeforeUnload: () => void
}

interface StoredReadingState {
  archiveUrl: string
  snapshot: ReadingSnapshot
}

function archiveWindowTitle(archive: { title: string; format: string }) {
  const suffix = `.${archive.format}`
  return archive.title.toLowerCase().endsWith(suffix) ? archive.title : `${archive.title}${suffix}`
}

export default function App() {
  const view = useViewerStore(state => state.view)
  const hostColors = useViewerStore(state => state.hostColors)
  const presentation = useViewerStore(state => state.presentation)
  const [externalWindow, setExternalWindow] = useState<Window | null>(null)
  const popupRef = useRef<PopupEntry | null>(null)
  const readingStateRef = useRef<StoredReadingState | null>(null)
  const mock = import.meta.env.VITE_IS_MOCK

  useEffect(() => {
    if (view.type === 'closed') readingStateRef.current = null
  }, [view.type])

  useEffect(() => {
    if (presentation === 'external' || !popupRef.current) return
    const entry = popupRef.current
    popupRef.current = null
    setExternalWindow(null)
    entry.restoreOnClose = false
    entry.window.close()
  }, [presentation])

  useEffect(() => {
    if (!externalWindow || (view.type !== 'ready' && view.type !== 'loading')) return
    externalWindow.document.title = archiveWindowTitle(view.archive)
  }, [externalWindow, view])

  useEffect(() => () => {
    const entry = popupRef.current
    if (!entry) return
    popupRef.current = null
    entry.window.close()
  }, [])

  function detachReader() {
    if (mock || view.type !== 'ready' || popupRef.current) return
    const popup = openExternalWindow(
      archiveWindowTitle(view.archive), hostColors['--ls-primary-background-color'] ?? '#11181c'
    )
    if (!popup) {
      void logseq.UI.showMsg('Logseq could not open a separate window for this archive.', 'error')
      return
    }

    let entry: PopupEntry
    const onBeforeUnload = () => {
      if (popupRef.current !== entry) return
      popupRef.current = null
      setExternalWindow(null)
      if (entry.restoreOnClose) {
        useViewerStore.setState({ presentation: 'docked' })
        setReaderDockOpen(true)
      } else closeViewer()
    }
    entry = { window: popup, restoreOnClose: false, onBeforeUnload }
    popup.addEventListener('beforeunload', onBeforeUnload)
    popupRef.current = entry
    useViewerStore.setState({ presentation: 'external' })
    setReaderDockOpen('external')
    setExternalWindow(popup)
  }

  function restoreReader() {
    const entry = popupRef.current
    if (!entry) return
    entry.restoreOnClose = true
    closeNativePdf(window.parent.document)
    entry.window.close()
  }

  function closeExternalReader() {
    const entry = popupRef.current
    if (!entry) {
      closeViewer()
      return
    }
    entry.restoreOnClose = false
    entry.window.close()
  }

  if (view.type === 'closed' && !mock) return null

  const archiveUrl = view.type === 'ready' ? view.parser.getUrl() : null
  const savedReadingState = archiveUrl && readingStateRef.current?.archiveUrl === archiveUrl
    ? readingStateRef.current.snapshot : null
  const recordReadingState = (snapshot: ReadingSnapshot) => {
    if (!archiveUrl) return
    readingStateRef.current = { archiveUrl, snapshot }
  }
  const external = externalWindow !== null && presentation === 'external'
  const content = (
    <main
      className="archive-reader"
      aria-label="Web archive viewer"
      style={Object.fromEntries(Object.entries(hostColors).filter(([key, value]) =>
        key.startsWith('--') && value
      )) as React.CSSProperties}
      onKeyDown={event => {
        if (event.key === 'Escape') external ? closeExternalReader() : closeViewer()
      }}
    >
      {mock && (
        <label className="archive-mock-input">
          Open an HTML or MHTML sample
          <input type="file" accept=".html,.mhtml" onChange={event => {
            const file = event.currentTarget.files?.[0]
            event.currentTarget.value = ''
            if (file) void previewLocalFile(file)
          }} />
        </label>
      )}
      {view.type === 'ready' ? (
        external ? <Viewer key={view.parser.getUrl()} session={view} presentation="external"
          savedReadingState={savedReadingState} onReadingStateChange={recordReadingState}
          onToggleWindow={restoreReader} onClose={closeExternalReader} />
          : <Viewer key={view.parser.getUrl()} session={view} presentation="docked"
            savedReadingState={savedReadingState} onReadingStateChange={recordReadingState}
            onToggleWindow={mock ? undefined : detachReader} />
      ) : view.type !== 'closed' && (
        <section className="archive-status" aria-label="Archive status">
          <header className="archive-status-header">
            <strong>Web archives</strong>
            <button type="button" onClick={() => closeViewer()} aria-label="Close archive">×</button>
          </header>
          {view.type === 'loading' && <p role="status">Opening {view.archive.title}…</p>}
          {view.type === 'error' && <>
            <p role="alert">{view.message}</p>
            {view.retry && <button type="button" onClick={view.retry}>Retry</button>}
          </>}
        </section>
      )}
    </main>
  )
  return externalWindow && presentation === 'external' && view.type !== 'closed'
    ? createPortal(content, externalWindow.document.body)
    : content
}
