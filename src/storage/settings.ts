import { settingsDb } from '@/storage/settingsDb'

export type AppTheme = 'light' | 'dark'

const THEME_KEY = 'theme'
const AUTO_SCROLL_KEY = 'paperAutoScroll'
const LOCK_ANSWER_AFTER_SUBMIT_KEY = 'lockAnswerAfterSubmit'

const getSetting = async (key: string) => {
  const record = await settingsDb.settings.get(key)
  return record?.value ?? null
}

const setSetting = async (key: string, value: string) => {
  await settingsDb.settings.put({
    key,
    value,
    updatedAt: Date.now(),
  })
}

export const getSavedTheme = async (): Promise<AppTheme | null> => {
  const value = await getSetting(THEME_KEY)
  if (value === 'light' || value === 'dark') {
    return value
  }
  return null
}

export const setSavedTheme = async (theme: AppTheme) => {
  await setSetting(THEME_KEY, theme)
}

export const getSavedPaperAutoScroll = async (): Promise<boolean | null> => {
  const value = await getSetting(AUTO_SCROLL_KEY)
  if (value === 'true') return true
  if (value === 'false') return false
  return null
}

export const setSavedPaperAutoScroll = async (enabled: boolean) => {
  await setSetting(AUTO_SCROLL_KEY, enabled ? 'true' : 'false')
}

export const getSavedLockAnswerAfterSubmit = async (): Promise<boolean> => {
  const value = await getSetting(LOCK_ANSWER_AFTER_SUBMIT_KEY)
  if (value === 'false') return false
  return true
}

export const setSavedLockAnswerAfterSubmit = async (enabled: boolean) => {
  await setSetting(LOCK_ANSWER_AFTER_SUBMIT_KEY, enabled ? 'true' : 'false')
}
