import { describe, expect, it } from 'vitest'
import { applyScrollbarTheme, resolveScrollbarTheme, scrollbarThemeProperties } from '../src/scrollbar-theme'

describe('scrollbar theme', () => {
  it('uses Logseq-compatible fallback colors and width when the host provides nothing', () => {
    expect(resolveScrollbarTheme({})).toEqual({
      thumb: '#11505f',
      track: '#023643',
      active: 'hsla(0, 0%, 100%, .2)',
      width: '6px'
    })
  })

  it('prefers design tokens, then legacy properties, then Radix values', () => {
    expect(resolveScrollbarTheme({
      '--lx-gray-05': ' token-thumb ',
      '--ls-scrollbar-foreground-color': 'legacy-thumb',
      '--rx-gray-05': 'radix-thumb',
      '--ls-scrollbar-background-color': 'legacy-track',
      '--rx-gray-02': 'radix-track',
      '--rx-gray-06': 'radix-active',
      '--ls-scrollbar-width': ' 11px '
    })).toEqual({
      thumb: 'token-thumb',
      track: 'legacy-track',
      active: 'radix-active',
      width: '11px'
    })
  })

  it('ignores blank values and exposes every theme property required by the host', () => {
    expect(resolveScrollbarTheme({
      '--lx-gray-05': '   ',
      '--ls-scrollbar-foreground-color': '',
      '--rx-gray-05': 'radix-thumb'
    }).thumb).toBe('radix-thumb')
    expect(scrollbarThemeProperties).toEqual([
      '--lx-gray-02', '--lx-gray-05', '--lx-gray-06',
      '--ls-scrollbar-foreground-color', '--ls-scrollbar-background-color',
      '--ls-scrollbar-thumb-hover-color', '--ls-scrollbar-width',
      '--rx-gray-02', '--rx-gray-05', '--rx-gray-06'
    ])
  })

  it('writes the resolved palette onto the document root', () => {
    const host = document.implementation.createHTMLDocument('archive')
    applyScrollbarTheme(host, {
      '--lx-gray-05': '#abcdef',
      '--ls-scrollbar-background-color': '#123456',
      '--ls-scrollbar-thumb-hover-color': '#fedcba',
      '--ls-scrollbar-width': '9px'
    })

    const style = host.documentElement.style
    expect(style.getPropertyValue('--archive-scrollbar-thumb')).toBe('#abcdef')
    expect(style.getPropertyValue('--archive-scrollbar-track')).toBe('#123456')
    expect(style.getPropertyValue('--archive-scrollbar-active')).toBe('#fedcba')
    expect(style.getPropertyValue('--archive-scrollbar-width')).toBe('9px')
  })
})
