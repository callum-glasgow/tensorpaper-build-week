import { promises as fs } from 'node:fs'
import path from 'node:path'

import {
  DEFAULT_INFERENCE_SETTINGS,
  OPENAI_MODELS,
  OPENAI_REASONING_EFFORTS,
  type InferenceSettings,
  type OpenAIModelId,
  type OpenAIReasoningEffort,
} from '../../inference/types.js'

const SETTINGS_FILE_NAME = 'openai-settings.json'
const MODEL_IDS = new Set<OpenAIModelId>(OPENAI_MODELS.map((model) => model.id))
const REASONING_EFFORTS = new Set<OpenAIReasoningEffort>(OPENAI_REASONING_EFFORTS)

const normalizeSettings = (value: unknown): InferenceSettings => {
  const record =
    typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}

  return {
    model:
      typeof record.model === 'string' && MODEL_IDS.has(record.model as OpenAIModelId)
        ? (record.model as OpenAIModelId)
        : DEFAULT_INFERENCE_SETTINGS.model,
    mode: record.mode === 'codex_cli' ? 'codex_cli' : 'openai_api',
    reasoningEffort:
      typeof record.reasoningEffort === 'string' &&
      REASONING_EFFORTS.has(record.reasoningEffort as OpenAIReasoningEffort)
        ? (record.reasoningEffort as OpenAIReasoningEffort)
        : DEFAULT_INFERENCE_SETTINGS.reasoningEffort,
    allowEnvironmentApiKey: record.allowEnvironmentApiKey === true,
  }
}

export class SettingsStore {
  private readonly filePath: string

  constructor(userDataPath: string) {
    this.filePath = path.join(userDataPath, SETTINGS_FILE_NAME)
  }

  private async readRaw() {
    try {
      return JSON.parse(await fs.readFile(this.filePath, 'utf8')) as unknown
    } catch {
      return DEFAULT_INFERENCE_SETTINGS
    }
  }

  private async writeSettings(settings: InferenceSettings) {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true })
    const tempPath = `${this.filePath}.tmp`
    await fs.writeFile(tempPath, JSON.stringify(settings, null, 2), 'utf8')
    await fs.rename(tempPath, this.filePath)
  }

  async getSettings() {
    return normalizeSettings(await this.readRaw())
  }

  async updateSettings(patch: Partial<InferenceSettings>) {
    const next = normalizeSettings({
      ...(await this.getSettings()),
      ...patch,
    })
    await this.writeSettings(next)
    return next
  }
}
