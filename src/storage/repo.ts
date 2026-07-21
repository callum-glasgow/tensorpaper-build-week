import Dexie from 'dexie'

import {
  db,
  getDbName,
  type PaperAttemptAudio,
  type PaperAttemptDetail,
  type PaperAttemptImage,
  type PaperAttemptSummary,
} from '@/storage/db'
import type { LeafQuestion, RunnerSelection } from '@/lib/types'

const STORAGE_OPEN_TIMEOUT_MS = 7000
const STORAGE_OPEN_TIMEOUT_MESSAGE =
  'Saved attempts are taking too long to load. Close other tabs for this site and reload.'
const DATA_URL_TEXT_MIME_TYPE = 'application/x.tensorpaper-data-url'

const withTimeout = async <T>(promise: Promise<T>, timeoutMs: number, timeoutMessage: string) => {
  let timeoutId: ReturnType<typeof setTimeout> | null = null
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = globalThis.setTimeout(() => {
      reject(new Error(timeoutMessage))
    }, timeoutMs)
  })

  try {
    return (await Promise.race([promise, timeoutPromise])) as T
  } finally {
    if (timeoutId !== null) {
      globalThis.clearTimeout(timeoutId)
    }
  }
}

const ensureDbReady = async () => {
  if (db.isOpen()) {
    return
  }
  await withTimeout(db.open(), STORAGE_OPEN_TIMEOUT_MS, STORAGE_OPEN_TIMEOUT_MESSAGE)
}

export const makeAttemptGroupKey = (selection: RunnerSelection) =>
  `${selection.subjectId}::${selection.levelId}::${selection.modeId}::${selection.paperId}`

export type CreateAttemptInput = {
  groupKey: string
  subjectId: string
  levelId: string
  modeId: string
  paperId: string
  label: string
  questionLockLeafId?: string | null
  totalLeafQuestions: number
  totalMarks: number
}

export type UpsertAttemptDetailInput = Omit<PaperAttemptDetail, 'summaryId' | 'itemId'>

export type UpdateDetailVerificationInput = Pick<
  PaperAttemptDetail,
  'verifiedMark' | 'verificationJustification' | 'humanVerifiedAt' | 'humanVerificationSource'
>

const effectiveMarkForDetail = (
  detail: Pick<PaperAttemptDetail, 'estimatedMark' | 'verifiedMark'>
) => detail.verifiedMark ?? detail.estimatedMark ?? 0

const isSummaryComplete = (summary: PaperAttemptSummary) =>
  summary.totalLeafQuestions <= 0 || summary.submittedCount >= summary.totalLeafQuestions

const parseDataUrlBlob = (dataUrl: string) => {
  const match = /^data:([^,]+);base64,(.+)$/i.exec(dataUrl.trim())
  if (!match) return null

  const [, mimeType, base64] = match
  let binary = ''
  try {
    if (base64.length % 4 !== 0) {
      throw new Error('Unpadded base64 is preserved as text.')
    }
    binary = globalThis.atob(base64)
  } catch {
    return {
      blob: new Blob([dataUrl], { type: DATA_URL_TEXT_MIME_TYPE }),
      mimeType: DATA_URL_TEXT_MIME_TYPE,
    }
  }
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index)
  }
  return {
    blob: new Blob([bytes], { type: mimeType }),
    mimeType,
  }
}

const blobToDataUrl = async (image: PaperAttemptImage | undefined) => {
  if (!image) return null
  if (image.mimeType === DATA_URL_TEXT_MIME_TYPE) {
    return image.blob.text()
  }
  const buffer = await image.blob.arrayBuffer()
  const bytes = new Uint8Array(buffer)
  const chunkSize = 0x8000
  let binary = ''
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize))
  }
  return `data:${image.mimeType};base64,${globalThis.btoa(binary)}`
}

const stripInlineImage = (detail: PaperAttemptDetail): PaperAttemptDetail => ({
  ...detail,
  answerImageWebpDataUrl: null,
})

const stripInlineMedia = (detail: PaperAttemptDetail): PaperAttemptDetail => ({
  ...stripInlineImage(detail),
  answerAudioOpusDataUrl: null,
})

