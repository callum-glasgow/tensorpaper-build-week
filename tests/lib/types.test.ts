import { describe, expect, test } from 'bun:test'

import { isRunnerSelection, isSubjectsData } from '../../src/lib/types'

describe('type guards', () => {
  test('accepts valid subjects data', () => {
    const valid = {
      schemaVersion: 1,
      learningMaterialsUrl: 'https://example.com/materials',
      subjects: [
        {
          id: 'CS',
          name: 'Computing Science',
          shortName: 'CS',
          levels: [{ id: 'H', label: 'Higher', badge: 'H', paperIds: ['2024'] }],
          modes: [
            {
              id: 'exam',
              label: 'Exam prep',
              tone: {
                background: 'bg-sky-50',
                border: 'border-sky-200',
              },
              courseSections: ['algorithms'],
              levelIds: ['H'],
            },
          ],
          papers: [{ id: '2024', label: '2024' }],
        },
      ],
    }

    expect(isSubjectsData(valid)).toBe(true)
  })

  test('rejects malformed subjects data', () => {
    const invalidSchemaVersion = {
      schemaVersion: '1',
      learningMaterialsUrl: 'https://example.com',
      subjects: [],
    }

    const invalidModeTone = {
      schemaVersion: 1,
      learningMaterialsUrl: 'https://example.com',
      subjects: [
        {
          id: 'CS',
          name: 'Computing Science',
          levels: [{ id: 'H', label: 'Higher', badge: 'H' }],
          modes: [{ id: 'exam', label: 'Exam prep', tone: { background: 1, border: 'x' } }],
          papers: [{ id: '2024', label: '2024' }],
        },
      ],
    }

    const invalidModeLevelIds = {
      schemaVersion: 1,
      learningMaterialsUrl: 'https://example.com',
      subjects: [
        {
          id: 'CS',
          name: 'Computing Science',
          levels: [{ id: 'H', label: 'Higher', badge: 'H' }],
          modes: [{ id: 'exam', label: 'Exam prep', levelIds: ['H', 2] }],
          papers: [{ id: '2024', label: '2024' }],
        },
      ],
    }

    const invalidLevelPaperIds = {
      schemaVersion: 1,
      learningMaterialsUrl: 'https://example.com',
      subjects: [
        {
          id: 'CS',
          name: 'Computing Science',
          levels: [{ id: 'H', label: 'Higher', badge: 'H', paperIds: ['2024', 2025] }],
          modes: [{ id: 'exam', label: 'Exam prep' }],
          papers: [{ id: '2024', label: '2024' }],
        },
      ],
    }

    expect(isSubjectsData(invalidSchemaVersion)).toBe(false)
    expect(isSubjectsData(invalidModeTone)).toBe(false)
    expect(isSubjectsData(invalidModeLevelIds)).toBe(false)
    expect(isSubjectsData(invalidLevelPaperIds)).toBe(false)
  })

  test('checks runner selection shape', () => {
    expect(
      isRunnerSelection({
        subjectId: 'CS',
        levelId: 'H',
        modeId: 'exam',
        paperId: '2024',
      })
    ).toBe(true)

    expect(
      isRunnerSelection({
        subjectId: 'CS',
        levelId: 'H',
        modeId: 'exam',
        paperId: 2024,
      })
    ).toBe(false)

    expect(
      isRunnerSelection({
        subjectId: 'CS',
        levelId: 'H',
      })
    ).toBe(false)
    expect(isRunnerSelection(null)).toBe(false)
  })
})
