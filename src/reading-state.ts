export interface ReadingMetrics {
  viewportWidth: number
  scrollLeft: number
  scrollTop: number
  scrollWidth: number
  scrollHeight: number
  clientWidth: number
  clientHeight: number
}

export interface ReadingSnapshot extends ReadingMetrics {
  zoomIndex: number
}

const viewportWidthTolerance = 1

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function scrollRange(size: number, clientSize: number) {
  return Math.max(0, size - clientSize)
}

function scrollProgress(position: number, range: number) {
  return range > 0 ? clamp(position / range, 0, 1) : 0
}

export function restoreReadingPosition(saved: ReadingMetrics, current: ReadingMetrics) {
  const savedVerticalRange = scrollRange(saved.scrollHeight, saved.clientHeight)
  const currentVerticalRange = scrollRange(current.scrollHeight, current.clientHeight)
  const savedHorizontalRange = scrollRange(saved.scrollWidth, saved.clientWidth)
  const currentHorizontalRange = scrollRange(current.scrollWidth, current.clientWidth)

  if (Math.abs(saved.viewportWidth - current.viewportWidth) <= viewportWidthTolerance) {
    return {
      left: clamp(saved.scrollLeft, 0, currentHorizontalRange),
      top: clamp(saved.scrollTop, 0, currentVerticalRange)
    }
  }

  // Width changes can reflow archived pages, so use scroll progress as a
  // best-effort fallback rather than promising the same passage stays in view.
  return {
    left: scrollProgress(saved.scrollLeft, savedHorizontalRange) * currentHorizontalRange,
    top: scrollProgress(saved.scrollTop, savedVerticalRange) * currentVerticalRange
  }
}
