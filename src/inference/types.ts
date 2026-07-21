export const OPENAI_MODELS = [
  { id: 'gpt-5.6-luna', label: 'GPT-5.6 Luna' },
  { id: 'gpt-5.4-mini', label: 'GPT-5.4 mini' },
  { id: 'gpt-5.4-nano', label: 'GPT-5.4 nano' },
] as const

export const OPENAI_REASONING_EFFORTS = ['none', 'low', 'medium'] as const

export type OpenAIModelId = (typeof OPENAI_MODELS)[number]['id']
export type OpenAIReasoningEffort = (typeof OPENAI_REASONING_EFFORTS)[number]
export type InferenceMode = 'openai_api' | 'codex_cli'

export type InferenceSettings = {
  mode: InferenceMode
  model: OpenAIModelId
  reasoningEffort: OpenAIReasoningEffort
  allowEnvironmentApiKey: boolean
}

export const DEFAULT_INFERENCE_SETTINGS: InferenceSettings = {
  mode: 'openai_api',
  model: 'gpt-5.6-luna',
  reasoningEffort: 'medium',
  allowEnvironmentApiKey: false,
}

export type OpenAIKeySource = 'saved' | 'environment'

export type OpenAIKeyStatus = {
  savedConfigured: boolean
  environmentAvailable: boolean
  environmentPermission: boolean
  activeSource: OpenAIKeySource | null
}

export type CodexCliStatus = {
  installed: boolean
  authenticated: boolean
  authMethod: 'chatgpt' | 'api_key' | 'access_token' | 'unknown' | null
  version: string | null
  detail: string
}

export type InferenceStatus = {
  mode: InferenceMode
  label: string
  detail: string
  warning: string
  available: boolean
  canGenerate: boolean
  keySource: OpenAIKeySource | null
  codexCli: CodexCliStatus | null
}

export interface GenerateRequest {
  prompt: string
  systemPrompt?: string
  maxTokens?: number
  requestId?: string
  imageDataUrl?: string
}

export interface GenerateResult {
  text: string
  provider: InferenceMode
  model: OpenAIModelId
  reasoningEffort: OpenAIReasoningEffort
  latencyMs?: number
}

export type ProviderTestResult = {
  ok: boolean
  message: string
  details?: string[]
}
