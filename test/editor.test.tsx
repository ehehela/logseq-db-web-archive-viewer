import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { ColorMap, Editor, HighlightColor, type EditorContent } from '../src/editor'

afterEach(cleanup)

describe('Editor', () => {
  it('renders every highlight color except None and emits the selected color', () => {
    const changes: EditorContent[] = []
    render(<Editor color={HighlightColor.Red} underline={false} saved={false} busy={false}
      onChange={change => { changes.push(change) }} />)

    const colorButtons = screen.getAllByRole('button').filter(button => button.classList.contains('archive-highlight-color'))
    expect(colorButtons).toHaveLength(Object.keys(ColorMap).length - 1)
    expect(screen.queryByRole('button', { name: 'None' })).toBeNull()
    expect(screen.getByRole('button', { name: 'red' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: 'yellow' }).getAttribute('aria-pressed')).toBe('false')

    fireEvent.click(screen.getByRole('button', { name: 'yellow' }))
    expect(changes).toEqual([{ color: HighlightColor.Yellow }])
  })

  it('toggles underline and exposes remove only for saved highlights', () => {
    const changes: EditorContent[] = []
    const { rerender } = render(<Editor color={HighlightColor.Cyan} underline={false} saved={false} busy={false}
      onChange={change => { changes.push(change) }} />)

    const underline = screen.getByRole('button', { name: 'Underline' })
    expect(underline.getAttribute('aria-pressed')).toBe('false')
    expect(screen.queryByRole('button', { name: 'Remove highlight' })).toBeNull()
    fireEvent.click(underline)
    expect(changes).toEqual([{ underline: true }])

    rerender(<Editor color={HighlightColor.Cyan} underline saved busy={false}
      onChange={change => { changes.push(change) }} />)
    expect(screen.getByRole('button', { name: 'Underline' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Remove highlight' }))
    expect(changes).toEqual([{ underline: true }, { color: HighlightColor.None }])
  })

  it('disables every action while a change is being saved', () => {
    render(<Editor color={HighlightColor.Orange} underline saved busy
      onChange={() => {}} />)

    const buttons = screen.getAllByRole('button') as HTMLButtonElement[]
    expect(buttons.length).toBeGreaterThan(0)
    expect(buttons.every(button => button.disabled)).toBe(true)
  })
})
