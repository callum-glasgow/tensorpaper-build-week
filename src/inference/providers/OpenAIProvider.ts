import type { InferenceProvider } from '../InferenceProvider.js'
import { requireSupportedImageDataUrl } from '../imageInput.js'
import type {
  GenerateRequest,
  GenerateResult,
  InferenceSettings,
  ProviderTestResult,
} from '../types.js'

const OPENAI_BASE_URL = 'https://api.openai.com'
const MODERATION_MODEL = 'omni-moderation-latest'

const readOpenAIError = (payload: unknown, status: number) => {
  if (typeof payload === 'object' && payload !== null) {
    const error = (payload as Record<string, unknown>).error
    if (typeof error === 'object' && error !== null) {
      const message = (error as Record<string, unknown>).message
      if (typeof message === 'string' && message.trim()) return message.trim()
    }
  }
  return `OpenAI request failed (${status}).`
}

const extractOutputText = (payload: unknown) => {
  if (typeof payload !== 'object' || payload === null) return ''
  const record = payload as Record<string, unknown>
  if (typeof record.output_text === 'string') return record.output_text

  const chunks: string[] = []
  if (Array.isArray(record.output)) {
    for (const item of record.output) {
      if (typeof item !== 'object' || item === null) continue
      const content = (item as Record<string, unknown>).content
      if (!Array.isArray(content)) continue
      for (const part of content) {
        if (typeof part !== 'object' || part === null) continue
        const text = (part as Record<string, unknown>).text
        if (typeof text === 'string') chunks.push(text)
      }
    }
  }
  return chunks.join('\n')
}

export const testOpenAiApiKey = async (apiKey: string): Promise<ProviderTestResult> => {
  const normalized = apiKey.trim()
  if (!normalized) return { ok: false, message: 'No OpenAI API key is available to test.' }

  try {
    const response = await fetch(`${OPENAI_BASE_URL}/v1/moderations`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${normalized}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: MODERATION_MODEL,
        input: 'TensorPaper API key connection test.',
      }),
    })
    const payload = (await response.json().catch(() => null)) as unknown
    if (!response.ok) {
      return { ok: false, message: readOpenAIError(payload, response.status) }
    }
    return {
      ok: true,
      message: `Connected using the free ${MODERATION_MODEL} safety endpoint.`,
    }
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error ? error.message : 'TensorPaper could not reach the OpenAI API.',
    }
  }
}

export class OpenAIProvider implements InferenceProvider {
  readonly id = 'openai_api' as const
  private readonly input: {
    getApiKey: () => Promise<string | null>
    getSettings: () => Promise<InferenceSettings>
  }

  constructor(input: {
    getApiKey: () => Promise<string | null>
    getSettings: () => Promise<InferenceSettings>
  }) {
    this.input = input
  }

  async isAvailable() {
    return Boolean(await this.input.getApiKey())
  }

  async generate(request: GenerateRequest): Promise<GenerateResult> {
    const [apiKey, settings] = await Promise.all([this.input.getApiKey(), this.input.getSettings()])
    if (!apiKey) {
      throw new Error(
        'No OpenAI API key is active. Save a key or grant permission to use OPENAI_API_KEY.'
      )
    }

    const content: Array<Record<string, unknown>> = [{ type: 'input_text', text: request.prompt }]
    if (request.imageDataUrl) {
      const image = requireSupportedImageDataUrl(request.imageDataUrl)
      content.push({ type: 'input_image', image_url: image.dataUrl, detail: 'high' })
    }

    const startedAt = Date.now()
    const response = await fetch(`${OPENAI_BASE_URL}/v1/responses`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${apiKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: settings.model,
        reasoning: { effort: settings.reasoningEffort },
        instructions: request.systemPrompt,
        input: [{ role: 'user', content }],
        max_output_tokens: request.maxTokens ?? 512,
        text: {
          format: {
            type: 'json_schema',
            name: 'marking_result',
            strict: true,
            schema: {
              type: 'object',
              additionalProperties: false,
              properties: {
                feedback: { type: 'string' },
                mark: { type: 'number' },
              },
              required: ['feedback', 'mark'],
            },
          },
        },
      }),
    })

    const payload = (await response.json().catch(() => null)) as unknown
    if (!response.ok) throw new Error(readOpenAIError(payload, response.status))

    return {
      text: extractOutputText(payload),
      provider: 'openai_api',
      model: settings.model,
      reasoningEffort: settings.reasoningEffort,
      latencyMs: Date.now() - startedAt,
    }
  }
}
