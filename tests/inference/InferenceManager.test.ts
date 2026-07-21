import { describe, expect, test } from 'bun:test'

import { InferenceManager } from '../../src/inference/InferenceManager'
import type { InferenceProvider } from '../../src/inference/InferenceProvider'

const provider = (id: 'openai_api' | 'codex_cli'): InferenceProvider => ({
  id,
  isAvailable: async () => true,
  generate: async () => ({
    text: JSON.stringify({ provider: id }),
    provider: id,
    model: 'gpt-5.6-luna',
    reasoningEffort: 'medium',
  }),
})

describe('InferenceManager', () => {
  test('uses Codex CLI instead of the API when selected', async () => {
    const manager = new InferenceManager({
      openAI: provider('openai_api'),
      codexCli: provider('codex_cli'),
      getSettings: async () => ({
        mode: 'codex_cli',
        model: 'gpt-5.6-luna',
        reasoningEffort: 'medium',
        allowEnvironmentApiKey: false,
      }),
    })

    expect((await manager.generate({ prompt: 'mark' })).provider).toBe('codex_cli')
  })
})
