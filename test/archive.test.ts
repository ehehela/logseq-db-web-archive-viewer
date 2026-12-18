import { describe, expect, it } from 'vitest'
import { isUuid } from '../src/archive'

describe('isUuid', () => {
  it('accepts canonical UUID strings in either letter case', () => {
    expect(isUuid('6b2523fa-3f5a-412b-a122-ccd890dabe16')).toBe(true)
    expect(isUuid('6B2523FA-3F5A-412B-A122-CCD890DABE16')).toBe(true)
  })

  it('rejects malformed and non-string identifiers', () => {
    for (const value of [null, undefined, 123, '', '6b2523fa-3f5a-412b-a122',
      '6b2523fa-3f5a-412b-a122-ccd890dabe16-extra', '{6b2523fa-3f5a-412b-a122-ccd890dabe16}',
      'zzzzzzzz-zzzz-zzzz-zzzz-zzzzzzzzzzzz']) {
      expect(isUuid(value)).toBe(false)
    }
  })
})
