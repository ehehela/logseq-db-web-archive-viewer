declare module '@notelix/web-marker' {
  type Position = import('./annotations').SerializedRange
  type Context = { serializedRange: Position }

  export class Marker {
    constructor(options: {
      rootElement: HTMLElement
      eventHandler: { onHighlightClick(context: Context, element: HTMLElement): void }
      highlightPainter: { paintHighlight(context: Context, element: HTMLElement): void }
    })
    serializeRange(range: Range): Position
    addEventListeners(): void
    removeEventListeners(): void
    paint(range: Position): void
    unpaint(range: Position): void
  }
}
