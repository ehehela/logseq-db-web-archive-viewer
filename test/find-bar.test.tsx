import React, { createRef } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { FindBar } from '../src/components/find-bar'

afterEach(cleanup)

function renderBar(overrides: Partial<React.ComponentProps<typeof FindBar>> = {}) {
  const props: React.ComponentProps<typeof FindBar> = {
    inputRef: createRef<HTMLInputElement>(),
    query: '',
    activeIndex: -1,
    total: 0,
    caseSensitive: false,
    onQueryChange: vi.fn(),
    onCaseToggle: vi.fn(),
    onPrevious: vi.fn(),
    onNext: vi.fn(),
    onEscape: vi.fn(),
    onClose: vi.fn(),
    ...overrides
  }
  render(<FindBar {...props} />)
  return props
}

describe('FindBar', () => {
  it('reports empty, missing and current match states', () => {
    renderBar({ query: '', total: 0 })
    expect(screen.getByRole('status').textContent).toBe('')
    cleanup()

    renderBar({ query: 'missing', total: 0 })
    expect(screen.getByRole('status').textContent).toBe('No matches')
    expect(screen.getByRole('status').className).toContain('is-empty')
    cleanup()

    renderBar({ query: 'match', activeIndex: 1, total: 4 })
    expect(screen.getByRole('status').textContent).toBe('2 / 4')
  })

  it('forwards query, case, navigation and close controls', () => {
    const props = renderBar({ query: 'match', activeIndex: 0, total: 2 })
    fireEvent.change(screen.getByRole('textbox', { name: 'Find in page' }), { target: { value: 'next' } })
    fireEvent.click(screen.getByRole('button', { name: 'Match case' }))
    fireEvent.click(screen.getByRole('button', { name: 'Previous match' }))
    fireEvent.click(screen.getByRole('button', { name: 'Next match' }))
    fireEvent.click(screen.getByRole('button', { name: 'Close find' }))

    expect(props.onQueryChange).toHaveBeenCalledWith('next')
    expect(props.onCaseToggle).toHaveBeenCalledTimes(1)
    expect(props.onPrevious).toHaveBeenCalledTimes(1)
    expect(props.onNext).toHaveBeenCalledTimes(1)
    expect(props.onClose).toHaveBeenCalledTimes(1)
  })

  it('disables match navigation until there are results', () => {
    renderBar({ query: 'missing', total: 0 })
    expect((screen.getByRole('button', { name: 'Previous match' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'Next match' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('uses Enter and Shift+Enter for next and previous matches', () => {
    const props = renderBar({ query: 'match', activeIndex: 0, total: 2 })
    const input = screen.getByRole('textbox', { name: 'Find in page' })
    fireEvent.keyDown(input, { key: 'Enter' })
    fireEvent.keyDown(input, { key: 'Enter', shiftKey: true })
    expect(props.onNext).toHaveBeenCalledTimes(1)
    expect(props.onPrevious).toHaveBeenCalledTimes(1)
  })

  it('handles Escape inside the bar without bubbling to the reader', () => {
    const onEscape = vi.fn()
    const parentKeyDown = vi.fn()
    render(<div onKeyDown={parentKeyDown}><FindBar
      inputRef={createRef<HTMLInputElement>()}
      query="match" activeIndex={0} total={1} caseSensitive={false}
      onQueryChange={vi.fn()} onCaseToggle={vi.fn()} onPrevious={vi.fn()} onNext={vi.fn()}
      onEscape={onEscape} onClose={vi.fn()}
    /></div>)

    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Find in page' }), { key: 'Escape' })
    expect(onEscape).toHaveBeenCalledTimes(1)
    expect(parentKeyDown).not.toHaveBeenCalled()
  })
})
