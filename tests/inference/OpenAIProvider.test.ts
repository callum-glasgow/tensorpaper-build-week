import { afterEach, describe, expect, test } from 'bun:test'

import { OpenAIProvider, testOpenAiApiKey } from '../../src/inference/providers/OpenAIProvider'

const originalFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = originalFetch
})

describe('OpenAIProvider', () => {
  test('sends the selected model and reasoning effort to Responses API', async () => {
    let requestBody: Record<string, unknown> | null = null
    globalThis.fetch = (async (_url, init) => {
      requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>
      return new Response(JSON.stringify({ output_text: '{"mark":1}' }), { status: 200 })
    }) as typeof fetch

    const provider = new OpenAIProvider({
      getApiKey: async () => 'saved-key',
      getSettings: async () => ({
        mode: 'openai_api',
        model: 'gpt-5.6-luna',
        reasoningEffort: 'low',
        allowEnvironmentApiKey: true,
      }),
    })
    const result = await provider.generate({ prompt: 'test' })

    expect(requestBody?.model).toBe('gpt-5.6-luna')
    expect(requestBody?.reasoning).toEqual({ effort: 'low' })
    expect(result.reasoningEffort).toBe('low')
  })

  test('sends a supported image as a high-detail Responses API input', async () => {
    let requestBody: Record<string, unknown> | null = null
    globalThis.fetch = (async (_url, init) => {
      requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>
      return new Response(JSON.stringify({ output_text: '{"feedback":"Seen.","mark":1}' }), {
        status: 200,
      })
    }) as typeof fetch

    const provider = new OpenAIProvider({
      getApiKey: async () => 'saved-key',
      getSettings: async () => ({
        mode: 'openai_api',
        model: 'gpt-5.4-mini',
        reasoningEffort: 'medium',
        allowEnvironmentApiKey: false,
      }),
    })
    await provider.generate({
      prompt: 'Mark the attached answer.',
      imageDataUrl: 'data:image/png;base64,QUJDRA==',
    })

    expect(JSON.stringify(requestBody?.input)).toContain(
      '"type":"input_image","image_url":"data:image/png;base64,QUJDRA==","detail":"high"'
    )
  })

  test('tests keys only through the free moderation endpoint', async () => {
    let url = ''
    let body = ''
    globalThis.fetch = (async (input, init) => {
      url = String(input)
      body = String(init?.body)
      return new Response(JSON.stringify({ results: [{ flagged: false }] }), { status: 200 })
    }) as typeof fetch

    const result = await testOpenAiApiKey('test-key')
    expect(url).toBe('https://api.openai.com/v1/moderations')
    expect(body).toContain('omni-moderation-latest')
    expect(result.ok).toBe(true)
  })
})
