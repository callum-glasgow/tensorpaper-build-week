import type { InferenceManager } from '../src/inference/InferenceManager.js'
import { buildV3MarkingPrompts } from '../src/marking/v3MarkingPrompt.js'
import type { MarkRequest, MarkResponse } from '../src/shared/marking.js'
import { coerceModelJson, normalizeMarkResponse } from '../src/marking/markingResponse.js'

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0

export const markDesktopAnswer = async (
  body: MarkRequest,
  input: { inferenceManager: InferenceManager }
): Promise<MarkResponse> => {
  if (!isNonEmptyString(body.userId)) throw new Error('Missing user id.')
  if (!body.question || !isNonEmptyString(body.question.questionId)) {
    throw new Error('Invalid or missing question payload.')
  }

  const answerKind = body.answer.type
  const answerText = answerKind === 'text' ? body.answer.text.trim() : undefined
  if (answerKind === 'text' && !answerText) throw new Error('Text answers must not be empty.')
  if (answerKind === 'image' && !body.answer.dataUrl.trim().startsWith('data:image/')) {
    throw new Error('Invalid image answer payload.')
  }

  const prompts = buildV3MarkingPrompts({
    selectedLevelId: body.selection.levelId,
    question: body.question,
    answerText: answerText ?? '[Candidate response supplied as attached image.]',
  })
  const generation = await input.inferenceManager.generate({
    systemPrompt: prompts.systemPrompt,
    prompt: prompts.userPrompt,
    imageDataUrl: answerKind === 'image' ? body.answer.dataUrl : undefined,
    maxTokens: 512,
  })

  const parsed = normalizeMarkResponse(body.question, coerceModelJson(generation.text))
  if (!parsed) throw new Error('The selected marking connection did not return valid JSON.')

  const raw = coerceModelJson(generation.text)
  const imageDescription =
    typeof raw === 'object' && raw !== null && 'image_to_text' in raw
      ? (raw as Record<string, unknown>).image_to_text
      : null

  return {
    markingId: globalThis.crypto?.randomUUID?.() ?? `desktop_mark_${Date.now()}`,
    mark: parsed.mark,
    maxMark: body.question.maxMark,
    feedback: parsed.feedback,
    safetyPassed: true,
    answerKind,
    storedAnswerText:
      answerKind === 'text'
        ? answerText!
        : typeof imageDescription === 'string' && imageDescription.trim()
          ? imageDescription.trim()
          : 'Image answer submitted.',
    provider: generation.provider === 'codex_cli' ? 'codex_cli' : 'openai',
    model: generation.model,
    reasoningEffort: generation.reasoningEffort,
  }
}
