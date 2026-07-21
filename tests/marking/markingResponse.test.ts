import { describe, expect, test } from 'bun:test'

import { coerceModelJson, normalizeMarkResponse } from '../../src/marking/markingResponse'

describe('desktop marking response handling', () => {
  test('accepts plain and fenced JSON', () => {
    expect(coerceModelJson('{"mark":2,"feedback":"Good."}')).toEqual({
      mark: 2,
      feedback: 'Good.',
    })
    expect(coerceModelJson('```json\n{"mark":1,"feedback":"Revise."}\n```')).toEqual({
      mark: 1,
      feedback: 'Revise.',
    })
  })

  test('bounds marks and keeps full-mark feedback concise', () => {
    const result = normalizeMarkResponse(
      { questionId: '1a', maxMark: 3 },
      { mark: 9, feedback: 'Correct evidence. Extra detail. Another sentence.' }
    )

    expect(result).toEqual({
      mark: 3,
      maxMark: 3,
      feedback: 'Correct evidence.',
    })
  })

  test('rejects malformed structured output', () => {
    expect(normalizeMarkResponse({ questionId: '1b', maxMark: 2 }, { mark: '2' })).toBeNull()
  })
})
