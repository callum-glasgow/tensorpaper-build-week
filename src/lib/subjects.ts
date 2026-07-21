import type { PaperConfig, SubjectConfig } from '@/lib/types'

export const resolveLevelPaperIds = (subject: SubjectConfig, levelId: string) => {
  const level = subject.levels.find((candidate) => candidate.id === levelId)
  if (!level) return []

  if (!level.paperIds || level.paperIds.length === 0) {
    return subject.papers.map((paper) => paper.id)
  }

  const levelPaperIdSet = new Set(level.paperIds)
  return subject.papers.filter((paper) => levelPaperIdSet.has(paper.id)).map((paper) => paper.id)
}

export const resolvePapersForLevel = (
  subject: SubjectConfig,
  levelId: string | null
): PaperConfig[] => {
  if (!levelId) return subject.papers

  const paperIds = resolveLevelPaperIds(subject, levelId)
  if (paperIds.length === 0) return []
  const paperIdSet = new Set(paperIds)
  return subject.papers.filter((paper) => paperIdSet.has(paper.id))
}
