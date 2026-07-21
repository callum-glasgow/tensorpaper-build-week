import type {
  InferenceSettings,
  InferenceStatus,
  CodexCliStatus,
  OpenAIKeyStatus,
  ProviderTestResult,
} from '@/inference/types'
import type { MarkRequest, MarkResponse } from '@/shared/marking'

declare global {
  interface Window {
    tensorpaperDesktop?: {
      isElectron: boolean
      platform: string
      versions: { chrome: string; electron: string }
      system: {
        openExternal: (url: string) => Promise<{ ok: boolean }>
        startDictation: () => Promise<{ started: boolean; message: string }>
        onEscapePressed: (callback: () => void) => () => void
      }
      inference: {
        getSettings: () => Promise<InferenceSettings>
        updateSettings: (patch: Partial<InferenceSettings>) => Promise<InferenceSettings>
        getStatus: () => Promise<InferenceStatus>
        getOpenAIKeyStatus: () => Promise<OpenAIKeyStatus>
        getCodexCliStatus: () => Promise<CodexCliStatus>
        connectCodexCli: () => Promise<CodexCliStatus>
        testCodexCli: () => Promise<ProviderTestResult>
        saveOpenAIApiKey: (apiKey: string) => Promise<{ configured: boolean; persisted: boolean }>
        clearOpenAIApiKey: () => Promise<{ configured: boolean }>
        testSavedOpenAIKey: () => Promise<ProviderTestResult>
        testEnvironmentOpenAIKey: () => Promise<ProviderTestResult>
      }
      marking: { mark: (request: MarkRequest) => Promise<MarkResponse> }
    }
  }
}

const isWindowWithDesktopBridge = (
  value: Window
): value is Window & { tensorpaperDesktop: { isElectron: boolean } } =>
  typeof value.tensorpaperDesktop?.isElectron === 'boolean'

const getDesktopBridge = () => {
  if (typeof window === 'undefined' || !isWindowWithDesktopBridge(window)) {
    throw new Error('Electron desktop bridge is unavailable.')
  }
  return window.tensorpaperDesktop
}

export const isElectronDesktop = () =>
  typeof window !== 'undefined' && isWindowWithDesktopBridge(window)
    ? window.tensorpaperDesktop.isElectron
    : false

export const openExternalUrl = async (url: string) => {
  return getDesktopBridge().system.openExternal(url)
}

export const startSystemDictation = async () => getDesktopBridge().system.startDictation()

export const onSystemEscapePressed = (callback: () => void) =>
  getDesktopBridge().system.onEscapePressed(callback)

export const getInferenceSettings = () => getDesktopBridge().inference.getSettings()
export const updateInferenceSettings = (patch: Partial<InferenceSettings>) =>
  getDesktopBridge().inference.updateSettings(patch)
export const getInferenceStatus = () => getDesktopBridge().inference.getStatus()
export const getOpenAIKeyStatus = () => getDesktopBridge().inference.getOpenAIKeyStatus()
export const getCodexCliStatus = () => getDesktopBridge().inference.getCodexCliStatus()
export const connectCodexCli = () => getDesktopBridge().inference.connectCodexCli()
export const testCodexCli = () => getDesktopBridge().inference.testCodexCli()
export const saveOpenAIApiKey = (apiKey: string) =>
  getDesktopBridge().inference.saveOpenAIApiKey(apiKey)
export const clearOpenAIApiKey = () => getDesktopBridge().inference.clearOpenAIApiKey()
export const testSavedOpenAIKey = () => getDesktopBridge().inference.testSavedOpenAIKey()
export const testEnvironmentOpenAIKey = () =>
  getDesktopBridge().inference.testEnvironmentOpenAIKey()
export const markAnswerInDesktop = (request: MarkRequest) =>
  getDesktopBridge().marking.mark(request)
