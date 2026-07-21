import { useRef, useState } from 'react'
import { Download, Expand, Loader2, PanelRightClose, Upload } from 'lucide-react'

import type {
  CodexCliStatus,
  InferenceMode,
  InferenceSettings,
  InferenceStatus,
  OpenAIKeyStatus,
  OpenAIModelId,
  OpenAIReasoningEffort,
} from '@/inference/types'
import {
  DesktopInferenceSettings,
  type ConnectionTestSource,
  type SettingsNotice,
} from '@/app/DesktopInferenceSettings'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { exportAttemptsToZipBlob, importAttemptsFromFile } from '@/storage/transfer'

type HomeSettingsDrawerProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  fullscreen: boolean
  onFullscreenChange: (fullscreen: boolean) => void
  isDesktopApp: boolean
  openAISettings: InferenceSettings
  openAIStatus: InferenceStatus | null
  openAIKeyStatus: OpenAIKeyStatus
  openAICodexCliStatus: CodexCliStatus
  openAIApiKeyInput: string
  openAISettingsNotice: SettingsNotice | null
  openAITestingSource: ConnectionTestSource | null
  openAIConnectingCodex: boolean
  onOpenAIModeChange: (mode: InferenceMode) => void
  onOpenAIModelChange: (model: OpenAIModelId) => void
  onOpenAIReasoningChange: (effort: OpenAIReasoningEffort) => void
  onOpenAIApiKeyInputChange: (value: string) => void
  onSaveOpenAIApiKey: () => void
  onClearOpenAIApiKey: () => void
  onTestSavedOpenAIApiKey: () => void
  onEnvironmentPermissionChange: (enabled: boolean) => void
  onTestEnvironmentOpenAIApiKey: () => void
  onConnectCodexCli: () => void
  onTestCodexCli: () => void
  onRefreshOpenAI: () => void
  onTransferComplete: () => void
}

