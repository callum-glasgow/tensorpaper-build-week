import { Moon, PanelRightClose, Sun } from 'lucide-react'

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DesktopInferenceSettings,
  type ConnectionTestSource,
  type SettingsNotice,
} from '@/app/DesktopInferenceSettings'
import type {
  CodexCliStatus,
  InferenceMode,
  InferenceSettings,
  InferenceStatus,
  OpenAIKeyStatus,
  OpenAIModelId,
  OpenAIReasoningEffort,
} from '@/inference/types'
import { cn } from '@/lib/utils'
import type { LeafQuestion } from '@/lib/types'

type QuestionSection = {
  id: string
  label: string
  indexes: number[]
}

type SettingsTab = 'questions' | 'options' | 'desktop'

type PaperSettingsDrawerProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  openSettingsSections: string[]
  onOpenSettingsSectionsChange: (value: string[]) => void
  theme: 'light' | 'dark'
  onToggleTheme: () => void
  autoScrollEnabled: boolean
  onToggleAutoScroll: () => void
  lockAnswerAfterSubmit: boolean
  onToggleLockAnswerAfterSubmit: () => void
  isQuestionLocked: boolean
  isFullPaperMode: boolean
  openQuestionSections: string[]
  onOpenQuestionSectionsChange: (value: string[]) => void
  sectionedQuestions: QuestionSection[]
  scopedLeafQuestions: LeafQuestion[]
  leafQuestions: LeafQuestion[]
  currentIndex: number
  submitted: Record<string, boolean>
  onJumpToQuestion: (index: number) => void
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
}

