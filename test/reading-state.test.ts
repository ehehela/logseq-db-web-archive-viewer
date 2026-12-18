import { describe, expect, it } from 'vitest'
import { restoreReadingPosition, type ReadingMetrics } from '../src/reading-state'

const base: ReadingMetrics = {
  viewportWidth: 400,
  scrollLeft: 150,
  scrollTop: 210,
  scrollWidth: 900,
  clientWidth: 400,
  scrollHeight: 1000,
  clientHeight: 500
}

describe('restoreReadingPosition', () => {
  it('restores the exact scroll position when the viewport width is unchanged', () => {
    const current: ReadingMetrics = {
      ...base,
      scrollLeft: 0,
      scrollTop: 0,
      clientHeight: 600
    }

    expect(restoreReadingPosition(base, current)).toEqual({ left: 150, top: 210 })
  })

  it('allows a one-pixel width rounding difference for exact restoration', () => {
    const current: ReadingMetrics = { ...base, viewportWidth: 401, scrollLeft: 0, scrollTop: 0 }

    expect(restoreReadingPosition(base, current)).toEqual({ left: 150, top: 210 })
  })

  it('maps scroll progress when the viewport width changes', () => {
    const current: ReadingMetrics = {
      viewportWidth: 800,
      scrollLeft: 0,
      scrollTop: 0,
      scrollWidth: 1200,
      clientWidth: 800,
      scrollHeight: 1500,
      clientHeight: 750
    }

    const restored = restoreReadingPosition(base, current)
    expect(restored.left).toBeCloseTo(120)
    expect(restored.top).toBeCloseTo(315)
  })

  it('clamps an exact position when the new document has less scroll range', () => {
    const saved = { ...base, scrollLeft: 999, scrollTop: 999 }
    const current: ReadingMetrics = {
      ...base,
      scrollLeft: 0,
      scrollTop: 0,
      scrollWidth: 500,
      scrollHeight: 600
    }

    expect(restoreReadingPosition(saved, current)).toEqual({ left: 100, top: 100 })
  })

  it('returns zero when either document has no vertical scroll range', () => {
    const unscrolled: ReadingMetrics = { ...base, scrollTop: 0, scrollHeight: 500, clientHeight: 500 }
    expect(restoreReadingPosition(unscrolled, { ...base, viewportWidth: 800 }).top).toBe(0)
    expect(restoreReadingPosition(base, { ...unscrolled, scrollHeight: 500, clientHeight: 500 }).top)
      .toBe(0)
  })
})
