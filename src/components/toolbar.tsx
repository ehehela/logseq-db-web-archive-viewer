import React, { useState } from 'react'
import { setReadingTheme, useViewerStore, type ReadingTheme } from '../store/viewer'

type IconName = 'zoom-out' | 'zoom-in' | 'search' | 'highlight' | 'notes' | 'pop-out' | 'pop-in' | 'settings' | 'close'

const paths: Record<IconName, React.ReactNode> = {
  'zoom-out': <><circle cx="10.5" cy="10.5" r="5.5" /><path d="m15 15 4 4M8 10.5h5" /></>,
  'zoom-in': <><circle cx="10.5" cy="10.5" r="5.5" /><path d="m15 15 4 4M8 10.5h5m-2.5-2.5v5" /></>,
  search: <><circle cx="10.5" cy="10.5" r="6" /><path d="m15 15 4.5 4.5" /></>,
  highlight: <><path d="m7 13 7-7a1.5 1.5 0 0 1 2 0l2 2a1.5 1.5 0 0 1 0 2l-7 7H7l-2 2H3l2-4 2-2Zm4-4 4 4M4 21h15" /></>,
  notes: <><rect x="5" y="3.5" width="14" height="17" rx="2" /><path d="M8.5 8h7m-7 4h7m-7 4H13" /></>,
  'pop-out': <><path d="M14 4h6v6M20 4l-9 9" /><path d="M11 6H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-5" /></>,
  'pop-in': <><path d="M10 20H4v-6M4 20l9-9" /><path d="M20 14v4a2 2 0 0 1-2 2h-5M13 9h5a2 2 0 0 1 2 2v3" /></>,
  settings: <><path d="M5 7h14M5 12h14M5 17h14" /><circle cx="9" cy="7" r="1.75" fill="var(--reader-toolbar)" /><circle cx="15" cy="12" r="1.75" fill="var(--reader-toolbar)" /><circle cx="10" cy="17" r="1.75" fill="var(--reader-toolbar)" /></>,
  close: <path d="m6 6 12 12M18 6 6 18" />
}

function ToolbarButton(props: {
  label: string
  icon: IconName
  onClick: () => void
  active?: boolean
  expanded?: boolean
  disabled?: boolean
}) {
  return <button
    type="button" className="archive-toolbar-button" title={props.label}
    aria-label={props.label} aria-pressed={props.active} aria-expanded={props.expanded}
    disabled={props.disabled} onClick={props.onClick}
  >
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      {paths[props.icon]}
    </svg>
  </button>
}

export const zoomLevels = [75, 90, 100, 110, 125, 150, 175, 200] as const
const themes: { id: ReadingTheme; label: string }[] = [
  { id: 'light', label: 'Light' }, { id: 'warm', label: 'Warm' }, { id: 'dark', label: 'Dark' }
]

export function Toolbar(props: {
  zoomIndex: number
  onZoom: (value: number) => void
  highlightMode: boolean
  onHighlightMode: () => void
  findOpen?: boolean
  onFind?: () => void
  findBar?: React.ReactNode
  onOpenAsset?: () => void
  windowMode?: 'docked' | 'external'
  onToggleWindow?: () => void
  onClose: () => void
}) {
  const [settingsOpen, setSettingsOpen] = useState(false)
  const theme = useViewerStore(state => state.theme)
  return <div className="archive-toolbar-wrap">
    <div className="archive-toolbar" role="group" aria-label="Reading tools">
      <ToolbarButton label="Zoom out" icon="zoom-out" onClick={() => props.onZoom(props.zoomIndex - 1)} disabled={props.zoomIndex === 0} />
      <button type="button" className="archive-zoom" onClick={() => props.onZoom(2)} title="Reset zoom" aria-label="Reset zoom">
        {zoomLevels[props.zoomIndex]}%
      </button>
      <ToolbarButton label="Zoom in" icon="zoom-in" onClick={() => props.onZoom(props.zoomIndex + 1)} disabled={props.zoomIndex === zoomLevels.length - 1} />
      <span className="archive-toolbar-divider" />
      {props.onFind && <ToolbarButton label="Find in page" icon="search" active={props.findOpen} onClick={props.onFind} />}
      <ToolbarButton label="Highlight mode" icon="highlight" active={props.highlightMode} onClick={props.onHighlightMode} disabled={!props.onOpenAsset} />
      {props.onOpenAsset && <ToolbarButton label="Show asset and annotations" icon="notes" onClick={props.onOpenAsset} />}
      {props.onToggleWindow && <ToolbarButton
        label={props.windowMode === 'external' ? 'Open in app window' : 'Open in external window'}
        icon={props.windowMode === 'external' ? 'pop-in' : 'pop-out'}
        onClick={props.onToggleWindow}
      />}
      <ToolbarButton label="Reading theme" icon="settings" expanded={settingsOpen} onClick={() => setSettingsOpen(open => !open)} />
      <ToolbarButton label="Close archive" icon="close" onClick={props.onClose} />
    </div>
    {props.findBar}
    {settingsOpen && <div className="archive-theme-picker" role="group" aria-label="Reading appearance">
      {themes.map(({ id, label }) => <button
        key={id} type="button" data-theme-option={id} aria-pressed={theme === id}
        onClick={() => setReadingTheme(id)}
      >{label}</button>)}
    </div>}
  </div>
}
