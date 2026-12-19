import { afterEach, describe, expect, it, vi } from 'vitest'
import { watchAnnotationJumps } from '../src/host-annotation-jumps'

function makeAsset() {
  const asset = document.createElement('div')
  asset.className = 'ls-block'
  asset.setAttribute('blockid', 'asset')
  document.body.append(asset)
  return asset
}

function appendBlock(parent: Element, id: string) {
  const block = document.createElement('div')
  block.className = 'ls-block'
  block.setAttribute('blockid', id)
  const content = document.createElement('div')
  content.className = 'block-content'
  content.setAttribute('blockid', id)
  content.innerHTML = '<div class="block-head-wrap"><span class="block-title-wrap">Saved passage</span></div>'
  block.append(content)
  parent.append(block)
  return block.querySelector('.block-title-wrap')!
}

function buttonIn(title: Element) {
  return title.querySelector<HTMLButtonElement>('button')
}

afterEach(() => document.body.replaceChildren())

describe('annotation jump buttons', () => {
  it('prepends one usable button to the original annotation under its source asset', () => {
    const asset = makeAsset()
    const title = appendBlock(asset, 'annotation')
    const note = appendBlock(asset, 'note')
    const embed = appendBlock(document.body, 'annotation')
    const reference = document.createElement('span')
    reference.className = 'block-title-wrap'
    note.append(reference)
    const bubble = vi.fn()
    asset.addEventListener('click', bubble)
    asset.addEventListener('pointerdown', bubble)
    const jump = vi.fn()
    const watcher = watchAnnotationJumps(document, jump)

    try {
      const sources = new Map([['annotation', 'asset']])
      watcher.update(sources)
      watcher.update(sources)
      const button = buttonIn(title)!
      expect(title.firstChild).toBe(button)
      expect(title.textContent).toBe('Saved passage')
      expect(title.querySelectorAll('button')).toHaveLength(1)
      expect(button.getAttribute('aria-label')).toBe('Jump to original passage')
      expect(button.tabIndex).toBe(-1)
      expect(buttonIn(note)).toBeNull()
      expect(buttonIn(embed)).toBeNull()
      button.click()
      expect(jump).not.toHaveBeenCalled()
      button.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }))
      button.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
      expect(jump).toHaveBeenCalledExactlyOnceWith('annotation')
      expect(bubble).not.toHaveBeenCalled()
    } finally {
      watcher.dispose()
    }
    expect(buttonIn(title)).toBeNull()
  })

  it('restores the button when Logseq redraws a title and clears it when sources change', async () => {
    const asset = makeAsset()
    const watcher = watchAnnotationJumps(document, vi.fn())

    try {
      watcher.update(new Map([['annotation', 'asset']]))
      const title = appendBlock(asset, 'annotation')
      await vi.waitFor(() => expect(buttonIn(title)).not.toBeNull())

      title.textContent = 'Redrawn passage'
      await vi.waitFor(() => expect(buttonIn(title)).not.toBeNull())
      expect(title.textContent).toBe('Redrawn passage')
      watcher.update(new Map([['annotation', 'other-asset']]))
      expect(buttonIn(title)).toBeNull()
    } finally {
      watcher.dispose()
    }
  })
})
