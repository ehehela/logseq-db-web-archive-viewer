import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { installFakeHighlights } from './helpers/highlights'

vi.mock('@notelix/web-marker', () => ({
  Marker: class {
    addEventListeners() {}
    removeEventListeners() {}
    serializeRange() { return {} }
    paint() {}
    unpaint() {}
  }
}))

import { Viewer } from '../src/viewer'
import { setReadingTheme } from '../src/store/viewer'

afterEach(() => {
  cleanup()
  setReadingTheme('light')
})

function createSession() {
  return {
    type: 'ready',
    archive: { uuid: '', id: 0, title: 'Find fixture', format: 'html' },
    parser: { getUrl: () => 'about:blank', destroy: vi.fn() }
  } as Parameters<typeof Viewer>[0]['session']
}

function renderViewer() {
  const onClose = vi.fn()
  const onToggleWindow = vi.fn()
  const result = render(<Viewer session={createSession()} onClose={onClose} onToggleWindow={onToggleWindow} />)
  const iframe = result.container.querySelector('iframe') as HTMLIFrameElement
  const document = iframe.contentDocument!
  const view = iframe.contentWindow as Window & typeof globalThis
  document.body.innerHTML = `
    <p>Archive selection test and first context.</p>
    <p>Second paragraph with Archive selection test.</p>
  `
  const registry = installFakeHighlights(view)
  Object.defineProperty(view.HTMLElement.prototype, 'scrollIntoView', {
    value: vi.fn(), configurable: true, writable: true
  })
  fireEvent.load(iframe)
  return { ...result, iframe, document, view, registry, onClose, onToggleWindow }
}

describe('Viewer in-page find', () => {
  it('switches reading modes on an existing dark archive with a background image', () => {
    const { iframe, document } = renderViewer()
    document.body.style.cssText = 'color: white; background: black linear-gradient(black, gray)'
    const archiveStyles = document.body.style.cssText
    const viewer = iframe.closest('.archive-view')
    fireEvent.click(screen.getByRole('button', { name: 'Reading theme' }))

    for (const theme of ['Warm', 'Dark', 'Light']) {
      fireEvent.click(screen.getByRole('button', { name: theme }))
      expect(viewer?.getAttribute('data-reading-theme')).toBe(theme.toLowerCase())
      expect(iframe.contentDocument).toBe(document)
      expect(document.body.style.cssText).toBe(archiveStyles)
    }
  })

  it('searches the archive iframe, highlights matches, navigates and clears across Escape presses', () => {
    const { registry, onClose } = renderViewer()
    fireEvent.click(screen.getByRole('button', { name: 'Find in page' }))
    const input = screen.getByRole('textbox', { name: 'Find in page' }) as HTMLInputElement

    fireEvent.change(input, { target: { value: 'Archive selection test' } })
    expect(screen.getByRole('status').textContent).toBe('1 / 2')
    expect([...registry.get('archive-find-current') ?? []].map(range => range.toString()))
      .toEqual(['Archive selection test'])
    expect([...registry.get('archive-find-match') ?? []].map(range => range.toString()))
      .toEqual(['Archive selection test'])

    fireEvent.click(screen.getByRole('button', { name: 'Next match' }))
    expect(screen.getByRole('status').textContent).toBe('2 / 2')
    fireEvent.click(screen.getByRole('button', { name: 'Next match' }))
    expect(screen.getByRole('status').textContent).toBe('1 / 2')
    fireEvent.click(screen.getByRole('button', { name: 'Previous match' }))
    expect(screen.getByRole('status').textContent).toBe('2 / 2')

    fireEvent.keyDown(input, { key: 'Escape' })
    expect(screen.getByRole('textbox', { name: 'Find in page' })).toBe(input)
    expect(input.value).toBe('')
    expect(screen.getByRole('status').textContent).toBe('')
    expect(registry.size).toBe(0)
    fireEvent.keyDown(input, { key: 'Escape' })
    expect(screen.queryByRole('textbox', { name: 'Find in page' })).toBeNull()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('supports case-sensitive search and keyboard shortcuts from the reader', () => {
    const { document } = renderViewer()
    const toolbar = screen.getByRole('button', { name: 'Find in page' })

    expect(fireEvent.keyDown(toolbar, { key: 'f', ctrlKey: true })).toBe(false)
    const input = screen.getByRole('textbox', { name: 'Find in page' })
    fireEvent.change(input, { target: { value: 'archive selection test' } })
    expect(screen.getByRole('status').textContent).toBe('1 / 2')

    fireEvent.click(screen.getByRole('button', { name: 'Match case' }))
    expect(screen.getByRole('status').textContent).toBe('No matches')
    fireEvent.click(screen.getByRole('button', { name: 'Match case' }))
    expect(screen.getByRole('status').textContent).toBe('1 / 2')

    fireEvent.click(screen.getByRole('button', { name: 'Close find' }))
    expect(screen.queryByRole('textbox', { name: 'Find in page' })).toBeNull()

    expect(fireEvent.keyDown(document.body, { key: 'f', altKey: true })).toBe(false)
    expect(screen.getByRole('textbox', { name: 'Find in page' })).toBeTruthy()
  })
})
