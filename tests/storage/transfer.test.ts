import { afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import Dexie from 'dexie'
import { IDBKeyRange, indexedDB } from 'fake-indexeddb'
import { strToU8, zipSync } from 'fflate'

import type { PaperAttemptDetail, PaperAttemptSummary } from '../../src/storage/db'

let db: typeof import('../../src/storage/db').db
let createSummary: typeof import('../../src/storage/repo').createSummary
let exportAllAttempts: typeof import('../../src/storage/repo').exportAllAttempts
let getDetail: typeof import('../../src/storage/repo').getDetail
let getSummary: typeof import('../../src/storage/repo').getSummary
let importAttemptsFromFile: typeof import('../../src/storage/transfer').importAttemptsFromFile
let exportAttemptsToZipBlob: typeof import('../../src/storage/transfer').exportAttemptsToZipBlob
let upsertDetail: typeof import('../../src/storage/repo').upsertDetail

const makeFile = (content: string, name = 'tensorpaper-attempts.json') =>
  new File([content], name, { type: 'application/json' })

const makeZipFile = (entries: Record<string, string>, name = 'tensorpaper-attempts.zip') => {
  const zipped = zipSync(
    Object.fromEntries(
      Object.entries(entries).map(([entryName, content]) => [entryName, strToU8(content)])
    )
  )
  const bytes = new Uint8Array(zipped)
  return new File([bytes.buffer], name, { type: 'application/zip' })
}

const makeSummary = (overrides: Partial<PaperAttemptSummary> = {}): PaperAttemptSummary => {
  const now = Date.now()
  return {
    id: 'fixture-attempt',
    groupKey: 'CS::H::fullpaper::2024',
    subjectId: 'CS',
    levelId: 'H',
    modeId: 'fullpaper',
    paperId: '2024',
    label: 'Higher 2024 full paper',
    questionLockLeafId: null,
    pinnedAt: null,
    createdAt: now,
    updatedAt: now,
    lastActivityAt: now,
    finishedAt: null,
    lastLeafId: null,
    totalLeafQuestions: 2,
    totalMarks: 4,
    submittedCount: 0,
    achievedMarks: 0,
    ...overrides,
  }
}

const makeDetail = (overrides: Partial<PaperAttemptDetail> = {}): PaperAttemptDetail => {
  const now = Date.now()
  return {
    summaryId: 'fixture-attempt',
    itemId: '1a',
    answer: 'Answer',
    answerKind: 'text',
    submitted: true,
    submittedAt: now,
    status: 'done',
    startedAt: now,
    estimatedMark: 2,
    feedback: 'Good answer.',
    safetyPassed: true,
    markingId: 'mark-1',
    answerImageWebpDataUrl: null,
    verifiedMark: null,
    verificationJustification: null,
    humanVerifiedAt: null,
    humanVerificationSource: null,
    ...overrides,
  }
}

beforeAll(async () => {
  Dexie.dependencies.indexedDB = indexedDB as unknown as IDBFactory
  Dexie.dependencies.IDBKeyRange = IDBKeyRange as unknown as typeof globalThis.IDBKeyRange

  const dbModule = await import('../../src/storage/db')
  db = dbModule.db

  const repoModule = await import('../../src/storage/repo')
  createSummary = repoModule.createSummary
  exportAllAttempts = repoModule.exportAllAttempts
  getDetail = repoModule.getDetail
  getSummary = repoModule.getSummary
  upsertDetail = repoModule.upsertDetail

  const transferModule = await import('../../src/storage/transfer')
  importAttemptsFromFile = transferModule.importAttemptsFromFile
  exportAttemptsToZipBlob = transferModule.exportAttemptsToZipBlob
})

beforeEach(async () => {
  db.close()
  await db.delete()
  await db.open()
})

afterEach(async () => {
  db.close()
  await db.delete()
})

describe('attempt transfer import/export', () => {
  test('exports attempts as a zip and imports them as copies without overwriting existing data', async () => {
    const imageDataUrl = 'data:image/webp;base64,QUJDRA=='
    const existingId = await createSummary({
      groupKey: 'CS::H::fullpaper::2024',
      subjectId: 'CS',
      levelId: 'H',
      modeId: 'fullpaper',
      paperId: '2024',
      label: 'Higher 2024 full paper',
      totalLeafQuestions: 2,
      totalMarks: 4,
    })

    await upsertDetail(existingId, '1a', {
      answer: 'Original answer',
      answerKind: 'image',
      submitted: true,
      submittedAt: 100,
      status: 'done',
      startedAt: 90,
      estimatedMark: 1,
      feedback: 'Original feedback.',
      safetyPassed: true,
      markingId: 'original-mark',
      answerImageWebpDataUrl: imageDataUrl,
    })

    expect((await db.attemptDetails.get([existingId, '1a']))?.answerImageWebpDataUrl).toBeNull()
    expect((await db.attemptImages.get([existingId, '1a']))?.mimeType).toBe('image/webp')

    const exported = await exportAttemptsToZipBlob()
    const exportedFile = new File([exported], 'attempts.zip', { type: 'application/zip' })
    const result = await importAttemptsFromFile(exportedFile)

    expect(result.importedAttempts).toBe(1)
    expect(result.importedDetails).toBe(1)

    const all = await exportAllAttempts()
    expect(all.summaries).toHaveLength(2)
    expect(all.details).toHaveLength(2)
    expect((await getDetail(existingId, '1a'))?.answer).toBe('Original answer')
    expect((await getSummary(existingId))?.achievedMarks).toBe(1)

    const importedSummary = all.summaries.find((summary) => summary.id !== existingId)
    expect(importedSummary).toBeDefined()
    expect(importedSummary?.paperId).toBe('2024')
    expect(importedSummary?.submittedCount).toBe(1)
    expect(importedSummary?.achievedMarks).toBe(1)
    const importedDetail = await getDetail(importedSummary?.id ?? '', '1a')
    expect(importedDetail?.answer).toBe('Original answer')
    expect(importedDetail?.answerKind).toBe('image')
    expect(importedDetail?.answerImageWebpDataUrl).toBe(imageDataUrl)
    expect((await db.attemptImages.get([importedSummary?.id ?? '', '1a']))?.mimeType).toBe(
      'image/webp'
    )
  })

  test('exports and imports audio answers with replay data and duration intact', async () => {
    const audioDataUrl = 'data:audio/webm;codecs=opus;base64,T1BVUw=='
    const existingId = await createSummary({
      groupKey: 'CS::H::fullpaper::2024',
      subjectId: 'CS',
      levelId: 'H',
      modeId: 'fullpaper',
      paperId: '2024',
      label: 'Higher 2024 full paper',
      totalLeafQuestions: 2,
      totalMarks: 4,
    })

    await upsertDetail(existingId, '1a', {
      answer: 'testing testing',
      answerKind: 'audio',
      submitted: true,
      submittedAt: 100,
      status: 'done',
      startedAt: 90,
      estimatedMark: 0,
      feedback: 'No relevant answer.',
      safetyPassed: true,
      markingId: 'audio-mark',
      answerImageWebpDataUrl: null,
      answerAudioOpusDataUrl: audioDataUrl,
      answerAudioDurationSeconds: 3.4,
    })

    expect((await db.attemptDetails.get([existingId, '1a']))?.answerAudioOpusDataUrl).toBeNull()
    expect((await db.attemptAudios.get([existingId, '1a']))?.mimeType).toBe(
      'audio/webm;codecs=opus'
    )

    const exportedBeforeImport = await exportAllAttempts()
    const exportedDetail = exportedBeforeImport.details.find((detail) => detail.itemId === '1a')
    expect(exportedDetail?.answerKind).toBe('audio')
    expect(exportedDetail?.answerAudioOpusDataUrl).toBe(audioDataUrl)
    expect(exportedDetail?.answerAudioDurationSeconds).toBe(3.4)

    const exported = await exportAttemptsToZipBlob()
    const result = await importAttemptsFromFile(
      new File([exported], 'attempts.zip', { type: 'application/zip' })
    )

    expect(result.importedAttempts).toBe(1)
    expect(result.importedDetails).toBe(1)

    const all = await exportAllAttempts()
    expect(all.summaries).toHaveLength(2)
    expect(all.details).toHaveLength(2)
    const importedSummary = all.summaries.find((summary) => summary.id !== existingId)
    const importedDetail = await getDetail(importedSummary?.id ?? '', '1a')

    expect(importedDetail?.answer).toBe('testing testing')
    expect(importedDetail?.answerKind).toBe('audio')
    expect(importedDetail?.answerAudioOpusDataUrl).toBe(audioDataUrl)
    expect(importedDetail?.answerAudioDurationSeconds).toBe(3.4)
    expect((await db.attemptAudios.get([importedSummary?.id ?? '', '1a']))?.mimeType).toBe(
      'audio/webm;codecs=opus'
    )
  })

  test('imports answer-only records as editable drafts when no generated mark or feedback exists', async () => {
    const payload = {
      schema: 'tensorpaper.attempt-transfer',
      version: 1,
      exportedAt: new Date().toISOString(),
      attempts: [
        {
          summary: makeSummary({ id: 'draft-attempt', submittedCount: 1, achievedMarks: 3 }),
          details: [
            {
              itemId: '1b',
              answer: 'Draft imported answer',
              answerKind: 'text',
            },
          ],
        },
      ],
    }

    const result = await importAttemptsFromFile(makeFile(JSON.stringify(payload)))
    expect(result.importedAttempts).toBe(1)
    expect(result.importedDetails).toBe(1)

    const { summaries, details } = await exportAllAttempts()
    expect(summaries).toHaveLength(1)
    expect(details).toHaveLength(1)
    expect(summaries[0]?.submittedCount).toBe(0)
    expect(summaries[0]?.achievedMarks).toBe(0)
    expect(summaries[0]?.finishedAt).toBeNull()
    expect(details[0]?.answer).toBe('Draft imported answer')
    expect(details[0]?.submitted).toBe(false)
    expect(details[0]?.estimatedMark).toBe(0)
    expect(details[0]?.feedback).toBe('')
    expect(details[0]?.markingId).toBeNull()
  })

  test('imports plain summary and detail arrays from development fixtures', async () => {
    const payload = {
      summaries: [makeSummary({ id: 'dev-fixture' })],
      details: [
        makeDetail({
          summaryId: 'dev-fixture',
          itemId: '2a',
          answer: 'Fixture answer',
          estimatedMark: 3,
          feedback: 'Fixture feedback.',
          verifiedMark: 4,
        }),
      ],
    }

    const result = await importAttemptsFromFile(makeFile(JSON.stringify(payload)))
    expect(result.importedAttempts).toBe(1)
    expect(result.importedDetails).toBe(1)

    const { summaries, details } = await exportAllAttempts()
    expect(summaries[0]?.id).not.toBe('dev-fixture')
    expect(summaries[0]?.submittedCount).toBe(1)
    expect(summaries[0]?.achievedMarks).toBe(4)
    expect(details[0]?.summaryId).toBe(summaries[0]?.id)
    expect(details[0]?.itemId).toBe('2a')
    expect(details[0]?.verifiedMark).toBe(4)
  })

  test('imports the first JSON file found inside a zip archive', async () => {
    const payload = {
      attempts: [
        {
          summary: makeSummary({ id: 'zipped-attempt', paperId: '2025' }),
          details: [makeDetail({ summaryId: 'zipped-attempt', answer: 'Zipped answer' })],
        },
      ],
    }

    const file = makeZipFile({
      'notes.txt': 'not json',
      'nested/tensorpaper-attempts.json': JSON.stringify(payload),
    })

    await importAttemptsFromFile(file)

    const { summaries, details } = await exportAllAttempts()
    expect(summaries).toHaveLength(1)
    expect(summaries[0]?.paperId).toBe('2025')
    expect(details[0]?.answer).toBe('Zipped answer')
  })

  test('rejects malformed files and zip archives without JSON data', async () => {
    await expect(importAttemptsFromFile(makeFile('not json'))).rejects.toThrow()
    await expect(
      importAttemptsFromFile(makeFile(JSON.stringify({ attempts: [] })))
    ).rejects.toThrow('No valid attempts')
    await expect(
      importAttemptsFromFile(makeZipFile({ 'notes.txt': 'nothing here' }))
    ).rejects.toThrow('Zip file does not contain a JSON transfer file.')
  })
})
