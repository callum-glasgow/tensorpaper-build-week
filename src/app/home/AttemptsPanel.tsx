import {
  CircleDashed,
  Eye,
  FolderClosed,
  Info,
  PanelRightClose,
  Play,
  Settings2,
} from 'lucide-react'

import { ThemeToggle } from '@/components/ThemeToggle'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import type { PaperAttemptSummary } from '@/storage/db'

import { AttemptCardMenu } from './AttemptCardMenu'
import type { AttemptsBySubject } from './attempts'
import { formatStartedDate } from './attempts'

type AttemptsPanelProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  attemptsFullscreen: boolean
  onAttemptsFullscreenChange: (fullscreen: boolean) => void
  attemptsState: 'idle' | 'loading' | 'ready' | 'error'
  attemptsError: string | null
  hasAnyAttempts: boolean
  attemptsBySubject: AttemptsBySubject[]
  openAttemptSubjects: string[]
  onOpenAttemptSubjectsChange: (value: string[]) => void
  attemptSelectionMode: boolean
  selectedAttemptIds: string[]
  selectedAttemptIdSet: Set<string>
  allAttemptsSelected: boolean
  isBulkDeleteRunning: boolean
  attemptActionId: string | null
  settingsNeedsAttention: boolean
  isDesktopApp: boolean
  onToggleAttemptSelectionMode: () => void
  onToggleSelectAllAttempts: () => void
  onDeleteSelectedAttempts: () => void
  onOpenSettings: () => void
  onToggleAttemptSelected: (attemptId: string) => void
  onLaunchAttempt: (summary: PaperAttemptSummary, options: { openReview: boolean }) => void
  onTogglePin: (summary: PaperAttemptSummary) => void
  onDeleteAttempt: (summary: PaperAttemptSummary) => void
}

