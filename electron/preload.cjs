const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('tensorpaperDesktop', {
  isElectron: true,
  platform: process.platform,
  versions: {
    chrome: process.versions.chrome,
    electron: process.versions.electron,
  },
  system: {
    openExternal: (url) => ipcRenderer.invoke('system:open-external', url),
    startDictation: () => ipcRenderer.invoke('system:start-dictation'),
    onEscapePressed: (callback) => {
      const listener = () => callback()
      ipcRenderer.on('system:escape-pressed', listener)
      return () => ipcRenderer.removeListener('system:escape-pressed', listener)
    },
  },
  inference: {
    getSettings: () => ipcRenderer.invoke('settings:get-inference'),
    updateSettings: (patch) => ipcRenderer.invoke('settings:update-inference', patch),
    getStatus: () => ipcRenderer.invoke('settings:get-inference-status'),
    getOpenAIKeyStatus: () => ipcRenderer.invoke('settings:get-openai-key-status'),
    getCodexCliStatus: () => ipcRenderer.invoke('settings:get-codex-cli-status'),
    connectCodexCli: () => ipcRenderer.invoke('settings:connect-codex-cli'),
    testCodexCli: () => ipcRenderer.invoke('settings:test-codex-cli'),
    saveOpenAIApiKey: (apiKey) => ipcRenderer.invoke('settings:set-openai-api-key', apiKey),
    clearOpenAIApiKey: () => ipcRenderer.invoke('settings:clear-openai-api-key'),
    testSavedOpenAIKey: () => ipcRenderer.invoke('settings:test-saved-openai-key'),
    testEnvironmentOpenAIKey: () => ipcRenderer.invoke('settings:test-environment-openai-key'),
  },
  marking: {
    mark: (request) => ipcRenderer.invoke('marking:mark', request),
  },
})
