import { afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import Dexie from 'dexie'
import { IDBKeyRange, indexedDB } from 'fake-indexeddb'

import type { RunnerSelection } from '../../src/lib/types'

let db: typeof import('../../src/storage/db').db
let createSummary: typeof import('../../src/storage/repo').createSummary
let deleteSummary: typeof import('../../src/storage/repo').deleteSummary
let getDetail: typeof import('../../src/storage/repo').getDetail
let getSummary: typeof import('../../src/storage/repo').getSummary
let makeAttemptGroupKey: typeof import('../../src/storage/repo').makeAttemptGroupKey
let updateDetailVerification: typeof import('../../src/storage/repo').updateDetailVerification
let upsertDetail: typeof import('../../src/storage/repo').upsertDetail

const selection: RunnerSelection = {
  subjectId: 'CS',
  levelId: 'H',
  modeId: 'fullpaper',
  paperId: '2024',
}

beforeAll(async () => {
  Dexie.dependencies.indexedDB = indexedDB as unknown as IDBFactory
  Dexie.dependencies.IDBKeyRange = IDBKeyRange as unknown as typeof globalThis.IDBKeyRange

  const dbModule = await import('../../src/storage/db')
  db = dbModule.db

  const repoModule = await import('../../src/storage/repo')
  createSummary = repoModule.createSummary
  deleteSummary = repoModule.deleteSummary
  getDetail = repoModule.getDetail
  getSummary = repoModule.getSummary
  makeAttemptGroupKey = repoModule.makeAttemptGroupKey
  updateDetailVerification = repoModule.updateDetailVerification
  upsertDetail = repoModule.upsertDetail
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

describe('repo integration', () => {
  test('createSummary stores a new attempt summary record', async () => {
    const id = await createSummary({
      groupKey: makeAttemptGroupKey(selection),
      subjectId: selection.subjectId,
      levelId: selection.levelId,
      modeId: selection.modeId,
      paperId: selection.paperId,
      label: 'Higher 2024 full paper',
      totalLeafQuestions: 12,
      totalMarks: 80,
    })

    const stored = await getSummary(id)
    expect(stored).not.toBeUndefined()
    expect(stored?.id).toBe(id)
    expect(stored?.submittedCount).toBe(0)
    expect(stored?.achievedMarks).toBe(0)
    expect(stored?.groupKey).toBe('CS::H::fullpaper::2024')
  })

  test('upsertDetail writes detail and updates summary aggregates', async () => {
    const summaryId = await createSummary({
      groupKey: makeAttemptGroupKey(selection),
      subjectId: selection.subjectId,
      levelId: selection.levelId,
      modeId: selection.modeId,
      paperId: selection.paperId,
      label: 'Higher 2024 full paper',
      totalLeafQuestions: 12,
      totalMarks: 80,
    })

    const startedAt = Date.now()
    await upsertDetail(summaryId, '1a', {
      answer: 'First answer',
      answerKind: 'text',
      submitted: true,
      submittedAt: startedAt + 10,
      status: 'done',
      startedAt,
      estimatedMark: 2,
      feedback: 'Good start.',
      safetyPassed: true,
      markingId: 'mark-1',
      answerImageWebpDataUrl: null,
    })

    let summary = await getSummary(summaryId)
    let detail = await getDetail(summaryId, '1a')
    expect(detail?.answer).toBe('First answer')
    expect(summary?.submittedCount).toBe(1)
    expect(summary?.achievedMarks).toBe(2)
    expect(summary?.lastLeafId).toBe('1a')

    await upsertDetail(summaryId, '1a', {
      answer: 'Updated answer',
      answerKind: 'text',
      submitted: true,
      submittedAt: startedAt + 50,
      status: 'done',
      startedAt,
      estimatedMark: 4,
      feedback: 'Improved answer.',
      safetyPassed: true,
      markingId: 'mark-2',
      answerImageWebpDataUrl: 'data:image/webp;base64,AAAA',
    })

    summary = await getSummary(summaryId)
    detail = await getDetail(summaryId, '1a')
    expect(detail?.answer).toBe('Updated answer')
    expect(detail?.answerImageWebpDataUrl).toBe('data:image/webp;base64,AAAA')
    expect(summary?.submittedCount).toBe(1)
    expect(summary?.achievedMarks).toBe(4)

    await upsertDetail(summaryId, '1b', {
      answer: 'Draft only',
      answerKind: 'text',
      submitted: false,
      submittedAt: startedAt + 90,
      status: 'loading',
      startedAt,
      estimatedMark: 5,
      feedback: '',
      safetyPassed: true,
      markingId: null,
      answerImageWebpDataUrl: null,
    })

    summary = await getSummary(summaryId)
    const secondDetail = await getDetail(summaryId, '1b')
    expect(secondDetail?.submitted).toBe(false)
    expect(summary?.submittedCount).toBe(1)
    expect(summary?.achievedMarks).toBe(4)
    expect(summary?.lastLeafId).toBe('1b')
  })

  test('deleteSummary removes only images for that exact attempt', async () => {
    const groupKey = makeAttemptGroupKey(selection)
    const firstAttemptId = await createSummary({
      groupKey,
      subjectId: selection.subjectId,
      levelId: selection.levelId,
      modeId: selection.modeId,
      paperId: selection.paperId,
      label: 'Higher 2024 first run',
      totalLeafQuestions: 12,
      totalMarks: 80,
    })
    const secondAttemptId = await createSummary({
      groupKey,
      subjectId: selection.subjectId,
      levelId: selection.levelId,
      modeId: selection.modeId,
      paperId: selection.paperId,
      label: 'Higher 2024 second run',
      totalLeafQuestions: 12,
      totalMarks: 80,
    })

    const startedAt = Date.now()
    await upsertDetail(firstAttemptId, '1a', {
      answer: 'First image answer',
      answerKind: 'image',
      submitted: true,
      submittedAt: startedAt,
      status: 'done',
      startedAt,
      estimatedMark: 1,
      feedback: 'First feedback.',
      safetyPassed: true,
      markingId: 'mark-first',
      answerImageWebpDataUrl: 'data:image/webp;base64,FIRST',
    })
    await upsertDetail(secondAttemptId, '1a', {
      answer: 'Second image answer',
      answerKind: 'image',
      submitted: true,
      submittedAt: startedAt,
      status: 'done',
      startedAt,
      estimatedMark: 2,
      feedback: 'Second feedback.',
      safetyPassed: true,
      markingId: 'mark-second',
      answerImageWebpDataUrl: 'data:image/webp;base64,SECOND',
    })

    await deleteSummary(firstAttemptId)

    expect(await getSummary(firstAttemptId)).toBeUndefined()
    expect(await getDetail(firstAttemptId, '1a')).toBeUndefined()
    expect((await getDetail(secondAttemptId, '1a'))?.answerImageWebpDataUrl).toBe(
      'data:image/webp;base64,SECOND'
    )
  })

  test('upsertDetail stores audio clips as separate blobs for replay', async () => {
    const summaryId = await createSummary({
      groupKey: makeAttemptGroupKey(selection),
      subjectId: selection.subjectId,
      levelId: selection.levelId,
      modeId: selection.modeId,
      paperId: selection.paperId,
      label: 'Higher 2024 full paper',
      totalLeafQuestions: 12,
      totalMarks: 80,
    })

    const startedAt = Date.now()
    await upsertDetail(summaryId, '1a', {
      answer: 'Audio answer submitted.',
      answerKind: 'audio',
      submitted: true,
      submittedAt: startedAt,
      status: 'done',
      startedAt,
      estimatedMark: 1,
      feedback: 'Good answer.',
      safetyPassed: true,
      markingId: 'mark-audio',
      answerImageWebpDataUrl: null,
      answerAudioOpusDataUrl: 'data:audio/webm;codecs=opus;base64,T1BVUw==',
      answerAudioDurationSeconds: 4.2,
    })

    const detail = await getDetail(summaryId, '1a')
    expect(detail?.answerKind).toBe('audio')
    expect(detail?.answerAudioOpusDataUrl).toBe('data:audio/webm;codecs=opus;base64,T1BVUw==')
    expect(detail?.answerAudioDurationSeconds).toBe(4.2)
  })

  test('verified marks replace llm marks in summary totals', async () => {
    const summaryId = await createSummary({
      groupKey: makeAttemptGroupKey(selection),
      subjectId: selection.subjectId,
      levelId: selection.levelId,
      modeId: selection.modeId,
      paperId: selection.paperId,
      label: 'Higher 2024 full paper',
      totalLeafQuestions: 12,
      totalMarks: 80,
    })
    const startedAt = Date.now()

    await upsertDetail(summaryId, '1a', {
      answer: 'Answer',
      answerKind: 'text',
      submitted: true,
      submittedAt: startedAt,
      status: 'done',
      startedAt,
      estimatedMark: 1,
      feedback: 'LLM feedback.',
      safetyPassed: true,
      markingId: 'mark-1',
      answerImageWebpDataUrl: null,
    })

    expect((await getSummary(summaryId))?.achievedMarks).toBe(1)

    await updateDetailVerification(summaryId, '1a', {
      verifiedMark: 2,
      verificationJustification: 'Award both marks.',
      humanVerifiedAt: startedAt + 1,
      humanVerificationSource: 'manual',
    })

    expect((await getSummary(summaryId))?.achievedMarks).toBe(2)
    expect((await getDetail(summaryId, '1a'))?.verificationJustification).toBe('Award both marks.')

    await updateDetailVerification(summaryId, '1a', {
      verifiedMark: null,
      verificationJustification: null,
      humanVerifiedAt: null,
      humanVerificationSource: null,
    })

    expect((await getSummary(summaryId))?.achievedMarks).toBe(1)
  })
})