const persistDetailImage = async (
  summaryId: string,
  itemId: string,
  dataUrl: string | null | undefined
) => {
  if (!dataUrl) {
    await db.attemptImages.delete([summaryId, itemId])
    return
  }

  const image = parseDataUrlBlob(dataUrl)
  if (!image) {
    await db.attemptImages.delete([summaryId, itemId])
    return
  }

  await db.attemptImages.put({
    summaryId,
    itemId,
    blob: image.blob,
    mimeType: image.mimeType,
    updatedAt: Date.now(),
  })
}

const hydrateDetailImage = async (detail: PaperAttemptDetail | undefined) => {
  if (!detail) return undefined
  const image = await db.attemptImages.get([detail.summaryId, detail.itemId])
  if (!image && detail.answerImageWebpDataUrl) {
    return detail
  }
  return {
    ...detail,
    answerImageWebpDataUrl: await blobToDataUrl(image),
  }
}

const persistDetailAudio = async (
  summaryId: string,
  itemId: string,
  dataUrl: string | null | undefined,
  durationSeconds: number | null | undefined
) => {
  if (!dataUrl) {
    await db.attemptAudios.delete([summaryId, itemId])
    return
  }

  const audio = parseDataUrlBlob(dataUrl)
  if (!audio) {
    await db.attemptAudios.delete([summaryId, itemId])
    return
  }

  await db.attemptAudios.put({
    summaryId,
    itemId,
    blob: audio.blob,
    mimeType: audio.mimeType,
    durationSeconds: durationSeconds ?? 0,
    updatedAt: Date.now(),
  })
}

const blobToAudioDataUrl = async (audio: PaperAttemptAudio | undefined) => {
  if (!audio) return null
  if (audio.mimeType === DATA_URL_TEXT_MIME_TYPE) {
    return audio.blob.text()
  }
  const buffer = await audio.blob.arrayBuffer()
  const bytes = new Uint8Array(buffer)
  const chunkSize = 0x8000
  let binary = ''
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize))
  }
  return `data:${audio.mimeType};base64,${globalThis.btoa(binary)}`
}

const hydrateDetailAudio = async (detail: PaperAttemptDetail | undefined) => {
  if (!detail) return undefined
  const audio = await db.attemptAudios.get([detail.summaryId, detail.itemId])
  if (!audio && detail.answerAudioOpusDataUrl) {
    return detail
  }
  return {
    ...detail,
    answerAudioOpusDataUrl: await blobToAudioDataUrl(audio),
    answerAudioDurationSeconds: audio?.durationSeconds ?? detail.answerAudioDurationSeconds ?? null,
  }
}

const hydrateDetailMedia = async (detail: PaperAttemptDetail | undefined) => {
  return hydrateDetailAudio(await hydrateDetailImage(detail))
}

const normalizeFinishedState = async (summary: PaperAttemptSummary) => {
  if (summary.finishedAt === null || isSummaryComplete(summary)) {
    return summary
  }

  await db.attemptSummaries.update(summary.id, {
    finishedAt: null,
    updatedAt: Date.now(),
  })

  return {
    ...summary,
    finishedAt: null,
  }
}

export const createSummary = async (input: CreateAttemptInput) => {
  await ensureDbReady()
  const now = Date.now()
  const id = globalThis.crypto?.randomUUID?.() ?? `attempt_${now}`

  const summary: PaperAttemptSummary = {
    id,
    groupKey: input.groupKey,
    subjectId: input.subjectId,
    levelId: input.levelId,
    modeId: input.modeId,
    paperId: input.paperId,
    label: input.label,
    questionLockLeafId: input.questionLockLeafId ?? null,
    pinnedAt: null,
    createdAt: now,
    updatedAt: now,
    lastActivityAt: now,
    finishedAt: null,
    lastLeafId: null,
    totalLeafQuestions: input.totalLeafQuestions,
    totalMarks: input.totalMarks,
    submittedCount: 0,
    achievedMarks: 0,
  }

  await db.attemptSummaries.add(summary)
  return id
}

export const markSummaryFinished = async (summaryId: string) => {
  await ensureDbReady()
  const summary = await db.attemptSummaries.get(summaryId)
  if (!summary) {
    throw new Error('Attempt summary not found.')
  }

  const now = Date.now()
  await db.attemptSummaries.update(summaryId, {
    finishedAt: now,
    updatedAt: now,
    lastActivityAt: now,
  })
}

