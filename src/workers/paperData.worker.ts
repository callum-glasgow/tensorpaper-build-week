import type {
  LeafQuestion,
  ModeConfig,
  PaperJson,
  PaperQuestion,
  PaperRegion,
  PaperSubquestion,
} from '../lib/types'

type ParsePaperJsonRequest = {
  id: number
  kind: 'parsePaperJson'
  rawText: string
}

type BuildLeafQuestionsRequest = {
  id: number
  kind: 'buildLeafQuestions'
  paperJson: PaperJson
  mode: ModeConfig | null
}

type ComputeModeAvailabilityRequest = {
  id: number
  kind: 'computeModeAvailability'
  paperJson: PaperJson
  modes: ModeConfig[]
}

type WorkerRequest =
  | ParsePaperJsonRequest
  | BuildLeafQuestionsRequest
  | ComputeModeAvailabilityRequest

type WorkerSuccess = {
  id: number
  ok: true
  result: unknown
}

type WorkerFailure = {
  id: number
  ok: false
  error: string
}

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

const parsePaperJsonText = (rawText: string) => {
  let parsed: unknown
  try {
    parsed = JSON.parse(rawText) as unknown
  } catch {
    throw new Error('Paper JSON schema is invalid.')
  }

  if (!isPaperJson(parsed)) {
    throw new Error('Paper JSON schema is invalid.')
  }

  return parsed
}

const normalizeCourseSection = (value: string) => value.trim().toLowerCase()

const buildLeafQuestions = (paperJson: PaperJson, mode?: ModeConfig | null) => {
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

const computeModeAvailability = (paperJson: PaperJson, modes: ModeConfig[]) => {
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

const resolveRequest = (request: WorkerRequest) => {
  if (request.kind === 'parsePaperJson') {
    return parsePaperJsonText(request.rawText)
  }
  if (request.kind === 'buildLeafQuestions') {
    return buildLeafQuestions(request.paperJson, request.mode)
  }
  if (request.kind === 'computeModeAvailability') {
    return computeModeAvailability(request.paperJson, request.modes)
  }
  throw new Error('Unsupported worker request.')
}

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const request = event.data

  try {
    const result = resolveRequest(request)
    const success: WorkerSuccess = {
      id: request.id,
      ok: true,
      result,
    }
    self.postMessage(success)
  } catch (error) {
    const failure: WorkerFailure = {
      id: request.id,
      ok: false,
      error: error instanceof Error ? error.message : 'Paper worker request failed.',
    }
    self.postMessage(failure)
  }
}

export {}
