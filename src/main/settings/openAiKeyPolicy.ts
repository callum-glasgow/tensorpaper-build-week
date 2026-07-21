import type { OpenAIKeySource } from '../../inference/types.js'

export const resolveOpenAIKeySource = (
  savedConfigured: boolean,
  environmentAvailable: boolean,
  environmentPermission: boolean
): OpenAIKeySource | null => {
  if (savedConfigured) return 'saved'
  if (environmentAvailable && environmentPermission) return 'environment'
  return null
}

export const selectOpenAIApiKey = (
  savedKey: string | null,
  environmentKey: string | null,
  environmentPermission: boolean
) => {
  if (savedKey) return savedKey
  return environmentPermission ? environmentKey : null
}
