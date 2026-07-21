import type {
  LeafQuestion,
  ModeConfig,
  PaperJson,
  PaperQuestion,
  PaperRegion,
  PaperSubquestion,
  RunnerSelection,
} from '@/lib/types'
import { parsePaperJsonInWorker } from '@/lib/paperDataWorkerClient'

export type PaperAssetSelection = Pick<RunnerSelection, 'subjectId' | 'levelId' | 'paperId'>

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const isString = (value: unknown): value is string => typeof value === 'string'

const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value)

const isPaperRegion = (value: unknown): value is PaperRegion => {
  if (!isRecord(value)) return false
  return isNumber(value.page) && isNumber(value.top) && isNumber(value.bottom)
}

const isPaperSubquestion = (value: unknown): value is PaperSubquestion => {
  if (!isRecord(value)) return false
  if (!isString(value.question_id)) return false
  if (!Array.isArray(value.qp_bounds) || !value.qp_bounds.every(isPaperRegion)) {
    return false
  }
  if (value.mi_bounds !== undefined) {
    if (!Array.isArray(value.mi_bounds) || !value.mi_bounds.every(isPaperRegion)) {
      return false
    }
  }
  if (value.max_mark !== undefined && value.max_mark !== null && !isNumber(value.max_mark)) {
    return false
  }
  return true
}

const isPaperQuestion = (value: unknown): value is PaperQuestion => {
  if (!isRecord(value)) return false
  if (!isString(value.question_id)) return false
  if (!isNumber(value.question_number)) return false
  if (value.subquestions !== undefined) {
    if (!Array.isArray(value.subquestions)) return false
    if (!value.subquestions.every(isPaperSubquestion)) return false
  }
  return true
}

const isPaperJson = (value: unknown): value is PaperJson => {
  if (!isRecord(value)) return false
  if (!isString(value.level) || !isString(value.paper)) return false
  if (value.questions !== undefined) {
    if (!Array.isArray(value.questions)) return false
    if (!value.questions.every(isPaperQuestion)) return false
  }
  return true
}

const parsePaperJsonResponse = async (response: Response) => {
  if (!response.ok) {
    throw new Error('Unable to load the paper JSON.')
  }

  const rawText = await response.text()

  try {
    return await parsePaperJsonInWorker(rawText)
  } catch {
    let payload: unknown
    try {
      payload = JSON.parse(rawText) as unknown
    } catch {
      throw new Error('Paper JSON schema is invalid.')
    }

    if (!isPaperJson(payload)) {
      throw new Error('Paper JSON schema is invalid.')
    }

    return payload
  }
}

const paperJsonCache = new Map<string, Promise<PaperJson>>()

export const resolvePaperJsonPath = (selection: PaperAssetSelection) => {
  return `/${selection.subjectId}_JSON/${selection.subjectId}_${selection.levelId}_${selection.paperId}.json`
}

export const resolveQuestionPaperPdfPath = (selection: PaperAssetSelection) => {
  if (selection.paperId === 'specimen') {
    return `/papers/${selection.subjectId}_${selection.levelId}_specimen.pdf`
  }
  return `/papers/${selection.subjectId}_${selection.levelId}_${selection.paperId}_QP.pdf`
}

export const resolveMarkSchemePdfPath = (questionPaperUrl: string) => {
  if (!questionPaperUrl) {
    return null
  }

  const [base, query] = questionPaperUrl.split('?')
  const replaced = base.replace(/_QP(?=\.pdf$)/i, '_MI')

  if (replaced === base) {
    return null
  }

  return query ? `${replaced}?${query}` : replaced
}

export const loadPaperJson = async (selection: PaperAssetSelection, signal?: AbortSignal) => {
  const response = await fetch(resolvePaperJsonPath(selection), { signal })
  return parsePaperJsonResponse(response)
}

export const loadPaperJsonCached = async (selection: PaperAssetSelection) => {
  const url = resolvePaperJsonPath(selection)
  const cached = paperJsonCache.get(url)
  if (cached) return cached

  const request = fetch(url).then(parsePaperJsonResponse)
  paperJsonCache.set(url, request)
  try {
    return await request
  } catch (error) {
    paperJsonCache.delete(url)
    throw error
  }
}

export const clearPaperJsonCache = () => {
  paperJsonCache.clear()
}

const normalizeCourseSection = (value: string) => value.trim().toLowerCase()

export const buildLeafQuestions = (paperJson: PaperJson, mode?: ModeConfig | null) => {
  const normalizedSections = mode?.courseSections?.map(normalizeCourseSection).filter(Boolean) ?? []
  const shouldFilter = normalizedSections.length > 0

  const leafQuestions: LeafQuestion[] = []

  for (const question of paperJson.questions ?? []) {
    const mainId = question.question_id
    const questionNumber = question.question_number
    const questionContext = question.question_context ?? null
    for (const subquestion of question.subquestions ?? []) {
      const courseSection = subquestion.course_section ?? null
      if (shouldFilter) {
        const normalized = courseSection ? normalizeCourseSection(courseSection) : ''
        if (!normalizedSections.includes(normalized)) {
          continue
        }
      }

      leafQuestions.push({
        levelId: paperJson.level,
        mainId,
        leafId: subquestion.question_id,
        questionNumber,
        questionContext,
        description: subquestion.description ?? null,
        context: subquestion.context ?? null,
        extraContext: subquestion.extra_context ?? null,
        questionText: subquestion.question_text ?? null,
        answerTemplateMd: subquestion.answer_template_md ?? null,
        expectedResponse: subquestion.expected_response ?? null,
        maxMark: subquestion.max_mark ?? null,
        additionalGuidance: subquestion.additional_guidance ?? null,
        atomicMarkingItems: null,
        explicitNonAccepts: null,
        authoritativeNotes: null,
        examSection: subquestion.exam_section ?? null,
        courseSection: courseSection ?? null,
        courseSubsection: subquestion.course_subsection ?? null,
        qpBounds: subquestion.qp_bounds ?? [],
        miBounds: subquestion.mi_bounds ?? [],
      })
    }
  }

  return leafQuestions
}
