const pdfContainerSelector = '.extensions__pdf-container'
const pdfCloseButtonSelector = '.extensions__pdf-toolbar .buttons > a.button:last-child'

export function isNativePdfOpen(host: Document) {
  return host.body.classList.contains('is-pdf-active') && Boolean(host.querySelector(pdfContainerSelector))
}

export function closeNativePdf(host: Document) {
  if (!isNativePdfOpen(host)) return false
  const closeButton = host.querySelector<HTMLElement>(`${pdfContainerSelector} ${pdfCloseButtonSelector}`)
  if (!closeButton) return false
  // Use Logseq's own toolbar action so its PDF state and layout close together.
  closeButton.click()
  return true
}

export function watchNativePdf(host: Document, onOpened: () => void) {
  let wasOpen = host.body.classList.contains('is-pdf-active')
  const sync = () => {
    const open = host.body.classList.contains('is-pdf-active')
    if (open && !wasOpen) onOpened()
    wasOpen = open
  }
  const observer = new MutationObserver(sync)
  observer.observe(host.body, { attributes: true, attributeFilter: ['class'] })
  return () => observer.disconnect()
}
