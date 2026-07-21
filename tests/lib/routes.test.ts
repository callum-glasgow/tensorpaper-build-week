import { describe, expect, test } from 'bun:test'

import {
  encodeAppDeepLink,
  decodeHomePathToSelection,
  decodeHomePathToSelectionState,
  decodePathToSelection,
  decodeQuestionFromSearch,
  decodeQuestionLockFromSearch,
  decodeRunnerPathToSelection,
  encodeQuestionToDeepLink,
  encodeQuestionToSearch,
  encodeSelectionToDeepLink,
  encodeSelectionStateToPath,
  encodeSelectionToPath,
  encodeSelectionToRunnerPath,
} from '../../src/lib/routes'

describe('routes', () => {
  test('encodes and decodes full selection paths', () => {
    const selection = {
      subjectId: 'CS',
      levelId: 'H',
      modeId: 'exam mode',
      paperId: '2024',
    }

    expect(encodeSelectionToPath(selection)).toBe('/CS/H/exam%20mode/2024')
    expect(encodeSelectionToRunnerPath(selection)).toBe('/paper/CS/H/exam%20mode/2024')
    expect(decodeRunnerPathToSelection('/paper/CS/H/exam%20mode/2024')).toEqual(selection)
  })

  test('encodes partial selection state', () => {
    expect(
      encodeSelectionStateToPath({
        subjectId: 'CS',
        levelId: 'H',
        modeId: null,
        paperId: null,
      })
    ).toBe('/CS/H')

    expect(
      encodeSelectionStateToPath({
        subjectId: null,
        levelId: null,
        modeId: null,
        paperId: null,
      })
    ).toBe('/')
  })

  test('decodes home path selection state with partial segments', () => {
    expect(decodeHomePathToSelectionState('/CS/H')).toEqual({
      subjectId: 'CS',
      levelId: 'H',
      modeId: null,
      paperId: null,
    })
    expect(decodeHomePathToSelectionState('/paper/CS/H/mode/2024')).toBeNull()
    expect(decodeHomePathToSelectionState('/')).toBeNull()
  })

  test('normalizes whitespace and percent-encoding through round trip', () => {
    const withWhitespace = {
      subjectId: '  CS  ',
      levelId: ' H ',
      modeId: 'exam prep',
      paperId: ' 2024 ',
    }

    const path = encodeSelectionToPath(withWhitespace)
    expect(path).toBe('/CS/H/exam%20prep/2024')
    expect(decodePathToSelection(path)).toEqual({
      subjectId: 'CS',
      levelId: 'H',
      modeId: 'exam prep',
      paperId: '2024',
    })
  })

  test('handles malformed URL-encoding segments without throwing', () => {
    expect(() => decodeHomePathToSelectionState('/CS/%E0%A4%A/mode')).not.toThrow()
    expect(decodeHomePathToSelectionState('/CS/%E0%A4%A/mode')).toEqual({
      subjectId: 'CS',
      levelId: '%E0%A4%A',
      modeId: 'mode',
      paperId: null,
    })
  })

  test('decodes full home path and fallback decode', () => {
    const fullPath = '/CS/H/Practice/2025'
    const selection = {
      subjectId: 'CS',
      levelId: 'H',
      modeId: 'Practice',
      paperId: '2025',
    }

    expect(decodeHomePathToSelection(fullPath)).toEqual(selection)
    expect(decodeHomePathToSelection('/CS/H/Practice')).toBeNull()
    expect(decodePathToSelection('/paper/CS/H/Practice/2025')).toEqual(selection)
    expect(decodePathToSelection('/unknown')).toBeNull()
  })

  test('encodes and decodes question query params', () => {
    expect(encodeQuestionToSearch(' 1a ', { lock: true })).toBe('?q=1a&lock=1')
    expect(encodeQuestionToSearch('   ')).toBe('')

    expect(decodeQuestionFromSearch('?q=%201a%20')).toBe('1a')
    expect(decodeQuestionFromSearch('')).toBeNull()

    expect(decodeQuestionLockFromSearch('?lock=1')).toBe(true)
    expect(decodeQuestionLockFromSearch('?lock=yes')).toBe(true)
    expect(decodeQuestionLockFromSearch('?lock=TRUE')).toBe(true)
    expect(decodeQuestionLockFromSearch('?lock=false')).toBe(false)
  })

  test('encodes custom app deep links for papers and locked questions', () => {
    const selection = {
      subjectId: 'CS',
      levelId: 'H',
      modeId: 'exam prep',
      paperId: '2024',
    }

    expect(encodeAppDeepLink('/paper/CS/H/fullpaper/2024', '?q=1a')).toBe(
      'tensorpaper://app/paper/CS/H/fullpaper/2024?q=1a'
    )
    expect(encodeSelectionToDeepLink(selection)).toBe(
      'tensorpaper://app/paper/CS/H/exam%20prep/2024'
    )
    expect(encodeQuestionToDeepLink(selection, ' 7(b)(i) ')).toBe(
      'tensorpaper://app/paper/CS/H/exam%20prep/2024?q=7%28b%29%28i%29&lock=1'
    )
  })
})
