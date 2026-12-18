export type HostThemeColors = Record<string, string | undefined>

// Match the variables used by Logseq's official PDF viewer scrollbar. Each list
// follows the theme's own fallback order: design token, legacy theme property,
// then the Radix color used by Logseq when a theme does not define a value.
export const scrollbarThemeProperties = [
  '--lx-gray-02', '--lx-gray-05', '--lx-gray-06',
  '--ls-scrollbar-foreground-color', '--ls-scrollbar-background-color',
  '--ls-scrollbar-thumb-hover-color', '--ls-scrollbar-width',
  '--rx-gray-02', '--rx-gray-05', '--rx-gray-06'
]

function firstValue(colors: HostThemeColors, properties: string[], fallback: string) {
  for (const property of properties) {
    const value = colors[property]?.trim()
    if (value) return value
  }
  return fallback
}

export function resolveScrollbarTheme(colors: HostThemeColors) {
  return {
    thumb: firstValue(colors, ['--lx-gray-05', '--ls-scrollbar-foreground-color', '--rx-gray-05'], '#11505f'),
    track: firstValue(colors, ['--lx-gray-02', '--ls-scrollbar-background-color', '--rx-gray-02'], '#023643'),
    active: firstValue(colors, ['--lx-gray-06', '--ls-scrollbar-thumb-hover-color', '--rx-gray-06'], 'hsla(0, 0%, 100%, .2)'),
    width: firstValue(colors, ['--ls-scrollbar-width'], '6px')
  }
}

export function applyScrollbarTheme(document: Document, colors: HostThemeColors) {
  const palette = resolveScrollbarTheme(colors)
  const style = document.documentElement.style
  style.setProperty('--archive-scrollbar-thumb', palette.thumb)
  style.setProperty('--archive-scrollbar-track', palette.track)
  style.setProperty('--archive-scrollbar-active', palette.active)
  style.setProperty('--archive-scrollbar-width', palette.width)
}
