import { describe, expect, test } from 'bun:test'

import { buildSlices } from '../../src/pdf/buildSlices'

describe('buildSlices', () => {
  test('returns empty slices for invalid page ranges', () => {
    expect(buildSlices({ page: 3, topPct: 10 }, { page: 1, bottomPct: 20 }, 'slice')).toEqual([])

    expect(
      buildSlices({ page: Number.NaN, topPct: 10 }, { page: 2, bottomPct: 20 }, 'slice')
    ).toEqual([])
  })

  test('builds a single-page slice with clamped percentages', () => {
    expect(buildSlices({ page: 2, topPct: -10 }, { page: 2, bottomPct: 130 }, 'q1')).toEqual([
      {
        id: 'q1-p2',
        pageNumber: 2,
        topPct: 0,
        bottomPct: 100,
      },
    ])
  })

  test('normalizes non-finite percentage inputs', () => {
    expect(buildSlices({ page: 2, topPct: Number.NaN }, { page: 2, bottomPct: 50 }, 'q1')).toEqual([
      {
        id: 'q1-p2',
        pageNumber: 2,
        topPct: 0,
        bottomPct: 50,
      },
    ])
  })

  test('builds multi-page slices with full middle pages', () => {
    expect(buildSlices({ page: 2, topPct: 15 }, { page: 4, bottomPct: 35 }, 'q2')).toEqual([
      {
        id: 'q2-p2',
        pageNumber: 2,
        topPct: 15,
        bottomPct: 100,
      },
      {
        id: 'q2-p3',
        pageNumber: 3,
        topPct: 0,
        bottomPct: 100,
      },
      {
        id: 'q2-p4',
        pageNumber: 4,
        topPct: 0,
        bottomPct: 35,
      },
    ])
  })
})
