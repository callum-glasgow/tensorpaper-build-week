import { describe, expect, test } from 'bun:test'

import type { PaperJson } from '../../src/lib/types'
import { getPreviewSelection, shouldUseSubNav } from '../../src/rendering/previewSelection'

const paperJson: PaperJson = {
  level: 'H',
  paper: '2024',
  questions: [
    {
      question_id: 'Q1',
      question_number: 1,
      subquestions: [
        {
          question_id: '1a',
          qp_bounds: [{ page: 1, top: 10, bottom: 20 }],
        },
        {
          question_id: '1b',
          qp_bounds: [
            { page: 2, top: 30, bottom: 50 },
            { page: 2, top: 55, bottom: 65 },
          ],
        },
      ],
    },
  ],
}

const paperJsonWithEmptyBounds: PaperJson = {
  level: 'H',
  paper: '2024',
  questions: [
    {
      question_id: 'Q2',
      question_number: 2,
      subquestions: [
        {
          question_id: '2a',
          qp_bounds: [],
        },
      ],
    },
  ],
}

describe('preview selection', () => {
  test('uses sub-nav by default', () => {
    expect(shouldUseSubNav({ scale: 1 })).toBe(true)
    expect(shouldUseSubNav({ scale: 1, useSubNav: false })).toBe(false)
  })

  test('returns empty selection when no active leaf is provided', () => {
    expect(
      getPreviewSelection({
        paperJson,
        state: { scale: 1 },
        activeLeafId: null,
      })
    ).toEqual({
      mainId: null,
      leafId: null,
      regions: [],
    })
  })

  test('returns first-to-active range when sub-nav is enabled on later subquestion', () => {
    expect(
      getPreviewSelection({
        paperJson,
        state: { scale: 1 },
        activeLeafId: '1b',
      })
    ).toEqual({
      mainId: 'Q1',
      leafId: '1b',
      regions: [
        { page: 1, top: 10, bottom: 20 },
        { page: 2, top: 55, bottom: 65 },
      ],
      anchor: { page: 2, top: 30 },
    })
  })

  test('returns active subquestion bounds for first subquestion', () => {
    expect(
      getPreviewSelection({
        paperJson,
        state: { scale: 1 },
        activeLeafId: '1a',
      })
    ).toEqual({
      mainId: 'Q1',
      leafId: '1a',
      regions: [{ page: 1, top: 10, bottom: 20 }],
      anchor: { page: 1, top: 10 },
    })
  })

  test('returns merged question bounds when sub-nav is disabled', () => {
    const selection = getPreviewSelection({
      paperJson,
      state: { scale: 1, useSubNav: false },
      activeLeafId: '1b',
    })

    expect(selection.mainId).toBe('Q1')
    expect(selection.leafId).toBe('1b')
    expect(selection.anchor).toEqual({ page: 2, top: 30 })
    expect(selection.regions).toEqual([
      { page: 1, top: 10, bottom: 20 },
      { page: 2, top: 30, bottom: 50 },
      { page: 2, top: 55, bottom: 65 },
    ])
  })

  test('returns empty regions if active leaf does not exist', () => {
    expect(
      getPreviewSelection({
        paperJson,
        state: { scale: 1 },
        activeLeafId: 'missing',
      })
    ).toEqual({
      mainId: null,
      leafId: 'missing',
      regions: [],
    })
  })

  test('returns empty regions and no anchor when active subquestion has no bounds', () => {
    expect(
      getPreviewSelection({
        paperJson: paperJsonWithEmptyBounds,
        state: { scale: 1 },
        activeLeafId: '2a',
      })
    ).toEqual({
      mainId: 'Q2',
      leafId: '2a',
      regions: [],
      anchor: undefined,
    })
  })
})