export const getSummary = async (summaryId: string) => {
  await ensureDbReady()
  return db.attemptSummaries.get(summaryId)
}

export const getDetail = async (summaryId: string, itemId: string) => {
  await ensureDbReady()
  return hydrateDetailMedia(await db.attemptDetails.get([summaryId, itemId]))
}

export const listSummariesMostRecent = async (limit = 50) => {
  await ensureDbReady()
  return Promise.all(
    (await db.attemptSummaries.orderBy('lastActivityAt').reverse().limit(limit).toArray()).map(
      (summary) => normalizeFinishedState(summary)
    )
  )
}

export const setSummaryPinned = async (summaryId: string, pinned: boolean) => {
  await ensureDbReady()
  const now = Date.now()
  await db.attemptSummaries.update(summaryId, {
    pinnedAt: pinned ? now : null,
    updatedAt: now,
  })
}

export const deleteSummary = async (summaryId: string) => {
  await ensureDbReady()
  const detailsTable = db.attemptDetails
  const imagesTable = db.attemptImages
  const audiosTable = db.attemptAudios
  const summariesTable = db.attemptSummaries

  await db.transaction('rw', summariesTable, detailsTable, imagesTable, audiosTable, async () => {
    await detailsTable.where('summaryId').equals(summaryId).delete()
    await imagesTable.where('summaryId').equals(summaryId).delete()
    await audiosTable.where('summaryId').equals(summaryId).delete()
    await summariesTable.delete(summaryId)
  })
}

export const listSummariesByGroup = async (groupKey: string, limit = 50) => {
  await ensureDbReady()
  return db.attemptSummaries
    .where('[groupKey+lastActivityAt]')
    .between([groupKey, Dexie.minKey], [groupKey, Dexie.maxKey])
    .reverse()
    .limit(limit)
    .toArray()
}

export const listDetailsForSummary = async (summaryId: string) => {
  await ensureDbReady()
  const details = await db.attemptDetails.where('summaryId').equals(summaryId).toArray()
  return Promise.all(
    details.map((detail) => hydrateDetailMedia(detail) as Promise<PaperAttemptDetail>)
  )
}

export const exportAllAttempts = async () => {
  await ensureDbReady()
  const summaries = await db.attemptSummaries.toArray()
  const details = await Promise.all(
    (await db.attemptDetails.toArray()).map(
      (detail) => hydrateDetailMedia(detail) as Promise<PaperAttemptDetail>
    )
  )

  return { summaries, details }
}

export const importAttempts = async (input: {
  summaries: PaperAttemptSummary[]
  details: PaperAttemptDetail[]
}) => {
  await ensureDbReady()
  const now = Date.now()
  const summariesTable = db.attemptSummaries
  const detailsTable = db.attemptDetails
  const imagesTable = db.attemptImages
  const audiosTable = db.attemptAudios
  const idMap = new Map<string, string>()
  const detailsBySummaryId = new Map<string, PaperAttemptDetail[]>()

  for (const detail of input.details) {
    const bucket = detailsBySummaryId.get(detail.summaryId) ?? []
    bucket.push(detail)
    detailsBySummaryId.set(detail.summaryId, bucket)
  }

  await db.transaction('rw', summariesTable, detailsTable, imagesTable, audiosTable, async () => {
    for (const summary of input.summaries) {
      const nextId = globalThis.crypto?.randomUUID?.() ?? `attempt_import_${now}_${idMap.size}`
      idMap.set(summary.id, nextId)

      const mappedDetails = detailsBySummaryId.get(summary.id) ?? []
      const submittedDetails = mappedDetails.filter((detail) => detail.submitted)
      const achievedMarks = submittedDetails.reduce(
        (sum, detail) => sum + effectiveMarkForDetail(detail),
        0
      )
      const lastDetail = mappedDetails
        .slice()
        .sort((a, b) => (b.submittedAt || b.startedAt) - (a.submittedAt || a.startedAt))[0]

      await summariesTable.put({
        ...summary,
        id: nextId,
        submittedCount: submittedDetails.length,
        achievedMarks: Math.max(0, achievedMarks),
        lastLeafId: lastDetail?.itemId ?? summary.lastLeafId ?? null,
        updatedAt: now,
        lastActivityAt: now,
        finishedAt:
          summary.finishedAt !== null && submittedDetails.length >= summary.totalLeafQuestions
            ? summary.finishedAt
            : null,
      })
    }

    for (const detail of input.details) {
      const summaryId = idMap.get(detail.summaryId)
      if (!summaryId) {
        continue
      }
      await detailsTable.put(stripInlineMedia({ ...detail, summaryId }))
      await persistDetailImage(summaryId, detail.itemId, detail.answerImageWebpDataUrl)
      await persistDetailAudio(
        summaryId,
        detail.itemId,
        detail.answerAudioOpusDataUrl,
        detail.answerAudioDurationSeconds
      )
    }
  })

  return {
    importedAttempts: input.summaries.length,
    importedDetails: input.details.length,
  }
}

