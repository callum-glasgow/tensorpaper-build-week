import { describe, expect, test } from 'bun:test'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import {
  buildCodexExecArgs,
  mapReasoningEffortForCodex,
  writeCodexImageInput,
} from '../../electron/codexCli'

describe('Codex CLI integration', () => {
  test('maps TensorPaper none reasoning to the CLI minimal level', () => {
    expect(mapReasoningEffortForCodex('none')).toBe('minimal')
    expect(mapReasoningEffortForCodex('low')).toBe('low')
    expect(mapReasoningEffortForCodex('medium')).toBe('medium')
  })

  test('builds an ephemeral, read-only, shell-disabled structured-output run', () => {
    const args = buildCodexExecArgs({
      model: 'gpt-5.6-luna',
      reasoningEffort: 'none',
      systemPromptPath: '/tmp/system.txt',
      schemaPath: '/tmp/schema.json',
      outputPath: '/tmp/output.json',
      imagePath: '/tmp/answer.png',
    })
    const command = args.join(' ')

    expect(command).toStartWith('--ask-for-approval never exec --ephemeral')
    expect(command).toContain('--ignore-user-config --ignore-rules')
    expect(command).toContain('--sandbox read-only')
    expect(command).toContain('--model gpt-5.6-luna')
    expect(command).toContain('model_reasoning_effort="minimal"')
    expect(command).toContain('model_instructions_file="/tmp/system.txt"')
    expect(command).toContain('web_search="disabled"')
    expect(command).toContain('features.shell_tool=false')
    expect(command).toContain('--output-schema /tmp/schema.json')
    expect(command).toContain('--output-last-message /tmp/output.json')
    expect(command).toContain('--image /tmp/answer.png')
    expect(args.at(-1)).toBe('-')
  })

  test('writes a validated image payload to the temporary Codex run directory', async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'tensorpaper-codex-image-test-'))
    try {
      const imagePath = await writeCodexImageInput(directory, 'data:image/png;base64,QUJDRA==')
      expect(imagePath).toBe(path.join(directory, 'answer.png'))
      expect((await fs.readFile(imagePath)).toString('utf8')).toBe('ABCD')
    } finally {
      await fs.rm(directory, { recursive: true, force: true })
    }
  })
})
