const titleSelector = '.block-head-wrap .block-title-wrap:not(.block-title-wrap .block-title-wrap)'
const outlineBlockSelector = '.ls-block[blockid]'
const buttonSelector = 'button[data-web-archive-annotation-jump]'

export function watchAnnotationJumps(host: Document, onJump: (id: string) => void) {
  const view = host.defaultView!
  let sources: ReadonlyMap<string, string> = new Map()

  function syncTitle(title: Element) {
    if (!title.isConnected) return
    const content = title.closest('.block-content[blockid]')
    const block = content?.closest(outlineBlockSelector)
    const id = block?.getAttribute('blockid')
    const source = id && sources.get(id)
    const parent = block?.parentElement?.closest(outlineBlockSelector)
    const existing = title.querySelector<HTMLButtonElement>(`:scope > ${buttonSelector}`)

    // References and embeds can show the same title. Decorate the annotation's
    // own block only when it is rendered under the source asset.
    if (!id || content?.getAttribute('blockid') !== id || !source ||
        parent?.getAttribute('blockid') !== source) {
      existing?.remove()
      return
    }
    if (existing?.dataset.webArchiveAnnotationJump === id) return
    existing?.remove()

    const button = host.createElement('button')
    button.type = 'button'
    button.tabIndex = -1
    button.title = 'Jump to original passage'
    button.setAttribute('aria-label', button.title)
    button.dataset.webArchiveAnnotationJump = id
    button.addEventListener('pointerdown', event => event.stopPropagation())
    button.addEventListener('click', event => {
      event.stopPropagation()
      // Keep the same pointer-only interaction as Logseq's PDF page marker.
      if (event.detail > 0) onJump(id)
    })
    title.prepend(button)
  }

  function syncSubtree(element: Element) {
    if (element.matches(titleSelector)) syncTitle(element)
    element.querySelectorAll(titleSelector).forEach(syncTitle)
  }

  const observer = new view.MutationObserver(records => {
    if (!sources.size) return
    for (const record of records) {
      if (record.type === 'attributes' && record.target instanceof view.Element) {
        syncSubtree(record.target)
        continue
      }
      for (const node of record.addedNodes) {
        if (node instanceof view.Element) syncSubtree(node)
      }
      // Logseq may update the title's contents without replacing the title.
      if (record.target instanceof view.Element) {
        const title = record.target.closest(titleSelector)
        if (title) syncTitle(title)
      }
    }
  })
  observer.observe(host.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['blockid'] })

  return {
    update(nextSources: ReadonlyMap<string, string>) {
      sources = nextSources
      if (sources.size) syncSubtree(host.body)
      else host.querySelectorAll(buttonSelector).forEach(button => button.remove())
    },
    dispose() {
      observer.disconnect()
      host.querySelectorAll(buttonSelector).forEach(button => button.remove())
    }
  }
}