export const upsertDetail = async (
  summaryId: string,
  itemId: string,
  detail: UpsertAttemptDetailInput
) => {
  await ensureDbReady()
  const now = Date.now()
  const detailsTable = db.attemptDetails
  const imagesTable = db.attemptImages
  const audiosTable = db.attemptAudios
  const summariesTable = db.attemptSummaries

  await db.transaction('rw', summariesTable, detailsTable, imagesTable, audiosTable, async () => {
    const prev = await detailsTable.get([summaryId, itemId])
    const next: PaperAttemptDetail = { ...detail, summaryId, itemId }

    await detailsTable.put(stripInlineMedia(next))
    await persistDetailImage(summaryId, itemId, detail.answerImageWebpDataUrl)
    await persistDetailAudio(
      summaryId,
      itemId,
      detail.answerAudioOpusDataUrl,
      detail.answerAudioDurationSeconds
    )

    const prevSubmitted = prev?.submitted ?? false
    const nextSubmitted = next.submitted
    const prevMarks = prev?.submitted ? effectiveMarkForDetail(prev) : 0
    const nextMarks = nextSubmitted ? effectiveMarkForDetail(next) : 0

    const deltaSubmitted = (nextSubmitted ? 1 : 0) - (prevSubmitted ? 1 : 0)
    const deltaMarks = nextMarks - prevMarks

    const existing = await summariesTable.get(summaryId)
    if (!existing) {
      throw new Error('Attempt summary not found.')
    }

    await summariesTable.update(summaryId, {
      submittedCount: Math.max(0, existing.submittedCount + deltaSubmitted),
      achievedMarks: Math.max(0, existing.achievedMarks + deltaMarks),
      updatedAt: now,
      lastActivityAt: now,
      lastLeafId: itemId,
    })
  })
}

export const updateDetailVerification = async (
  summaryId: string,
  itemId: string,
  verification: UpdateDetailVerificationInput
) => {
  await ensureDbReady()
  const now = Date.now()
  const detailsTable = db.attemptDetails
  const imagesTable = db.attemptImages
  const audiosTable = db.attemptAudios
  const summariesTable = db.attemptSummaries

  await db.transaction('rw', summariesTable, detailsTable, imagesTable, audiosTable, async () => {
    const prev = await detailsTable.get([summaryId, itemId])
    if (!prev) {
      throw new Error('Attempt detail not found.')
    }

    const next: PaperAttemptDetail = {
      ...prev,
      ...verification,
    }

    await detailsTable.put(next)

    const prevMarks = prev.submitted ? effectiveMarkForDetail(prev) : 0
    const nextMarks = next.submitted ? effectiveMarkForDetail(next) : 0
    const deltaMarks = nextMarks - prevMarks

    const existing = await summariesTable.get(summaryId)
    if (!existing) {
      throw new Error('Attempt summary not found.')
    }

    await summariesTable.update(summaryId, {
      achievedMarks: Math.max(0, existing.achievedMarks + deltaMarks),
      updatedAt: now,
      lastActivityAt: now,
      lastLeafId: itemId,
    })
  })
}

