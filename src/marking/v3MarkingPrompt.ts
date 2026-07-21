import type { MarkingQuestionInfo } from '../shared/marking.js'
import { V3_PROMPTS, type V3PromptLevelId } from './v3PromptText.js'

const LEVEL_PROFILES: Readonly<Record<V3PromptLevelId, string>> = {
  N5: 'National 5 Computing Science. Require explicit fundamental logic, standard pseudocode steps, basic database operations, data representation, and exact SQA terminology where the rubric requires it. Accept harmless spelling or syntax slips, but never infer missing labels, calculations, loop updates, or algorithm steps.',
  H: 'Higher Computing Science. Require precise terminology, correct data structures, array and record references, exact trace logic, database joins, calculated fields, and complete software or web design relationships. Do not infer a structural link, current array position, update, condition, or output that is not shown.',
  AH: 'Advanced Higher Computing Science. Require explicit technical precision across OOP, databases, SQL, web systems, algorithms, and advanced design. Withhold a mark when inheritance, class relationships, SQL operations, parameters, or other required structure are incomplete or merely implied.',
}

const PROMPT_LEVEL_VALUES: Readonly<Record<V3PromptLevelId, string>> = {
  N5: 'N5',
  H: 'higher',
  AH: 'AH',
}

const normalizeLevelId = (value: string): V3PromptLevelId | null => {
  const normalized = value
    .trim()
    .toUpperCase()
    .replace(/[\s_-]+/g, '')
  if (normalized === 'N5' || normalized === 'NATIONAL5') return 'N5'
  if (normalized === 'H' || normalized === 'HIGHER') return 'H'
  if (normalized === 'AH' || normalized === 'ADVANCEDHIGHER') return 'AH'
  return null
}

const dedupe = (items: string[]) => [...new Set(items)]

export const extractAtomicMarkingItems = (expectedResponse: string) => {
  const items = expectedResponse
    .replaceAll('·', '•')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith('•'))
    .map((line) =>
      line
        .slice(1)
        .trim()
        .replace(/[ ;,.]+$/g, '')
    )
    .filter(Boolean)
  if (items.length > 0) return dedupe(items)

  if (expectedResponse.includes('|')) {
    const cells = expectedResponse
      .split('|')
      .map((cell) => cell.replace(/\s+/g, ' ').trim())
      .filter((cell) => cell && !/^-+$/.test(cell))
    if (cells.length > 0) return dedupe(cells)
  }

  const normalized = expectedResponse.replace(/\s+/g, ' ').trim()
  return normalized ? [normalized] : []
}

const extractGuidanceRules = (text: string, prefixes: readonly string[]) =>
  dedupe(
    text
      .split(/[\r\n]+|(?<=[.;])\s+/)
      .map((fragment) => fragment.replace(/\s+/g, ' ').replace(/^[ ;]+|[ ;]+$/g, ''))
      .filter((fragment) => {
        const lowered = fragment.toLowerCase()
        return fragment.length > 0 && prefixes.some((prefix) => lowered.startsWith(prefix))
      })
  )

export const extractDependencyNotes = (expectedResponse: string, additionalGuidance: string) => {
  const keywords = [
    'only award',
    'must',
    'required',
    'within',
    'using data structure',
    'current',
    'depends',
    'if ',
  ]
  const notes = additionalGuidance
    .split(/[\r\n]+|(?<=[.;])\s+/)
    .map((fragment) => fragment.replace(/\s+/g, ' ').replace(/^[ ;]+|[ ;]+$/g, ''))
    .filter((fragment) => {
      const lowered = fragment.toLowerCase()
      return fragment.length > 0 && keywords.some((keyword) => lowered.includes(keyword))
    })

  for (const item of extractAtomicMarkingItems(expectedResponse)) {
    const lowered = item.toLowerCase()
    if (
      [' using ', ' within ', ' at position ', ' from ('].some((word) => lowered.includes(word))
    ) {
      notes.push(`Treat as one complete requirement: ${item}`)
    }
  }
  return dedupe(notes)
}

const recursivelySortObject = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(recursivelySortObject)
  if (typeof value !== 'object' || value === null) return value
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, nested]) => [key, recursivelySortObject(nested)])
  )
}

export const resolveV3PromptLevel = (selectedLevelId: string, questionLevelId?: string | null) => {
  const selectedLevel = normalizeLevelId(selectedLevelId)
  if (!selectedLevel)
    throw new Error(`Unsupported marking level: ${selectedLevelId || '(missing)'}.`)

  const questionLevel = questionLevelId ? normalizeLevelId(questionLevelId) : null
  if (!questionLevel) throw new Error('The selected question is missing a supported marking level.')
  if (questionLevel !== selectedLevel) {
    throw new Error(
      `Question level ${questionLevelId} does not match selected paper level ${selectedLevelId}.`
    )
  }
  return selectedLevel
}

export const buildV3MarkingPrompts = (input: {
  selectedLevelId: string
  question: MarkingQuestionInfo
  answerText: string
}) => {
  const levelId = resolveV3PromptLevel(input.selectedLevelId, input.question.levelId)
  const expectedResponse = input.question.expectedResponse ?? ''
  const additionalGuidance = input.question.additionalGuidance ?? ''
  const markingMaterial = {
    level: PROMPT_LEVEL_VALUES[levelId],
    level_profile: LEVEL_PROFILES[levelId],
    question_id: input.question.questionId,
    max_mark: input.question.maxMark,
    question_context: input.question.questionContext ?? '',
    description: input.question.description ?? '',
    course_subsection: input.question.courseSubsection ?? '',
    question_text: input.question.questionText ?? '',
    context: input.question.context ?? '',
    extra_context: input.question.extraContext ?? null,
    expected_response: expectedResponse,
    additional_guidance: additionalGuidance,
    atomic_marking_items:
      input.question.atomicMarkingItems ?? extractAtomicMarkingItems(expectedResponse),
    explicit_non_accepts:
      input.question.explicitNonAccepts ??
      extractGuidanceRules(additionalGuidance, [
        'do not accept',
        'do not award',
        'must not',
        'incorrect',
      ]),
    authoritative_notes:
      input.question.authoritativeNotes ??
      extractGuidanceRules(additionalGuidance, [
        'accept',
        'allow',
        'award',
        'ignore',
        'do not double penalise',
        'running total',
        'number of loop iterations',
      ]),
    dependency_notes:
      input.question.dependencyNotes ??
      extractDependencyNotes(expectedResponse, additionalGuidance),
    answer_template_optional: input.question.answerTemplateMd ?? null,
  }
  const materialJson = JSON.stringify(recursivelySortObject(markingMaterial), null, 2)
  const pair = V3_PROMPTS[levelId]
  return {
    levelId,
    systemPrompt: pair.system,
    userPrompt: pair.user
      .replace('{{MARKING_MATERIAL_JSON}}', materialJson)
      .replace('{{STUDENT_ANSWER}}', input.answerText),
  }
}
