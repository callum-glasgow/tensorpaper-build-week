import { afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import Dexie from 'dexie'
import { IDBKeyRange, indexedDB } from 'fake-indexeddb'

let settingsDb: typeof import('../../src/storage/settingsDb').settingsDb
let getSavedLockAnswerAfterSubmit: typeof import('../../src/storage/settings').getSavedLockAnswerAfterSubmit
let setSavedLockAnswerAfterSubmit: typeof import('../../src/storage/settings').setSavedLockAnswerAfterSubmit

beforeAll(async () => {
  Dexie.dependencies.indexedDB = indexedDB as unknown as IDBFactory
  Dexie.dependencies.IDBKeyRange = IDBKeyRange as unknown as typeof globalThis.IDBKeyRange

  const settingsDbModule = await import('../../src/storage/settingsDb')
  settingsDb = settingsDbModule.settingsDb

  const settingsModule = await import('../../src/storage/settings')
  getSavedLockAnswerAfterSubmit = settingsModule.getSavedLockAnswerAfterSubmit
  setSavedLockAnswerAfterSubmit = settingsModule.setSavedLockAnswerAfterSubmit
})

beforeEach(async () => {
  settingsDb.close()
  await settingsDb.delete()
  await settingsDb.open()
})

afterEach(async () => {
  settingsDb.close()
  await settingsDb.delete()
})

describe('settings', () => {
  test('defaults answer locking after submit to on', async () => {
    await expect(getSavedLockAnswerAfterSubmit()).resolves.toBe(true)
  })

  test('persists answer locking preference', async () => {
    await setSavedLockAnswerAfterSubmit(false)
    await expect(getSavedLockAnswerAfterSubmit()).resolves.toBe(false)

    await setSavedLockAnswerAfterSubmit(true)
    await expect(getSavedLockAnswerAfterSubmit()).resolves.toBe(true)
  })
})