export const deleteDetail = async (summaryId: string, itemId: string) => {
  await ensureDbReady()
  const now = Date.now()
  const detailsTable = db.attemptDetails
  const imagesTable = db.attemptImages
  const audiosTable = db.attemptAudios
  const summariesTable = db.attemptSummaries

  await db.transaction('rw', summariesTable, detailsTable, imagesTable, audiosTable, async () => {
    const prev = await detailsTable.get([summaryId, itemId])
    if (!prev) {
      return
    }

    await detailsTable.delete([summaryId, itemId])
    await imagesTable.delete([summaryId, itemId])
    await audiosTable.delete([summaryId, itemId])

    const prevSubmitted = prev.submitted
    const prevMarks = prevSubmitted ? effectiveMarkForDetail(prev) : 0

    const existing = await summariesTable.get(summaryId)
    if (!existing) {
      throw new Error('Attempt summary not found.')
    }

    await summariesTable.update(summaryId, {
      submittedCount: Math.max(0, existing.submittedCount - (prevSubmitted ? 1 : 0)),
      achievedMarks: Math.max(0, existing.achievedMarks - prevMarks),
      updatedAt: now,
      lastActivityAt: now,
      lastLeafId: itemId,
    })
  })
}

export const storageEstimate = async () => {
  const estimate = await navigator.storage?.estimate?.()
  if (!estimate) {
    return null
  }
  const usage = estimate.usage ?? 0
  const quota = estimate.quota ?? 0
  return {
    usage,
    quota,
    usageRatio: quota > 0 ? usage / quota : null,
  }
}

export const devResetDb = async () => {
  if (!import.meta.env.DEV) {
    throw new Error('devResetDb is only available in development.')
  }
  const name = getDbName()
  db.close()
  await Dexie.delete(name)
}

const DEV_SEED_VERSION = 1

export const seedDevData = async () => {
  if (!import.meta.env.DEV) {
    return
  }

  const now = Date.now()
  const groupKey = 'seed::demo'
  const attemptId = await createSummary({
    groupKey,
    subjectId: 'seed',
    levelId: 'demo',
    modeId: 'demo',
    paperId: 'demo',
    label: 'Seeded demo attempt',
    totalLeafQuestions: 3,
    totalMarks: 10,
  })

  await upsertDetail(attemptId, '1a', {
    answer: 'Seeded answer',
    answerKind: 'text',
    submitted: true,
    submittedAt: now,
    status: 'done',
    startedAt: now,
    estimatedMark: 2,
    feedback: 'Seeded feedback',
    safetyPassed: true,
    markingId: null,
  })

  await upsertDetail(attemptId, '1b', {
    answer: 'Another seeded answer',
    answerKind: 'text',
    submitted: true,
    submittedAt: now,
    status: 'done',
    startedAt: now,
    estimatedMark: 3,
    feedback: 'More seeded feedback',
    safetyPassed: true,
    markingId: null,
  })
}

export const ensureDevSeeded = async () => {
  if (!import.meta.env.DEV) {
    return
  }
  await ensureDbReady()

  const seedKey = 'seedVersion'
  const stored = await db.meta.get(seedKey)
  const current = String(DEV_SEED_VERSION)

  if (stored?.value === current) {
    return
  }

  if (stored && stored.value !== current) {
    await devResetDb()
    await ensureDbReady()
    await seedDevData()
    await db.meta.put({ key: seedKey, value: current, updatedAt: Date.now() })
    return
  }

  const hasAnyData = (await db.attemptSummaries.count()) > 0
  if (!hasAnyData) {
    await seedDevData()
  }

  await db.meta.put({ key: seedKey, value: current, updatedAt: Date.now() })
}

export const getOrCreateActiveAttempt = async (input: {
  selection: RunnerSelection
  leafQuestions: LeafQuestion[]
  label: string
  preferAttemptId?: string | null
  questionLockLeafId?: string | null
}) => {
  await ensureDbReady()
  const groupKey = makeAttemptGroupKey(input.selection)

  if (input.preferAttemptId) {
    const stored = await db.attemptSummaries.get(input.preferAttemptId)
    const existing = stored ? await normalizeFinishedState(stored) : undefined
    if (existing && existing.groupKey === groupKey) {
      return existing
    }
  }

  const totalMarks = input.leafQuestions.reduce((sum, question) => sum + (question.maxMark ?? 0), 0)

  const attemptId = await createSummary({
    groupKey,
    subjectId: input.selection.subjectId,
    levelId: input.selection.levelId,
    modeId: input.selection.modeId,
    paperId: input.selection.paperId,
    label: input.label,
    questionLockLeafId: input.questionLockLeafId ?? null,
    totalLeafQuestions: input.leafQuestions.length,
    totalMarks,
  })

  const created = await db.attemptSummaries.get(attemptId)
  if (!created) {
    throw new Error('Failed to create attempt summary.')
  }
  return created
}
