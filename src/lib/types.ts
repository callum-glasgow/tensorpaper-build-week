export type SubjectsData = {
  schemaVersion: number
  learningMaterialsUrl: string
  subjects: SubjectConfig[]
}

export type SubjectConfig = {
  id: string
  name: string
  shortName?: string
  description?: string
  icon?: string
  levels: LevelConfig[]
  modes: ModeConfig[]
  papers: PaperConfig[]
}

export type LevelConfig = {
  id: string
  label: string
  badge: string
  paperIds?: string[]
}

export type ModeConfig = {
  id: string
  label: string
  description?: string
  tone?: ToneConfig
  courseSections?: string[]
  levelIds?: string[]
}

export type PaperConfig = {
  id: string
  label: string
}

export type RunnerSelection = {
  subjectId: string
  levelId: string
  modeId: string
  paperId: string
}

export type ToneConfig = {
  background: string
  border: string
  text?: string
  darkBackground?: string
  darkBorder?: string
  darkText?: string
}

export type PaperRegion = {
  page: number
  top: number
  bottom: number
}

export type PaperSubquestion = {
  question_id: string
  qp_bounds: PaperRegion[]
  mi_bounds?: PaperRegion[]
  expected_response?: string | null
  max_mark?: number | null
  additional_guidance?: string | null
  exam_section?: string | null
  course_section?: string | null
  course_subsection?: string | null
  description?: string | null
  context?: string | null
  question_text?: string | null
  answer_template_md?: string | null
  extra_context?: string | null
}

export type PaperQuestion = {
  question_id: string
  question_number: number
  question_context?: string | null
  subquestion_count?: number
  subquestion_ids?: string[]
  qp_top?: {
    page: number
    top: number
  }
  subquestions?: PaperSubquestion[]
}

export type PaperIndex = {
  questions?: Record<string, number>
  subquestions?: Record<
    string,
    {
      question_index: number
      subquestion_index: number
    }
  >
}

export type PaperJson = {
  level: string
  paper: string
  question_count?: number
  subquestion_count?: number
  index?: PaperIndex
  questions?: PaperQuestion[]
}

export type LeafQuestion = {
  levelId: string
  mainId: string
  leafId: string
  questionNumber: number
  questionContext?: string | null
  description?: string | null
  context?: string | null
  extraContext?: string | null
  questionText?: string | null
  answerTemplateMd?: string | null
  expectedResponse?: string | null
  maxMark?: number | null
  additionalGuidance?: string | null
  atomicMarkingItems?: string[] | null
  explicitNonAccepts?: string[] | null
  authoritativeNotes?: string[] | null
  examSection?: string | null
  courseSection?: string | null
  courseSubsection?: string | null
  qpBounds: PaperRegion[]
  miBounds?: PaperRegion[]
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const isString = (value: unknown): value is string => typeof value === 'string'

const isToneConfig = (value: unknown): value is ToneConfig => {
  if (!isRecord(value)) return false
  if (!isString(value.background) || !isString(value.border)) return false
  if (value.text !== undefined && !isString(value.text)) return false
  if (value.darkBackground !== undefined && !isString(value.darkBackground)) {
    return false
  }
  if (value.darkBorder !== undefined && !isString(value.darkBorder)) {
    return false
  }
  if (value.darkText !== undefined && !isString(value.darkText)) {
    return false
  }
  return true
}

const isLevelConfig = (value: unknown): value is LevelConfig => {
  if (!isRecord(value)) return false
  if (!isString(value.id) || !isString(value.label) || !isString(value.badge)) {
    return false
  }
  if (value.paperIds !== undefined) {
    if (!Array.isArray(value.paperIds)) return false
    if (!value.paperIds.every(isString)) return false
  }
  return true
}

const isModeConfig = (value: unknown): value is ModeConfig => {
  if (!isRecord(value)) return false
  if (!isString(value.id) || !isString(value.label)) return false
  if (value.description !== undefined && !isString(value.description)) return false
  if (value.tone !== undefined && !isToneConfig(value.tone)) return false
  if (value.courseSections !== undefined) {
    if (!Array.isArray(value.courseSections)) return false
    if (!value.courseSections.every(isString)) return false
  }
  if (value.levelIds !== undefined) {
    if (!Array.isArray(value.levelIds)) return false
    if (!value.levelIds.every(isString)) return false
  }
  return true
}

const isPaperConfig = (value: unknown): value is PaperConfig => {
  if (!isRecord(value)) return false
  return isString(value.id) && isString(value.label)
}

const isSubjectConfig = (value: unknown): value is SubjectConfig => {
  if (!isRecord(value)) return false
  if (!isString(value.id) || !isString(value.name)) return false
  if (value.shortName !== undefined && !isString(value.shortName)) return false
  if (value.description !== undefined && !isString(value.description)) return false
  if (value.icon !== undefined && !isString(value.icon)) return false
  if (!Array.isArray(value.levels) || !value.levels.every(isLevelConfig)) return false
  if (!Array.isArray(value.modes) || !value.modes.every(isModeConfig)) return false
  if (!Array.isArray(value.papers) || !value.papers.every(isPaperConfig)) return false
  return true
}

export const isSubjectsData = (value: unknown): value is SubjectsData => {
  if (!isRecord(value)) return false
  if (typeof value.schemaVersion !== 'number') return false
  if (!isString(value.learningMaterialsUrl)) return false
  if (!Array.isArray(value.subjects) || !value.subjects.every(isSubjectConfig)) return false
  return true
}

export const isRunnerSelection = (value: unknown): value is RunnerSelection => {
  if (!isRecord(value)) return false
  return (
    isString(value.subjectId) &&
    isString(value.levelId) &&
    isString(value.modeId) &&
    isString(value.paperId)
  )
}
