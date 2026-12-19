import { afterEach, describe, expect, it } from 'vitest'
import { applyDocumentTheme, documentThemeStyle } from '../src/document-theme'

function archive(styles: string) {
  const frame = document.createElement('iframe')
  document.body.append(frame)
  const doc = frame.contentDocument!
  doc.documentElement.className = 'saved-theme'
  doc.head.innerHTML = `<style>
    html, body { background-color: transparent; background-image: none; }
    body { color: black; }
    ${styles}
  </style><style>${documentThemeStyle}</style>`
  return doc
}

afterEach(() => document.body.replaceChildren())

describe('archive document theme', () => {
  it('keeps the saved dark theme across all reading modes', () => {
    const doc = archive('html.saved-theme { background-color: #1f2424; } body { color: white; }')
    for (const theme of ['light', 'warm', 'dark'] as const) {
      applyDocumentTheme(doc, theme)
      expect(doc.documentElement.dataset.archiveTheme).toBeUndefined()
      expect(doc.defaultView!.getComputedStyle(doc.documentElement).backgroundColor).toBe('rgb(31, 36, 36)')
      expect(doc.defaultView!.getComputedStyle(doc.body).color).toBe('rgb(255, 255, 255)')
    }
  })

  it('can still warm and invert a light archive and clear the effects on return to light', () => {
    const doc = archive('html { background-color: white; }')
    applyDocumentTheme(doc, 'warm')
    expect(doc.documentElement.dataset.archiveTheme).toBe('warm')
    applyDocumentTheme(doc, 'dark')
    expect(doc.documentElement.dataset.archiveTheme).toBe('dark')
    applyDocumentTheme(doc, 'light')
    expect(doc.documentElement.dataset.archiveTheme).toBeUndefined()
  })

  it('uses a paper background when inverting a transparent light archive', () => {
    const doc = archive('')
    applyDocumentTheme(doc, 'dark')
    expect(doc.documentElement.dataset.archiveTheme).toBe('dark-paper')
  })
})
