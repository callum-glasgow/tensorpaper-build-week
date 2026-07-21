import type { GenerateRequest, GenerateResult, InferenceMode } from './types'

export interface InferenceProvider {
  id: InferenceMode
  isAvailable(): Promise<boolean>
  generate(request: GenerateRequest): Promise<GenerateResult>
}
