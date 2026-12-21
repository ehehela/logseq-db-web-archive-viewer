import { create } from 'zustand'
import type { Annotation } from '../annotations'
import type { Archive } from '../archive'
import type { Parser } from '../parser'
import { logseq as manifest } from '../../package.json'

export type ReadingTheme = 'light' | 'warm' | 'dark'
export type ReaderPresentation = 'docked' | 'external'

export type View =
  | { type: 'closed' }
  | { type: 'loading'; archive: Archive }
  | { type: 'error'; message: string; retry?: () => void }
  | { type: 'ready'; archive: Archive; parser: Parser }

interface ViewerState {
  view: View
  jumpTarget?: { id: string }
  annotations: Annotation[]
  theme: ReadingTheme
  hostColors: Record<string, string | undefined>
  presentation: ReaderPresentation
}

const themeKey = `${manifest.id}:reading-theme`

function readTheme(): ReadingTheme {
  try {
    const saved = window.localStorage.getItem(themeKey)
    if (saved === 'warm' || saved === 'dark') return saved
  } catch {
    // A sandboxed host can disable persistent storage.
  }
  return 'light'
}

export const useViewerStore = create<ViewerState>(() => ({
  view: { type: 'closed' },
  annotations: [],
  theme: readTheme(),
  hostColors: {},
  presentation: 'docked'
}))

export function setReadingTheme(theme: ReadingTheme) {
  useViewerStore.setState({ theme })
  try {
    window.localStorage.setItem(themeKey, theme)
  } catch {
    // Theme changes are still available for this session.
  }
}
