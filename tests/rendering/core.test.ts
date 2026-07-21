import { describe, expect, test } from 'bun:test'

import { percentToCssY, percentToPixel } from '../../src/rendering/core'

describe('rendering core', () => {
  test('converts percentages to clamped pixels', () => {
    expect(percentToPixel(-10, 1000)).toBe(0)
    expect(percentToPixel(25, 1000)).toBe(250)
    expect(percentToPixel(150, 1000)).toBe(1000)
  })

  test('converts percentages to css y values', () => {
    expect(percentToCssY(12.5, 800)).toBe('100px')
  })
})
