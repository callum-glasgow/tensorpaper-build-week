import Dexie, { type Table } from 'dexie'

const DATA_URL_TEXT_MIME_TYPE = 'application/x.tensorpaper-data-url'

export type PaperAttemptSummary = {
  id: string
  groupKey: string
  subjectId: string
  levelId: string
  modeId: string
  paperId: string
  label: string
  questionLockLeafId: string | null
  pinnedAt: number | null
  createdAt: number
  updatedAt: number
  lastActivityAt: number
  finishedAt: number | null
  lastLeafId: string | null
  totalLeafQuestions: number
  totalMarks: number
  submittedCount: number
  achievedMarks: number
}

export type PaperAttemptDetail = {
  summaryId: string
  itemId: string
  answer: string
  answerKind: 'text' | 'image' | 'audio'
  submitted: boolean
  submittedAt: number
  status: 'loading' | 'done'
  startedAt: number
  estimatedMark: number
  feedback: string
  safetyPassed: boolean
  markingId: string | null
  answerImageWebpDataUrl?: string | null
  answerAudioOpusDataUrl?: string | null
  answerAudioDurationSeconds?: number | null
  verifiedMark?: number | null
  verificationJustification?: string | null
  humanVerifiedAt?: number | null
  humanVerificationSource?: 'thumbs_up' | 'manual' | null
}

export type PaperAttemptImage = {
  summaryId: string
  itemId: string
  blob: Blob
  mimeType: string
  updatedAt: number
}

export type PaperAttemptAudio = {
  summaryId: string
  itemId: string
  blob: Blob
  mimeType: string
  durationSeconds: number
  updatedAt: number
}

export type MetaRecord = {
  key: string
  value: string
  updatedAt: number
}

export type StorageNotice =
  | { type: 'versionchange'; message: string; at: number }
  | { type: 'blocked'; message: string; at: number }

type StorageNoticeListener = (notice: StorageNotice) => void

const storageNoticeListeners = new Set<StorageNoticeListener>()

export const subscribeToStorageNotices = (listener: StorageNoticeListener) => {
  storageNoticeListeners.add(listener)
  return () => {
    storageNoticeListeners.delete(listener)
  }
}

const emitStorageNotice = (notice: StorageNotice) => {
  for (const listener of storageNoticeListeners) {
    listener(notice)
  }
}

export class PastpaperDb extends Dexie {
  attemptSummaries!: Table<PaperAttemptSummary, string>
  attemptDetails!: Table<PaperAttemptDetail, [string, string]>
  attemptImages!: Table<PaperAttemptImage, [string, string]>
  attemptAudios!: Table<PaperAttemptAudio, [string, string]>
  meta!: Table<MetaRecord, string>

