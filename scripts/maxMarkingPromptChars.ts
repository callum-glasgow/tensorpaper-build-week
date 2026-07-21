import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { buildV3MarkingPrompts } from '../src/marking/v3MarkingPrompt'
import type { MarkingQuestionInfo } from '../src/shared/marking'

type Capture = {
  file: string
  questionId: string
  systemChars: number
  userChars: number
  totalChars: number
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const isString = (value: unknown): value is string => typeof value === 'string'

const toOptionalString = (value: unknown): string | null | undefined => {
  if (value === undefined) return undefined
  if (value === null) return null
  return isString(value) ? value : undefined
}

const toQuestionInfo = (
  levelId: string | undefined,
  subquestion: Record<string, unknown>
): MarkingQuestionInfo | null => {
  const questionIdRaw = subquestion.question_id
  if (!isString(questionIdRaw) || !questionIdRaw.trim()) {
    return null
  }

  const maxMarkRaw = subquestion.max_mark
  const maxMark =
    typeof maxMarkRaw === 'number' && Number.isFinite(maxMarkRaw)
      ? Math.max(0, Math.floor(maxMarkRaw))
      : 0

  return {
    questionId: questionIdRaw,
    levelId: levelId ?? null,
    maxMark,
    expectedResponse: toOptionalString(subquestion.expected_response),
    additionalGuidance: toOptionalString(subquestion.additional_guidance),
    context: toOptionalString(subquestion.context),
    extraContext: toOptionalString(subquestion.extra_context),
    questionText: toOptionalString(subquestion.question_text),
    answerTemplateMd: toOptionalString(subquestion.answer_template_md),
  }
}

const walkJsonFiles = (root: string): string[] => {
  const out: string[] = []
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue
      const fullPath = join(dir, entry.name)
      if (entry.isDirectory()) {
        walk(fullPath)
        continue
      }
      if (entry.isFile() && entry.name.endsWith('.json')) {
        out.push(fullPath)
      }
    }
  }
  walk(root)
  return out
}

const run = async () => {
  const cwd = process.cwd()
  const jsonFiles = walkJsonFiles(join(cwd, 'public'))
  const captures: Capture[] = []
  const invalidFiles: string[] = []

  for (const file of jsonFiles) {
    let parsed: unknown
    try {
      parsed = JSON.parse(readFileSync(file, 'utf8')) as unknown
    } catch {
      invalidFiles.push(relative(cwd, file))
      continue
    }

    if (!isRecord(parsed)) continue
    const levelId = isString(parsed.level) ? parsed.level : undefined
    const questions = parsed.questions
    if (!Array.isArray(questions)) continue

    for (const question of questions) {
      if (!isRecord(question)) continue
      const subquestions = question.subquestions
      if (!Array.isArray(subquestions)) continue

      for (const subquestion of subquestions) {
        if (!isRecord(subquestion)) continue
        const info = toQuestionInfo(levelId, subquestion)
        if (!info) continue

        const captureMeta = {
          file: relative(cwd, file),
          questionId: info.questionId,
        }
        const prompts = buildV3MarkingPrompts({
          selectedLevelId: levelId ?? '',
          question: info,
          answerText: '',
        })
        captures.push({
          ...captureMeta,
          systemChars: prompts.systemPrompt.length,
          userChars: prompts.userPrompt.length,
          totalChars: prompts.systemPrompt.length + prompts.userPrompt.length,
        })
      }
    }
  }

  if (captures.length === 0) {
    console.log('No subquestions found in JSON files under public/.')
    if (invalidFiles.length > 0) {
      console.log(`Invalid JSON files skipped: ${invalidFiles.length}`)
    }
    return
  }

  let max = captures[0]
  for (const item of captures) {
    if (item.totalChars > max.totalChars) max = item
  }

  console.log(`Scanned JSON files: ${jsonFiles.length}`)
  console.log(`Scanned subquestions: ${captures.length}`)
  console.log('Metric: system prompt + user message chars (student answer text excluded)')
  console.log(`Max chars: ${max.totalChars}`)
  console.log(`Max location: ${max.file} :: ${max.questionId}`)
  console.log(`Breakdown: system=${max.systemChars}, user=${max.userChars}`)

  if (invalidFiles.length > 0) {
    console.log(`Invalid JSON files skipped: ${invalidFiles.length}`)
  }
}

await run()
