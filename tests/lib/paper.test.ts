import { afterEach, describe, expect, test } from 'bun:test'

import type { ModeConfig, PaperJson, RunnerSelection } from '../../src/lib/types'
import {
  buildLeafQuestions,
  clearPaperJsonCache,
  loadPaperJson,
  loadPaperJsonCached,
  resolveMarkSchemePdfPath,
  resolvePaperJsonPath,
  resolveQuestionPaperPdfPath,
} from '../../src/lib/paper'

const selection: RunnerSelection = {
  subjectId: 'CS',
  levelId: 'H',
  modeId: 'study',
  paperId: '2024',
}

const paperJsonFixture: PaperJson = {
  level: 'H',
  paper: '2024',
  questions: [
    {
      question_id: 'Q1',
      question_number: 1,
      question_context: 'Binary search trees',
      subquestions: [
        {
          question_id: '1a',
          course_section: 'Algorithms',
          question_text: 'Explain binary search',
          max_mark: 2,
          qp_bounds: [{ page: 1, top: 10, bottom: 20 }],
        },
        {
          question_id: '1b',
          course_section: 'Databases',
          question_text: 'Describe indexes',
          max_mark: 3,
          thinking_enabled: false,
          qp_bounds: [{ page: 2, top: 30, bottom: 40 }],
          mi_bounds: [{ page: 6, top: 60, bottom: 80 }],
        },
      ],
    },
  ],
}

const originalFetch = globalThis.fetch

afterEach(() => {
  globalThis.fetch = originalFetch
  clearPaperJsonCache()
})

describe('paper helpers', () => {
  test('builds expected paper and mark-scheme paths', () => {
    expect(resolvePaperJsonPath(selection)).toBe('/CS_JSON/CS_H_2024.json')
    expect(resolveQuestionPaperPdfPath(selection)).toBe('/papers/CS_H_2024_QP.pdf')
    expect(resolveQuestionPaperPdfPath({ ...selection, paperId: 'specimen' })).toBe(
      '/papers/CS_H_specimen.pdf'
    )

    expect(resolveMarkSchemePdfPath('/papers/CS_H_2024_QP.pdf')).toBe('/papers/CS_H_2024_MI.pdf')
    expect(resolveMarkSchemePdfPath('/papers/CS_H_2024_qp.pdf')).toBe('/papers/CS_H_2024_MI.pdf')
    expect(resolveMarkSchemePdfPath('/papers/CS_H_2024_QP.pdf?cache=1')).toBe(
      '/papers/CS_H_2024_MI.pdf?cache=1'
    )
    expect(resolveMarkSchemePdfPath('/papers/CS_H_2024.pdf')).toBeNull()
    expect(resolveMarkSchemePdfPath('')).toBeNull()
  })

  test('loads paper JSON when response is valid', async () => {
    const signal = new AbortController().signal

    globalThis.fetch = async (input, init) => {
      expect(input).toBe('/CS_JSON/CS_H_2024.json')
      expect(init?.signal).toBe(signal)
      return new Response(JSON.stringify(paperJsonFixture), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    }

    const loaded = await loadPaperJson(selection, signal)
    expect(loaded).toEqual(paperJsonFixture)
  })

  test('throws for non-ok paper JSON responses', async () => {
    globalThis.fetch = async () => new Response('Not found', { status: 404 })

    await expect(loadPaperJson(selection)).rejects.toThrow('Unable to load the paper JSON.')
  })

  test('throws when paper JSON schema is invalid', async () => {
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ level: 12, paper: '2024' }), { status: 200 })

    await expect(loadPaperJson(selection)).rejects.toThrow('Paper JSON schema is invalid.')
  })

  test('caches paper JSON requests by URL', async () => {
    let callCount = 0
    globalThis.fetch = async () => {
      callCount += 1
      return new Response(JSON.stringify(paperJsonFixture), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    }

    const first = await loadPaperJsonCached(selection)
    const second = await loadPaperJsonCached(selection)

    expect(first).toEqual(paperJsonFixture)
    expect(second).toEqual(paperJsonFixture)
    expect(callCount).toBe(1)
  })

  test('does not keep failed paper JSON requests in cache', async () => {
    let callCount = 0
    globalThis.fetch = async () => {
      callCount += 1
      if (callCount === 1) {
        return new Response('boom', { status: 500 })
      }
      return new Response(JSON.stringify(paperJsonFixture), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    }

    await expect(loadPaperJsonCached(selection)).rejects.toThrow('Unable to load the paper JSON.')

    const second = await loadPaperJsonCached(selection)
    expect(second).toEqual(paperJsonFixture)
    expect(callCount).toBe(2)
  })

  test('builds and filters leaf questions by course section', () => {
    const mode: ModeConfig = {
      id: 'algorithms-only',
      label: 'Algorithms only',
      courseSections: [' algorithms '],
    }

    const filtered = buildLeafQuestions(paperJsonFixture, mode)
    expect(filtered).toHaveLength(1)
    expect(filtered[0]).toMatchObject({
      levelId: 'H',
      mainId: 'Q1',
      leafId: '1a',
      questionNumber: 1,
      courseSection: 'Algorithms',
      maxMark: 2,
    })
    expect(filtered[0]?.miBounds).toEqual([])

    const allLeafs = buildLeafQuestions(paperJsonFixture)
    expect(allLeafs).toHaveLength(2)
    expect(allLeafs[1]?.miBounds).toEqual([{ page: 6, top: 60, bottom: 80 }])
  })

  test('returns no leaf questions for empty papers', () => {
    expect(buildLeafQuestions({ level: 'H', paper: '2024' })).toEqual([])
  })
})
