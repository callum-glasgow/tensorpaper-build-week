import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  BrowserWindow,
  Menu,
  app,
  ipcMain,
  nativeImage,
  nativeTheme,
  protocol,
  session,
  shell,
} from 'electron'

import { CodexCliService } from './codexCli.js'
import { findDeepLinkArg, normalizeDeepLinkUrl, resolveAppUrl } from './deepLinks.js'
import { markDesktopAnswer } from './marking.js'
import { registerTensorpaperProtocol } from './protocol.js'
import { InferenceManager } from '../src/inference/InferenceManager.js'
import { OpenAIProvider, testOpenAiApiKey } from '../src/inference/providers/OpenAIProvider.js'
import type { InferenceSettings, InferenceStatus, OpenAIKeyStatus } from '../src/inference/types.js'
import { resolveOpenAIKeySource, selectOpenAIApiKey } from '../src/main/settings/openAiKeyPolicy.js'
import { SecureStore } from '../src/main/settings/secureStore.js'
import { SettingsStore } from '../src/main/settings/settingsStore.js'
import type { MarkRequest } from '../src/shared/marking.js'
import { APP_DEEP_LINK_ORIGIN, APP_DEEP_LINK_SCHEME } from '../src/shared/appLinks.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DESKTOP_PARTITION = 'persist:tensorpaper'
let mainWindow: BrowserWindow | null = null
let pendingDeepLinkUrl: string | null = null

protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_DEEP_LINK_SCHEME,
    privileges: {
      secure: true,
      standard: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
])

const openDeepLink = (rawUrl: string) => {
  const normalizedUrl = normalizeDeepLinkUrl(rawUrl)
  if (!normalizedUrl) return false
  pendingDeepLinkUrl = normalizedUrl
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.focus()
    void mainWindow.loadURL(normalizedUrl)
    pendingDeepLinkUrl = null
  }
  return true
}

const resolveRendererDistPath = () => path.resolve(__dirname, '../../dist')
const resolveIconPath = (fileName: string) =>
  app.isPackaged
    ? path.join(process.resourcesPath, fileName)
    : path.resolve(__dirname, '../../build', fileName)
const loadWindowIcon = () =>
  nativeImage.createFromPath(
    resolveIconPath(nativeTheme.shouldUseDarkColors ? 'icon-dark.png' : 'icon-light.png')
  )

const applyThemedAppIcon = () => {
  const icon = loadWindowIcon()
  app.dock?.setIcon(icon)
  for (const window of BrowserWindow.getAllWindows()) window.setIcon(icon)
}

const readEnvironmentApiKey = () => process.env.OPENAI_API_KEY?.trim() || null

const createServices = () => {
  const settingsStore = new SettingsStore(app.getPath('userData'))
  const secureStore = new SecureStore(app.getPath('userData'))

  const getKeyStatus = async (): Promise<OpenAIKeyStatus> => {
    const [savedConfigured, settings] = await Promise.all([
      secureStore.hasOpenAiApiKey(),
      settingsStore.getSettings(),
    ])
    const environmentAvailable = Boolean(readEnvironmentApiKey())
    return {
      savedConfigured,
      environmentAvailable,
      environmentPermission: settings.allowEnvironmentApiKey,
      activeSource: resolveOpenAIKeySource(
        savedConfigured,
        environmentAvailable,
        settings.allowEnvironmentApiKey
      ),
    }
  }

  const getActiveApiKey = async () => {
    const saved = await secureStore.getOpenAiApiKey()
    const settings = await settingsStore.getSettings()
    return selectOpenAIApiKey(saved, readEnvironmentApiKey(), settings.allowEnvironmentApiKey)
  }

  const openAI = new OpenAIProvider({
    getApiKey: getActiveApiKey,
    getSettings: () => settingsStore.getSettings(),
  })
  const codexCli = new CodexCliService({
    getSettings: () => settingsStore.getSettings(),
    tempRoot: app.getPath('temp'),
  })
  const inferenceManager = new InferenceManager({
    openAI,
    codexCli,
    getSettings: () => settingsStore.getSettings(),
  })

  const getInferenceStatus = async (): Promise<InferenceStatus> => {
    const [settings, keyStatus] = await Promise.all([settingsStore.getSettings(), getKeyStatus()])
    if (settings.mode === 'codex_cli') {
      const codexStatus = await codexCli.getStatus()
      return {
        mode: 'codex_cli',
        label: 'Codex CLI',
        detail: `${settings.model}, ${settings.reasoningEffort} reasoning, ${codexStatus.detail}`,
        warning:
          'Each mark uses a temporary, read-only Codex CLI run with schema-validated JSON output.',
        available: codexStatus.authenticated,
        canGenerate: codexStatus.authenticated,
        keySource: null,
        codexCli: codexStatus,
      }
    }
    const sourceLabel =
      keyStatus.activeSource === 'saved'
        ? 'saved user key'
        : keyStatus.activeSource === 'environment'
          ? 'approved OPENAI_API_KEY'
          : 'no active API key'
    return {
      mode: 'openai_api',
      label: 'OpenAI API',
      detail: `${settings.model}, ${settings.reasoningEffort} reasoning, ${sourceLabel}`,
      warning:
        keyStatus.activeSource === 'saved'
          ? 'Your saved key takes priority over the environment key.'
          : 'Answers are sent to the OpenAI API for marking.',
      available: keyStatus.activeSource !== null,
      canGenerate: keyStatus.activeSource !== null,
      keySource: keyStatus.activeSource,
      codexCli: await codexCli.getStatus(),
    }
  }

  return {
    settingsStore,
    secureStore,
    inferenceManager,
    codexCli,
    getKeyStatus,
    getInferenceStatus,
  }
}

