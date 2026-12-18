import { afterEach, describe, expect, it } from 'vitest'
import { closeNativePdf, isNativePdfOpen, watchNativePdf } from '../src/native-pdf'

function buildPdfHost(withCloseButton = true) {
  const container = document.createElement('div')
  container.className = 'extensions__pdf-container'
  if (withCloseButton) {
    const toolbar = document.createElement('div')
    toolbar.className = 'extensions__pdf-toolbar'
    const buttons = document.createElement('div')
    buttons.className = 'buttons'
    const previous = document.createElement('a')
    previous.className = 'button'
    const close = document.createElement('a')
    close.className = 'button'
    buttons.append(previous, close)
    toolbar.append(buttons)
    container.append(toolbar)
  }
  document.body.append(container)
  return container
}

afterEach(() => {
  document.body.className = ''
  document.body.innerHTML = ''
})

describe('native PDF helpers', () => {
  it('requires both the active body class and the PDF container', () => {
    expect(isNativePdfOpen(document)).toBe(false)
    buildPdfHost()
    expect(isNativePdfOpen(document)).toBe(false)

    document.body.classList.add('is-pdf-active')
    expect(isNativePdfOpen(document)).toBe(true)

    document.body.innerHTML = ''
    expect(isNativePdfOpen(document)).toBe(false)
  })

  it('clicks the real last toolbar button only when a native PDF is open', () => {
    buildPdfHost()
    expect(closeNativePdf(document)).toBe(false)

    document.body.classList.add('is-pdf-active')
    const buttons = document.querySelectorAll('.extensions__pdf-toolbar .buttons > a.button')
    let firstClicks = 0
    let closeClicks = 0
    buttons[0].addEventListener('click', () => { firstClicks++ })
    buttons[1].addEventListener('click', () => { closeClicks++ })

    expect(closeNativePdf(document)).toBe(true)
    expect(firstClicks).toBe(0)
    expect(closeClicks).toBe(1)
  })

  it('returns false when the PDF container has no close button', () => {
    buildPdfHost(false)
    document.body.classList.add('is-pdf-active')

    expect(closeNativePdf(document)).toBe(false)
  })

  it('reports class-driven open transitions and stops after disposal', async () => {
    let opened = 0
    const stop = watchNativePdf(document, () => { opened++ })

    document.body.classList.add('is-pdf-active')
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(opened).toBe(1)

    document.body.classList.remove('is-pdf-active')
    await new Promise(resolve => setTimeout(resolve, 0))
    document.body.classList.add('is-pdf-active')
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(opened).toBe(2)

    stop()
    document.body.classList.remove('is-pdf-active')
    await new Promise(resolve => setTimeout(resolve, 0))
    document.body.classList.add('is-pdf-active')
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(opened).toBe(2)
  })
})
