import {
  ExternalLink,
  KeyRound,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
  Terminal,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  OPENAI_MODELS,
  OPENAI_REASONING_EFFORTS,
  type CodexCliStatus,
  type InferenceMode,
  type InferenceSettings,
  type InferenceStatus,
  type OpenAIKeyStatus,
  type OpenAIModelId,
  type OpenAIReasoningEffort,
} from '@/inference/types'
import { openExternalUrl } from '@/lib/desktop'
import { cn } from '@/lib/utils'

const CODEX_CLI_DOWNLOAD_URL = 'https://github.com/openai/codex/releases/latest'

export type ConnectionTestSource = 'saved' | 'environment' | 'codex'
export type SettingsNotice = {
  tone: 'success' | 'error' | 'info'
  message: string
  scope?: ConnectionTestSource | 'general'
}

type Props = {
  fullscreen?: boolean
  settings: InferenceSettings
  status: InferenceStatus | null
  keyStatus: OpenAIKeyStatus
  codexCliStatus: CodexCliStatus
  apiKeyInput: string
  notice: SettingsNotice | null
  testingSource: ConnectionTestSource | null
  connectingCodex: boolean
  onModeChange: (mode: InferenceMode) => void
  onModelChange: (model: OpenAIModelId) => void
  onReasoningEffortChange: (effort: OpenAIReasoningEffort) => void
  onApiKeyInputChange: (value: string) => void
  onSaveApiKey: () => void
  onClearApiKey: () => void
  onTestSavedApiKey: () => void
  onEnvironmentPermissionChange: (enabled: boolean) => void
  onTestEnvironmentApiKey: () => void
  onConnectCodexCli: () => void
  onTestCodexCli: () => void
  onRefresh: () => void
}