const registerDesktopIpc = (services: ReturnType<typeof createServices>) => {
  ipcMain.handle('settings:get-inference', () => services.settingsStore.getSettings())
  ipcMain.handle('settings:update-inference', (_event, patch: Partial<InferenceSettings>) =>
    services.settingsStore.updateSettings(patch)
  )
  ipcMain.handle('settings:get-openai-key-status', () => services.getKeyStatus())
  ipcMain.handle('settings:get-codex-cli-status', () => services.codexCli.getStatus(true))
  ipcMain.handle('settings:connect-codex-cli', () => services.codexCli.connect())
  ipcMain.handle('settings:test-codex-cli', () => services.codexCli.testConnection())
  ipcMain.handle('settings:set-openai-api-key', async (_event, apiKey: string) => {
    const result = await services.secureStore.setOpenAiApiKey(apiKey)
    return { configured: true, persisted: result.persisted }
  })
  ipcMain.handle('settings:clear-openai-api-key', async () => {
    await services.secureStore.clearOpenAiApiKey()
    return { configured: false }
  })
  ipcMain.handle('settings:test-saved-openai-key', async () => {
    const key = await services.secureStore.getOpenAiApiKey()
    return testOpenAiApiKey(key ?? '')
  })
  ipcMain.handle('settings:test-environment-openai-key', async () => {
    const settings = await services.settingsStore.getSettings()
    if (!settings.allowEnvironmentApiKey) {
      return {
        ok: false,
        message: 'Grant permission before testing OPENAI_API_KEY from the environment.',
      }
    }
    return testOpenAiApiKey(readEnvironmentApiKey() ?? '')
  })
  ipcMain.handle('settings:get-inference-status', () => services.getInferenceStatus())
  ipcMain.handle('marking:mark', (_event, request: MarkRequest) =>
    markDesktopAnswer(request, { inferenceManager: services.inferenceManager })
  )
  ipcMain.handle('system:open-external', async (_event, url: string) => {
    await shell.openExternal(url)
    return { ok: true }
  })
  ipcMain.handle('system:start-dictation', () => {
    if (process.platform !== 'darwin') {
      return {
        started: false,
        message: 'Use your operating system dictation shortcut while the answer box is focused.',
      }
    }
    Menu.sendActionToFirstResponder('startDictation:')
    return {
      started: true,
      message: 'macOS Dictation started. Press Escape or your Dictation shortcut when finished.',
    }
  })
}

const createMainWindow = async () => {
  const preloadPath = app.isPackaged
    ? path.join(process.resourcesPath, 'electron', 'preload.cjs')
    : path.resolve(__dirname, '../../electron/preload.cjs')
  const window = new BrowserWindow({
    width: 1440,
    height: 960,
    minWidth: 1100,
    minHeight: 720,
    backgroundColor: '#f3efe7',
    autoHideMenuBar: true,
    icon: loadWindowIcon(),
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      partition: DESKTOP_PARTITION,
    },
  })
  mainWindow = window
  window.on('closed', () => {
    if (mainWindow === window) mainWindow = null
  })
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event, navigationUrl) => {
    if (!navigationUrl.startsWith(`${APP_DEEP_LINK_ORIGIN}/`)) event.preventDefault()
  })
  window.webContents.on('before-input-event', (_event, input) => {
    if (input.type === 'keyDown' && input.key === 'Escape' && !input.isAutoRepeat) {
      window.webContents.send('system:escape-pressed')
    }
  })
  const initialUrl = pendingDeepLinkUrl ?? resolveAppUrl()
  pendingDeepLinkUrl = null
  await window.loadURL(initialUrl)
  return window
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  const initialDeepLinkArg = findDeepLinkArg(process.argv)
  if (initialDeepLinkArg) openDeepLink(initialDeepLinkArg)

  app.on('open-url', (event, url) => {
    event.preventDefault()
    openDeepLink(url)
  })
  app.on('second-instance', (_event, argv) => {
    const deepLinkArg = findDeepLinkArg(argv)
    if (deepLinkArg) return void openDeepLink(deepLinkArg)
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })

  app.whenReady().then(async () => {
    app.setAsDefaultProtocolClient(APP_DEEP_LINK_SCHEME)
    applyThemedAppIcon()
    nativeTheme.on('updated', applyThemedAppIcon)
    const desktopSession = session.fromPartition(DESKTOP_PARTITION)
    const services = createServices()
    registerDesktopIpc(services)
    await registerTensorpaperProtocol({
      rendererDistPath: resolveRendererDistPath(),
      session: desktopSession,
    })
    await createMainWindow()
    app.on('activate', async () => {
      if (BrowserWindow.getAllWindows().length === 0) await createMainWindow()
    })
  })
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
