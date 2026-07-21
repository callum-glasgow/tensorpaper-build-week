import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from 'react'
import {
  Cpu,
  GraduationCap,
  Layers,
  BookOpen,
  FileText,
  Code2,
  Layout,
  Database,
  Info,
  BarChart3,
} from 'lucide-react'

import { HomeSettingsDrawer } from '@/app/home/HomeSettingsDrawer'
import { AttemptsPanel } from '@/app/home/AttemptsPanel'
import { BULK_DELETE_ACTION_ID, groupAttemptsBySubject } from '@/app/home/attempts'
import {
  buildCompleteSelection,
  computeModeAvailability,
  initialSectionTransitions,
  initialSelection,
  selectionsMatch,
  transitionDurations,
  validateSelection,
  validateSelectionState,
  type SectionKey,
  type SectionTransitionState,
  type SelectionState,
} from '@/app/home/selection'
import { FlickeringGrid } from '@/components/FlickeringGrid'
import { SelectionCard } from '@/components/SelectionCard'
import { SelectionSummaryCard } from '@/components/SelectionSummaryCard'
import { Button } from '@/components/ui/button'
import { useOpenAISettings } from '@/app/useOpenAISettings'
import { isElectronDesktop, openExternalUrl } from '@/lib/desktop'
import {
  decodeHomePathToSelectionState,
  encodeSelectionToDeepLink,
  encodeSelectionStateToPath,
} from '@/lib/routes'
import { loadPaperJsonCached } from '@/lib/paper'
import { computeModeAvailabilityInWorker } from '@/lib/paperDataWorkerClient'
import { isAbortError, prefetchLevelAssets } from '@/lib/paperPrefetch'
import { resolveLevelPaperIds, resolvePapersForLevel } from '@/lib/subjects'
import { useSubjectsData } from '@/lib/subjectsData'
import { type RunnerSelection } from '@/lib/types'
import { cn } from '@/lib/utils'
import { usePhoneViewport } from '@/lib/usePhoneViewport'
import type { PaperAttemptSummary } from '@/storage/db'

let storageRepoPromise: Promise<typeof import('@/storage/repo')> | null = null

const loadStorageRepo = () => {
  if (!storageRepoPromise) {
    storageRepoPromise = import('@/storage/repo')
  }
  return storageRepoPromise
}

const subjectIcons: Record<string, typeof Cpu> = {
  cpu: Cpu,
}

const modeIcons: Record<string, typeof Cpu> = {
  fullpaper: FileText,
  computersystems: Cpu,
  softwaredesign: Code2,
  webdesign: Layout,
  databasedesign: Database,
}

type HomeProps = {
  onNavigate: (path: string) => void
  onStartPaper: (input: {
    selection: RunnerSelection
    attemptId?: string | null
    openReview?: boolean
  }) => void
}