export function PaperSettingsDrawer({
  open,
  onOpenChange,
  openSettingsSections,
  onOpenSettingsSectionsChange,
  theme,
  onToggleTheme,
  autoScrollEnabled,
  onToggleAutoScroll,
  lockAnswerAfterSubmit,
  onToggleLockAnswerAfterSubmit,
  isQuestionLocked,
  isFullPaperMode,
  openQuestionSections,
  onOpenQuestionSectionsChange,
  sectionedQuestions,
  scopedLeafQuestions,
  leafQuestions,
  currentIndex,
  submitted,
  onJumpToQuestion,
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
}: PaperSettingsDrawerProps) {
  const settingsTabs: { id: SettingsTab; label: string }[] = [
    { id: 'questions', label: 'Questions' },
    { id: 'options', label: 'Options' },
    ...(isDesktopApp ? [{ id: 'desktop' as const, label: 'LLM' }] : []),
  ]
  const activeSettingsTab: SettingsTab = openSettingsSections.includes('questions')
    ? 'questions'
    : openSettingsSections.includes('options')
      ? 'options'
      : isDesktopApp && openSettingsSections.includes('desktop')
        ? 'desktop'
        : 'questions'

  return (
    <div
      className={cn(
        'fixed inset-0 z-40 transition-opacity duration-300',
        open ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
      )}
    >
      <button
        type="button"
        aria-label="Close paper settings"
        className={cn(
          'absolute inset-0 bg-slate-950/25 backdrop-blur-[1px] transition-opacity duration-300',
          open ? 'opacity-100' : 'opacity-0'
        )}
        onClick={() => onOpenChange(false)}
      />
      <aside
        className={cn(
          'pointer-events-auto absolute bottom-[2.5vh] right-4 top-[2.5vh] w-[min(460px,calc(100vw-2rem))] overflow-hidden rounded-[30px] border border-slate-200/80 bg-white shadow-2xl transition-all duration-300 ease-out dark:border-slate-700/80 dark:bg-slate-950/95 dark:backdrop-blur',
          open ? 'translate-x-0 opacity-100' : 'translate-x-[115%] opacity-0'
        )}
      >
        <div className="flex h-full min-h-0 flex-col">
          <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-4 dark:border-slate-700/80">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
                Settings
              </p>
              <h2 className="mt-1 font-display text-2xl text-slate-900 dark:text-slate-100">
                Paper settings
              </h2>
            </div>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              onClick={() => onOpenChange(false)}
              className="rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            >
              <PanelRightClose className="h-4 w-4" />
              <span className="sr-only">Close paper settings</span>
            </Button>
          </div>

          <div className="min-h-0 flex-1 overflow-hidden px-5 pb-6 pt-4">
            <div className="flex h-full min-h-0 flex-col">
              <div
                role="tablist"
                aria-label="Paper settings sections"
                className={cn(
                  'grid shrink-0 gap-1 border-b border-slate-200/80 py-3 dark:border-slate-700/80',
                  isDesktopApp ? 'grid-cols-3' : 'grid-cols-2'
                )}
              >
                {settingsTabs.map((tab) => {
                  const selected = activeSettingsTab === tab.id

                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => onOpenSettingsSectionsChange([tab.id])}
                      className={cn(
                        'h-9 rounded-xl px-2 text-sm font-semibold transition-colors',
                        selected
                          ? 'bg-slate-900 text-white shadow-sm dark:bg-slate-100 dark:text-slate-950'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100'
                      )}
                    >
                      {tab.label}
                    </button>
                  )
                })}
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto py-3 pr-1">
                {activeSettingsTab === 'options' ? (
                  <div className="space-y-3">
                    <div className="rounded-xl border border-slate-200/80 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            Dark mode
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            Switch between light and dark themes.
                          </p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={theme === 'dark'}
                          onClick={onToggleTheme}
                          className={cn(
                            'relative inline-flex h-6 w-11 items-center rounded-full transition-colors',
                            theme === 'dark' ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
                          )}
                        >
                          <span
                            className={cn(
                              'h-5 w-5 rounded-full bg-white shadow-sm transition-transform',
                              theme === 'dark' ? 'translate-x-5' : 'translate-x-0.5'
                            )}
                          />
                          <span className="sr-only">Toggle dark mode</span>
                        </button>
                      </div>
                      <div className="mt-2 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        {theme === 'dark' ? (
                          <Moon className="h-3.5 w-3.5" />
                        ) : (
                          <Sun className="h-3.5 w-3.5" />
                        )}
                        {theme === 'dark' ? 'Dark mode enabled' : 'Light mode enabled'}
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200/80 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            Auto scroll PDF
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            Smooth scroll to the active preview after switching questions.
                          </p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={autoScrollEnabled}
                          onClick={onToggleAutoScroll}
                          className={cn(
                            'relative inline-flex h-6 w-11 items-center rounded-full transition-colors',
                            autoScrollEnabled ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
                          )}
                        >
                          <span
                            className={cn(
                              'h-5 w-5 rounded-full bg-white shadow-sm transition-transform',
                              autoScrollEnabled ? 'translate-x-5' : 'translate-x-0.5'
                            )}
                          />
                          <span className="sr-only">Toggle auto scroll</span>
                        </button>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200/80 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            Lock answer after submit
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            Make the answer text box read-only while and after marking.
                          </p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={lockAnswerAfterSubmit}
                          onClick={onToggleLockAnswerAfterSubmit}
                          className={cn(
                            'relative inline-flex h-6 w-11 items-center rounded-full transition-colors',
                            lockAnswerAfterSubmit
                              ? 'bg-emerald-500'
                              : 'bg-slate-300 dark:bg-slate-700'
                          )}
                        >
                          <span
                            className={cn(
                              'h-5 w-5 rounded-full bg-white shadow-sm transition-transform',
                              lockAnswerAfterSubmit ? 'translate-x-5' : 'translate-x-0.5'
                            )}
                          />
                          <span className="sr-only">Toggle answer locking</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : null}

                {isDesktopApp && activeSettingsTab === 'desktop' ? (
                  <DesktopInferenceSettings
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
                ) : null}

                {activeSettingsTab === 'questions' ? (
                  <div className="flex min-h-0 flex-1 flex-col">
                    <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">
                      {isQuestionLocked
                        ? 'This shared link is locked to one question.'
                        : 'Click a question to jump to it.'}
                    </p>

                    {isFullPaperMode ? (
                      <Accordion
                        type="multiple"
                        value={openQuestionSections}
                        onValueChange={onOpenQuestionSectionsChange}
                        className="min-h-0 flex-1 overflow-y-auto pb-4 pr-1"
                      >
                        {sectionedQuestions.map((section) => (
                          <AccordionItem
                            key={section.id}
                            value={section.id}
                            className="border-b border-slate-200/80 dark:border-slate-700/80"
                          >
                            <AccordionTrigger className="py-2 text-sm font-semibold text-slate-900 no-underline hover:no-underline dark:text-slate-100">
                              {section.label}
                            </AccordionTrigger>
                            <AccordionContent className="pb-2">
                              <div className="space-y-2">
                                {section.indexes.map((index) => {
                                  const question = scopedLeafQuestions[index]
                                  if (!question) return null
                                  const actualIndex = leafQuestions.findIndex(
                                    (item) => item.leafId === question.leafId
                                  )
                                  const isActive = currentIndex === actualIndex
                                  const isMarked = Boolean(submitted[question.leafId])
                                  return (
                                    <button
                                      key={question.leafId}
                                      type="button"
                                      onClick={() => onJumpToQuestion(actualIndex)}
                                      className={cn(
                                        'flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left text-sm transition-colors',
                                        isActive
                                          ? 'border-2 border-blue-500 bg-white text-slate-900 dark:border-blue-400 dark:bg-slate-900 dark:text-slate-100'
                                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                                      )}
                                    >
                                      <span
                                        className="font-semibold"
                                        style={{ fontVariantLigatures: 'none' }}
                                      >
                                        {question.leafId}
                                      </span>
                                      {isMarked ? (
                                        <Badge className="bg-emerald-500 text-white hover:bg-emerald-500 dark:bg-emerald-500 dark:text-white dark:hover:bg-emerald-500">
                                          Marked
                                        </Badge>
                                      ) : (
                                        <Badge
                                          variant="outline"
                                          className="border-slate-300 bg-white text-slate-700 dark:border-slate-600 dark:bg-white dark:text-slate-900"
                                        >
                                          Unmarked
                                        </Badge>
                                      )}
                                    </button>
                                  )
                                })}
                              </div>
                            </AccordionContent>
                          </AccordionItem>
                        ))}
                      </Accordion>
                    ) : (
                      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pb-4 pr-1">
                        {scopedLeafQuestions.map((question) => {
                          const actualIndex = leafQuestions.findIndex(
                            (item) => item.leafId === question.leafId
                          )
                          const isActive = currentIndex === actualIndex
                          const isMarked = Boolean(submitted[question.leafId])
                          return (
                            <button
                              key={question.leafId}
                              type="button"
                              onClick={() => onJumpToQuestion(actualIndex)}
                              className={cn(
                                'flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left text-sm transition-colors',
                                isActive
                                  ? 'border-2 border-blue-500 bg-white text-slate-900 dark:border-blue-400 dark:bg-slate-900 dark:text-slate-100'
                                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                              )}
                            >
                              <span
                                className="font-semibold"
                                style={{ fontVariantLigatures: 'none' }}
                              >
                                {question.leafId}
                              </span>
                              {isMarked ? (
                                <Badge className="bg-emerald-500 text-white hover:bg-emerald-500 dark:bg-emerald-500 dark:text-white dark:hover:bg-emerald-500">
                                  Marked
                                </Badge>
                              ) : (
                                <Badge
                                  variant="outline"
                                  className="border-slate-300 bg-white text-slate-700 dark:border-slate-600 dark:bg-white dark:text-slate-900"
                                >
                                  Unmarked
                                </Badge>
                              )}
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </aside>
    </div>
  )
}
