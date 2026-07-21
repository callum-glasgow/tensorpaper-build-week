import { describe, expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { promises as fs } from 'node:fs'
import path from 'node:path'

import { buildLeafQuestions } from '../../src/lib/paper'
import type { PaperJson } from '../../src/lib/types'
import { buildV3MarkingPrompts, resolveV3PromptLevel } from '../../src/marking/v3MarkingPrompt'
import { V3_PROMPTS } from '../../src/marking/v3PromptText'

const hash = (value: string) => createHash('sha256').update(value).digest('hex')

describe('v3 marking prompts', () => {
  test('copies only the six supplied v3 prompt texts exactly', () => {
    expect(Object.keys(V3_PROMPTS)).toEqual(['N5', 'H', 'AH'])
    expect(hash(V3_PROMPTS.N5.system)).toBe(
      'dd4345470244513a67232c2ec8936b0cc7421a5b4f254e14c5805cbbbfc6805a'
    )
    expect(hash(V3_PROMPTS.N5.user)).toBe(
      'ec4c76be38213dc909fd41a11e33524c9f25ff54bbda14772b5ba314bda542ce'
    )
    expect(hash(V3_PROMPTS.H.system)).toBe(
      'cc83091ee1fc2b2b665f08ed2e21fcabed245deea0a61732fc666b945a6da584'
    )
    expect(hash(V3_PROMPTS.H.user)).toBe(
      '0ae77d3ef266e24c95bde3e52c32da621d8c89a00a625c4a61ea6acafa1a69c5'
    )
    expect(hash(V3_PROMPTS.AH.system)).toBe(
      '3ace81ae557c0c1de5781d8e2d2319cd816590873b6bd6e077180cf803e07eec'
    )
    expect(hash(V3_PROMPTS.AH.user)).toBe(
      'd181311029a84385d24c59d84ae1c1ec3f1a3e1d7c37a7a162cae889dcad0fc3'
    )
  })

  test('pairs each TensorPaper level with the correct v3 system and user prompts', () => {
    const cases = [
      ['N5', 'National 5'],
      ['H', 'Higher'],
      ['AH', 'Advanced Higher'],
    ] as const

    for (const [levelId, qualification] of cases) {
      const prompts = buildV3MarkingPrompts({
        selectedLevelId: levelId,
        question: {
          questionId: '7(a)',
          levelId,
          maxMark: 2,
          questionText: 'State two points.',
          expectedResponse: '• first point\n• second point',
        },
        answerText: 'Candidate answer',
      })
      expect(prompts.systemPrompt).toContain(`Conservative ${qualification} Computing Science`)
      expect(prompts.userPrompt).toContain(`Qualification: ${qualification} Computing Science`)
      expect(prompts.userPrompt).toContain('"question_id": "7(a)"')
      expect(prompts.userPrompt).toContain('"atomic_marking_items": [\n    "first point"')
      expect(prompts.userPrompt).toContain('<candidate_response>\nCandidate answer')
      expect(prompts.userPrompt).not.toContain('{{MARKING_MATERIAL_JSON}}')
      expect(prompts.userPrompt).not.toContain('{{STUDENT_ANSWER}}')
    }
  })

  test('rejects a question from a different or unsupported paper level', () => {
    expect(() => resolveV3PromptLevel('H', 'N5')).toThrow(
      'Question level N5 does not match selected paper level H.'
    )
    expect(() => resolveV3PromptLevel('unknown', 'H')).toThrow('Unsupported marking level')
  })

  test('all bundled papers propagate their filename level to every question', async () => {
    const directory = path.resolve('public/CS_JSON')
    const fileNames = (await fs.readdir(directory)).filter((name) => /^CS_(N5|H|AH)_/.test(name))
    expect(fileNames.length).toBeGreaterThan(0)

    for (const fileName of fileNames) {
      const expectedLevel = /^CS_(N5|H|AH)_/.exec(fileName)?.[1]
      const paper = JSON.parse(
        await fs.readFile(path.join(directory, fileName), 'utf8')
      ) as PaperJson
      expect(paper.level).toBe(expectedLevel)
      for (const question of buildLeafQuestions(paper)) {
        expect(question.levelId).toBe(expectedLevel)
      }
    }
  })
})