export function AttemptsPanel({
  open,
  onOpenChange,
  attemptsFullscreen,
  onAttemptsFullscreenChange,
  attemptsState,
  attemptsError,
  hasAnyAttempts,
  attemptsBySubject,
  openAttemptSubjects,
  onOpenAttemptSubjectsChange,
  attemptSelectionMode,
  selectedAttemptIds,
  selectedAttemptIdSet,
  allAttemptsSelected,
  isBulkDeleteRunning,
  attemptActionId,
  settingsNeedsAttention,
  isDesktopApp,
  onToggleAttemptSelectionMode,
  onToggleSelectAllAttempts,
  onDeleteSelectedAttempts,
  onOpenSettings,
  onToggleAttemptSelected,
  onLaunchAttempt,
  onTogglePin,
  onDeleteAttempt,
}: AttemptsPanelProps) {
  return (
    <>
      <div
        className={cn(
          'fixed right-4 top-4 z-30 transition-opacity duration-200 sm:right-6 sm:top-6',
          open ? 'pointer-events-none opacity-0' : 'opacity-100'
        )}
      >
        <div className="inline-flex flex-col items-center rounded-[999px] border border-white/60 bg-white/80 p-0.5 shadow-lg backdrop-blur dark:border-white/10 dark:bg-slate-900/80">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            onClick={() => onOpenChange(!open)}
            className="h-[45px] w-[45px] shrink-0 rounded-full text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
          >
            <FolderClosed className="h-[38px] w-[38px] stroke-[3.25]" />
            <span className="sr-only">Open attempts</span>
          </Button>
          <div className="my-0.5 h-px w-7 bg-slate-200 dark:bg-slate-700" aria-hidden />
          <Button
            type="button"
            size="icon"
            variant="ghost"
            onClick={onOpenSettings}
            className="relative h-[45px] w-[45px] shrink-0 rounded-full text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
          >
            <Settings2 className="h-[20px] w-[20px] stroke-[2.75]" />
            {settingsNeedsAttention ? (
              <span className="absolute right-[10px] top-[10px] h-2.5 w-2.5 rounded-full bg-rose-500" />
            ) : null}
            <span className="sr-only">Open settings</span>
          </Button>
          <div className="my-0.5 h-px w-7 bg-slate-200 dark:bg-slate-700" aria-hidden />
          <ThemeToggle
            className="h-[45px] w-[45px] shrink-0 border-0 bg-transparent shadow-none backdrop-blur-0 text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:bg-transparent dark:text-slate-100 dark:hover:bg-slate-800"
            iconClassName="!h-[20px] !w-[20px] !stroke-[2.75]"
          />
        </div>
      </div>

      <div
        className={cn(
          'fixed inset-0 z-40 transition-opacity duration-300',
          open ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
        )}
      >
        <button
          type="button"
          aria-label="Close attempts panel"
          className={cn(
            'absolute inset-0 bg-slate-950/25 backdrop-blur-[1px] transition-opacity duration-300',
            open ? 'opacity-100' : 'opacity-0'
          )}
          onClick={() => onOpenChange(false)}
        />
        <aside
          className={cn(
            'pointer-events-auto absolute overflow-hidden border border-slate-200/80 bg-white shadow-2xl',
            attemptsFullscreen
              ? 'inset-0 rounded-none'
              : 'bottom-[2.5vh] right-4 top-[2.5vh] w-[min(460px,calc(100vw-2rem))] rounded-[30px]',
            'dark:border-slate-700/80 dark:bg-slate-950/95 dark:backdrop-blur',
            'transition-all duration-300 ease-out',
            open ? 'translate-x-0 opacity-100' : 'translate-x-[115%] opacity-0'
          )}
        >
          <div className="flex h-full min-h-0 flex-col">
            <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-4 dark:border-slate-700/80">
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
                    Attempts
                  </p>
                  <Dialog>
                    <DialogTrigger asChild>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-[22px] w-[22px] rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                      >
                        <Info className="h-[13px] w-[13px]" />
                        <span className="sr-only">Attempts storage info</span>
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="max-w-lg rounded-2xl border border-slate-200/80 bg-white/95 p-0 shadow-xl backdrop-blur dark:border-slate-800/80 dark:bg-slate-950/95">
                      <DialogHeader>
                        <DialogTitle className="px-6 pt-6 text-base font-semibold text-slate-900 dark:text-slate-100">
                          About saved attempts
                        </DialogTitle>
                      </DialogHeader>
                      {isDesktopApp ? (
                        <div className="px-6 pb-6 pt-3 text-sm text-slate-600 dark:text-slate-200">
                          <ul className="list-disc space-y-2 pl-5">
                            <li>Your attempts are saved locally by the TensorPaper app.</li>
                            <li>They stay on this device and will not appear on other devices.</li>
                            <li>Removing TensorPaper app data can delete your saved attempts.</li>
                            <li>
                              The web version or another installation of TensorPaper cannot access
                              this local app data.
                            </li>
                          </ul>
                        </div>
                      ) : (
                        <div className="px-6 pb-6 pt-3 text-sm text-slate-600 dark:text-slate-200">
                          <ul className="list-disc space-y-2 pl-5">
                            <li>Your attempts are saved in this browser on this device.</li>
                            <li>They will not appear on other devices.</li>
                            <li>Clearing cookies or site data can delete your saved attempts.</li>
                            <li>
                              A different browser or incognito/private mode cannot access this data.
                            </li>
                          </ul>
                        </div>
                      )}
                    </DialogContent>
                  </Dialog>
                </div>
                <h2 className="mt-1 font-display text-2xl text-slate-900 dark:text-slate-100">
                  Your papers
                </h2>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-1.5">
                {attemptsState === 'ready' && hasAnyAttempts ? (
                  <Button
                    type="button"
                    size="sm"
                    variant={attemptSelectionMode ? 'secondary' : 'ghost'}
                    onClick={onToggleAttemptSelectionMode}
                    className="rounded-full px-3 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                  >
                    {attemptSelectionMode ? 'Done' : 'Select'}
                  </Button>
                ) : null}
                {attemptSelectionMode ? (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={onToggleSelectAllAttempts}
                      className="rounded-full px-3 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                    >
                      {allAttemptsSelected ? 'Clear all' : 'Select all'}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={onDeleteSelectedAttempts}
                      disabled={selectedAttemptIds.length === 0 || isBulkDeleteRunning}
                      className="rounded-full px-3 text-rose-600 hover:bg-rose-50 hover:text-rose-700 disabled:cursor-not-allowed disabled:opacity-60 dark:text-rose-300 dark:hover:bg-rose-950/40 dark:hover:text-rose-200"
                    >
                      Delete ({selectedAttemptIds.length})
                    </Button>
                  </>
                ) : null}
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => onAttemptsFullscreenChange(!attemptsFullscreen)}
                  className="rounded-full text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                >
                  {attemptsFullscreen ? 'Exit full screen' : 'Full screen'}
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  onClick={() => onOpenChange(false)}
                  className="rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                >
                  <PanelRightClose className="h-4 w-4" />
                  <span className="sr-only">Close attempts panel</span>
                </Button>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5 pt-4">
              {attemptsState === 'loading' ? (
                <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                  <CircleDashed className="h-4 w-4 animate-spin" />
                  Loading attempts...
                </div>
              ) : null}

              {attemptsState === 'error' ? (
                <div className="rounded-2xl border border-rose-200/80 bg-rose-50/80 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-300">
                  {attemptsError ?? 'Unable to load attempts.'}
                </div>
              ) : null}

              {attemptsState === 'ready' && !hasAnyAttempts ? (
                <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 px-4 py-4 text-sm text-slate-600 dark:border-slate-700/70 dark:bg-slate-900/50 dark:text-slate-300">
                  Start a paper to see your attempts here.
                </div>
              ) : null}

              {attemptsState === 'ready' && hasAnyAttempts ? (
                <Accordion
                  type="multiple"
                  value={openAttemptSubjects}
                  onValueChange={onOpenAttemptSubjectsChange}
                  className="space-y-1"
                >
                  {attemptsBySubject.map((subjectBucket) => (
                    <AccordionItem
                      key={subjectBucket.subjectId}
                      value={subjectBucket.subjectId}
                      className="border-b border-slate-200/80 px-1 last:border-b-0 dark:border-slate-700/80"
                    >
                      <AccordionTrigger className="py-3 text-base font-semibold text-slate-900 no-underline hover:no-underline dark:text-slate-100">
                        {subjectBucket.subjectLabel}
                      </AccordionTrigger>
                      <AccordionContent className="pb-4 pt-1">
                        <div
                          className={cn(
                            'gap-3',
                            attemptsFullscreen
                              ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                              : 'flex flex-col'
                          )}
                        >
                          {subjectBucket.attempts.map((attempt) => {
                            const isWorking =
                              isBulkDeleteRunning || attemptActionId === attempt.summary.id
                            const isSelected = selectedAttemptIdSet.has(attempt.summary.id)
                            return (
                              <div
                                key={attempt.summary.id}
                                onClick={
                                  attemptSelectionMode
                                    ? () => onToggleAttemptSelected(attempt.summary.id)
                                    : undefined
                                }
                                className={cn(
                                  'relative rounded-2xl border border-slate-200 bg-gradient-to-br from-white to-slate-50/70 p-4 shadow-sm transition-all duration-200 hover:shadow-md dark:border-slate-700/80 dark:from-slate-900 dark:to-slate-900/80',
                                  attemptSelectionMode ? 'cursor-pointer pl-12' : '',
                                  attemptSelectionMode && isSelected
                                    ? 'border-rose-300 ring-2 ring-rose-200 dark:border-rose-700 dark:ring-rose-900/40'
                                    : ''
                                )}
                              >
                                {attemptSelectionMode ? (
                                  <label
                                    className="absolute left-3 top-3 inline-flex items-center"
                                    onClick={(event) => event.stopPropagation()}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={isSelected}
                                      onChange={() => onToggleAttemptSelected(attempt.summary.id)}
                                      className="h-4 w-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500 dark:border-slate-600 dark:bg-slate-900"
                                    />
                                    <span className="sr-only">
                                      Select attempt {attempt.summary.id}
                                    </span>
                                  </label>
                                ) : (
                                  <div className="absolute right-3 top-3">
                                    <AttemptCardMenu
                                      isPinned={attempt.isPinned}
                                      disabled={isWorking}
                                      onTogglePin={() => onTogglePin(attempt.summary)}
                                      onDelete={() => onDeleteAttempt(attempt.summary)}
                                    />
                                  </div>
                                )}
                                <div
                                  className={cn(
                                    'flex flex-wrap items-center gap-2',
                                    attemptSelectionMode ? '' : 'pr-10'
                                  )}
                                >
                                  {attempt.isQuestionLock ? (
                                    <Badge
                                      variant="secondary"
                                      className="bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-100"
                                    >
                                      Question lock
                                    </Badge>
                                  ) : null}
                                  {attempt.questionLockLeafId ? (
                                    <Badge
                                      variant="outline"
                                      className="border-violet-300/80 text-violet-700 dark:border-violet-700 dark:text-violet-200"
                                      style={{ fontVariantLigatures: 'none' }}
                                    >
                                      {attempt.questionLockLeafId}
                                    </Badge>
                                  ) : null}
                                  <Badge
                                    variant="secondary"
                                    className="bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-100"
                                  >
                                    {attempt.levelLabel}
                                  </Badge>
                                  <Badge
                                    variant="outline"
                                    className="border-slate-300/80 text-slate-600 dark:border-slate-700 dark:text-slate-200"
                                  >
                                    {attempt.modeLabel}
                                  </Badge>
                                  <Badge
                                    variant="outline"
                                    className="border-slate-300/80 text-slate-600 dark:border-slate-700 dark:text-slate-200"
                                  >
                                    {attempt.paperLabel}
                                  </Badge>
                                </div>
                                <div className="mt-2">
                                  <Badge
                                    className={
                                      attempt.isFinished
                                        ? 'bg-emerald-500/90 text-white'
                                        : 'bg-amber-500/90 text-white'
                                    }
                                  >
                                    {attempt.isFinished ? 'Finished' : 'In progress'}
                                  </Badge>
                                </div>

                                {!attempt.isQuestionLock ? (
                                  <div className="mt-3">
                                    <div className="mb-1 flex items-center justify-between text-sm text-slate-600 dark:text-slate-200">
                                      <span>{attempt.completionLabel}</span>
                                      <span className="font-semibold">
                                        {Math.round(attempt.progressRatio * 100)}%
                                      </span>
                                    </div>
                                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/90 dark:bg-slate-800">
                                      <div
                                        className={cn(
                                          'h-full rounded-full transition-all duration-300',
                                          attempt.isFinished
                                            ? 'bg-emerald-500/90'
                                            : 'bg-amber-500/90'
                                        )}
                                        style={{
                                          width: `${Math.min(
                                            100,
                                            Math.max(0, attempt.progressRatio * 100)
                                          )}%`,
                                        }}
                                      />
                                    </div>
                                  </div>
                                ) : null}

                                <div className="mt-4 flex flex-wrap items-center gap-2">
                                  <div className="flex flex-wrap gap-2">
                                    {!attempt.isFinished ? (
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="secondary"
                                        disabled={isWorking || attemptSelectionMode}
                                        onClick={() =>
                                          onLaunchAttempt(attempt.summary, { openReview: false })
                                        }
                                        className="gap-2 border border-emerald-500 bg-emerald-500 text-white hover:bg-emerald-600 dark:border-emerald-500 dark:bg-emerald-500 dark:text-white dark:hover:bg-emerald-600"
                                      >
                                        <Play className="h-4 w-4" />
                                        Resume
                                      </Button>
                                    ) : null}
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant={attempt.isFinished ? 'secondary' : 'outline'}
                                      disabled={isWorking || attemptSelectionMode}
                                      onClick={() =>
                                        onLaunchAttempt(attempt.summary, { openReview: true })
                                      }
                                      className="gap-2 border border-slate-300 bg-white text-slate-900 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                                    >
                                      <Eye className="h-4 w-4" />
                                      Review
                                    </Button>
                                  </div>
                                  <p className="ml-auto text-xs font-medium text-slate-500 dark:text-slate-400">
                                    {formatStartedDate(attempt.summary.createdAt)}
                                  </p>
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      </AccordionContent>
                    </AccordionItem>
                  ))}
                </Accordion>
              ) : null}
            </div>
          </div>
        </aside>
      </div>
    </>
  )
}
