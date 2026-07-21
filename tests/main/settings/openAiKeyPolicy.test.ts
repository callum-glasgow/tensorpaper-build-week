import { describe, expect, test } from 'bun:test'

import {
  resolveOpenAIKeySource,
  selectOpenAIApiKey,
} from '../../../src/main/settings/openAiKeyPolicy'

describe('OpenAI API key policy', () => {
  test('always prefers a saved user key', () => {
    expect(selectOpenAIApiKey('saved-key', 'environment-key', true)).toBe('saved-key')
    expect(resolveOpenAIKeySource(true, true, true)).toBe('saved')
  })

  test('does not expose the environment key without permission', () => {
    expect(selectOpenAIApiKey(null, 'environment-key', false)).toBeNull()
    expect(resolveOpenAIKeySource(false, true, false)).toBeNull()
  })

  test('uses the environment key only when it is available and approved', () => {
    expect(selectOpenAIApiKey(null, 'environment-key', true)).toBe('environment-key')
    expect(resolveOpenAIKeySource(false, true, true)).toBe('environment')
  })
})
