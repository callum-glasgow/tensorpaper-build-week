import { contextBridge, ipcRenderer } from 'electron'

import type {
  InferenceSettings,
  InferenceStatus,
  CodexCliStatus,
  OpenAIKeyStatus,
  ProviderTestResult,
} from '../src/inference/types.js'
import type { MarkRequest, MarkResponse } from '../src/shared/marking.js'

contextBridge.exposeInMainWorld('tensorpaperDesktop', {
  isElectron: true,
  platform: process.platform,
  versions: {
    chrome: process.versions.chrome,
    electron: process.versions.electron,
  },
  system: {
    openExternal: (url: string) =>
      ipcRenderer.invoke('system:open-external', url) as Promise<{ ok: boolean }>,
    startDictation: () =>
      ipcRenderer.invoke('system:start-dictation') as Promise<{
        started: boolean
        message: string
      }>,
    onEscapePressed: (callback: () => void) => {
      const listener = () => callback()
      ipcRenderer.on('system:escape-pressed', listener)
      return () => ipcRenderer.removeListener('system:escape-pressed', listener)
    },
  },
  inference: {
    getSettings: () => ipcRenderer.invoke('settings:get-inference') as Promise<InferenceSettings>,
    updateSettings: (patch: Partial<InferenceSettings>) =>
      ipcRenderer.invoke('settings:update-inference', patch) as Promise<InferenceSettings>,
    getStatus: () =>
      ipcRenderer.invoke('settings:get-inference-status') as Promise<InferenceStatus>,
    getOpenAIKeyStatus: () =>
      ipcRenderer.invoke('settings:get-openai-key-status') as Promise<OpenAIKeyStatus>,
    getCodexCliStatus: () =>
      ipcRenderer.invoke('settings:get-codex-cli-status') as Promise<CodexCliStatus>,
    connectCodexCli: () =>
      ipcRenderer.invoke('settings:connect-codex-cli') as Promise<CodexCliStatus>,
    testCodexCli: () =>
      ipcRenderer.invoke('settings:test-codex-cli') as Promise<ProviderTestResult>,
    saveOpenAIApiKey: (apiKey: string) =>
      ipcRenderer.invoke('settings:set-openai-api-key', apiKey) as Promise<{
        configured: boolean
        persisted: boolean
      }>,
    clearOpenAIApiKey: () =>
      ipcRenderer.invoke('settings:clear-openai-api-key') as Promise<{ configured: boolean }>,
    testSavedOpenAIKey: () =>
      ipcRenderer.invoke('settings:test-saved-openai-key') as Promise<ProviderTestResult>,
    testEnvironmentOpenAIKey: () =>
      ipcRenderer.invoke('settings:test-environment-openai-key') as Promise<ProviderTestResult>,
  },
  marking: {
    mark: (request: MarkRequest) =>
      ipcRenderer.invoke('marking:mark', request) as Promise<MarkResponse>,
  },
})
