import type { InferenceProvider } from './InferenceProvider.js'
import type { GenerateRequest, GenerateResult, InferenceSettings } from './types.js'

export class InferenceManager {
  private readonly openAI: InferenceProvider
  private readonly codexCli: InferenceProvider
  private readonly getSettings: () => Promise<InferenceSettings>

  constructor(input: {
    openAI: InferenceProvider
    codexCli: InferenceProvider
    getSettings: () => Promise<InferenceSettings>
  }) {
    this.openAI = input.openAI
    this.codexCli = input.codexCli
    this.getSettings = input.getSettings
  }

  async generate(request: GenerateRequest): Promise<GenerateResult> {
    const settings = await this.getSettings()
    return settings.mode === 'codex_cli'
      ? this.codexCli.generate(request)
      : this.openAI.generate(request)
  }
}
