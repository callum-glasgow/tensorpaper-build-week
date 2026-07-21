import { afterEach, describe, expect, test } from 'bun:test'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { SettingsStore } from '../../../src/main/settings/settingsStore'

const directories: string[] = []

const createStore = async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'tensorpaper-settings-test-'))
  directories.push(directory)
  return { directory, store: new SettingsStore(directory) }
}

afterEach(async () => {
  await Promise.all(directories.splice(0).map((directory) => fs.rm(directory, { recursive: true })))
})

describe('SettingsStore inference mode', () => {
  test('migrates settings without a mode to the OpenAI API', async () => {
    const { directory, store } = await createStore()
    await fs.writeFile(
      path.join(directory, 'openai-settings.json'),
      JSON.stringify({
        model: 'gpt-5.4-mini',
        reasoningEffort: 'low',
        allowEnvironmentApiKey: true,
      })
    )

    expect(await store.getSettings()).toMatchObject({
      mode: 'openai_api',
      model: 'gpt-5.4-mini',
      reasoningEffort: 'low',
    })
  })

  test('persists Codex CLI as the selected backend', async () => {
    const { store } = await createStore()
    await store.updateSettings({ mode: 'codex_cli' })

    expect((await store.getSettings()).mode).toBe('codex_cli')
  })
})