export function DesktopInferenceSettings({
  fullscreen = false,
  settings,
  status,
  keyStatus,
  codexCliStatus,
  apiKeyInput,
  notice,
  testingSource,
  connectingCodex,
  onModeChange,
  onModelChange,
  onReasoningEffortChange,
  onApiKeyInputChange,
  onSaveApiKey,
  onClearApiKey,
  onTestSavedApiKey,
  onEnvironmentPermissionChange,
  onTestEnvironmentApiKey,
  onConnectCodexCli,
  onTestCodexCli,
  onRefresh,
}: Props) {
  const renderNotice = (scope: SettingsNotice['scope']) =>
    notice && notice.scope === scope ? (
      <div
        role="status"
        className={cn(
          'mt-3 rounded-xl border px-3 py-2 text-xs',
          notice.tone === 'success' &&
            'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200',
          notice.tone === 'error' &&
            'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200',
          notice.tone === 'info' &&
            'border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-200'
        )}
      >
        {notice.message}
      </div>
    ) : null

  return (
    <div className={cn('space-y-5', fullscreen && 'mx-auto w-full max-w-4xl')}>
      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Marking connection
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Choose direct OpenAI API access or your signed-in Codex CLI.
            </p>
          </div>
          <Button type="button" size="sm" variant="secondary" onClick={onRefresh}>
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
            Refresh
          </Button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1 dark:bg-slate-950">
          <Button
            type="button"
            size="sm"
            variant={settings.mode === 'openai_api' ? 'default' : 'ghost'}
            onClick={() => onModeChange('openai_api')}
          >
            OpenAI API
          </Button>
          <Button
            type="button"
            size="sm"
            variant={settings.mode === 'codex_cli' ? 'default' : 'ghost'}
            onClick={() => onModeChange('codex_cli')}
          >
            Codex CLI
          </Button>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="space-y-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
            Model
            <select
              value={settings.model}
              onChange={(event) => onModelChange(event.target.value as OpenAIModelId)}
              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 shadow-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              {OPENAI_MODELS.map((model) => (
                <option key={model.id} value={model.id}>
                  {model.label}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
            Reasoning effort
            <select
              value={settings.reasoningEffort}
              onChange={(event) =>
                onReasoningEffortChange(event.target.value as OpenAIReasoningEffort)
              }
              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm capitalize text-slate-900 shadow-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              {OPENAI_REASONING_EFFORTS.map((effort) => (
                <option key={effort} value={effort}>
                  {effort === 'none' && settings.mode === 'codex_cli'
                    ? 'none (Codex minimal)'
                    : effort}
                </option>
              ))}
            </select>
          </label>
        </div>

        {status ? (
          <div className="mt-4 rounded-xl border border-dashed border-slate-200 px-3 py-2 text-xs text-slate-600 dark:border-slate-700 dark:text-slate-300">
            <p className="font-semibold text-slate-900 dark:text-slate-100">{status.detail}</p>
            <p className="mt-1">{status.warning}</p>
          </div>
        ) : null}
      </div>

      <section
        aria-labelledby="saved-api-key-heading"
        className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900"
      >
        <div className="flex items-start gap-3">
          <KeyRound className="mt-0.5 h-4 w-4 text-slate-500" />
          <div className="min-w-0 flex-1">
            <p
              id="saved-api-key-heading"
              className="text-sm font-semibold text-slate-900 dark:text-slate-100"
            >
              Your API key
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              A key entered here is stored securely and always overrides the environment key.
            </p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <Input
                type="password"
                autoComplete="off"
                value={apiKeyInput}
                onChange={(event) => onApiKeyInputChange(event.target.value)}
                placeholder="sk-..."
              />
              <Button type="button" onClick={onSaveApiKey}>
                Save key
              </Button>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={!keyStatus.savedConfigured || testingSource !== null}
                onClick={onTestSavedApiKey}
              >
                {testingSource === 'saved' ? (
                  <>
                    <LoaderCircle className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    Testing...
                  </>
                ) : (
                  'Test saved key'
                )}
              </Button>
              {keyStatus.savedConfigured ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={testingSource !== null}
                  onClick={onClearApiKey}
                >
                  Remove saved key
                </Button>
              ) : null}
            </div>
            {renderNotice('saved')}
          </div>
        </div>
      </section>

      <section
        aria-labelledby="environment-api-key-heading"
        className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900"
      >
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-4 w-4 text-slate-500" />
          <div className="min-w-0 flex-1">
            <p
              id="environment-api-key-heading"
              className="text-sm font-semibold text-slate-900 dark:text-slate-100"
            >
              Environment key permission
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              OPENAI_API_KEY is {keyStatus.environmentAvailable ? 'available' : 'not available'}.
              TensorPaper will not read or use it until you grant permission.
            </p>
            <label className="mt-3 flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={settings.allowEnvironmentApiKey}
                disabled={!keyStatus.environmentAvailable}
                onChange={(event) => onEnvironmentPermissionChange(event.target.checked)}
              />
              Allow TensorPaper to use OPENAI_API_KEY
            </label>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="mt-3"
              disabled={
                !keyStatus.environmentAvailable ||
                !settings.allowEnvironmentApiKey ||
                testingSource !== null
              }
              onClick={onTestEnvironmentApiKey}
            >
              {testingSource === 'environment' ? (
                <>
                  <LoaderCircle className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  Testing...
                </>
              ) : (
                'Test environment key'
              )}
            </Button>
            {renderNotice('environment')}
          </div>
        </div>
      </section>

      <section
        aria-labelledby="codex-cli-heading"
        className={cn(
          'rounded-2xl border bg-white p-4 shadow-sm dark:bg-slate-900',
          settings.mode === 'codex_cli'
            ? 'border-sky-300 ring-1 ring-sky-200 dark:border-sky-700 dark:ring-sky-900'
            : 'border-slate-200/80 dark:border-slate-700'
        )}
      >
        <div className="flex items-start gap-3">
          <Terminal className="mt-0.5 h-4 w-4 text-slate-500" />
          <div className="min-w-0 flex-1">
            <p
              id="codex-cli-heading"
              className="text-sm font-semibold text-slate-900 dark:text-slate-100"
            >
              Codex CLI connection
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {codexCliStatus.detail}
              {codexCliStatus.version ? ` ${codexCliStatus.version}.` : ''}
            </p>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              Marking runs are temporary, read-only, shell/web-disabled, and constrained to JSON.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {!codexCliStatus.authenticated ? (
                <Button
                  type="button"
                  size="sm"
                  disabled={!codexCliStatus.installed || connectingCodex}
                  onClick={onConnectCodexCli}
                >
                  {connectingCodex ? (
                    <>
                      <LoaderCircle className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                      Connecting...
                    </>
                  ) : (
                    'Connect Codex CLI'
                  )}
                </Button>
              ) : null}
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={!codexCliStatus.authenticated || testingSource !== null}
                onClick={onTestCodexCli}
              >
                {testingSource === 'codex' ? (
                  <>
                    <LoaderCircle className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    Testing...
                  </>
                ) : (
                  'Test Codex CLI'
                )}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => void openExternalUrl(CODEX_CLI_DOWNLOAD_URL)}
              >
                Download Codex CLI
                <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
              </Button>
            </div>
            {renderNotice('codex')}
          </div>
        </div>
      </section>

      <p className="text-xs text-slate-500 dark:text-slate-400">
        Both OpenAI key tests use the free omni-moderation-latest safety endpoint. The Codex test
        uses the selected model through your Codex login.
      </p>

      {notice && (!notice.scope || notice.scope === 'general') ? (
        <div
          className={cn(
            'rounded-xl border px-3 py-2 text-xs',
            notice.tone === 'success' && 'border-emerald-200 bg-emerald-50 text-emerald-900',
            notice.tone === 'error' && 'border-rose-200 bg-rose-50 text-rose-900',
            notice.tone === 'info' && 'border-sky-200 bg-sky-50 text-sky-900'
          )}
        >
          {notice.message}
        </div>
      ) : null}
    </div>
  )
}
