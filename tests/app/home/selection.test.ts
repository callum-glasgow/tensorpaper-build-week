import { describe, expect, test } from 'bun:test'

import { validateSelectionState } from '../../../src/app/home/selection'
import type { SelectionState } from '../../../src/app/home/selection'
import type { SubjectsData } from '../../../src/lib/types'

const subjectsFixture: SubjectsData = {
  schemaVersion: 1,
  learningMaterialsUrl: 'https://example.com/materials',
  subjects: [
    {
      id: 'CS',
      name: 'Computing Science',
      levels: [
        { id: 'N5', label: 'National 5', badge: 'N5', paperIds: ['2023'] },
        { id: 'H', label: 'Higher', badge: 'H' },
      ],
      modes: [{ id: 'fullpaper', label: 'Full paper' }],
      papers: [
        { id: '2023', label: '2023' },
        { id: '2024', label: '2024' },
      ],
    },
  ],
}

describe('home selection validation', () => {
  test('accepts a paper allowed for the selected level', () => {
    const selection: SelectionState = {
      subjectId: 'CS',
      levelId: 'N5',
      modeId: 'fullpaper',
      paperId: '2023',
    }

    expect(validateSelectionState(selection, subjectsFixture)).toEqual(selection)
  })

  test('rejects a paper disallowed by level paper IDs', () => {
    const selection: SelectionState = {
      subjectId: 'CS',
      levelId: 'N5',
      modeId: 'fullpaper',
      paperId: '2024',
    }

    expect(validateSelectionState(selection, subjectsFixture)).toBeNull()
  })
})
