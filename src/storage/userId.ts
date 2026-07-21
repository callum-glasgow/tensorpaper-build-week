import { db } from '@/storage/db'

const USER_ID_KEY = 'userId'

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0

export const getOrCreateUserId = async () => {
  const existing = await db.meta.get(USER_ID_KEY)
  if (existing && isNonEmptyString(existing.value)) {
    return existing.value.trim()
  }

  const userId = globalThis.crypto?.randomUUID?.() ?? `user_${Date.now()}`
  const now = Date.now()
  await db.meta.put({ key: USER_ID_KEY, value: userId, updatedAt: now })
  return userId
}
