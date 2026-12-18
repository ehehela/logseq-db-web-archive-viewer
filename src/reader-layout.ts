const defaultWidth = 'min(100vw, max(360px, 42vw))'
let committedWidth = defaultWidth

function setPanelWidth(width: string) {
  logseq.setMainUIInlineStyle({ width })
}

function reserveReaderSpace(width: string) {
  const docked = 'body:not(.is-pdf-active):has([data-web-archive-reader="open"])'
  logseq.provideStyle({
    key: 'web-archive-reader',
    style: `
      [data-web-archive-reader] { -webkit-app-region: no-drag; }
      [data-web-archive-reader="external"] { display: none !important; }
      ${docked} #left-menu, ${docked} #left-sidebar {
        display: none;
      }
      ${docked} #head > .l {
        padding-left: 0;
      }
      ${docked} #main-container.is-left-sidebar-open {
        padding-left: unset;
      }
      @media (min-width: 680px) {
        ${docked} #app-container {
          padding-left: calc(${width} + 15px);
        }
      }
    `
  })
}

export function setupReaderLayout() {
  logseq.setMainUIInlineStyle({
    position: 'fixed', top: 0, bottom: 0, left: 0, right: 'auto',
    width: committedWidth, height: '100vh', zIndex: 100
  })
  reserveReaderSpace(committedWidth)
}

export function setReaderDockOpen(open: boolean | 'external') {
  const state = open === 'external' ? 'external' : open ? 'open' : 'closed'
  logseq.setMainUIAttrs({ 'data-web-archive-reader': state })
}

export function resizeReader(pixels: number, commit = false) {
  const width = `clamp(320px, ${Math.round(pixels)}px, 78vw)`
  setPanelWidth(width)
  if (commit && width !== committedWidth) {
    committedWidth = width
    reserveReaderSpace(width)
  }
}
