import { describe, expect, test } from 'bun:test'

import type { PaperRegion } from '../../src/lib/types'
import { buildPreviewSlices, endpointsForRegions } from '../../src/rendering/previewSlices'

describe('preview slices', () => {
  test('finds first and last endpoints after normalization', () => {
    const regions: PaperRegion[] = [
      { page: 2.9, top: 80, bottom: 40 },
      { page: 1, top: -10, bottom: 20 },
      { page: 0, top: 10, bottom: 20 },
    ]

    expect(endpointsForRegions(regions)).toEqual({
      first: { page: 1, top: 0 },
      last: { page: 2, bottom: 80 },
    })
  })

  test('builds one invalid slice for same-page zero-height ranges', () => {
    expect(buildPreviewSlices([{ page: 3, top: 60, bottom: 60 }])).toEqual([
      { page: 3, top: 60, bottom: 60, isInvalid: true },
    ])
  })

  test('builds multi-page slices including full middle pages', () => {
    expect(
      buildPreviewSlices([
        { page: 2, top: 20, bottom: 40 },
        { page: 4, top: 10, bottom: 50 },
      ])
    ).toEqual([
      { page: 2, top: 20, bottom: 100, isInvalid: false },
      { page: 3, top: 0, bottom: 100, isInvalid: false },
      { page: 4, top: 0, bottom: 50, isInvalid: false },
    ])
  })

  test('returns no slices when no valid regions exist', () => {
    expect(
      buildPreviewSlices([
        { page: 0, top: 10, bottom: 20 },
        { page: Number.NaN, top: 10, bottom: 20 },
      ])
    ).toEqual([])
  })

  test('ignores regions with non-finite bounds', () => {
    expect(
      buildPreviewSlices([
        { page: 1, top: Number.NaN, bottom: 20 },
        { page: 2, top: 10, bottom: Number.NaN },
        { page: 3, top: 5, bottom: 15 },
      ])
    ).toEqual([{ page: 3, top: 5, bottom: 15, isInvalid: false }])
  })
})
