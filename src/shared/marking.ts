export type MarkingQuestionInfo = {
  questionId: string
  levelId?: string | null
  maxMark: number
  questionContext?: string | null
  description?: string | null
  courseSubsection?: string | null
  expectedResponse?: string | null
  additionalGuidance?: string | null
  context?: string | null
  extraContext?: string | null
  questionText?: string | null
  answerTemplateMd?: string | null
  atomicMarkingItems?: string[] | null
  explicitNonAccepts?: string[] | null
  authoritativeNotes?: string[] | null
  dependencyNotes?: string[] | null
}

export type MarkingSelectionInfo = {
  subjectId: string
  levelId: string
  modeId: string
  paperId: string
}

export type MarkRequest =
  | {
      userId: string
      selection: MarkingSelectionInfo
      question: MarkingQuestionInfo
      answer: { type: 'text'; text: string }
    }
  | {
      userId: string
      selection: MarkingSelectionInfo
      question: MarkingQuestionInfo
      answer: { type: 'image'; dataUrl: string; filename?: string | null }
    }

export type MarkResponse = {
  markingId: string
  mark: number
  maxMark: number
  feedback: string
  safetyPassed: boolean
  answerKind: 'text' | 'image'
  storedAnswerText: string
  provider?: 'openai' | 'codex_cli'
  model?: string
  reasoningEffort?: 'none' | 'low' | 'medium'
}
