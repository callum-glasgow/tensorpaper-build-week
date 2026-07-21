import type { MarkingQuestionInfo } from '../shared/marking.js'

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

export const coerceModelJson = (rawText: string): unknown => {
  const trimmed = rawText.trim()
  if (!trimmed) return null

  try {
    return JSON.parse(trimmed) as unknown
  } catch {
    const unfenced = trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim()
    try {
      return JSON.parse(unfenced) as unknown
    } catch {
      return null
    }
  }
}

const splitIntoSentences = (text: string) => {
  const normalized = text.replace(/\s+/g, ' ').trim()
  if (!normalized) return []
  return normalized.split(/(?<=[.!?])\s+/).filter(Boolean)
}

const normalizeFeedbackText = (text: string) =>
  text
    .replace(/^\s*[-*]+\s+/gm, '')
    .replace(/--+/g, '. ')
    .replace(/[–—]/g, ', ')
    .replace(/-/g, ' ')
    .replace(/\s+([,.!?;:])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()

const fallbackFeedback = (mark: number, maxMark: number) => {
  if (maxMark > 0 && mark === maxMark) {
    return 'Excellent answer that fully meets the marking criteria.'
  }
  if (mark <= 0) {
    return 'This answer does not yet include enough of the required points, so revisit the key ideas and try again.'
  }
  return `You have shown some correct understanding and earned ${mark} out of ${maxMark}, so focus on adding the missing key points for full marks.`
}

export type NormalizedMarkingResult = {
  mark: number
  maxMark: number
  feedback: string
}

export const normalizeMarkResponse = (
  question: MarkingQuestionInfo,
  modelJson: unknown
): NormalizedMarkingResult | null => {
  const normalizeRecord = (value: Record<string, unknown>): NormalizedMarkingResult | null => {
    if (typeof value.mark !== 'number' || !Number.isFinite(value.mark)) return null
    if (typeof value.feedback !== 'string') return null

    const maxMark = Math.max(0, Math.floor(question.maxMark))
    const mark = Math.min(maxMark, Math.max(0, Math.round(value.mark)))
    const cleanedFeedback = normalizeFeedbackText(value.feedback)
    const sentences = splitIntoSentences(cleanedFeedback)
    const limitedSentences = sentences.length > 4 ? sentences.slice(0, 4) : sentences
    const feedbackBase = limitedSentences.length > 0 ? limitedSentences.join(' ') : cleanedFeedback
    const feedbackForMark =
      maxMark > 0 && mark === maxMark ? (limitedSentences[0] ?? feedbackBase) : feedbackBase

    return {
      mark,
      maxMark,
      feedback: feedbackForMark || fallbackFeedback(mark, maxMark),
    }
  }

  if (Array.isArray(modelJson)) {
    for (const item of modelJson) {
      if (!isRecord(item)) continue
      const normalized = normalizeRecord(item)
      if (normalized) return normalized
    }
    return null
  }

  return isRecord(modelJson) ? normalizeRecord(modelJson) : null
}
