export class FakeHighlight extends Set<Range> {}

export function installFakeHighlights(view: Window) {
  const registry = new Map<string, FakeHighlight>()
  Object.defineProperty(view, 'CSS', {
    value: { highlights: registry },
    configurable: true
  })
  Object.defineProperty(view, 'Highlight', {
    value: FakeHighlight,
    configurable: true
  })
  return registry
}
