import '@logseq/libs'

import React from 'react'
import { createRoot } from 'react-dom/client'
import { runPendingMigrations } from './annotations'
import App from './App'
import { installHostLinks } from './host-links'
import { watchNativePdf } from './native-pdf'
import { setupReaderLayout } from './reader-layout'
import { scrollbarThemeProperties } from './scrollbar-theme'
import { closeViewer } from './session'
import { useViewerStore } from './store/viewer'
import './style/index.css'

const themeProperties = [
  '--ls-primary-background-color', '--ls-secondary-background-color',
  '--ls-primary-text-color', '--ls-secondary-text-color', '--ls-border-color',
  '--ls-link-text-color', '--lx-gray-03', ...scrollbarThemeProperties
]

async function refreshTheme() {
  try {
    const colors = await logseq.UI.resolveThemeCssPropsVals(themeProperties)
    if (colors) useViewerStore.setState({ hostColors: colors })
  } catch {
    // The viewer has default colors for hosts without this API.
  }
}

async function migrateWhenReady() {
  for (let attempt = 0; attempt < 40; attempt++) {
    const result = await runPendingMigrations()
    // getTag can be empty briefly while a DB graph is still hydrating. Keep the
    // check in the background; a truly fresh graph simply ends this short loop.
    if (result !== 'not-ready' && result !== 'empty') return
    await new Promise(resolve => setTimeout(resolve, 250))
  }
}

async function main() {
  if (import.meta.env.VITE_IS_MOCK) {
    createRoot(document.getElementById('app')!).render(<App />)
    return
  }

  const host = window.parent.document
  const hooks: Array<(() => void) | undefined> = []
  let root: ReturnType<typeof createRoot> | null = null
  let links: ReturnType<typeof installHostLinks> | null = null
  let stopWatchingPdf: (() => void) | null = null
  let onVisibility: ((event: { visible: boolean }) => void) | null = null
  let initialized = false

  async function initializeForCurrentGraph(): Promise<'not-db' | 'initialized' | 'active'> {
    if (!await logseq.App.checkCurrentIsDbGraph()) return 'not-db'
    if (initialized) return 'active'

    root = createRoot(document.getElementById('app')!)
    root.render(<App />)
    setupReaderLayout()

    links = installHostLinks(host)
    links.refreshGraph()
    void migrateWhenReady().catch(console.error)
    stopWatchingPdf = watchNativePdf(host, () => {
      // A native PDF only competes with the reader docked in the main window.
      if (useViewerStore.getState().presentation !== 'external') closeViewer()
    })
    hooks.push(
      logseq.App.onThemeModeChanged(() => { void refreshTheme() }),
      logseq.App.onThemeChanged(() => { void refreshTheme() })
    )
    onVisibility = ({ visible }: { visible: boolean }) => {
      if (!visible) closeViewer(false)
    }
    logseq.on('ui:visible:changed', onVisibility)
    void refreshTheme()
    initialized = true
    return 'initialized'
  }

  hooks.push(logseq.App.onCurrentGraphChanged(() => {
    void (async () => {
      const state = await initializeForCurrentGraph()
      if (state === 'not-db') {
        closeViewer()
        links?.refreshGraph()
      } else if (state === 'active') {
        closeViewer()
        links?.refreshGraph()
        void migrateWhenReady().catch(console.error)
      }
    })().catch(console.error)
  }))

  logseq.beforeunload(async () => {
    stopWatchingPdf?.()
    links?.dispose()
    for (const dispose of hooks) if (typeof dispose === 'function') dispose()
    if (onVisibility) logseq.off('ui:visible:changed', onVisibility)
    closeViewer(false)
    root?.unmount()
  })

  void initializeForCurrentGraph().catch(console.error)
}

if (import.meta.env.VITE_IS_MOCK) void main().catch(console.error)
else logseq.ready(() => { void main().catch(console.error) })
