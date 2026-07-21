import { describe, expect, test } from 'bun:test'

import { markDesktopAnswer } from '../../electron/marking'

describe('markDesktopAnswer', () => {
  test('uses the matching v3 level prompts and returns OpenAI model metadata', async () => {
    let captured: { systemPrompt?: string; prompt: string } | null = null
    const result = await markDesktopAnswer(
      {
        userId: 'user-1',
        selection: { subjectId: 'CS', levelId: 'H', modeId: 'study', paperId: '2024' },
        question: {
          questionId: '1a',
          levelId: 'H',
          maxMark: 1,
          questionText: 'State a benefit.',
          expectedResponse: '• Faster response',
        },
        answer: { type: 'text', text: 'Faster.' },
      },
      {
        inferenceManager: {
          generate: async (request) => {
            captured = request
            return {
              text: '{"feedback":"Correct.","mark":1}',
              provider: 'openai_api',
              model: 'gpt-5.6-luna',
              reasoningEffort: 'medium',
            }
          },
        },
      }
    )

    expect(captured?.systemPrompt).toContain('Conservative Higher Computing Science examiner')
    expect(captured?.prompt).toContain('Qualification: Higher Computing Science')
    expect(captured?.prompt).toContain('"question_id": "1a"')
    expect(captured?.prompt).toContain('<candidate_response>\nFaster.')
    expect(result).toMatchObject({
      mark: 1,
      provider: 'openai',
      model: 'gpt-5.6-luna',
      reasoningEffort: 'medium',
    })
  })

  test('forwards image input to the selected provider and records it as an image answer', async () => {
    let capturedImage: string | undefined
    const result = await markDesktopAnswer(
      {
        userId: 'user-1',
        selection: { subjectId: 'CS', levelId: 'H', modeId: 'study', paperId: '2024' },
        question: { questionId: '1a', levelId: 'H', maxMark: 1 },
        answer: { type: 'image', dataUrl: 'data:image/png;base64,QUJDRA==' },
      },
      {
        inferenceManager: {
          generate: async (request) => {
            capturedImage = request.imageDataUrl
            return {
              text: '{"feedback":"The diagram is correct.","mark":1}',
              provider: 'codex_cli',
              model: 'gpt-5.6-luna',
              reasoningEffort: 'low',
            }
          },
        },
      }
    )

    expect(capturedImage).toBe('data:image/png;base64,QUJDRA==')
    expect(result).toMatchObject({
      answerKind: 'image',
      storedAnswerText: 'Image answer submitted.',
      provider: 'codex_cli',
      mark: 1,
    })
  })
})
