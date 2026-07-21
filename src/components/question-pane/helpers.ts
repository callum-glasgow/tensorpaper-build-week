import type { ReportCategory } from './types'

export const REPORT_CATEGORIES: { id: ReportCategory; label: string }[] = [
  { id: 'wrong', label: 'Wrong' },
  { id: 'wrong_mark', label: 'Wrong mark' },
  { id: 'inappropriate', label: 'Inappropriate' },
  { id: 'other', label: 'Other' },
]

const AUTO_MARK_FAILURE_PREFIX = 'Unable to auto-mark this answer'
export const SAFETY_BLOCKED_MESSAGE = 'Please be mature and input an appropriate response.'

export const isAutoMarkFailureMessage = (message: string) =>
  message.trim().startsWith(AUTO_MARK_FAILURE_PREFIX)

export const buildAutoMarkFailureMessage = (error: unknown) => {
  const fallback = `${AUTO_MARK_FAILURE_PREFIX}. Please retry.`
  if (!(error instanceof Error)) return fallback

  const raw = error.message.trim()
  if (!raw) return fallback
  if (isAutoMarkFailureMessage(raw)) return raw
  if (raw.startsWith('Unable to auto-mark:')) {
    return `${AUTO_MARK_FAILURE_PREFIX}. ${raw.replace(/^Unable to auto-mark:\s*/, '')}`
  }

  const statusMatch = /\((\d{3})\)/.exec(raw)
  if (statusMatch?.[1] === '500') {
    return `${AUTO_MARK_FAILURE_PREFIX} (500). The marking service had an internal error. Please retry.`
  }
  if (statusMatch?.[1] === '502') {
    return `${AUTO_MARK_FAILURE_PREFIX} (502). The marking provider request failed. Please retry.`
  }

  return `${AUTO_MARK_FAILURE_PREFIX}. ${raw}`
}
