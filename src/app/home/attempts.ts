import type { SubjectsData } from '@/lib/types'
import type { PaperAttemptSummary } from '@/storage/db'

export type AttemptLookup = {
  summary: PaperAttemptSummary
  subjectLabel: string
  levelLabel: string
  modeLabel: string
  paperLabel: string
  questionLockLeafId: string | null
  isQuestionLock: boolean
  completedCount: number
  totalCount: number
  progressRatio: number
  completionLabel: string
  isFinished: boolean
  isPinned: boolean
}

export type AttemptsBySubject = {
  subjectLabel: string
  subjectId: string
  attempts: AttemptLookup[]
}

export const BULK_DELETE_ACTION_ID = '__bulk-delete__'

export const groupAttemptsBySubject = (
  attemptSummaries: PaperAttemptSummary[],
  data: SubjectsData | null
): AttemptsBySubject[] => {
  const lookupBySubjectId = new Map<
    string,
    {
      subjectLabel: string
      levelLabels: Map<string, string>
      modeLabels: Map<string, string>
      paperLabels: Map<string, string>
    }
  >()

  for (const subject of data?.subjects ?? []) {
    lookupBySubjectId.set(subject.id, {
      subjectLabel: subject.name,
      levelLabels: new Map(subject.levels.map((level) => [level.id, level.label])),
      modeLabels: new Map(subject.modes.map((mode) => [mode.id, mode.label])),
      paperLabels: new Map(subject.papers.map((paper) => [paper.id, paper.label])),
    })
  }

  const grouped = new Map<string, AttemptsBySubject>()

  for (const summary of attemptSummaries) {
    const lookup = lookupBySubjectId.get(summary.subjectId)
    const totalQuestions = Math.max(summary.totalLeafQuestions ?? 0, 0)
    const completedQuestions = Math.max(0, Math.min(summary.submittedCount ?? 0, totalQuestions))

    const bucket = grouped.get(summary.subjectId) ?? {
      subjectLabel: lookup?.subjectLabel ?? summary.subjectId,
      subjectId: summary.subjectId,
      attempts: [],
    }

    bucket.attempts.push({
      summary,
      subjectLabel: bucket.subjectLabel,
      levelLabel: lookup?.levelLabels.get(summary.levelId) ?? summary.levelId,
      modeLabel: lookup?.modeLabels.get(summary.modeId) ?? summary.modeId,
      paperLabel: lookup?.paperLabels.get(summary.paperId) ?? summary.paperId,
      questionLockLeafId: summary.questionLockLeafId ?? null,
      isQuestionLock: summary.questionLockLeafId !== null,
      completedCount: completedQuestions,
      totalCount: totalQuestions,
      progressRatio: totalQuestions > 0 ? completedQuestions / totalQuestions : 0,
      completionLabel: `${completedQuestions} / ${totalQuestions} subquestions`,
      isFinished: summary.finishedAt !== null && completedQuestions >= totalQuestions,
      isPinned: Boolean(summary.pinnedAt),
    })

    grouped.set(summary.subjectId, bucket)
  }

  const groupedList = Array.from(grouped.values())
  for (const bucket of groupedList) {
    bucket.attempts.sort((a, b) => b.summary.lastActivityAt - a.summary.lastActivityAt)
  }

  groupedList.sort((a, b) => {
    const aRecent = a.attempts[0]?.summary.lastActivityAt ?? 0
    const bRecent = b.attempts[0]?.summary.lastActivityAt ?? 0
    return bRecent - aRecent
  })

  return groupedList
}

export const formatStartedDate = (timestamp: number) => {
  const startedAt = new Date(timestamp)
  const now = new Date()
  const isToday =
    startedAt.getFullYear() === now.getFullYear() &&
    startedAt.getMonth() === now.getMonth() &&
    startedAt.getDate() === now.getDate()

  if (isToday) {
    return 'Started today'
  }

  return `Started ${startedAt.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })}`
}
