import '@logseq/libs'

import React from 'react'
import { createRoot } from 'react-dom/client'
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

function main() {
  const root = createRoot(document.getElementById('app')!)
  root.render(<App />)
  if (import.meta.env.VITE_IS_MOCK) return

  setupReaderLayout()

  const host = window.parent.document
  const links = installHostLinks(host)
  links.refreshGraph()
  const stopWatchingPdf = watchNativePdf(host, () => {
    // A native PDF only competes with the reader docked in the main window.
    if (useViewerStore.getState().presentation !== 'external') closeViewer()
  })
  const hooks = [
    logseq.App.onCurrentGraphChanged(() => {
      closeViewer()
      links.refreshGraph()
    }),
    logseq.App.onThemeModeChanged(() => { void refreshTheme() }),
    logseq.App.onThemeChanged(() => { void refreshTheme() })
  ]
  const onVisibility = ({ visible }: { visible: boolean }) => {
    if (!visible) closeViewer(false)
  }
  logseq.on('ui:visible:changed', onVisibility)
  void refreshTheme()

  logseq.beforeunload(async () => {
    stopWatchingPdf()
    links.dispose()
    for (const dispose of hooks) if (typeof dispose === 'function') dispose()
    logseq.off('ui:visible:changed', onVisibility)
    closeViewer(false)
    root.unmount()
  })
}

if (import.meta.env.VITE_IS_MOCK) main()
else logseq.ready(main).catch(console.error)
