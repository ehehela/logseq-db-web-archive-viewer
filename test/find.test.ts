import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  applyFindHighlights, clearFindHighlights, createSearchIndex, findInSearchIndex,
  normalizeFindQuery, scrollToFindRange
} from '../src/find'
import { installFakeHighlights } from './helpers/highlights'

afterEach(() => {
  document.body.innerHTML = ''
})

describe('normalizeFindQuery', () => {
  it('folds case, diacritics, whitespace and invisible characters by default', () => {
    expect(normalizeFindQuery('  CAFÉ\u00a0\u200b   Déjà\tVu  ', false)).toBe('cafe deja vu')
  })

  it('preserves case while still ignoring diacritics in case-sensitive mode', () => {
    expect(normalizeFindQuery('  CAFÉ  É  ', true)).toBe('CAFE E')
  })
})

describe('DOM search index', () => {
  function loadFixture() {
    document.body.innerHTML = `
      <h1>Archive Guide</h1>
      <p>Archive selection test and <em>Archive selection test</em>.</p>
      <p><span>中文</span><strong>跨内联</strong>短语 / Café / a.b</p>
      <p>Hello<br>world</p>
      <p>Whitespace   collapses\n here</p>
      <p>Alpha</p><p>Beta</p>
      <div hidden>HIDDEN_ATTRIBUTE</div>
      <div style="display:none">DISPLAY_HIDDEN</div>
      <div style="visibility:hidden">VISIBILITY_HIDDEN</div>
      <script>SCRIPT_HIDDEN</script>
      <style>.hidden { color: red }</style>
    `
  }

  function search(query: string, caseSensitive = false) {
    const index = createSearchIndex(document, caseSensitive)
    return findInSearchIndex(index, query, caseSensitive).map(range => range.toString())
  }

  it('matches phrases case-insensitively and can switch to case-sensitive matching', () => {
    loadFixture()
    expect(search('archive selection test')).toEqual(['Archive selection test', 'Archive selection test'])
    expect(search('archive selection test', true)).toEqual([])
    expect(search('Archive selection test', true)).toEqual(['Archive selection test', 'Archive selection test'])
  })

  it('ignores diacritics and matches Chinese text across inline elements', () => {
    loadFixture()
    expect(search('cafe')).toEqual(['Café'])
    expect(search('CAFÉ')).toEqual(['Café'])
    expect(search('中文跨内联短语')).toEqual(['中文跨内联短语'])
  })

  it('treats regex characters literally, collapses whitespace and handles line breaks', () => {
    loadFixture()
    expect(search('a.b')).toEqual(['a.b'])
    expect(search('a?b')).toEqual([])
    // The virtual space across <br> participates in matching, while Range.toString omits the element itself.
    expect(search('Hello world')).toEqual(['Helloworld'])
    expect(search('whitespace collapses here')).toEqual(['Whitespace   collapses\n here'])
  })

  it('does not match across block boundaries', () => {
    loadFixture()
    expect(search('Alpha Beta')).toEqual([])
  })

  it('excludes hidden elements, scripts and styles', () => {
    loadFixture()
    for (const query of ['HIDDEN_ATTRIBUTE', 'DISPLAY_HIDDEN', 'VISIBILITY_HIDDEN', 'SCRIPT_HIDDEN', '.hidden']) {
      expect(search(query)).toEqual([])
    }
  })

  it('applies separate all-match and current-match highlights and clears them', () => {
    loadFixture()
    const ranges = findInSearchIndex(createSearchIndex(document, false), 'archive selection test', false)
    const registry = installFakeHighlights(window)

    applyFindHighlights(window, ranges, 1)
    expect(registry.get('archive-find-match')?.size).toBe(1)
    expect([...registry.get('archive-find-current') ?? []].map(range => range.toString()))
      .toEqual(['Archive selection test'])
    expect([...registry.get('archive-find-match') ?? []].map(range => range.toString()))
      .toEqual(['Archive selection test'])

    clearFindHighlights(window)
    expect(registry.size).toBe(0)
  })

  it('scrolls the active range toward the viewport center', () => {
    loadFixture()
    const [range] = findInSearchIndex(createSearchIndex(document, false), 'Beta', false)
    vi.spyOn(range, 'getBoundingClientRect').mockReturnValue({
      left: 100, right: 180, top: 200, bottom: 220, width: 80, height: 20,
      x: 100, y: 200, toJSON: () => ({})
    } as DOMRect)
    const scrollBy = vi.spyOn(window, 'scrollBy').mockImplementation(() => {})

    scrollToFindRange(range)
    expect(scrollBy).toHaveBeenCalledWith({
      left: 0,
      top: 210 - window.innerHeight / 2,
      behavior: 'instant'
    })
  })
})
