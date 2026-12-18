import React from 'react'

export enum HighlightColor {
  None = '',
  Yellow = 'yellow',
  Red = 'red',
  Pink = 'pink',
  Orange = 'orange',
  Lime = 'lime',
  Cyan = 'cyan',
  Indigo = 'indigo'
}

export const ColorMap: Record<HighlightColor, string> = {
  [HighlightColor.None]: '',
  [HighlightColor.Yellow]: '#facc15',
  [HighlightColor.Red]: '#f87171',
  [HighlightColor.Pink]: '#f472b6',
  [HighlightColor.Orange]: '#fb923c',
  [HighlightColor.Lime]: '#a3e635',
  [HighlightColor.Cyan]: '#22d3ee',
  [HighlightColor.Indigo]: '#818cf8'
}

export type EditorContent = { color?: HighlightColor; underline?: boolean }

export function Editor({ color, underline, saved, busy, onChange }: EditorContent & {
  saved: boolean
  busy: boolean
  onChange: (content: EditorContent) => void
}) {
  return <div className="archive-highlight-editor" role="group" aria-label="Highlight appearance">
    {Object.entries(ColorMap).filter(([key]) => key).map(([key, value]) => (
      <button
        key={key} type="button" className="archive-highlight-color" disabled={busy}
        title={key} aria-label={key} aria-pressed={color === key}
        style={{ background: value }}
        onClick={() => onChange({ color: key as HighlightColor })}
      />
    ))}
    <button
      type="button" className="archive-underline" disabled={busy}
      aria-pressed={Boolean(underline)} aria-label="Underline" title="Underline"
      onClick={() => onChange({ underline: !underline })}
    >U</button>
    {saved && <button type="button" disabled={busy} aria-label="Remove highlight" title="Remove highlight" onClick={() => onChange({ color: HighlightColor.None })}>×</button>}
  </div>
}
