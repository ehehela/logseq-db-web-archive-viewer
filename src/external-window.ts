type NativeAppWindow = Window & {
  apis?: { doAction?: (action: unknown[]) => Promise<unknown> }
}

function copyStyles(document: Document, target: Document) {
  for (const node of Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))) {
    if (node.tagName === 'LINK') {
      const link = target.createElement('link')
      link.rel = 'stylesheet'
      link.href = (node as HTMLLinkElement).href
      target.head.append(link)
    } else {
      const style = target.createElement('style')
      style.textContent = node.textContent
      target.head.append(style)
    }
  }
}

export function openExternalWindow(title: string, background: string): NativeAppWindow | null {
  // Logseq explicitly allows about:blank windows and installs its native window
  // listeners through this callback, as its official PDF window does.
  const popup = window.open('about:blank', '_blank', 'width=700,height=800') as NativeAppWindow | null
  if (!popup?.document?.head || !popup.document.body) return null

  const target = popup.document
  target.title = title
  const charset = target.createElement('meta')
  charset.setAttribute('charset', 'utf-8')
  target.head.append(charset)
  copyStyles(document, target)
  target.documentElement.style.backgroundColor = background
  target.documentElement.style.colorScheme = 'light dark'
  target.body.style.margin = '0'
  target.body.style.overflow = 'hidden'
  target.body.style.backgroundColor = background

  void popup.apis?.doAction?.(['window/open-blank-callback', 'html'])?.catch(console.error)
  return popup
}
