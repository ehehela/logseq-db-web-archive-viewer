import React from 'react'

export function FindBar(props: {
  inputRef: React.RefObject<HTMLInputElement | null>
  query: string
  activeIndex: number
  total: number
  caseSensitive: boolean
  onQueryChange: (value: string) => void
  onCaseToggle: () => void
  onPrevious: () => void
  onNext: () => void
  onEscape: () => void
  onClose: () => void
}) {
  const hasQuery = props.query.trim().length > 0
  const status = !hasQuery ? '' : props.total === 0 ? 'No matches' : `${props.activeIndex + 1} / ${props.total}`
  const keepInputFocus = (event: React.MouseEvent<HTMLButtonElement>) => event.preventDefault()

  return <div className="archive-find-picker" role="search" aria-label="Find in page"
    onKeyDownCapture={event => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      props.onEscape()
    }}>
    <input
      ref={props.inputRef}
      className="archive-find-input"
      type="text"
      value={props.query}
      placeholder="Search"
      aria-label="Find in page"
      autoComplete="off"
      spellCheck={false}
      onChange={event => props.onQueryChange(event.currentTarget.value)}
      onKeyDown={event => {
        if (event.key !== 'Enter' || event.nativeEvent.isComposing || event.keyCode === 229) return
        event.preventDefault()
        event.stopPropagation()
        if (event.shiftKey) props.onPrevious()
        else props.onNext()
      }}
    />
    <span className={`archive-find-count${hasQuery && props.total === 0 ? ' is-empty' : ''}`}
      role="status" aria-live="polite">{status}</span>
    <button type="button" className="archive-toolbar-button archive-find-case"
      aria-label="Match case" title="Match case" aria-pressed={props.caseSensitive}
      onClick={props.onCaseToggle} onMouseDown={keepInputFocus}>Aa</button>
    <button type="button" className="archive-toolbar-button"
      aria-label="Previous match" title="Previous match" disabled={props.total === 0}
      onClick={props.onPrevious} onMouseDown={keepInputFocus}>
      <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="m6 14 6-6 6 6" /></svg>
    </button>
    <button type="button" className="archive-toolbar-button"
      aria-label="Next match" title="Next match" disabled={props.total === 0}
      onClick={props.onNext} onMouseDown={keepInputFocus}>
      <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="m6 10 6 6 6-6" /></svg>
    </button>
    <button type="button" className="archive-toolbar-button"
      aria-label="Close find" title="Close find" onClick={props.onClose}>
      <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="m6 6 12 12M18 6 6 18" /></svg>
    </button>
  </div>
}