type LoadState = 'idle' | 'loading' | 'ready' | 'error'
export default function Home({ onNavigate, onStartPaper }: HomeProps) {
  const [urlStatusMessage, setUrlStatusMessage] = useState<string | null>(null)
  const [selection, setSelection] = useState<SelectionState>(initialSelection)
  const [modeAvailabilityState, setModeAvailabilityState] = useState<LoadState>('idle')
  const [modeAvailability, setModeAvailability] = useState<Record<string, boolean> | null>(null)
  const [modeAvailabilityError, setModeAvailabilityError] = useState<string | null>(null)
  const [modeResetReason, setModeResetReason] = useState<string | null>(null)
  const levelSectionRef = useRef<HTMLElement | null>(null)
  const modeSectionRef = useRef<HTMLElement | null>(null)
  const paperSectionRef = useRef<HTMLElement | null>(null)
  const summarySectionRef = useRef<HTMLElement | null>(null)
  const scrollAnimationRef = useRef<number | null>(null)
  const transitionTimersRef = useRef<number[]>([])
  const hasHydratedSelectionRef = useRef(false)
  const [sectionTransitions, setSectionTransitions] =
    useState<Record<SectionKey, SectionTransitionState>>(initialSectionTransitions)
  const [attemptsDrawerOpen, setAttemptsDrawerOpen] = useState(false)
  const [attemptsState, setAttemptsState] = useState<LoadState>('idle')
  const [attemptsError, setAttemptsError] = useState<string | null>(null)
  const [attemptSummaries, setAttemptSummaries] = useState<PaperAttemptSummary[]>([])
  const [attemptsReloadToken, setAttemptsReloadToken] = useState(0)
  const [attemptActionId, setAttemptActionId] = useState<string | null>(null)
  const [openAttemptSubjects, setOpenAttemptSubjects] = useState<string[]>([])
  const [attemptSelectionMode, setAttemptSelectionMode] = useState(false)
  const [selectedAttemptIds, setSelectedAttemptIds] = useState<string[]>([])
  const [attemptsFullscreen, setAttemptsFullscreen] = useState(false)
  const [settingsDrawerOpen, setSettingsDrawerOpen] = useState(false)
  const [settingsFullscreen, setSettingsFullscreen] = useState(false)
  const { isPhoneViewport } = usePhoneViewport()
  const isDesktopApp = isElectronDesktop()
  const openAISettings = useOpenAISettings(isDesktopApp)

  const { data } = useSubjectsData()

  useEffect(() => {
    if (!attemptsDrawerOpen) {
      return
    }

    let cancelled = false

    const loadAttempts = async () => {
      setAttemptsState('loading')
      setAttemptsError(null)

      try {
        const repo = await loadStorageRepo()
        const summaries = await repo.listSummariesMostRecent(500)
        if (cancelled) return

        const filteredSummaries = summaries.filter((summary) => {
          if (summary.subjectId === 'seed') return false
          const isSingleQuestionAttempt = summary.questionLockLeafId !== null
          if (!isSingleQuestionAttempt) return true
          return summary.submittedCount > 0 || summary.lastLeafId !== null
        })

        setAttemptSummaries(filteredSummaries)
        setAttemptsState('ready')
      } catch (error) {
        if (cancelled) return
        setAttemptSummaries([])
        setAttemptsState('error')
        setAttemptsError(error instanceof Error ? error.message : 'Unable to load attempts.')
      }
    }

    void loadAttempts()

    return () => {
      cancelled = true
    }
  }, [attemptsDrawerOpen, attemptsReloadToken])

  const activeSubject = useMemo(() => {
    return data?.subjects.find((subject) => subject.id === selection.subjectId)
  }, [data, selection.subjectId])

  const selectedLevel = useMemo(() => {
    return activeSubject?.levels.find((level) => level.id === selection.levelId)
  }, [activeSubject, selection.levelId])

  const availableModes = useMemo(() => {
    if (!activeSubject) return []
    if (!selection.levelId) return activeSubject.modes
    return activeSubject.modes.filter(
      (mode) => !mode.levelIds || mode.levelIds.includes(selection.levelId ?? '')
    )
  }, [activeSubject, selection.levelId])

  const selectedMode = useMemo(() => {
    return availableModes.find((mode) => mode.id === selection.modeId)
  }, [availableModes, selection.modeId])

  const availablePapers = useMemo(() => {
    if (!activeSubject) return []
    return resolvePapersForLevel(activeSubject, selection.levelId)
  }, [activeSubject, selection.levelId])

  const selectedPaper = useMemo(() => {
    return availablePapers.find((paper) => paper.id === selection.paperId)
  }, [availablePapers, selection.paperId])

  const completeSelection = useMemo(() => buildCompleteSelection(selection), [selection])

  const validatedSelectionState = useMemo(() => {
    if (!data) return null
    return validateSelectionState(selection, data)
  }, [data, selection])

  const validatedCompleteSelection = useMemo(() => {
    if (!data || !completeSelection) return null
    return validateSelection(completeSelection, data)
  }, [completeSelection, data])

  const attemptsBySubject = useMemo(
    () => groupAttemptsBySubject(attemptSummaries, data),
    [attemptSummaries, data]
  )
  const allAttemptIds = useMemo(
    () =>
      attemptsBySubject.flatMap((subjectBucket) =>
        subjectBucket.attempts.map((attempt) => attempt.summary.id)
      ),
    [attemptsBySubject]
  )
  const selectedAttemptIdSet = useMemo(() => new Set(selectedAttemptIds), [selectedAttemptIds])
  const allAttemptsSelected =
    allAttemptIds.length > 0 && selectedAttemptIds.length === allAttemptIds.length
  const isBulkDeleteRunning = attemptActionId === BULK_DELETE_ACTION_ID

  const applySelectionFromPath = useCallback(
    (pathname: string) => {
      if (!data) return

      const normalizedPath = pathname.trim() || '/'
      const decoded = decodeHomePathToSelectionState(normalizedPath)
      const trimmed = normalizedPath.replace(/^\/+|\/+$/g, '')
      const isHomeSelectionPath =
        trimmed.length > 0 &&
        !normalizedPath.startsWith('/paper') &&
        !normalizedPath.startsWith('/roadmap')

      if (!decoded) {
        if (isHomeSelectionPath) {
          setUrlStatusMessage(
            'That shared link is invalid for the current subjects, so selection was reset.'
          )
          if (normalizedPath !== '/') {
            window.history.replaceState(null, '', '/')
          }
        }
        setSelection((prev) => (selectionsMatch(prev, initialSelection) ? prev : initialSelection))
        return
      }

      const validated = validateSelectionState(decoded, data)
      if (!validated) {
        setUrlStatusMessage(
          'That shared link points to unavailable paper options, so selection was reset.'
        )
        if (normalizedPath !== '/') {
          window.history.replaceState(null, '', '/')
        }
        setSelection((prev) => (selectionsMatch(prev, initialSelection) ? prev : initialSelection))
        return
      }

      setUrlStatusMessage(null)
      setSelection((prev) => (selectionsMatch(prev, validated) ? prev : validated))
    },
    [data]
  )

  useEffect(() => {
    if (!data || hasHydratedSelectionRef.current) return
    hasHydratedSelectionRef.current = true
    applySelectionFromPath(window.location.pathname)
  }, [applySelectionFromPath, data])

  useEffect(() => {
    if (!data) return
    const handlePopState = () => {
      applySelectionFromPath(window.location.pathname)
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [applySelectionFromPath, data])

  const hasAnyAttempts = attemptSummaries.length > 0

  useEffect(() => {
    if (attemptsDrawerOpen) return
    setAttemptSelectionMode(false)
    setSelectedAttemptIds([])
    setAttemptsFullscreen(false)
  }, [attemptsDrawerOpen])

  useEffect(() => {
    if (settingsDrawerOpen) return
    setSettingsFullscreen(false)
  }, [settingsDrawerOpen])

  useEffect(() => {
    const validIds = new Set(allAttemptIds)
    setSelectedAttemptIds((prev) => {
      const next = prev.filter((id) => validIds.has(id))
      return next.length === prev.length ? prev : next
    })
  }, [allAttemptIds])

  useEffect(() => {
    setOpenAttemptSubjects(attemptsBySubject.map((bucket) => bucket.subjectId))
  }, [attemptsBySubject])

  useEffect(() => {
    if (!urlStatusMessage) return
    const timeoutId = window.setTimeout(() => {
      setUrlStatusMessage(null)
    }, 3500)
    return () => window.clearTimeout(timeoutId)
  }, [urlStatusMessage])

  const settingsNeedsAttention = isDesktopApp && !openAISettings.status?.available

  useEffect(() => {
    if (!activeSubject || !selection.levelId) return
    const paperIds = resolveLevelPaperIds(activeSubject, selection.levelId)
    if (paperIds.length === 0) return

    const controller = new AbortController()
    void prefetchLevelAssets(
      {
        subjectId: activeSubject.id,
        levelId: selection.levelId,
        paperIds,
      },
      {
        signal: controller.signal,
        includeBinaryAssets: false,
      }
    ).catch((error) => {
      if (isAbortError(error)) return
      console.warn('Failed to prefetch level assets.', error)
    })

    return () => {
      controller.abort()
    }
  }, [activeSubject, selection.levelId])

  useEffect(() => {
    const levelId = selection.levelId
    const paperId = selection.paperId
    if (!activeSubject || !levelId || !paperId) {
      setModeAvailability(null)
      setModeAvailabilityState('idle')
      setModeAvailabilityError(null)
      return
    }

    let mounted = true

    const loadAvailability = async () => {
      setModeAvailabilityState('loading')
      setModeAvailabilityError(null)

      try {
        const payload = await loadPaperJsonCached({
          subjectId: activeSubject.id,
          levelId,
          paperId,
        })
        const availability = await computeModeAvailabilityInWorker(payload, availableModes).catch(
          () => computeModeAvailability(payload, availableModes)
        )
        if (mounted) {
          setModeAvailability(availability)
          setModeAvailabilityState('ready')
        }
      } catch (error) {
        if (!mounted) return
        setModeAvailability(null)
        setModeAvailabilityState('error')
        setModeAvailabilityError(
          error instanceof Error ? error.message : 'Unable to check mode availability.'
        )
      }
    }

    loadAvailability()

    return () => {
      mounted = false
    }
  }, [activeSubject, availableModes, selection.levelId, selection.paperId])

  useEffect(() => {
    setModeResetReason(null)
  }, [selection.modeId])

  const clearTransitionTimers = useCallback(() => {
    for (const timer of transitionTimersRef.current) {
      window.clearTimeout(timer)
    }
    transitionTimersRef.current = []
  }, [])

  useEffect(() => {
    return () => {
      clearTransitionTimers()
    }
  }, [clearTransitionTimers])

  const runDependentTransition = useCallback(
    (sections: SectionKey[], updateSelection: () => void) => {
      if (sections.length === 0) {
        updateSelection()
        return
      }

      clearTransitionTimers()

      setSectionTransitions((prev) => {
        const next = { ...prev }
        for (const section of sections) {
          next[section] = 'out'
        }
        return next
      })

      const fadeOutTimer = window.setTimeout(() => {
        updateSelection()

        requestAnimationFrame(() => {
          setSectionTransitions((prev) => {
            const next = { ...prev }
            for (const section of sections) {
              next[section] = 'in'
            }
            return next
          })

          const fadeInTimer = window.setTimeout(() => {
            setSectionTransitions((prev) => {
              const next = { ...prev }
              for (const section of sections) {
                next[section] = 'idle'
              }
              return next
            })
          }, transitionDurations.inMs)

          transitionTimersRef.current.push(fadeInTimer)
        })
      }, transitionDurations.outMs)

      transitionTimersRef.current.push(fadeOutTimer)
    },
    [clearTransitionTimers]
  )

  const handleSubjectSelect = (subjectId: string) => {
    if (selection.subjectId === subjectId) return
    runDependentTransition(['levels', 'modes', 'papers', 'summary'], () => {
      setSelection({
        subjectId,
        levelId: null,
        modeId: null,
        paperId: null,
      })
      setModeAvailability(null)
      setModeAvailabilityState('idle')
      setModeResetReason(null)
    })
  }

  const handleLevelSelect = (levelId: string) => {
    if (selection.levelId === levelId) return
    runDependentTransition(['modes', 'papers', 'summary'], () => {
      setSelection((prev) => ({
        ...prev,
        levelId,
        modeId: null,
        paperId: null,
      }))
      setModeAvailability(null)
      setModeAvailabilityState('idle')
      setModeResetReason(null)
    })
  }

  const handleModeSelect = (modeId: string) => {
    if (selection.modeId === modeId) return
    runDependentTransition(['papers', 'summary'], () => {
      setSelection((prev) => ({ ...prev, modeId, paperId: null }))
      setModeResetReason(null)
    })
  }

  const handlePaperSelect = (paperId: string) => {
    if (selection.paperId === paperId) return
    runDependentTransition(['summary'], () => {
      setSelection((prev) => ({ ...prev, paperId }))
      setModeResetReason(null)
    })
  }

  const showLevels = Boolean(activeSubject)
  const showModes = Boolean(activeSubject && selection.levelId)
  const showPapers = Boolean(
    activeSubject && selection.levelId && (selection.modeId || selection.paperId)
  )

  const selectionComplete = Boolean(activeSubject && selectedLevel && selectedMode && selectedPaper)

  useEffect(() => {
    if (!selectionComplete) return
    void import('@/app/PaperRunner')
  }, [selectionComplete])

  useEffect(() => {
    if (!data) return
    const nextPath = validatedSelectionState
      ? encodeSelectionStateToPath(validatedSelectionState)
      : '/'
    if (window.location.pathname === nextPath) return
    window.history.pushState(null, '', nextPath)
  }, [data, validatedSelectionState])

  const selectionShareUrl = useMemo(() => {
    if (!validatedCompleteSelection) return null
    return encodeSelectionToDeepLink(validatedCompleteSelection)
  }, [validatedCompleteSelection])

  const handleCopySelectionLink = useCallback(async () => {
    if (!selectionShareUrl) return false
    try {
      await navigator.clipboard.writeText(selectionShareUrl)
      setUrlStatusMessage('Selection link copied.')
      return true
    } catch {
      setUrlStatusMessage('Clipboard access failed. Copy the app link from the QR dialog instead.')
      return false
    }
  }, [selectionShareUrl])

  const modeIsAvailable =
    modeAvailabilityState !== 'ready' || !selection.modeId
      ? true
      : (modeAvailability?.[selection.modeId] ?? true)

  const getSectionTransitionClass = (section: SectionKey) => {
    const transitionState = sectionTransitions[section]
    return transitionState === 'out'
      ? 'translate-y-2 opacity-0 pointer-events-none'
      : 'translate-y-0 opacity-100'
  }

  const handleStartPaper = () => {
    if (!selectionComplete || !validatedCompleteSelection) return
    if (modeAvailabilityState === 'ready' && !modeIsAvailable) {
      setModeResetReason('That mode has no subquestions for the selected paper.')
      return
    }
    onStartPaper({
      selection: validatedCompleteSelection,
    })
  }

  const launchAttempt = (summary: PaperAttemptSummary, options: { openReview: boolean }) => {
    onStartPaper({
      selection: {
        subjectId: summary.subjectId,
        levelId: summary.levelId,
        modeId: summary.modeId,
        paperId: summary.paperId,
      },
      attemptId: summary.id,
      openReview: options.openReview,
    })
    setAttemptsDrawerOpen(false)
  }

  const handleTogglePin = async (summary: PaperAttemptSummary) => {
    setAttemptActionId(summary.id)
    try {
      const repo = await loadStorageRepo()
      await repo.setSummaryPinned(summary.id, !summary.pinnedAt)
      setAttemptsReloadToken((value) => value + 1)
    } finally {
      setAttemptActionId(null)
    }
  }

  const handleDeleteAttempt = async (summary: PaperAttemptSummary) => {
    const shouldDelete = window.confirm(
      `Delete attempt for ${summary.levelId} ${summary.modeId} ${summary.paperId}?`
    )
    if (!shouldDelete) {
      return
    }

    setAttemptActionId(summary.id)
    try {
      const repo = await loadStorageRepo()
      await repo.deleteSummary(summary.id)
      setAttemptsReloadToken((value) => value + 1)
    } finally {
      setAttemptActionId(null)
    }
  }

  const handleToggleAttemptSelectionMode = () => {
    setAttemptSelectionMode((current) => {
      const next = !current
      if (!next) {
        setSelectedAttemptIds([])
      }
      return next
    })
  }

  const handleToggleAttemptSelected = (attemptId: string) => {
    setSelectedAttemptIds((current) => {
      if (current.includes(attemptId)) {
        return current.filter((id) => id !== attemptId)
      }
      return [...current, attemptId]
    })
  }

  const handleToggleSelectAllAttempts = () => {
    setSelectedAttemptIds((current) =>
      current.length === allAttemptIds.length ? [] : allAttemptIds
    )
  }

  const handleDeleteSelectedAttempts = async () => {
    if (selectedAttemptIds.length === 0) return
    const shouldDelete = window.confirm(
      `Delete ${selectedAttemptIds.length} selected attempt${selectedAttemptIds.length === 1 ? '' : 's'}?`
    )
    if (!shouldDelete) {
      return
    }

    setAttemptActionId(BULK_DELETE_ACTION_ID)
    try {
      const repo = await loadStorageRepo()
      await Promise.all(selectedAttemptIds.map((attemptId) => repo.deleteSummary(attemptId)))
      setSelectedAttemptIds([])
      setAttemptSelectionMode(false)
      setAttemptsReloadToken((value) => value + 1)
    } finally {
      setAttemptActionId(null)
    }
  }

  const smoothScrollTo = useCallback((targetY: number, duration = 1200) => {
    if (scrollAnimationRef.current) {
      cancelAnimationFrame(scrollAnimationRef.current)
    }
    const startY = window.scrollY
    const diff = targetY - startY
    if (Math.abs(diff) < 1) return
    let startTime: number | null = null
    const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t)
    const step = (time: number) => {
      if (startTime === null) startTime = time
      const elapsed = time - startTime
      const progress = Math.min(1, elapsed / duration)
      const eased = easeInOut(progress)
      window.scrollTo(0, startY + diff * eased)
      if (progress < 1) {
        scrollAnimationRef.current = requestAnimationFrame(step)
      }
    }
    scrollAnimationRef.current = requestAnimationFrame(step)
  }, [])

  const scrollToSection = useCallback(
    (ref: RefObject<HTMLElement | null>) => {
      const element = ref.current
      if (!element) return
      const top = element.getBoundingClientRect().top + window.scrollY - 24
      smoothScrollTo(top)
    },
    [smoothScrollTo]
  )

  useEffect(() => {
    if (!selection.subjectId) return
    scrollToSection(levelSectionRef)
  }, [selection.subjectId, scrollToSection])

  useEffect(() => {
    if (!selection.levelId) return
    scrollToSection(modeSectionRef)
  }, [selection.levelId, scrollToSection])

  useEffect(() => {
    if (!selection.modeId) return
    scrollToSection(paperSectionRef)
  }, [selection.modeId, scrollToSection])

  useEffect(() => {
    if (!selectionComplete) return
    scrollToSection(summarySectionRef)
  }, [selectionComplete, scrollToSection])

  if (data.subjects.length === 0) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center px-6">
        <div className="rounded-[28px] border border-white/60 bg-white/80 p-8 text-center shadow-lg backdrop-blur dark:border-white/10 dark:bg-slate-900/70">
          <h1 className="font-display text-2xl text-slate-900 dark:text-slate-100">
            No subjects available
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            Add subjects to src/data/subjects.json to begin.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="relative min-h-[100dvh] overflow-x-hidden">
      <HomeSettingsDrawer
        open={settingsDrawerOpen}
        onOpenChange={setSettingsDrawerOpen}
        fullscreen={settingsFullscreen}
        onFullscreenChange={setSettingsFullscreen}
        isDesktopApp={isDesktopApp}
        openAISettings={openAISettings.settings}
        openAIStatus={openAISettings.status}
        openAIKeyStatus={openAISettings.keyStatus}
        openAICodexCliStatus={openAISettings.codexCliStatus}
        openAIApiKeyInput={openAISettings.apiKeyInput}
        openAISettingsNotice={openAISettings.notice}
        openAITestingSource={openAISettings.testingSource}
        openAIConnectingCodex={openAISettings.connectingCodex}
        onOpenAIModeChange={openAISettings.setMode}
        onOpenAIModelChange={openAISettings.setModel}
        onOpenAIReasoningChange={openAISettings.setReasoningEffort}
        onOpenAIApiKeyInputChange={openAISettings.setApiKeyInput}
        onSaveOpenAIApiKey={openAISettings.saveKey}
        onClearOpenAIApiKey={openAISettings.clearKey}
        onTestSavedOpenAIApiKey={openAISettings.testSavedKey}
        onEnvironmentPermissionChange={openAISettings.setEnvironmentPermission}
        onTestEnvironmentOpenAIApiKey={openAISettings.testEnvironmentKey}
        onConnectCodexCli={openAISettings.connectCodexCli}
        onTestCodexCli={openAISettings.testCodexCli}
        onRefreshOpenAI={openAISettings.refresh}
        onTransferComplete={() => {
          setAttemptsReloadToken((value) => value + 1)
        }}
      />
      <AttemptsPanel
        open={attemptsDrawerOpen}
        onOpenChange={setAttemptsDrawerOpen}
        attemptsFullscreen={attemptsFullscreen}
        onAttemptsFullscreenChange={setAttemptsFullscreen}
        attemptsState={attemptsState}
        attemptsError={attemptsError}
        hasAnyAttempts={hasAnyAttempts}
        attemptsBySubject={attemptsBySubject}
        openAttemptSubjects={openAttemptSubjects}
        onOpenAttemptSubjectsChange={setOpenAttemptSubjects}
        attemptSelectionMode={attemptSelectionMode}
        selectedAttemptIds={selectedAttemptIds}
        selectedAttemptIdSet={selectedAttemptIdSet}
        allAttemptsSelected={allAttemptsSelected}
        isBulkDeleteRunning={isBulkDeleteRunning}
        attemptActionId={attemptActionId}
        settingsNeedsAttention={settingsNeedsAttention}
        isDesktopApp={isDesktopApp}
        onToggleAttemptSelectionMode={handleToggleAttemptSelectionMode}
        onToggleSelectAllAttempts={handleToggleSelectAllAttempts}
        onDeleteSelectedAttempts={() => void handleDeleteSelectedAttempts()}
        onOpenSettings={() => setSettingsDrawerOpen(true)}
        onToggleAttemptSelected={handleToggleAttemptSelected}
        onLaunchAttempt={launchAttempt}
        onTogglePin={(summary) => {
          void handleTogglePin(summary)
        }}
        onDeleteAttempt={(summary) => {
          void handleDeleteAttempt(summary)
        }}
      />
      <main
        className={cn(
          'relative mx-auto flex w-full max-w-6xl flex-col gap-16 px-6 pb-24 pt-16',
          isPhoneViewport && 'max-w-none gap-10 px-4 pb-14 pt-8'
        )}
      >
        <section
          className={cn(
            'ai-surface relative w-full overflow-hidden rounded-[36px] border-0 p-10',
            isPhoneViewport
              ? 'min-h-[380px] rounded-[28px] px-5 pb-6 pt-6'
              : 'aspect-[3/1] flex items-center'
          )}
        >
          <FlickeringGrid
            className="pointer-events-none absolute inset-0 -z-10"
            colors={['#5c8dff', '#b46bff', '#ff5f7a', '#ffb04f']}
            maxOpacity={0.55}
            squareSize={4}
            gridGap={7}
          />
          <div
            className={cn(
              'relative z-10 grid w-full gap-8 md:grid-cols-[1fr,auto] md:items-center',
              isPhoneViewport && 'grid-cols-1 gap-6'
            )}
          >
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.32em] text-slate-500 dark:text-slate-400">
                Study with intent
              </p>
              <h1
                className={cn(
                  'mt-3 bg-[linear-gradient(90deg,#5c8dff,#b46bff,#ff5f7a,#ffb04f)] bg-clip-text font-display text-4xl text-transparent sm:text-5xl',
                  isPhoneViewport && 'text-3xl sm:text-3xl'
                )}
              >
                TensorPaper
              </h1>
              <p
                className={cn(
                  'mt-4 max-w-2xl text-base text-slate-600 dark:text-slate-300 sm:text-lg',
                  isPhoneViewport && 'max-w-none text-sm leading-relaxed sm:text-sm'
                )}
              >
                Choose a subject, build a paper, and get OpenAI-powered first-pass marking on each
                answer as you work.
              </p>
              <div className={cn('mt-6 flex flex-wrap gap-3', isPhoneViewport && 'mt-5 gap-2')}>
                <Button
                  className={cn(
                    'rounded-full bg-[linear-gradient(90deg,rgba(92,141,255,0.85),rgba(180,107,255,0.85))] text-white shadow-none hover:opacity-90',
                    isPhoneViewport && 'h-11 px-5 text-sm'
                  )}
                  variant="secondary"
                  onClick={() => onNavigate('/roadmap')}
                >
                  How it works
                </Button>
                <Button
                  className={cn(
                    'rounded-full bg-[linear-gradient(90deg,rgba(92,141,255,0.85),rgba(180,107,255,0.85))] text-white shadow-none hover:opacity-90',
                    isPhoneViewport && 'h-11 px-5 text-sm'
                  )}
                  variant="outline"
                  onClick={() => {
                    void openExternalUrl('https://github.com/callum-glasgow/Scot_Computer_Science')
                  }}
                >
                  Learning materials
                </Button>
                <Button
                  className={cn(
                    'rounded-full bg-[linear-gradient(90deg,rgba(92,141,255,0.85),rgba(180,107,255,0.85))] text-white shadow-none hover:opacity-90',
                    isPhoneViewport && 'h-11 px-5 text-sm'
                  )}
                  variant="outline"
                  onClick={() => onNavigate('/benchmarks')}
                >
                  <BarChart3 className="h-4 w-4" />
                  Benchmark results
                </Button>
              </div>
            </div>
            <div
              className={cn(
                'flex h-full items-center justify-center',
                isPhoneViewport && 'justify-start'
              )}
            >
              <div
                className={cn(
                  'flex aspect-square w-44 items-center justify-center sm:w-56 md:w-72 md:translate-x-4 lg:w-80 lg:translate-x-6',
                  isPhoneViewport && 'w-28 md:translate-x-0 lg:translate-x-0'
                )}
              >
                <img
                  src="/avatar/cow.webp"
                  alt="TensorPaper cow mascot"
                  className="h-full w-full object-contain"
                />
              </div>
            </div>
          </div>
        </section>

        {urlStatusMessage ? (
          <section className="rounded-2xl border border-sky-200 bg-sky-50/80 px-4 py-3 text-sm text-sky-900 shadow-sm dark:border-sky-900/60 dark:bg-sky-950/40 dark:text-sky-100">
            <div className="flex items-center gap-2">
              <Info className="h-4 w-4 shrink-0" />
              <p>{urlStatusMessage}</p>
            </div>
          </section>
        ) : null}

        <section>
          <div className="flex items-end justify-between gap-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.32em] text-slate-500 dark:text-slate-400">
                Subjects
              </p>
              <h2
                className={cn(
                  'mt-3 font-display text-3xl text-slate-900 dark:text-slate-100',
                  isPhoneViewport && 'text-[2.05rem]'
                )}
              >
                Choose your lane
              </h2>
            </div>
            <div className="hidden items-center gap-2 text-sm text-slate-500 dark:text-slate-400 md:flex">
              <Layers className="h-4 w-4 text-black dark:text-white" />
              More subjects soon
            </div>
          </div>
          <div
            className={cn(
              'mt-8 grid gap-y-6',
              isPhoneViewport ? 'grid-cols-2 gap-x-3' : 'grid-cols-[repeat(4,20%)] justify-between'
            )}
          >
            {data.subjects.map((subject) => {
              const Icon = subjectIcons[subject.icon ?? 'cpu'] ?? Cpu
              const isSelected = selection.subjectId === subject.id
              return (
                <SelectionCard
                  key={subject.id}
                  selected={isSelected}
                  className={cn(
                    isPhoneViewport && 'aspect-[0.66] min-h-[320px] rounded-[24px] p-4',
                    isPhoneViewport && 'shadow-md'
                  )}
                  onClick={() => handleSubjectSelect(subject.id)}
                >
                  <div className="grid h-full grid-rows-[1fr,auto] items-center text-center">
                    <div
                      className={cn(
                        'flex w-full items-center justify-center',
                        isPhoneViewport && 'items-start pt-2'
                      )}
                    >
                      <div
                        className={cn(
                          'flex aspect-square w-[80%] items-center justify-center rounded-[28px] text-black dark:text-white',
                          isPhoneViewport && 'w-[64%]'
                        )}
                      >
                        <Icon className="h-full w-full" />
                      </div>
                    </div>
                    <div>
                      <p
                        className={cn(
                          'text-lg font-display text-slate-900 dark:text-slate-100',
                          isPhoneViewport && 'text-base'
                        )}
                      >
                        {subject.name}
                      </p>
                      <p
                        className={cn(
                          'mt-2 text-sm text-slate-600 dark:text-slate-300',
                          isPhoneViewport && 'mt-1.5 text-xs leading-snug'
                        )}
                      >
                        <span className={cn(isPhoneViewport && 'clamp-2')}>
                          {subject.description ?? 'Focused past paper practice.'}
                        </span>
                      </p>
                    </div>
                  </div>
                </SelectionCard>
              )
            })}
          </div>
        </section>

        {showLevels ? (
          <section
            ref={levelSectionRef}
            className={`transition-all duration-200 ease-out ${getSectionTransitionClass('levels')}`}
          >
            <div className="flex items-center gap-3">
              <GraduationCap className="h-5 w-5 text-black dark:text-white" />
              <h3
                className={cn(
                  'font-display text-2xl text-slate-900 dark:text-slate-100',
                  isPhoneViewport && 'text-3xl'
                )}
              >
                Select a level
              </h3>
            </div>
            <div
              className={cn(
                'mt-6 grid gap-y-4',
                isPhoneViewport
                  ? 'grid-cols-2 gap-x-3'
                  : 'grid-cols-[repeat(4,20%)] justify-between'
              )}
            >
              {activeSubject?.levels.map((level) => {
                const isSelected = selection.levelId === level.id
                return (
                  <SelectionCard
                    key={level.id}
                    selected={isSelected}
                    className={cn(
                      isPhoneViewport && 'aspect-[0.66] min-h-[320px] rounded-[24px] p-4',
                      isPhoneViewport && 'shadow-md'
                    )}
                    onClick={() => handleLevelSelect(level.id)}
                  >
                    <div className="grid h-full grid-rows-[1fr,auto] items-center text-center">
                      <div
                        className={cn(
                          'flex w-full items-center justify-center',
                          isPhoneViewport && 'items-start pt-2'
                        )}
                      >
                        <div
                          className={cn(
                            'flex aspect-square w-[80%] items-center justify-center rounded-[28px] bg-[#8E2F8B] text-white',
                            isPhoneViewport && 'w-[64%]'
                          )}
                        >
                          <span className="block w-[66%] text-center text-[3.1rem] font-semibold leading-[0.9] tracking-tight">
                            {level.badge}
                          </span>
                        </div>
                      </div>
                      <div>
                        <p
                          className={cn(
                            'text-lg font-display text-slate-900 dark:text-slate-100',
                            isPhoneViewport && 'text-base'
                          )}
                        >
                          {level.label}
                        </p>
                        <p
                          className={cn(
                            'text-sm text-slate-600 dark:text-slate-300',
                            isPhoneViewport && 'text-xs'
                          )}
                        >
                          {activeSubject.name}
                        </p>
                      </div>
                    </div>
                  </SelectionCard>
                )
              })}
            </div>
          </section>
        ) : null}

        {showModes ? (
          <section
            ref={modeSectionRef}
            className={`transition-all duration-200 ease-out ${getSectionTransitionClass('modes')}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <BookOpen className="h-5 w-5 text-black dark:text-white" />
                <h3
                  className={cn(
                    'font-display text-2xl text-slate-900 dark:text-slate-100',
                    isPhoneViewport && 'text-3xl'
                  )}
                >
                  Pick a mode
                </h3>
              </div>
              {modeAvailabilityState === 'loading' ? (
                <span className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
                  Checking availability
                </span>
              ) : null}
            </div>
            {modeAvailabilityError ? (
              <p className="mt-2 text-sm text-rose-600 dark:text-rose-400">
                {modeAvailabilityError}
              </p>
            ) : null}
            {modeResetReason ? (
              <p className="mt-2 text-sm text-amber-700 dark:text-amber-300">{modeResetReason}</p>
            ) : null}
            <div
              className={cn(
                'mt-6 grid gap-y-4',
                isPhoneViewport
                  ? 'grid-cols-2 gap-x-3'
                  : 'grid-cols-[repeat(4,20%)] justify-between'
              )}
            >
              {availableModes.map((mode) => {
                const isSelected = selection.modeId === mode.id
                const Icon = modeIcons[mode.id] ?? FileText
                const iconStyle = mode.tone
                  ? ({
                      '--mode-icon': mode.tone.text ?? 'currentColor',
                      '--mode-icon-dark': mode.tone.darkText ?? mode.tone.text ?? 'currentColor',
                    } as CSSProperties)
                  : undefined
                return (
                  <SelectionCard
                    key={mode.id}
                    selected={isSelected}
                    className={cn(
                      isPhoneViewport && 'aspect-[0.66] min-h-[320px] rounded-[24px] p-4',
                      isPhoneViewport && 'shadow-md'
                    )}
                    onClick={() => handleModeSelect(mode.id)}
                  >
                    <div className="grid h-full grid-rows-[1fr,auto] items-center text-center">
                      <div
                        className={cn(
                          'flex w-full items-center justify-center',
                          isPhoneViewport && 'items-start pt-2'
                        )}
                      >
                        <div
                          className={cn(
                            'flex aspect-square w-[80%] items-center justify-center text-black dark:text-white',
                            isPhoneViewport && 'w-[64%]'
                          )}
                        >
                          <Icon
                            className="h-full w-full text-[var(--mode-icon)] dark:text-[var(--mode-icon-dark)]"
                            style={iconStyle}
                          />
                        </div>
                      </div>
                      <div>
                        <p
                          className={cn(
                            'text-lg font-display text-slate-900 dark:text-slate-100',
                            isPhoneViewport && 'text-base'
                          )}
                        >
                          {mode.label}
                        </p>
                        <p
                          className={cn(
                            'mt-2 text-sm text-slate-600 dark:text-slate-300',
                            isPhoneViewport && 'mt-1.5 text-xs leading-snug'
                          )}
                        >
                          <span className={cn(isPhoneViewport && 'clamp-2')}>
                            {mode.description ?? 'Focused practice.'}
                          </span>
                        </p>
                      </div>
                    </div>
                  </SelectionCard>
                )
              })}
            </div>
          </section>
        ) : null}

        {showPapers ? (
          <section
            ref={paperSectionRef}
            className={`transition-all duration-200 ease-out ${getSectionTransitionClass('papers')}`}
          >
            <div className="flex items-center gap-3">
              <BookOpen className="h-5 w-5 text-black dark:text-white" />
              <h3
                className={cn(
                  'font-display text-2xl text-slate-900 dark:text-slate-100',
                  isPhoneViewport && 'text-3xl'
                )}
              >
                Choose a paper
              </h3>
            </div>
            <div
              className={cn(
                'mt-6 grid gap-y-3',
                isPhoneViewport
                  ? 'grid-cols-2 gap-x-3'
                  : 'grid-cols-[repeat(4,20%)] justify-between'
              )}
            >
              {availablePapers.map((paper) => {
                const isSelected = selection.paperId === paper.id
                return (
                  <SelectionCard
                    key={paper.id}
                    selected={isSelected}
                    className={cn(
                      isPhoneViewport && 'aspect-[0.66] min-h-[320px] rounded-[24px] p-4',
                      isPhoneViewport && 'shadow-md'
                    )}
                    onClick={() => handlePaperSelect(paper.id)}
                  >
                    <div className="grid h-full grid-rows-[1fr,auto] items-center text-center">
                      <div
                        className={cn(
                          'flex w-full items-center justify-center',
                          isPhoneViewport && 'items-start pt-2'
                        )}
                      >
                        <div
                          className={cn(
                            'flex aspect-square w-[80%] items-center justify-center text-black dark:text-white',
                            isPhoneViewport && 'w-[64%]'
                          )}
                        >
                          <FileText className="h-full w-full" />
                        </div>
                      </div>
                      <p className="text-2xl font-display text-slate-900 dark:text-slate-100">
                        {paper.label}
                      </p>
                    </div>
                  </SelectionCard>
                )
              })}
            </div>
          </section>
        ) : null}

        {selectionComplete && selectedLevel && selectedMode && selectedPaper ? (
          <section
            ref={summarySectionRef}
            className={`transition-all duration-200 ease-out ${getSectionTransitionClass('summary')}`}
          >
            <SelectionSummaryCard
              subject={activeSubject?.name ?? ''}
              level={selectedLevel.label}
              mode={selectedMode.label}
              paper={selectedPaper.label}
              shareUrl={selectionShareUrl}
              onCopyLink={handleCopySelectionLink}
              onStart={handleStartPaper}
              isPhoneLayout={isPhoneViewport}
              disabled={
                modeAvailabilityState === 'loading' ||
                (modeAvailabilityState === 'ready' && !modeIsAvailable)
              }
            />
          </section>
        ) : null}
      </main>
    </div>
  )
}
