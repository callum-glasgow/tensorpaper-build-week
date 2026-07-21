import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'

import type { PaperAttemptDetail, PaperAttemptSummary } from '@/storage/db'
import { exportAllAttempts, importAttempts } from '@/storage/repo'

const TRANSFER_SCHEMA = 'tensorpaper.attempt-transfer'
const TRANSFER_VERSION = 1

type TransferAttempt = {
  summary: PaperAttemptSummary
  details: PaperAttemptDetail[]
}

type TransferPayload = {
  schema: typeof TRANSFER_SCHEMA
  version: typeof TRANSFER_VERSION
  exportedAt: string
  attempts: TransferAttempt[]
}

type TransferWorkerResponse =
  | { id: number; ok: true; type: 'zip'; buffer: ArrayBuffer }
  | { id: number; ok: true; type: 'unzip'; text: string }
  | { id: number; ok: false; error: string }

let transferWorker: Worker | null = null
let transferWorkerRequestId = 0
const transferWorkerRequests = new Map<
  number,
  {
    resolve: (response: TransferWorkerResponse) => void
    reject: (error: Error) => void
  }
>()

export type ImportAttemptsResult = {
  importedAttempts: number
  importedDetails: number
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const isString = (value: unknown): value is string => typeof value === 'string'

const numberOr = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback

const nullableNumber = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) ? value : null

const nullableString = (value: unknown) => (isString(value) ? value : null)

const normalizeSummary = (value: unknown): PaperAttemptSummary | null => {
  if (!isRecord(value)) return null
  const id = value.id
  const subjectId = value.subjectId
  const levelId = value.levelId
  const modeId = value.modeId
  const paperId = value.paperId
  if (!isString(id) || !isString(subjectId) || !isString(levelId)) return null
  if (!isString(modeId) || !isString(paperId)) return null

  const now = Date.now()
  const groupKey = isString(value.groupKey)
    ? value.groupKey
    : `${subjectId}::${levelId}::${modeId}::${paperId}`

  return {
    id,
    groupKey,
    subjectId,
    levelId,
    modeId,
    paperId,
    label: isString(value.label) ? value.label : `${subjectId} ${levelId} ${paperId}`,
    questionLockLeafId: nullableString(value.questionLockLeafId),
    pinnedAt: nullableNumber(value.pinnedAt),
    createdAt: numberOr(value.createdAt, now),
    updatedAt: numberOr(value.updatedAt, now),
    lastActivityAt: numberOr(value.lastActivityAt, numberOr(value.updatedAt, now)),
    finishedAt: nullableNumber(value.finishedAt),
    lastLeafId: nullableString(value.lastLeafId),
    totalLeafQuestions: Math.max(0, numberOr(value.totalLeafQuestions, 0)),
    totalMarks: Math.max(0, numberOr(value.totalMarks, 0)),
    submittedCount: Math.max(0, numberOr(value.submittedCount, 0)),
    achievedMarks: Math.max(0, numberOr(value.achievedMarks, 0)),
  }
}

const normalizeDetail = (summaryId: string, value: unknown): PaperAttemptDetail | null => {
  if (!isRecord(value)) return null
  const itemId = value.itemId
  if (!isString(itemId)) return null

  const now = Date.now()
  const answer = isString(value.answer) ? value.answer : ''
  const feedback = isString(value.feedback) ? value.feedback : ''
  const hasGeneratedResult =
    typeof value.estimatedMark === 'number' &&
    Number.isFinite(value.estimatedMark) &&
    feedback.trim().length > 0
  const submitted = hasGeneratedResult && value.submitted !== false
  const answerKind =
    value.answerKind === 'image' || value.answerKind === 'audio' ? value.answerKind : 'text'
  const humanVerificationSource =
    value.humanVerificationSource === 'thumbs_up' || value.humanVerificationSource === 'manual'
      ? value.humanVerificationSource
      : null

  return {
    summaryId,
    itemId,
    answer,
    answerKind,
    submitted,
    submittedAt: numberOr(value.submittedAt, numberOr(value.startedAt, now)),
    status: value.status === 'loading' && submitted ? 'loading' : 'done',
    startedAt: numberOr(value.startedAt, now),
    estimatedMark: submitted ? Math.max(0, numberOr(value.estimatedMark, 0)) : 0,
    feedback: submitted ? feedback : '',
    safetyPassed: typeof value.safetyPassed === 'boolean' ? value.safetyPassed : true,
    markingId: submitted ? nullableString(value.markingId) : null,
    answerImageWebpDataUrl: nullableString(value.answerImageWebpDataUrl),
    answerAudioOpusDataUrl: nullableString(value.answerAudioOpusDataUrl),
    answerAudioDurationSeconds: nullableNumber(value.answerAudioDurationSeconds),
    verifiedMark: submitted ? nullableNumber(value.verifiedMark) : null,
    verificationJustification: submitted ? nullableString(value.verificationJustification) : null,
    humanVerifiedAt: submitted ? nullableNumber(value.humanVerifiedAt) : null,
    humanVerificationSource: submitted ? humanVerificationSource : null,
  }
}

