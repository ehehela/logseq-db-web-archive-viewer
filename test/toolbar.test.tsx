import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Toolbar, zoomLevels } from '../src/components/toolbar'
import { setReadingTheme, useViewerStore } from '../src/store/viewer'

beforeEach(() => {
  localStorage.clear()
  act(() => setReadingTheme('light'))
})

afterEach(cleanup)

describe('Toolbar', () => {
  it('reports zoom levels and enforces the min, max and reset actions', () => {
    const zoomed: number[] = []
    const { rerender } = render(<Toolbar zoomIndex={0} onZoom={value => { zoomed.push(value) }}
      highlightMode={false} onHighlightMode={() => {}} onClose={() => {}} />)

    expect(screen.getByRole('button', { name: 'Reset zoom' }).textContent).toBe(`${zoomLevels[0]}%`)
    expect((screen.getByRole('button', { name: 'Zoom out' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
    fireEvent.click(screen.getByRole('button', { name: 'Reset zoom' }))
    expect(zoomed).toEqual([1, 2])

    rerender(<Toolbar zoomIndex={zoomLevels.length - 1} onZoom={value => { zoomed.push(value) }}
      highlightMode={false} onHighlightMode={() => {}} onClose={() => {}} />)
    expect(screen.getByRole('button', { name: 'Reset zoom' }).textContent).toBe(`${zoomLevels.at(-1)}%`)
    expect((screen.getByRole('button', { name: 'Zoom in' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('forwards reader actions and adapts controls to window mode and capabilities', () => {
    const calls: string[] = []
    const { rerender } = render(<Toolbar zoomIndex={2} onZoom={() => {}}
      highlightMode onHighlightMode={() => { calls.push('highlight') }}
      findOpen onFind={() => { calls.push('find') }} findBar={<div>Inline finder</div>}
      onOpenAsset={() => { calls.push('asset') }} windowMode="docked"
      onToggleWindow={() => { calls.push('window') }} onClose={() => { calls.push('close') }} />)

    expect(screen.getByText('Inline finder')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Find in page' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Find in page' }))
    fireEvent.click(screen.getByRole('button', { name: 'Highlight mode' }))
    fireEvent.click(screen.getByRole('button', { name: 'Show asset and annotations' }))
    fireEvent.click(screen.getByRole('button', { name: 'Open in external window' }))
    fireEvent.click(screen.getByRole('button', { name: 'Close archive' }))
    expect(calls).toEqual(['find', 'highlight', 'asset', 'window', 'close'])

    rerender(<Toolbar zoomIndex={2} onZoom={() => {}} highlightMode={false}
      onHighlightMode={() => {}} windowMode="external" onToggleWindow={() => {}} onClose={() => {}} />)
    expect(screen.getByRole('button', { name: 'Open in app window' })).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Highlight mode' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('opens the appearance picker and persists the chosen reading theme', () => {
    render(<Toolbar zoomIndex={2} onZoom={() => {}} highlightMode={false}
      onHighlightMode={() => {}} onClose={() => {}} />)

    fireEvent.click(screen.getByRole('button', { name: 'Reading theme' }))
    expect(screen.getByRole('group', { name: 'Reading appearance' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Light' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Dark' }))

    expect(useViewerStore.getState().theme).toBe('dark')
    expect(localStorage.getItem('logseq-db-web-archive-viewer:reading-theme')).toBe('dark')
    expect(screen.getByRole('button', { name: 'Dark' }).getAttribute('aria-pressed')).toBe('true')
  })
})
