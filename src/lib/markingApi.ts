import type { MarkRequest } from '../shared/marking'
import { markAnswerInDesktop } from './desktop'

export const markAnswer = async (request: MarkRequest, signal?: AbortSignal) => {
  if (signal?.aborted) throw new Error('Auto-marking request was cancelled.')
  return markAnswerInDesktop(request)
}