export function HomeSettingsDrawer({
  open,
  onOpenChange,
  fullscreen,
  onFullscreenChange,
  isDesktopApp,
  openAISettings,
  openAIStatus,
  openAIKeyStatus,
  openAICodexCliStatus,
  openAIApiKeyInput,
  openAISettingsNotice,
  openAITestingSource,
  openAIConnectingCodex,
  onOpenAIModeChange,
  onOpenAIModelChange,
  onOpenAIReasoningChange,
  onOpenAIApiKeyInputChange,
  onSaveOpenAIApiKey,
  onClearOpenAIApiKey,
  onTestSavedOpenAIApiKey,
  onEnvironmentPermissionChange,
  onTestEnvironmentOpenAIApiKey,
  onConnectCodexCli,
  onTestCodexCli,
  onRefreshOpenAI,
  onTransferComplete,
}: HomeSettingsDrawerProps) {
  const importInputRef = useRef<HTMLInputElement | null>(null)
  const [transferNotice, setTransferNotice] = useState<SettingsNotice | null>(null)
  const [transferBusy, setTransferBusy] = useState<'export' | 'import' | null>(null)

  const handleExportAttempts = async () => {
    setTransferBusy('export')
    setTransferNotice(null)

    try {
      const blob = await exportAttemptsToZipBlob()
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      const date = new Date().toISOString().slice(0, 10)
      link.href = url
      link.download = `tensorpaper-attempts-${date}.zip`
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
      setTransferNotice({ tone: 'success', message: 'Saved attempts exported.' })
    } catch (error) {
      setTransferNotice({
        tone: 'error',
        message: error instanceof Error ? error.message : 'Unable to export saved attempts.',
      })
    } finally {
      setTransferBusy(null)
    }
  }

  const handleImportFile = async (file: File | null | undefined) => {
    if (!file) return
    setTransferBusy('import')
    setTransferNotice(null)

    try {
      const result = await importAttemptsFromFile(file)
      onTransferComplete()
      setTransferNotice({
        tone: 'success',
        message: `Imported ${result.importedAttempts} attempts and ${result.importedDetails} answers.`,
      })
    } catch (error) {
      setTransferNotice({
        tone: 'error',
        message: error instanceof Error ? error.message : 'Unable to import saved attempts.',
      })
    } finally {
      setTransferBusy(null)
      if (importInputRef.current) {
        importInputRef.current.value = ''
      }
    }
  }

  return (
    <div
      className={cn(
        'fixed inset-0 z-40 transition-opacity duration-300',
        open ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
      )}
    >
      <button
        type="button"
        aria-label="Close settings"
        className={cn(
          'absolute inset-0 bg-slate-950/25 backdrop-blur-[1px] transition-opacity duration-300',
          open ? 'opacity-100' : 'opacity-0'
        )}
        onClick={() => onOpenChange(false)}
      />
      <aside
        className={cn(
          'pointer-events-auto absolute overflow-hidden border border-slate-200/80 bg-white shadow-2xl transition-all duration-300 ease-out dark:border-slate-700/80 dark:bg-slate-950/95 dark:backdrop-blur',
          fullscreen
            ? 'inset-0 rounded-none'
            : 'bottom-[2.5vh] right-4 top-[2.5vh] w-[min(460px,calc(100vw-2rem))] rounded-[30px]',
          open ? 'translate-x-0 opacity-100' : 'translate-x-[115%] opacity-0'
        )}
      >
        <div
          className={cn(
            'flex h-full min-h-0 flex-col',
            fullscreen &&
              'bg-[radial-gradient(circle_at_top_left,_rgba(148,163,184,0.08),_transparent_28%),linear-gradient(180deg,rgba(248,250,252,0.98),rgba(241,245,249,0.92))] dark:bg-[radial-gradient(circle_at_top_left,_rgba(59,130,246,0.12),_transparent_28%),linear-gradient(180deg,rgba(2,6,23,0.98),rgba(15,23,42,0.96))]'
          )}
        >
          <div
            className={cn(
              'flex items-center justify-between border-b border-slate-200/80 px-5 py-4 dark:border-slate-700/80',
              fullscreen && 'px-6 py-5 backdrop-blur'
            )}
          >
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
                Settings
              </p>
              <h2
                className={cn(
                  'mt-1 font-display text-2xl text-slate-900 dark:text-slate-100',
                  fullscreen && 'text-3xl'
                )}
              >
                Desktop settings
              </h2>
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => onFullscreenChange(!fullscreen)}
                className="rounded-full text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              >
                <Expand className="mr-1.5 h-4 w-4" />
                {fullscreen ? 'Exit full screen' : 'Full screen'}
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                onClick={() => onOpenChange(false)}
                className="rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              >
                <PanelRightClose className="h-4 w-4" />
                <span className="sr-only">Close settings</span>
              </Button>
            </div>
          </div>

          <div
            className={cn(
              'min-h-0 flex-1 overflow-y-auto px-5 pb-8 pt-4',
              fullscreen && 'px-6 pb-10 pt-6'
            )}
          >
            {!isDesktopApp ? (
              <div className="rounded-xl border border-slate-200/80 bg-slate-50 px-4 py-3 text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                Desktop inference settings are only available in the Electron app.
              </div>
            ) : (
              <DesktopInferenceSettings
                fullscreen={fullscreen}
                settings={openAISettings}
                status={openAIStatus}
                keyStatus={openAIKeyStatus}
                codexCliStatus={openAICodexCliStatus}
                apiKeyInput={openAIApiKeyInput}
                notice={openAISettingsNotice}
                testingSource={openAITestingSource}
                connectingCodex={openAIConnectingCodex}
                onModeChange={onOpenAIModeChange}
                onModelChange={onOpenAIModelChange}
                onReasoningEffortChange={onOpenAIReasoningChange}
                onApiKeyInputChange={onOpenAIApiKeyInputChange}
                onSaveApiKey={onSaveOpenAIApiKey}
                onClearApiKey={onClearOpenAIApiKey}
                onTestSavedApiKey={onTestSavedOpenAIApiKey}
                onEnvironmentPermissionChange={onEnvironmentPermissionChange}
                onTestEnvironmentApiKey={onTestEnvironmentOpenAIApiKey}
                onConnectCodexCli={onConnectCodexCli}
                onTestCodexCli={onTestCodexCli}
                onRefresh={onRefreshOpenAI}
              />
            )}
            <section className="mt-5 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-4 dark:border-slate-700 dark:bg-slate-900/60">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
                    Data transfer
                  </p>
                  <h3 className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100">
                    Saved attempts
                  </h3>
                </div>
              </div>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                Move saved answers and marks between devices, or import prepared attempts for
                development and display testing.
              </p>
              <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => void handleExportAttempts()}
                  disabled={transferBusy !== null}
                  className="h-10 justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:hover:bg-slate-900"
                >
                  {transferBusy === 'export' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Download className="h-4 w-4" />
                  )}
                  Export
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => importInputRef.current?.click()}
                  disabled={transferBusy !== null}
                  className="h-10 justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:hover:bg-slate-900"
                >
                  {transferBusy === 'import' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="h-4 w-4" />
                  )}
                  Import
                </Button>
              </div>
              <input
                ref={importInputRef}
                type="file"
                accept=".json,.zip,application/json,application/zip"
                className="hidden"
                onChange={(event) => {
                  void handleImportFile(event.target.files?.[0])
                }}
              />
              {transferNotice ? (
                <p
                  className={cn(
                    'mt-3 rounded-xl border px-3 py-2 text-sm',
                    transferNotice.tone === 'success' &&
                      'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/70 dark:bg-emerald-950/30 dark:text-emerald-200',
                    transferNotice.tone === 'error' &&
                      'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/30 dark:text-rose-200',
                    transferNotice.tone === 'info' &&
                      'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                  )}
                >
                  {transferNotice.message}
                </p>
              ) : null}
            </section>
          </div>
        </div>
      </aside>
    </div>
  )
}
