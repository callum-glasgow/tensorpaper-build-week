import type { InferenceStatus } from '@/inference/types'
import type { LeafQuestion, RunnerSelection } from '@/lib/types'

export type QuestionPaneProps = {
  question: LeafQuestion
  index: number
  total: number
  isPhoneLayout?: boolean
  answer: string
  selection: RunnerSelection
  userId: string | null
  onAnswerChange: (value: string) => void
  onSubmit: () => void
  onSubmissionStart: (payload: {
    leafId: string
    startedAt: number
    answerKind?: 'text' | 'image'
    answerImageWebpDataUrl?: string | null
  }) => void
  onSubmissionComplete: (payload: {
    leafId: string
    startedAt: number
    estimatedMark: number
    feedback: string
    markingId?: string
    safetyPassed?: boolean
    answerKind?: 'text' | 'image'
    storedAnswerText?: string
    answerImageWebpDataUrl?: string | null
  }) => void
  onVerificationChange: (payload: {
    leafId: string
    verifiedMark: number | null
    verificationJustification: string | null
    humanVerifiedAt: number | null
    humanVerificationSource: 'thumbs_up' | 'manual' | null
  }) => void
  onPrev: () => void
  onNext: () => void
  onFinish: () => void
  hasPrev: boolean
  hasNext: boolean
  canFinishPaper?: boolean
  unansweredCount?: number
  inferenceStatus?: InferenceStatus | null
  lockAnswerAfterSubmit?: boolean
  submission?: {
    status: 'idle' | 'loading' | 'done'
    startedAt?: number
    estimatedMark?: number
    feedback?: string
    markingId?: string
    safetyPassed?: boolean
    answerKind?: 'text' | 'image' | 'audio'
    storedAnswerText?: string
    answerImageWebpDataUrl?: string | null
    verifiedMark?: number | null
    verificationJustification?: string | null
    humanVerifiedAt?: number | null
    humanVerificationSource?: 'thumbs_up' | 'manual' | null
  }
  markSchemeUrl?: string | null
}

export type ReportCategory = 'wrong' | 'wrong_mark' | 'inappropriate' | 'other'
