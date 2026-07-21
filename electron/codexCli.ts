import { spawn } from 'node:child_process'
import { promises as fs } from 'node:fs'
import path from 'node:path'

import type { InferenceProvider } from '../src/inference/InferenceProvider.js'
import { requireSupportedImageDataUrl } from '../src/inference/imageInput.js'
import type {
  CodexCliStatus,
  GenerateRequest,
  GenerateResult,
  InferenceSettings,
  OpenAIReasoningEffort,
  ProviderTestResult,
} from '../src/inference/types.js'

const CODEX_TIMEOUT_MS = 180_000
const CODEX_LOGIN_TIMEOUT_MS = 300_000
const MAX_PROCESS_OUTPUT_CHARS = 128_000

const MARKING_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    feedback: { type: 'string' },
    mark: { type: 'number' },
  },
  required: ['feedback', 'mark'],
} as const

const CONNECTION_TEST_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    ok: { type: 'boolean' },
    message: { type: 'string' },
  },
  required: ['ok', 'message'],
} as const

type ProcessResult = {
  code: number
  stdout: string
  stderr: string
}

const appendLimited = (current: string, chunk: Buffer | string) =>
  `${current}${String(chunk)}`.slice(-MAX_PROCESS_OUTPUT_CHARS)

const runProcess = (
  executable: string,
  args: string[],
  input: { cwd?: string; stdin?: string; timeoutMs?: number } = {}
) =>
  new Promise<ProcessResult>((resolve, reject) => {
    const child = spawn(executable, args, {
      cwd: input.cwd,
      env: process.env,
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    })
    let stdout = ''
    let stderr = ''
    let settled = false
    const timeout = setTimeout(() => {
      child.kill('SIGTERM')
      setTimeout(() => child.kill('SIGKILL'), 1_000).unref()
    }, input.timeoutMs ?? CODEX_TIMEOUT_MS)

    child.stdout.on('data', (chunk) => {
      stdout = appendLimited(stdout, chunk)
    })
    child.stderr.on('data', (chunk) => {
      stderr = appendLimited(stderr, chunk)
    })
    child.once('error', (error) => {
      if (settled) return
      settled = true
      clearTimeout(timeout)
      reject(error)
    })
    child.once('close', (code, signal) => {
      if (settled) return
      settled = true
      clearTimeout(timeout)
      if (signal) {
        reject(new Error(`Codex CLI stopped before completing (${signal}).`))
        return
      }
      resolve({ code: code ?? 1, stdout, stderr })
    })

    child.stdin.end(input.stdin ?? '')
  })

const resolveCodexExecutable = async () => {
  const candidates = [
    process.env.CODEX_CLI_PATH?.trim(),
    '/Applications/ChatGPT.app/Contents/Resources/codex',
    '/Applications/Codex.app/Contents/Resources/codex',
  ].filter((value): value is string => Boolean(value))

  for (const candidate of candidates) {
    try {
      await fs.access(candidate)
      return candidate
    } catch {
      // Continue to the next known installation path.
    }
  }
  return 'codex'
}

const processErrorMessage = (result: ProcessResult) => {
  const text = `${result.stderr}\n${result.stdout}`
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('WARNING: proceeding'))
    .join(' ')
  return text || `Codex CLI exited with code ${result.code}.`
}

export const mapReasoningEffortForCodex = (effort: OpenAIReasoningEffort) =>
  effort === 'none' ? 'minimal' : effort

export const buildCodexExecArgs = (input: {
  model: string
  reasoningEffort: OpenAIReasoningEffort
  systemPromptPath: string
  schemaPath: string
  outputPath: string
  imagePath?: string
}) => {
  const args = [
    '--ask-for-approval',
    'never',
    'exec',
    '--ephemeral',
    '--ignore-user-config',
    '--ignore-rules',
    '--sandbox',
    'read-only',
    '--skip-git-repo-check',
    '--model',
    input.model,
    '--config',
    `model_reasoning_effort=${JSON.stringify(mapReasoningEffortForCodex(input.reasoningEffort))}`,
    '--config',
    `model_instructions_file=${JSON.stringify(input.systemPromptPath)}`,
    '--config',
    'web_search="disabled"',
    '--config',
    'features.shell_tool=false',
    '--config',
    'features.shell_snapshot=false',
    '--output-schema',
    input.schemaPath,
    '--output-last-message',
    input.outputPath,
  ]
  if (input.imagePath) args.push('--image', input.imagePath)
  args.push('-')
  return args
}

export const writeCodexImageInput = async (directory: string, dataUrl: string) => {
  const image = requireSupportedImageDataUrl(dataUrl)
  const imagePath = path.join(directory, `answer.${image.extension}`)
  await fs.writeFile(imagePath, Buffer.from(image.base64, 'base64'))
  return imagePath
}

export class CodexCliService implements InferenceProvider {
  readonly id = 'codex_cli' as const
  private readonly getSettings: () => Promise<InferenceSettings>
  private readonly tempRoot: string
  private cachedStatus: { value: CodexCliStatus; expiresAt: number } | null = null

  constructor(input: { getSettings: () => Promise<InferenceSettings>; tempRoot: string }) {
    this.getSettings = input.getSettings
    this.tempRoot = input.tempRoot
  }