  constructor(dbName: string) {
    super(dbName)

    this.version(1).stores({
      attemptSummaries: 'id, groupKey, updatedAt, lastActivityAt, [groupKey+lastActivityAt]',
      attemptDetails: '[summaryId+itemId], summaryId, itemId, submittedAt',
      meta: 'key',
    })

    this.version(2).stores({
      attemptSummaries:
        'id, groupKey, pinnedAt, updatedAt, lastActivityAt, [groupKey+lastActivityAt]',
      attemptDetails: '[summaryId+itemId], summaryId, itemId, submittedAt',
      meta: 'key',
    })

    this.version(3)
      .stores({
        attemptSummaries:
          'id, groupKey, pinnedAt, updatedAt, lastActivityAt, [groupKey+lastActivityAt]',
        attemptDetails: '[summaryId+itemId], summaryId, itemId, submittedAt',
        meta: 'key',
      })
      .upgrade(async (tx) => {
        await tx
          .table('attemptSummaries')
          .toCollection()
          .modify((summary: Record<string, unknown>) => {
            if (!('questionLockLeafId' in summary)) {
              summary.questionLockLeafId = null
            }
          })
      })

    this.version(4)
      .stores({
        attemptSummaries:
          'id, groupKey, pinnedAt, updatedAt, lastActivityAt, [groupKey+lastActivityAt]',
        attemptDetails: '[summaryId+itemId], summaryId, itemId, submittedAt',
        meta: 'key',
      })
      .upgrade(async (tx) => {
        await tx
          .table('attemptDetails')
          .toCollection()
          .modify((detail: Record<string, unknown>) => {
            if (!('answerKind' in detail)) {
              detail.answerKind = 'text'
            }
            if (!('safetyPassed' in detail)) {
              detail.safetyPassed = true
            }
            if (!('markingId' in detail)) {
              detail.markingId = null
            }
          })
      })

    this.version(5)
      .stores({
        attemptSummaries:
          'id, groupKey, pinnedAt, updatedAt, lastActivityAt, [groupKey+lastActivityAt]',
        attemptDetails: '[summaryId+itemId], summaryId, itemId, submittedAt',
        meta: 'key',
      })
      .upgrade(async (tx) => {
        await tx
          .table('attemptDetails')
          .toCollection()
          .modify((detail: Record<string, unknown>) => {
            if (!('answerImageWebpDataUrl' in detail)) {
              detail.answerImageWebpDataUrl = null
            }
          })
      })

    this.version(6)
      .stores({
        attemptSummaries:
          'id, groupKey, pinnedAt, updatedAt, lastActivityAt, [groupKey+lastActivityAt]',
        attemptDetails: '[summaryId+itemId], summaryId, itemId, submittedAt',
        meta: 'key',
      })
      .upgrade(async (tx) => {
        await tx
          .table('attemptDetails')
          .toCollection()
          .modify((detail: Record<string, unknown>) => {
            if (!('verifiedMark' in detail)) {
              detail.verifiedMark = null
            }
            if (!('verificationJustification' in detail)) {
              detail.verificationJustification = null
            }
            if (!('humanVerifiedAt' in detail)) {
              detail.humanVerifiedAt = null
            }
            if (!('humanVerificationSource' in detail)) {
              detail.humanVerificationSource = null
            }
          })
      })

    this.version(7)
      .stores({
        attemptSummaries:
          'id, groupKey, pinnedAt, updatedAt, lastActivityAt, [groupKey+lastActivityAt]',
        attemptDetails: '[summaryId+itemId], summaryId, itemId, submittedAt',
        attemptImages: '[summaryId+itemId], summaryId, updatedAt',
        meta: 'key',
      })
      .upgrade(async (tx) => {
        const detailsTable = tx.table('attemptDetails')
        const imagesTable = tx.table('attemptImages')
        const details = (await detailsTable.toArray()) as Record<string, unknown>[]
        for (const detail of details) {
          const dataUrl =
            typeof detail.answerImageWebpDataUrl === 'string' ? detail.answerImageWebpDataUrl : ''
          const summaryId = typeof detail.summaryId === 'string' ? detail.summaryId : null
          const itemId = typeof detail.itemId === 'string' ? detail.itemId : null
          if (!summaryId || !itemId) {
            continue
          }

          if (!dataUrl.startsWith('data:')) {
            await detailsTable.update([summaryId, itemId], { answerImageWebpDataUrl: null })
            continue
          }

          const commaIndex = dataUrl.indexOf(',')
          const header = dataUrl.slice(0, commaIndex)
          const base64 = dataUrl.slice(commaIndex + 1)
          const mimeType = /^data:([^;]+);base64$/i.exec(header)?.[1] ?? 'image/webp'
          let blob: Blob
          let storedMimeType = mimeType
          try {
            if (base64.length % 4 !== 0) {
              throw new Error('Unpadded base64 is preserved as text.')
            }
            const binary = atob(base64)
            const bytes = new Uint8Array(binary.length)
            for (let index = 0; index < binary.length; index += 1) {
              bytes[index] = binary.charCodeAt(index)
            }
            blob = new Blob([bytes], { type: mimeType })
          } catch {
            storedMimeType = DATA_URL_TEXT_MIME_TYPE
            blob = new Blob([dataUrl], { type: storedMimeType })
          }

          await imagesTable.put({
            summaryId,
            itemId,
            blob,
            mimeType: storedMimeType,
            updatedAt: Date.now(),
          })
          await detailsTable.update([summaryId, itemId], { answerImageWebpDataUrl: null })
        }
      })

    this.version(8)
      .stores({
        attemptSummaries:
          'id, groupKey, pinnedAt, updatedAt, lastActivityAt, [groupKey+lastActivityAt]',
        attemptDetails: '[summaryId+itemId], summaryId, itemId, submittedAt',
        attemptImages: '[summaryId+itemId], summaryId, updatedAt',
        attemptAudios: '[summaryId+itemId], summaryId, updatedAt',
        meta: 'key',
      })
      .upgrade(async (tx) => {
        await tx
          .table('attemptDetails')
          .toCollection()
          .modify((detail: Record<string, unknown>) => {
            if (!('answerAudioOpusDataUrl' in detail)) {
              detail.answerAudioOpusDataUrl = null
            }
            if (!('answerAudioDurationSeconds' in detail)) {
              detail.answerAudioDurationSeconds = null
            }
          })
      })
  }
}

export const getDbName = () => (import.meta.env.DEV ? 'tensorpaper-dev' : 'tensorpaper')

export const db = new PastpaperDb(getDbName())

db.on('versionchange', () => {
  db.close()
  emitStorageNotice({
    type: 'versionchange',
    at: Date.now(),
    message: 'A new version of this app is open in another tab. Reload this tab to continue.',
  })
})

db.on('blocked', () => {
  emitStorageNotice({
    type: 'blocked',
    at: Date.now(),
    message:
      'Database upgrade is blocked by another tab. Close other tabs for this site and reload.',
  })
})
