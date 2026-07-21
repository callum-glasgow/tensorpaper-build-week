import { describe, expect, test } from 'bun:test'

import { resolveLevelPaperIds, resolvePapersForLevel } from '../../src/lib/subjects'
import type { SubjectConfig } from '../../src/lib/types'

const subjectFixture: SubjectConfig = {
  id: 'CS',
  name: 'Computing Science',
  levels: [
    { id: 'N5', label: 'National 5', badge: 'N5', paperIds: ['2023', '2024'] },
    { id: 'H', label: 'Higher', badge: 'H' },
  ],
  modes: [{ id: 'fullpaper', label: 'Full paper' }],
  papers: [
    { id: '2022', label: '2022' },
    { id: '2023', label: '2023' },
    { id: '2024', label: '2024' },
  ],
}

describe('subjects helpers', () => {
  test('resolves level paper IDs from level overrides when present', () => {
    expect(resolveLevelPaperIds(subjectFixture, 'N5')).toEqual(['2023', '2024'])
  })

  test('falls back to all subject papers when level has no paper IDs', () => {
    expect(resolveLevelPaperIds(subjectFixture, 'H')).toEqual(['2022', '2023', '2024'])
  })

  test('filters available papers for a selected level', () => {
    expect(resolvePapersForLevel(subjectFixture, 'N5').map((paper) => paper.id)).toEqual([
      '2023',
      '2024',
    ])
  })

  test('returns all papers when no level is selected', () => {
    expect(resolvePapersForLevel(subjectFixture, null).map((paper) => paper.id)).toEqual([
      '2022',
      '2023',
      '2024',
    ])
  })
})