  async getStatus(forceRefresh = false): Promise<CodexCliStatus> {
    if (!forceRefresh && this.cachedStatus && this.cachedStatus.expiresAt > Date.now()) {
      return this.cachedStatus.value
    }

    const executable = await resolveCodexExecutable()
    try {
      const [versionResult, loginResult] = await Promise.all([
        runProcess(executable, ['--version'], { timeoutMs: 10_000 }),
        runProcess(executable, ['login', 'status'], { timeoutMs: 10_000 }),
      ])
      const loginText = `${loginResult.stdout}\n${loginResult.stderr}`
      const authenticated = loginResult.code === 0 && /logged in/i.test(loginText)
      const authMethod = /using chatgpt/i.test(loginText)
        ? 'chatgpt'
        : /using (an )?api key/i.test(loginText)
          ? 'api_key'
          : /access token/i.test(loginText)
            ? 'access_token'
            : authenticated
              ? 'unknown'
              : null
      const value: CodexCliStatus = {
        installed: versionResult.code === 0,
        authenticated,
        authMethod,
        version: versionResult.code === 0 ? versionResult.stdout.trim() : null,
        detail: authenticated
          ? `Connected using ${authMethod === 'chatgpt' ? 'ChatGPT' : authMethod === 'api_key' ? 'an API key' : authMethod === 'access_token' ? 'an access token' : 'Codex authentication'}.`
          : 'Codex CLI is installed but not signed in.',
      }
      this.cachedStatus = { value, expiresAt: Date.now() + 5_000 }
      return value
    } catch (error) {
      const missing = (error as NodeJS.ErrnoException).code === 'ENOENT'
      const value: CodexCliStatus = {
        installed: false,
        authenticated: false,
        authMethod: null,
        version: null,
        detail: missing
          ? 'Codex CLI was not found. Install or update the ChatGPT app or Codex CLI first.'
          : error instanceof Error
            ? error.message
            : 'Unable to inspect Codex CLI.',
      }
      this.cachedStatus = { value, expiresAt: Date.now() + 5_000 }
      return value
    }
  }

  async connect() {
    const current = await this.getStatus(true)
    if (!current.installed) return current
    if (current.authenticated) return current

    const executable = await resolveCodexExecutable()
    const result = await runProcess(executable, ['login'], { timeoutMs: CODEX_LOGIN_TIMEOUT_MS })
    if (result.code !== 0) throw new Error(processErrorMessage(result))
    return this.getStatus(true)
  }

  async isAvailable() {
    return (await this.getStatus()).authenticated
  }

  private async runStructured<T>(input: {
    systemPrompt: string
    userPrompt: string
    schema: object
    imageDataUrl?: string
  }): Promise<T> {
    const status = await this.getStatus()
    if (!status.installed) throw new Error(status.detail)
    if (!status.authenticated) throw new Error('Connect TensorPaper to the Codex CLI first.')

    const settings = await this.getSettings()
    const directory = await fs.mkdtemp(path.join(this.tempRoot, 'tensorpaper-codex-'))
    try {
      const systemPromptPath = path.join(directory, 'system-prompt.txt')
      const schemaPath = path.join(directory, 'output-schema.json')
      const outputPath = path.join(directory, 'output.json')
      await Promise.all([
        fs.writeFile(systemPromptPath, input.systemPrompt, 'utf8'),
        fs.writeFile(schemaPath, JSON.stringify(input.schema), 'utf8'),
      ])
      const imagePath = input.imageDataUrl
        ? await writeCodexImageInput(directory, input.imageDataUrl)
        : undefined
      const executable = await resolveCodexExecutable()
      const result = await runProcess(
        executable,
        buildCodexExecArgs({
          model: settings.model,
          reasoningEffort: settings.reasoningEffort,
          systemPromptPath,
          schemaPath,
          outputPath,
          imagePath,
        }),
        { cwd: directory, stdin: input.userPrompt, timeoutMs: CODEX_TIMEOUT_MS }
      )
      if (result.code !== 0) throw new Error(processErrorMessage(result))
      const output = await fs.readFile(outputPath, 'utf8')
      return JSON.parse(output) as T
    } finally {
      await fs.rm(directory, { recursive: true, force: true })
    }
  }

  async testConnection(): Promise<ProviderTestResult> {
    try {
      const result = await this.runStructured<{ ok: boolean; message: string }>({
        systemPrompt: 'Return the requested JSON object and do not use tools.',
        userPrompt: 'Return {"ok":true,"message":"Codex CLI connection successful."}.',
        schema: CONNECTION_TEST_SCHEMA,
      })
      return {
        ok: result.ok === true,
        message: result.message || 'Codex CLI connection successful.',
      }
    } catch (error) {
      return {
        ok: false,
        message: error instanceof Error ? error.message : 'Unable to test Codex CLI.',
      }
    }
  }

  async generate(request: GenerateRequest): Promise<GenerateResult> {
    const settings = await this.getSettings()
    const startedAt = Date.now()
    const result = await this.runStructured<Record<string, unknown>>({
      systemPrompt: request.systemPrompt ?? '',
      userPrompt: request.prompt,
      schema: MARKING_SCHEMA,
      imageDataUrl: request.imageDataUrl,
    })
    return {
      text: JSON.stringify(result),
      provider: 'codex_cli',
      model: settings.model,
      reasoningEffort: settings.reasoningEffort,
      latencyMs: Date.now() - startedAt,
    }
  }
}
