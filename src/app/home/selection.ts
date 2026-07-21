import type { ModeConfig, PaperJson, RunnerSelection, SubjectsData } from '@/lib/types'
import { resolveLevelPaperIds } from '@/lib/subjects'

export type SelectionState = {
  subjectId: string | null
  levelId: string | null
  modeId: string | null
  paperId: string | null
}

export type SectionKey = 'levels' | 'modes' | 'papers' | 'summary'
export type SectionTransitionState = 'idle' | 'out' | 'in'

export const initialSelection: SelectionState = {
  subjectId: null,
  levelId: null,
  modeId: null,
  paperId: null,
}

export const transitionDurations = {
  outMs: 220,
  inMs: 220,
}

export const initialSectionTransitions: Record<SectionKey, SectionTransitionState> = {
  levels: 'idle',
  modes: 'idle',
  papers: 'idle',
  summary: 'idle',
}

export const resolvePaperJsonPath = (subjectId: string, levelId: string, paperId: string) => {
  return `/${subjectId}_JSON/${subjectId}_${levelId}_${paperId}.json`
}

export const computeModeAvailability = (paperJson: PaperJson, modes: ModeConfig[]) => {
  const subquestions = (paperJson.questions ?? []).flatMap(
    (question) => question.subquestions ?? []
  )
  const sectionCounts = new Map<string, number>()
  for (const subquestion of subquestions) {
    const key = subquestion.course_section ?? ''
    sectionCounts.set(key, (sectionCounts.get(key) ?? 0) + 1)
  }
  const hasSubquestions = subquestions.length > 0

  return modes.reduce<Record<string, boolean>>((acc, mode) => {
    if (!mode.courseSections || mode.courseSections.length === 0) {
      acc[mode.id] = hasSubquestions
      return acc
    }

    let isAvailable = false
    for (const section of mode.courseSections) {
      if ((sectionCounts.get(section) ?? 0) > 0) {
        isAvailable = true
        break
      }
    }
    acc[mode.id] = isAvailable
    return acc
  }, {})
}

export const buildCompleteSelection = (value: SelectionState): RunnerSelection | null => {
  if (!value.subjectId || !value.levelId || !value.modeId || !value.paperId) {
    return null
  }
  return {
    subjectId: value.subjectId,
    levelId: value.levelId,
    modeId: value.modeId,
    paperId: value.paperId,
  }
}

export const selectionsMatch = (left: SelectionState, right: SelectionState) => {
  return (
    left.subjectId === right.subjectId &&
    left.levelId === right.levelId &&
    left.modeId === right.modeId &&
    left.paperId === right.paperId
  )
}

export const validateSelectionState = (
  selection: SelectionState,
  data: SubjectsData
): SelectionState | null => {
  if (!selection.subjectId) {
    return initialSelection
  }

  const subject = data.subjects.find((item) => item.id === selection.subjectId)
  if (!subject) return null

  if (!selection.levelId) {
    return {
      subjectId: selection.subjectId,
      levelId: null,
      modeId: null,
      paperId: null,
    }
  }

  const level = subject.levels.find((item) => item.id === selection.levelId)
  if (!level) return null
  const allowedPaperIds = new Set(resolveLevelPaperIds(subject, selection.levelId))

  if (!selection.modeId) {
    return {
      subjectId: selection.subjectId,
      levelId: selection.levelId,
      modeId: null,
      paperId: null,
    }
  }

  const mode = subject.modes.find((item) => item.id === selection.modeId)
  if (!mode) return null
  if (mode.levelIds && !mode.levelIds.includes(selection.levelId)) return null

  if (!selection.paperId) {
    return {
      subjectId: selection.subjectId,
      levelId: selection.levelId,
      modeId: selection.modeId,
      paperId: null,
    }
  }

  const paper = subject.papers.find((item) => item.id === selection.paperId)
  if (!paper) return null
  if (!allowedPaperIds.has(selection.paperId)) return null

  return selection
}

export const validateSelection = (
  selection: RunnerSelection,
  data: SubjectsData
): RunnerSelection | null => {
  const validated = validateSelectionState(selection, data)
  if (!validated) return null
  if (!validated.subjectId || !validated.levelId || !validated.modeId || !validated.paperId) {
    return null
  }
  return {
    subjectId: validated.subjectId,
    levelId: validated.levelId,
    modeId: validated.modeId,
    paperId: validated.paperId,
  }
}
