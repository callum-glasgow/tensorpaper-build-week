import { useCallback, useEffect, useState } from 'react'

import type { ConnectionTestSource, SettingsNotice } from '@/app/DesktopInferenceSettings'
import {
  DEFAULT_INFERENCE_SETTINGS,
  type CodexCliStatus,
  type InferenceMode,
  type InferenceSettings,
  type InferenceStatus,
  type OpenAIKeyStatus,
  type OpenAIModelId,
  type OpenAIReasoningEffort,
} from '@/inference/types'
import {
  clearOpenAIApiKey,
  connectCodexCli,
  getInferenceSettings,
  getInferenceStatus,
  getOpenAIKeyStatus,
  saveOpenAIApiKey,
  testEnvironmentOpenAIKey,
  testCodexCli,
  testSavedOpenAIKey,
  updateInferenceSettings,
} from '@/lib/desktop'
import { CONNECTION_TEST_MINIMUM_MS, withMinimumDuration } from '@/lib/minimumDuration'

const EMPTY_KEY_STATUS: OpenAIKeyStatus = {
  savedConfigured: false,
  environmentAvailable: false,
  environmentPermission: false,
  activeSource: null,
}

const EMPTY_CODEX_STATUS: CodexCliStatus = {
  installed: false,
  authenticated: false,
  authMethod: null,
  version: null,
  detail: 'Checking for Codex CLI...',
}

export const useOpenAISettings = (enabled: boolean) => {
  const [settings, setSettings] = useState<InferenceSettings>(DEFAULT_INFERENCE_SETTINGS)
  const [status, setStatus] = useState<InferenceStatus | null>(null)
  const [keyStatus, setKeyStatus] = useState<OpenAIKeyStatus>(EMPTY_KEY_STATUS)
  const [codexCliStatus, setCodexCliStatus] = useState<CodexCliStatus>(EMPTY_CODEX_STATUS)
  const [apiKeyInput, setApiKeyInput] = useState('')
  const [notice, setNotice] = useState<SettingsNotice | null>(null)
  const [testingSource, setTestingSource] = useState<ConnectionTestSource | null>(null)
  const [connectingCodex, setConnectingCodex] = useState(false)

  const refresh = useCallback(async () => {
    if (!enabled) return
    try {
      const [nextSettings, nextStatus, nextKeyStatus] = await Promise.all([
        getInferenceSettings(),
        getInferenceStatus(),
        getOpenAIKeyStatus(),
      ])
      setSettings(nextSettings)
      setStatus(nextStatus)
      setKeyStatus(nextKeyStatus)
      setCodexCliStatus(nextStatus.codexCli ?? EMPTY_CODEX_STATUS)
    } catch (error) {
      setNotice({
        tone: 'error',
        message: error instanceof Error ? error.message : 'Unable to load inference settings.',
      })
    }
  }, [enabled])

  useEffect(() => {
    // This reads the current settings from Electron, so the effect intentionally
    // refreshes React state after the external IPC read completes.
    void refresh()
  }, [refresh])

  const update = useCallback(
    async (patch: Partial<InferenceSettings>, scope: SettingsNotice['scope'] = 'general') => {
      try {
        setSettings(await updateInferenceSettings(patch))
        setNotice(null)
        await refresh()
      } catch (error) {
        setNotice({
          tone: 'error',
          message: error instanceof Error ? error.message : 'Unable to update inference settings.',
          scope,
        })
      }
    },
    [refresh]
  )

  const saveKey = useCallback(async () => {
    if (!apiKeyInput.trim()) {
      setNotice({ tone: 'error', message: 'Enter an OpenAI API key first.', scope: 'saved' })
      return
    }
    try {
      const result = await saveOpenAIApiKey(apiKeyInput)
      setApiKeyInput('')
      setNotice({
        tone: 'info',
        message: result.persisted
          ? 'Key saved securely. It now takes priority over OPENAI_API_KEY.'
          : 'Key saved for this session. It now takes priority over OPENAI_API_KEY.',
        scope: 'saved',
      })
      await refresh()
    } catch (error) {
      setNotice({
        tone: 'error',
        message: error instanceof Error ? error.message : 'Unable to save the OpenAI API key.',
        scope: 'saved',
      })
    }
  }, [apiKeyInput, refresh])

  const clearKey = useCallback(async () => {
    try {
      await clearOpenAIApiKey()
      setNotice({
        tone: 'info',
        message: 'The saved OpenAI API key was removed.',
        scope: 'saved',
      })
      await refresh()
    } catch (error) {
      setNotice({
        tone: 'error',
        message: error instanceof Error ? error.message : 'Unable to remove the OpenAI API key.',
        scope: 'saved',
      })
    }
  }, [refresh])

  const runTest = useCallback(
    async (source: ConnectionTestSource) => {
      setTestingSource(source)
      setNotice(null)
      try {
        const result = await withMinimumDuration(
          source === 'saved'
            ? testSavedOpenAIKey()
            : source === 'environment'
              ? testEnvironmentOpenAIKey()
              : testCodexCli(),
          CONNECTION_TEST_MINIMUM_MS
        )
        await refresh()
        setNotice({
          tone: result.ok ? 'success' : 'error',
          message: result.message,
          scope: source,
        })
      } catch (error) {
        setNotice({
          tone: 'error',
          message: error instanceof Error ? error.message : 'Unable to test the connection.',
          scope: source,
        })
      } finally {
        setTestingSource(null)
      }
    },
    [refresh]
  )

  const connectCodex = useCallback(async () => {
    setConnectingCodex(true)
    setNotice(null)
    try {
      const nextStatus = await withMinimumDuration(connectCodexCli(), CONNECTION_TEST_MINIMUM_MS)
      setCodexCliStatus(nextStatus)
      if (nextStatus.authenticated) await update({ mode: 'codex_cli' }, 'codex')
      setNotice({
        tone: nextStatus.authenticated ? 'success' : 'error',
        message: nextStatus.detail,
        scope: 'codex',
      })
    } catch (error) {
      setNotice({
        tone: 'error',
        message: error instanceof Error ? error.message : 'Unable to connect Codex CLI.',
        scope: 'codex',
      })
    } finally {
      setConnectingCodex(false)
    }
  }, [update])

  return {
    settings,
    status,
    keyStatus,
    codexCliStatus,
    apiKeyInput,
    notice,
    testingSource,
    connectingCodex,
    setApiKeyInput,
    setModel: (model: OpenAIModelId) => void update({ model }),
    setMode: (mode: InferenceMode) => void update({ mode }),
    setReasoningEffort: (reasoningEffort: OpenAIReasoningEffort) =>
      void update({ reasoningEffort }),
    setEnvironmentPermission: (allowEnvironmentApiKey: boolean) =>
      void update({ allowEnvironmentApiKey }, 'environment'),
    saveKey: () => void saveKey(),
    clearKey: () => void clearKey(),
    testSavedKey: () => void runTest('saved'),
    testEnvironmentKey: () => void runTest('environment'),
    testCodexCli: () => void runTest('codex'),
    connectCodexCli: () => void connectCodex(),
    refresh: () => void refresh(),
  }
}