const normalizePayload = (value: unknown) => {
  const summaries: PaperAttemptSummary[] = []
  const details: PaperAttemptDetail[] = []

  if (Array.isArray(value)) {
    for (const item of value) {
      if (!isRecord(item)) continue
      const summary = normalizeSummary(item.summary ?? item)
      if (!summary) continue
      summaries.push(summary)
      const attemptDetails = Array.isArray(item.details) ? item.details : []
      for (const detail of attemptDetails) {
        const normalized = normalizeDetail(summary.id, detail)
        if (normalized) details.push(normalized)
      }
    }
    return { summaries, details }
  }

  if (!isRecord(value)) {
    throw new Error('Import file must contain TensorPaper attempt data.')
  }

  if (Array.isArray(value.attempts)) {
    return normalizePayload(value.attempts)
  }

  const rawSummaries = Array.isArray(value.summaries) ? value.summaries : []
  const rawDetails = Array.isArray(value.details) ? value.details : []
  const validSummaryIds = new Set<string>()

  for (const rawSummary of rawSummaries) {
    const summary = normalizeSummary(rawSummary)
    if (!summary) continue
    summaries.push(summary)
    validSummaryIds.add(summary.id)
  }

  for (const rawDetail of rawDetails) {
    if (!isRecord(rawDetail) || !isString(rawDetail.summaryId)) continue
    if (!validSummaryIds.has(rawDetail.summaryId)) continue
    const detail = normalizeDetail(rawDetail.summaryId, rawDetail)
    if (detail) details.push(detail)
  }

  return { summaries, details }
}

const getTransferWorker = () => {
  if (typeof window === 'undefined' || typeof Worker === 'undefined') {
    return null
  }

  if (transferWorker) {
    return transferWorker
  }

  transferWorker = new Worker(new URL('../workers/attemptTransfer.worker.ts', import.meta.url), {
    type: 'module',
  })
  transferWorker.onmessage = (event: MessageEvent<TransferWorkerResponse>) => {
    const response = event.data
    const pending = transferWorkerRequests.get(response.id)
    if (!pending) return
    transferWorkerRequests.delete(response.id)
    pending.resolve(response)
  }
  transferWorker.onerror = () => {
    for (const [id, pending] of transferWorkerRequests.entries()) {
      transferWorkerRequests.delete(id)
      pending.reject(new Error('Attempt transfer worker crashed.'))
    }
  }
  return transferWorker
}

const runTransferWorker = async (
  request:
    | { type: 'zip'; json: string }
    | {
        type: 'unzip'
        buffer: ArrayBuffer
      }
) => {
  const worker = getTransferWorker()
  if (!worker) return null

  const id = ++transferWorkerRequestId
  return await new Promise<TransferWorkerResponse>((resolve, reject) => {
    transferWorkerRequests.set(id, { resolve, reject })
    if (request.type === 'zip') {
      worker.postMessage({ id, type: request.type, json: request.json })
      return
    }
    worker.postMessage({ id, type: request.type, buffer: request.buffer }, [request.buffer])
  })
}

const zipTransferJson = async (json: string) => {
  const response = await runTransferWorker({ type: 'zip', json })
  if (response) {
    if (!response.ok) throw new Error(response.error)
    if (response.type !== 'zip')
      throw new Error('Attempt transfer worker returned invalid zip data.')
    return response.buffer
  }

  const zipped = zipSync({
    'tensorpaper-attempts.json': strToU8(json),
  })
  return new Uint8Array(zipped).buffer
}

const unzipTransferJson = async (buffer: ArrayBuffer) => {
  const response = await runTransferWorker({ type: 'unzip', buffer })
  if (response) {
    if (!response.ok) throw new Error(response.error)
    if (response.type !== 'unzip') {
      throw new Error('Attempt transfer worker returned invalid JSON data.')
    }
    return response.text
  }

  const archive = unzipSync(new Uint8Array(buffer))
  const jsonEntry = Object.entries(archive).find(([name]) => name.toLowerCase().endsWith('.json'))
  if (!jsonEntry) {
    throw new Error('Zip file does not contain a JSON transfer file.')
  }
  return strFromU8(jsonEntry[1])
}

const readTransferText = async (file: File) => {
  const lowerName = file.name.toLowerCase()
  if (!lowerName.endsWith('.zip')) {
    return await file.text()
  }

  return unzipTransferJson(await file.arrayBuffer())
}

export const exportAttemptsToZipBlob = async () => {
  const { summaries, details } = await exportAllAttempts()
  const detailsBySummaryId = new Map<string, PaperAttemptDetail[]>()
  for (const detail of details) {
    const bucket = detailsBySummaryId.get(detail.summaryId) ?? []
    bucket.push(detail)
    detailsBySummaryId.set(detail.summaryId, bucket)
  }

  const payload: TransferPayload = {
    schema: TRANSFER_SCHEMA,
    version: TRANSFER_VERSION,
    exportedAt: new Date().toISOString(),
    attempts: summaries.map((summary) => ({
      summary,
      details: detailsBySummaryId.get(summary.id) ?? [],
    })),
  }

  const json = JSON.stringify(payload, null, 2)
  return new Blob([await zipTransferJson(json)], { type: 'application/zip' })
}

export const importAttemptsFromFile = async (file: File): Promise<ImportAttemptsResult> => {
  const text = await readTransferText(file)
  const parsed = JSON.parse(text) as unknown
  const normalized = normalizePayload(parsed)

  if (normalized.summaries.length === 0) {
    throw new Error('No valid attempts were found in the import file.')
  }

  return await importAttempts(normalized)
}
