import type { ReadingTheme } from './store/viewer'

type Rgb = [number, number, number]
const white: Rgb = [255, 255, 255]
const warmPaper: Rgb = [246, 239, 223]
const minimumContrast = 4.5

export const documentThemeStyle = `
  html[data-archive-theme="warm"], html[data-archive-theme="warm"] body {
    background-color: rgb(${warmPaper.join(', ')}) !important;
  }
  html[data-archive-theme="dark-paper"] { background-color: #dedbda; }
  html:is([data-archive-theme="dark"], [data-archive-theme="dark-paper"]) {
    filter: invert(1) hue-rotate(180deg);
  }
  html:is([data-archive-theme="dark"], [data-archive-theme="dark-paper"]) :is(img, video, svg, canvas) {
    filter: invert(1) hue-rotate(180deg);
  }
`

function readColor(value: string) {
  const match = /^rgba?\((\d+(?:\.\d+)?), (\d+(?:\.\d+)?), (\d+(?:\.\d+)?)(?:, ([\d.]+))?\)$/.exec(value)
  if (!match) return null
  const [, red, green, blue, alpha = '1'] = match
  return { rgb: [Number(red), Number(green), Number(blue)] as Rgb, alpha: Number(alpha) }
}

function composite(color: NonNullable<ReturnType<typeof readColor>>, background: Rgb): Rgb {
  return color.rgb.map((channel, index) => channel * color.alpha + background[index] * (1 - color.alpha)) as Rgb
}

function luminance([red, green, blue]: Rgb) {
  const linear = (channel: number) => {
    const value = channel / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue)
}

export function applyDocumentTheme(document: Document, theme: ReadingTheme) {
  const { documentElement: root, body, defaultView: view } = document
  // Inspect the archived styles without the reader's previous overrides.
  delete root.dataset.archiveTheme
  if (theme === 'light' || !body || !view) return

  const rootStyle = view.getComputedStyle(root)
  const bodyStyle = view.getComputedStyle(body)
  if (rootStyle.backgroundImage !== 'none' || bodyStyle.backgroundImage !== 'none') return

  const rootColor = readColor(rootStyle.backgroundColor)
  const bodyColor = readColor(bodyStyle.backgroundColor)
  const textColor = readColor(bodyStyle.color)
  if (!rootColor || !bodyColor || !textColor) return

  const rootSurface = composite(rootColor, white)
  const bodySurface = composite(bodyColor, rootSurface)
  const bodyLuminance = luminance(bodySurface)
  const textLuminance = luminance(composite(textColor, bodySurface))
  // Only transform light document surfaces with dark, readable body text.
  if (luminance(rootSurface) < 0.5 || bodyLuminance < 0.5 ||
      (bodyLuminance + 0.05) / (textLuminance + 0.05) < minimumContrast) return

  if (theme === 'dark') {
    root.dataset.archiveTheme = rootColor.alpha === 0 ? 'dark-paper' : 'dark'
  } else if ((luminance(warmPaper) + 0.05) /
      (luminance(composite(textColor, warmPaper)) + 0.05) >= minimumContrast) {
    root.dataset.archiveTheme = 'warm'
  }
}
