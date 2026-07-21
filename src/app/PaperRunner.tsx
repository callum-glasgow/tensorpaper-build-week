import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Copy,
  Expand,
  Loader2,
  QrCode,
  Settings2,
  X,
} from 'lucide-react'

import { PaperSettingsDrawer } from '@/app/paperRunner/PaperSettingsDrawer'
import { useOpenAISettings } from '@/app/useOpenAISettings'
import { BrandedQrCodeCard } from '@/components/BrandedQrCodeCard'
import { PdfPreviewPane } from '@/components/PdfPreviewPane'
import { QuestionPane } from '@/components/QuestionPane'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  decodeQuestionLockFromSearch,
  decodeQuestionFromSearch,
  encodeQuestionToDeepLink,
  encodeQuestionToSearch,
  encodeSelectionToRunnerPath,
} from '@/lib/routes'
import {
  buildLeafQuestions,
  loadPaperJsonCached,
  resolveMarkSchemePdfPath,
  resolveQuestionPaperPdfPath,
} from '@/lib/paper'
import { isElectronDesktop } from '@/lib/desktop'
import { buildLeafQuestionsInWorker } from '@/lib/paperDataWorkerClient'
import { isAbortError, prefetchPaperAssets } from '@/lib/paperPrefetch'
import { useSubjectsData } from '@/lib/subjectsData'
import { type LeafQuestion, type PaperJson, type RunnerSelection } from '@/lib/types'
import type { State } from '@/rendering/core'
import {
  getOrCreateActiveAttempt,
  listDetailsForSummary,
  markSummaryFinished,
  updateDetailVerification,
  upsertDetail,
} from '@/storage/repo'
import { getOrCreateUserId } from '@/storage/userId'
import {
  getSavedLockAnswerAfterSubmit,
  getSavedPaperAutoScroll,
  getSavedTheme,
  setSavedLockAnswerAfterSubmit,
  setSavedPaperAutoScroll,
  setSavedTheme,
  type AppTheme,
} from '@/storage/settings'
import { cn } from '@/lib/utils'
import { usePhoneKeyboardViewport, usePhoneViewport } from '@/lib/usePhoneViewport'

type LoadState = 'idle' | 'loading' | 'ready' | 'error'
type SubmissionRecord = {
  status: 'idle' | 'loading' | 'done'
  startedAt?: number
  estimatedMark?: number
  feedback?: string
  markingId?: string
  safetyPassed?: boolean
  answerKind?: 'text' | 'image' | 'audio'
  storedAnswerText?: string
  answerImageWebpDataUrl?: string | null
  answerAudioOpusDataUrl?: string | null
  answerAudioDurationSeconds?: number | null
  verifiedMark?: number | null
  verificationJustification?: string | null
  humanVerifiedAt?: number | null
  humanVerificationSource?: 'thumbs_up' | 'manual' | null
}

type PaperRunnerProps = {
  onNavigate: (path: string) => void
  selection: RunnerSelection | null
  resumeAttemptId?: string | null
  forceReviewAttemptId?: string | null
}

type RunnerToast = {
  id: number
  message: string
}

export default function PaperRunner({
  onNavigate,
  selection,
  resumeAttemptId = null,
  forceReviewAttemptId = null,
}: PaperRunnerProps) {
  const { data: subjectsData } = useSubjectsData()

  const [paperState, setPaperState] = useState<LoadState>('loading')
  const [paperJson, setPaperJson] = useState<PaperJson | null>(null)
  const [paperError, setPaperError] = useState<string | null>(null)
  const [leafQuestionsState, setLeafQuestionsState] = useState<LoadState>('idle')
  const [leafQuestions, setLeafQuestions] = useState<LeafQuestion[]>([])

  const [storageState, setStorageState] = useState<LoadState>('idle')
  const [storageError, setStorageError] = useState<string | null>(null)
  const [attemptId, setAttemptId] = useState<string | null>(null)
  const [userId, setUserId] = useState<string | null>(null)
  const [currentIndex, setCurrentIndex] = useState(0)
  const [lockedLeafId, setLockedLeafId] = useState<string | null>(null)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [submitted, setSubmitted] = useState<Record<string, boolean>>({})
  const [submissionById, setSubmissionById] = useState<Record<string, SubmissionRecord>>({})
  const [isFinished, setIsFinished] = useState(false)
  const [settingsDrawerOpen, setSettingsDrawerOpen] = useState(false)
  const [autoScrollEnabled, setAutoScrollEnabled] = useState(true)
  const [lockAnswerAfterSubmit, setLockAnswerAfterSubmit] = useState(true)
  const [theme, setTheme] = useState<AppTheme>('light')
  const [isThemeHydrated, setIsThemeHydrated] = useState(false)
  const [isPortraitMobileLayout, setIsPortraitMobileLayout] = useState(false)
  const [isPdfFullscreenOpen, setIsPdfFullscreenOpen] = useState(false)
  const [openSettingsSections, setOpenSettingsSections] = useState<string[]>([
    'options',
    'questions',
  ])
  const [questionQrOpen, setQuestionQrOpen] = useState(false)
  const [openQuestionSections, setOpenQuestionSections] = useState<string[]>([])
  const [toast, setToast] = useState<RunnerToast | null>(null)
  const [isPhoneControlsOpen, setIsPhoneControlsOpen] = useState(false)
  const pdfScrollContainerRef = useRef<HTMLDivElement | null>(null)
  const pdfFullscreenScrollContainerRef = useRef<HTMLDivElement | null>(null)
  const draftPersistTimeoutRef = useRef<number | null>(null)
  const attemptLoadRef = useRef<{
    key: string
    promise: ReturnType<typeof getOrCreateActiveAttempt>
  } | null>(null)
  const isDesktopApp = isElectronDesktop()
  const openAISettings = useOpenAISettings(isDesktopApp)
  const { isPhoneViewport, isPhonePortrait } = usePhoneViewport()
  const { keyboardInsetPx, viewportHeightPx } = usePhoneKeyboardViewport(
    isPhoneViewport && isPhonePortrait
  )

  const previewState = useMemo<State>(
    () => ({
      scale: 1.2,
      useSubNav: true,
    }),
    []
  )

  useEffect(() => {
    let cancelled = false

    const loadPaperOptionSettings = async () => {
      const [savedAutoScroll, savedLockAnswerAfterSubmit] = await Promise.all([
        getSavedPaperAutoScroll(),
        getSavedLockAnswerAfterSubmit(),
      ])
      if (cancelled) {
        return
      }
      if (savedAutoScroll !== null) {
        setAutoScrollEnabled(savedAutoScroll)
      }
      setLockAnswerAfterSubmit(savedLockAnswerAfterSubmit)
    }

    void loadPaperOptionSettings()

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false

    const loadUserId = async () => {
      try {
        const value = await getOrCreateUserId()
        if (!cancelled) {
          setUserId(value)
        }
      } catch (error) {
        console.error('Failed to load user id.', error)
      }
    }

    void loadUserId()

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false

    const loadThemeSetting = async () => {
      const savedTheme = await getSavedTheme()
      if (cancelled) return

      const resolved =
        savedTheme ?? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
      setTheme(resolved)
      setIsThemeHydrated(true)
    }

    void loadThemeSetting()

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!isThemeHydrated) return
    const root = document.documentElement
    root.classList.toggle('dark', theme === 'dark')
    void setSavedTheme(theme)
  }, [isThemeHydrated, theme])

  useEffect(() => {
    const portraitQuery = window.matchMedia('(max-width: 1024px) and (orientation: portrait)')
    const syncPortraitLayout = () => {
      setIsPortraitMobileLayout(portraitQuery.matches)
    }

    syncPortraitLayout()

    if (typeof portraitQuery.addEventListener === 'function') {
      portraitQuery.addEventListener('change', syncPortraitLayout)
      return () => {
        portraitQuery.removeEventListener('change', syncPortraitLayout)
      }
    }

    portraitQuery.addListener(syncPortraitLayout)
    return () => {
      portraitQuery.removeListener(syncPortraitLayout)
    }
  }, [])

  useEffect(() => {
    if (!toast) return
    const timeoutId = window.setTimeout(() => {
      setToast(null)
    }, 1800)
    return () => window.clearTimeout(timeoutId)
  }, [toast])

  const clearDraftPersistTimeout = useCallback(() => {
    if (draftPersistTimeoutRef.current !== null) {
      window.clearTimeout(draftPersistTimeoutRef.current)
      draftPersistTimeoutRef.current = null
    }
  }, [])

  useEffect(() => {
    return () => {
      clearDraftPersistTimeout()
    }
  }, [clearDraftPersistTimeout])

  useEffect(() => {
    if (!selection) return
    const controller = new AbortController()
    void prefetchPaperAssets(selection, { signal: controller.signal }).catch((error) => {
      if (isAbortError(error)) return
      console.warn('Failed to prefetch paper assets.', error)
    })

    return () => {
      controller.abort()
    }
  }, [selection])

  useEffect(() => {
    if (!selection) return
    let mounted = true

    const loadPaper = async () => {
      setPaperState('loading')
      setPaperError(null)
      setPaperJson(null)
      try {
        const payload = await loadPaperJsonCached(selection)
        if (mounted) {
          setPaperJson(payload)
          setPaperState('ready')
        }
      } catch (error) {
        if (!mounted) return
        setPaperError(error instanceof Error ? error.message : 'Unable to load the paper.')
        setPaperState('error')
      }
    }

    loadPaper()

    return () => {
      mounted = false
    }
  }, [selection])

  const activeSubject = useMemo(() => {
    if (!selection) return null
    return subjectsData.subjects.find((subject) => subject.id === selection.subjectId) ?? null
  }, [subjectsData, selection])

  const availableModes = useMemo(() => {
    if (!activeSubject || !selection?.levelId) return activeSubject?.modes ?? []
    return activeSubject.modes.filter(
      (mode) => !mode.levelIds || mode.levelIds.includes(selection.levelId)
    )
  }, [activeSubject, selection])

  const selectedLevel = useMemo(() => {
    return activeSubject?.levels.find((level) => level.id === selection?.levelId) ?? null
  }, [activeSubject, selection?.levelId])

  const selectedMode = useMemo(() => {
    return availableModes.find((mode) => mode.id === selection?.modeId) ?? null
  }, [availableModes, selection?.modeId])

  const selectedPaper = useMemo(() => {
    return activeSubject?.papers.find((paper) => paper.id === selection?.paperId) ?? null
  }, [activeSubject, selection?.paperId])

  useEffect(() => {
    if (!paperJson) return

    let cancelled = false
    queueMicrotask(() => {
      if (cancelled) return
      setLeafQuestionsState('loading')

      void buildLeafQuestionsInWorker(paperJson, selectedMode)
        .then((derivedQuestions) => {
          if (cancelled) return
          setLeafQuestions(derivedQuestions)
          setLeafQuestionsState('ready')
        })
        .catch((error) => {
          if (cancelled) return
          console.warn('Failed to derive leaf questions in worker; using local fallback.', error)
          setLeafQuestions(buildLeafQuestions(paperJson, selectedMode))
          setLeafQuestionsState('ready')
        })
    })

    return () => {
      cancelled = true
    }
  }, [paperJson, selectedMode])

  useEffect(() => {
    clearDraftPersistTimeout()
    let cancelled = false

    queueMicrotask(() => {
      if (cancelled) return
      setCurrentIndex(0)
      setLockedLeafId(null)
      setAttemptId(null)
      setAnswers({})
      setSubmitted({})
      setSubmissionById({})
      setIsFinished(false)
      setSettingsDrawerOpen(false)
      setOpenSettingsSections(
        isDesktopApp ? ['options', 'desktop', 'questions'] : ['options', 'questions']
      )
      setStorageState('idle')
      setStorageError(null)
    })

    return () => {
      cancelled = true
    }
  }, [
    clearDraftPersistTimeout,
    selection?.modeId,
    selection?.paperId,
    selection?.levelId,
    selection?.subjectId,
    isDesktopApp,
  ])

  const handleSubmissionStart = useCallback(
    (payload: {
      leafId: string
      startedAt: number
      answerKind?: 'text' | 'image' | 'audio'
      answerImageWebpDataUrl?: string | null
      answerAudioOpusDataUrl?: string | null
      answerAudioDurationSeconds?: number | null
    }) => {
      setSubmissionById((prev) => ({
        ...prev,
        [payload.leafId]: {
          status: 'loading',
          startedAt: payload.startedAt,
          estimatedMark: 0,
          feedback: '',
          answerKind: payload.answerKind,
          answerImageWebpDataUrl: payload.answerImageWebpDataUrl ?? null,
          answerAudioOpusDataUrl: payload.answerAudioOpusDataUrl ?? null,
          answerAudioDurationSeconds: payload.answerAudioDurationSeconds ?? null,
          verifiedMark: null,
          verificationJustification: null,
          humanVerifiedAt: null,
          humanVerificationSource: null,
        },
      }))

      if (attemptId) {
        const answerText = answers[payload.leafId] ?? ''
        void upsertDetail(attemptId, payload.leafId, {
          answer: answerText,
          answerKind: payload.answerKind ?? 'text',
          submitted: true,
          submittedAt: payload.startedAt,
          status: 'loading',
          startedAt: payload.startedAt,
          estimatedMark: 0,
          feedback: '',
          safetyPassed: true,
          markingId: null,
          answerImageWebpDataUrl: payload.answerImageWebpDataUrl ?? null,
          answerAudioOpusDataUrl: payload.answerAudioOpusDataUrl ?? null,
          answerAudioDurationSeconds: payload.answerAudioDurationSeconds ?? null,
          verifiedMark: null,
          verificationJustification: null,
          humanVerifiedAt: null,
          humanVerificationSource: null,
        }).catch((error) => {
          console.error('Failed to persist submitted answer.', error)
        })
      }
    },
    [answers, attemptId]
  )

  const handleSubmissionComplete = useCallback(
    (payload: {
      leafId: string
      startedAt: number
      estimatedMark: number
      feedback: string
      markingId?: string
      safetyPassed?: boolean
      answerKind?: 'text' | 'image' | 'audio'
      storedAnswerText?: string
      answerImageWebpDataUrl?: string | null
      answerAudioOpusDataUrl?: string | null
      answerAudioDurationSeconds?: number | null
    }) => {
      if (payload.storedAnswerText !== undefined) {
        setAnswers((prev) => ({
          ...prev,
          [payload.leafId]: payload.storedAnswerText ?? '',
        }))
      }

      setSubmissionById((prev) => ({
        ...prev,
        [payload.leafId]: {
          status: 'done',
          startedAt: payload.startedAt,
          estimatedMark: payload.estimatedMark,
          feedback: payload.feedback,
          markingId: payload.markingId,
          safetyPassed: payload.safetyPassed,
          answerKind: payload.answerKind,
          storedAnswerText: payload.storedAnswerText,
          answerImageWebpDataUrl: payload.answerImageWebpDataUrl ?? null,
          answerAudioOpusDataUrl: payload.answerAudioOpusDataUrl ?? null,
          answerAudioDurationSeconds: payload.answerAudioDurationSeconds ?? null,
          verifiedMark: null,
          verificationJustification: null,
          humanVerifiedAt: null,
          humanVerificationSource: null,
        },
      }))

      if (attemptId) {
        const answerText =
          payload.storedAnswerText !== undefined
            ? (payload.storedAnswerText ?? '')
            : (answers[payload.leafId] ?? '')
        void upsertDetail(attemptId, payload.leafId, {
          answer: answerText,
          answerKind: payload.answerKind ?? 'text',
          submitted: true,
          submittedAt: payload.startedAt,
          status: 'done',
          startedAt: payload.startedAt,
          estimatedMark: payload.estimatedMark,
          feedback: payload.feedback,
          safetyPassed: payload.safetyPassed ?? true,
          markingId: payload.markingId ?? null,
          answerImageWebpDataUrl: payload.answerImageWebpDataUrl ?? null,
          answerAudioOpusDataUrl: payload.answerAudioOpusDataUrl ?? null,
          answerAudioDurationSeconds: payload.answerAudioDurationSeconds ?? null,
          verifiedMark: null,
          verificationJustification: null,
          humanVerifiedAt: null,
          humanVerificationSource: null,
        }).catch((error) => {
          console.error('Failed to persist marking result.', error)
        })
      }
    },
    [answers, attemptId]
  )

  const handleVerificationChange = useCallback(
    (payload: {
      leafId: string
      verifiedMark: number | null
      verificationJustification: string | null
      humanVerifiedAt: number | null
      humanVerificationSource: 'thumbs_up' | 'manual' | null
    }) => {
      setSubmissionById((prev) => {
        const current = prev[payload.leafId]
        if (!current) {
          return prev
        }

        return {
          ...prev,
          [payload.leafId]: {
            ...current,
            verifiedMark: payload.verifiedMark,
            verificationJustification: payload.verificationJustification,
            humanVerifiedAt: payload.humanVerifiedAt,
            humanVerificationSource: payload.humanVerificationSource,
          },
        }
      })

      if (attemptId) {
        void updateDetailVerification(attemptId, payload.leafId, {
          verifiedMark: payload.verifiedMark,
          verificationJustification: payload.verificationJustification,
          humanVerifiedAt: payload.humanVerifiedAt,
          humanVerificationSource: payload.humanVerificationSource,
        }).catch((error) => {
          console.error('Failed to persist human verified mark.', error)
        })
      }
    },
    [attemptId]
  )

  const handleToggleAutoScroll = () => {
    setAutoScrollEnabled((prev) => {
      const next = !prev
      void setSavedPaperAutoScroll(next)
      return next
    })
  }

  const handleToggleLockAnswerAfterSubmit = () => {
    setLockAnswerAfterSubmit((prev) => {
      const next = !prev
      void setSavedLockAnswerAfterSubmit(next)
      return next
    })
  }

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
  }

  const jumpToQuestion = (index: number) => {
    if (lockedLeafId && leafQuestions[index]?.leafId !== lockedLeafId) {
      setToast({
        id: Date.now(),
        message: 'This shared link is locked to one question.',
      })
      return
    }

    const targetQuestion = leafQuestions[index]
    if (targetQuestion) {
      const isMarked = Boolean(submitted[targetQuestion.leafId])
      setToast({
        id: Date.now(),
        message: `${targetQuestion.leafId} is ${isMarked ? 'marked' : 'unmarked'}.`,
      })
    }
    setCurrentIndex(index)
    setSettingsDrawerOpen(false)
  }

  const lockedQuestionIndex = useMemo(() => {
    if (!lockedLeafId) return null
    const index = leafQuestions.findIndex((question) => question.leafId === lockedLeafId)
    return index >= 0 ? index : null
  }, [leafQuestions, lockedLeafId])
  const isQuestionLocked = lockedQuestionIndex !== null

  const activeQuestion = leafQuestions[currentIndex] ?? null
  const pdfUrl = selection ? resolveQuestionPaperPdfPath(selection) : ''
  const markSchemeUrl =
    selection?.paperId === 'specimen' ? pdfUrl : pdfUrl ? resolveMarkSchemePdfPath(pdfUrl) : null
  const questionShareUrl = activeQuestion
    ? selection
      ? encodeQuestionToDeepLink(selection, activeQuestion.leafId)
      : null
    : null
  const scopedLeafQuestions = useMemo(() => {
    if (!isQuestionLocked || !lockedLeafId) return leafQuestions
    return leafQuestions.filter((question) => question.leafId === lockedLeafId)
  }, [isQuestionLocked, leafQuestions, lockedLeafId])

  const copyQuestionLink = useCallback(async () => {
    if (!questionShareUrl) return
    try {
      await navigator.clipboard.writeText(questionShareUrl)
      setToast({
        id: Date.now(),
        message: 'Question link copied.',
      })
    } catch {
      setToast({
        id: Date.now(),
        message: 'Clipboard access failed. Copy the app link from the QR dialog.',
      })
    }
  }, [questionShareUrl])

  const persistLockedDraft = useCallback(
    async (leafId: string, answerText: string) => {
      if (!attemptId || !isQuestionLocked || lockedLeafId !== leafId) {
        return
      }

      const submission = submissionById[leafId]
      const isSubmitted = Boolean(submitted[leafId])
      const now = Date.now()

      await upsertDetail(attemptId, leafId, {
        answer: answerText,
        answerKind: submission?.answerKind ?? 'text',
        submitted: isSubmitted,
        submittedAt: submission?.startedAt ?? now,
        status: submission?.status === 'loading' ? 'loading' : 'done',
        startedAt: submission?.startedAt ?? now,
        estimatedMark: submission?.estimatedMark ?? 0,
        feedback: submission?.feedback ?? '',
        safetyPassed: submission?.safetyPassed ?? true,
        markingId: submission?.markingId ?? null,
        answerImageWebpDataUrl: submission?.answerImageWebpDataUrl ?? null,
        answerAudioOpusDataUrl: submission?.answerAudioOpusDataUrl ?? null,
        answerAudioDurationSeconds: submission?.answerAudioDurationSeconds ?? null,
      })
    },
    [attemptId, isQuestionLocked, lockedLeafId, submissionById, submitted]
  )

  const handleAnswerChange = useCallback(
    (value: string) => {
      if (!activeQuestion) return
      const leafId = activeQuestion.leafId
      setAnswers((prev) => ({ ...prev, [leafId]: value }))

      if (!isQuestionLocked || lockedLeafId !== leafId || !attemptId) {
        return
      }

      clearDraftPersistTimeout()
      draftPersistTimeoutRef.current = window.setTimeout(() => {
        void persistLockedDraft(leafId, value).catch((error) => {
          console.error('Failed to persist draft answer.', error)
        })
      }, 250)
    },
    [
      activeQuestion,
      attemptId,
      clearDraftPersistTimeout,
      isQuestionLocked,
      lockedLeafId,
      persistLockedDraft,
    ]
  )

  const attemptedCount = useMemo(() => {
    return scopedLeafQuestions.filter((question) => Boolean(submitted[question.leafId])).length
  }, [scopedLeafQuestions, submitted])
  const unansweredCount = useMemo(() => {
    return scopedLeafQuestions.filter((question) => !submitted[question.leafId]).length
  }, [scopedLeafQuestions, submitted])
  const canFinishPaper = unansweredCount === 0

  const totalMarks = useMemo(() => {
    return scopedLeafQuestions.reduce((sum, question) => sum + (question.maxMark ?? 0), 0)
  }, [scopedLeafQuestions])

  const questionGroups = useMemo(() => {
    const grouped = new Map<
      string,
      { mainId: string; questionNumber: number; subquestions: LeafQuestion[] }
    >()
    for (const question of scopedLeafQuestions) {
      const existing = grouped.get(question.mainId)
      if (existing) {
        existing.subquestions.push(question)
      } else {
        grouped.set(question.mainId, {
          mainId: question.mainId,
          questionNumber: question.questionNumber,
          subquestions: [question],
        })
      }
    }
    return Array.from(grouped.values()).sort((a, b) => a.questionNumber - b.questionNumber)
  }, [scopedLeafQuestions])

  const isFullPaperMode = selection?.modeId === 'fullpaper' && !isQuestionLocked

  const sectionedQuestions = useMemo(() => {
    if (!isFullPaperMode) {
      return []
    }

    const sections = new Map<string, { id: string; label: string; indexes: number[] }>()

    scopedLeafQuestions.forEach((question, index) => {
      const label = question.courseSection?.trim() || question.examSection?.trim() || 'Other'

      const id = label.toLowerCase().replace(/[^a-z0-9]+/g, '-')
      const existing = sections.get(label)

      if (existing) {
        existing.indexes.push(index)
        return
      }

      sections.set(label, {
        id: `${id || 'section'}-${sections.size + 1}`,
        label,
        indexes: [index],
      })
    })

    return Array.from(sections.values())
  }, [isFullPaperMode, scopedLeafQuestions])

  useEffect(() => {
    let cancelled = false
    queueMicrotask(() => {
      if (cancelled) return
      if (!isFullPaperMode) {
        setOpenQuestionSections([])
        return
      }
      setOpenQuestionSections(sectionedQuestions.map((section) => section.id))
    })

    return () => {
      cancelled = true
    }
  }, [isFullPaperMode, sectionedQuestions])

  useEffect(() => {
    if (!selection) return
    const canonicalPath = encodeSelectionToRunnerPath(selection)
    const nextUrl = `${canonicalPath}${window.location.search}`
    const currentUrl = `${window.location.pathname}${window.location.search}`
    if (currentUrl === nextUrl) return
    window.history.replaceState(null, '', nextUrl)
  }, [selection])

  useEffect(() => {
    if (storageState !== 'ready') return
    if (!selection || leafQuestions.length === 0) return
    const leafId = isQuestionLocked ? lockedLeafId : leafQuestions[currentIndex]?.leafId
    if (!leafId) return

    const canonicalPath = encodeSelectionToRunnerPath(selection)
    const nextUrl = `${canonicalPath}${encodeQuestionToSearch(leafId, { lock: isQuestionLocked })}`
    const currentUrl = `${window.location.pathname}${window.location.search}`
    if (currentUrl === nextUrl) return
    window.history.replaceState(null, '', nextUrl)
  }, [currentIndex, isQuestionLocked, leafQuestions, lockedLeafId, selection, storageState])

  useEffect(() => {
    if (!selection || leafQuestions.length === 0) {
      return
    }

    if (!activeSubject || !selectedLevel || !selectedMode || !selectedPaper) {
      return
    }

    let cancelled = false
    queueMicrotask(() => {
      if (cancelled) return
      setStorageState('loading')
      setStorageError(null)
    })

    const label = `${activeSubject.shortName ?? activeSubject.name} • ${selectedLevel.label} • ${selectedMode.label} • ${selectedPaper.label}`
    const preferAttemptId = resumeAttemptId
    const search = window.location.search
    const queryLeafId = decodeQuestionFromSearch(search)
    const queryHasQuestionLock = decodeQuestionLockFromSearch(search)
    const queryLockedQuestion =
      queryHasQuestionLock && queryLeafId
        ? (leafQuestions.find((question) => question.leafId === queryLeafId) ?? null)
        : null
    const attemptLeafQuestions = queryLockedQuestion ? [queryLockedQuestion] : leafQuestions
    const attemptLoadKey = [
      selection.subjectId,
      selection.levelId,
      selection.modeId,
      selection.paperId,
      preferAttemptId ?? 'new',
      queryLockedQuestion?.leafId ?? 'full-paper',
    ].join('::')

    const loadAttempt = async () => {
      let loadRequest = attemptLoadRef.current
      if (!loadRequest || loadRequest.key !== attemptLoadKey) {
        loadRequest = {
          key: attemptLoadKey,
          promise: getOrCreateActiveAttempt({
            selection,
            leafQuestions: attemptLeafQuestions,
            label,
            preferAttemptId,
            questionLockLeafId: queryLockedQuestion?.leafId ?? null,
          }),
        }
        attemptLoadRef.current = loadRequest
      }

      try {
        const attempt = await loadRequest.promise

        if (cancelled) return

        setAttemptId(attempt.id)

        const details = await listDetailsForSummary(attempt.id)

        if (cancelled) return

        const nextAnswers: Record<string, string> = {}
        const nextSubmitted: Record<string, boolean> = {}
        const nextSubmissionById: Record<string, SubmissionRecord> = {}

        for (const row of details) {
          nextAnswers[row.itemId] = row.answer
          nextSubmitted[row.itemId] = row.submitted
          nextSubmissionById[row.itemId] = {
            status: row.status,
            startedAt: row.startedAt,
            estimatedMark: row.estimatedMark,
            feedback: row.feedback,
            markingId: row.markingId ?? undefined,
            safetyPassed: row.safetyPassed,
            answerKind: row.answerKind,
            storedAnswerText: row.answer,
            answerImageWebpDataUrl: row.answerImageWebpDataUrl ?? null,
            answerAudioOpusDataUrl: row.answerAudioOpusDataUrl ?? null,
            answerAudioDurationSeconds: row.answerAudioDurationSeconds ?? null,
            verifiedMark: row.verifiedMark ?? null,
            verificationJustification: row.verificationJustification ?? null,
            humanVerifiedAt: row.humanVerifiedAt ?? null,
            humanVerificationSource: row.humanVerificationSource ?? null,
          }
        }

        setAnswers(nextAnswers)
        setSubmitted(nextSubmitted)
        setSubmissionById(nextSubmissionById)
        const shouldForceReview = forceReviewAttemptId === attempt.id
        setIsFinished(Boolean(attempt.finishedAt) || shouldForceReview)

        const lockLeafCandidate = queryHasQuestionLock ? queryLeafId : attempt.questionLockLeafId
        if (lockLeafCandidate) {
          const lockIndex = leafQuestions.findIndex(
            (question) => question.leafId === lockLeafCandidate
          )
          if (lockIndex >= 0) {
            setLockedLeafId(lockLeafCandidate)
            setCurrentIndex(lockIndex)
            setStorageState('ready')
            return
          }
        }

        setLockedLeafId(null)

        if (queryLeafId) {
          const queryIndex = leafQuestions.findIndex((question) => question.leafId === queryLeafId)
          if (queryIndex >= 0) {
            setCurrentIndex(queryIndex)
            setStorageState('ready')
            return
          }
        }

        if (attempt.lastLeafId) {
          const index = leafQuestions.findIndex(
            (question) => question.leafId === attempt.lastLeafId
          )
          if (index >= 0) {
            setCurrentIndex(index)
          }
        }

        setStorageState('ready')
      } catch (error) {
        if (attemptLoadRef.current?.promise === loadRequest.promise) {
          attemptLoadRef.current = null
        }
        if (cancelled) return
        const message = error instanceof Error ? error.message : 'Unable to load saved progress.'

        if (!preferAttemptId) {
          setStorageError(message)
          setStorageState('ready')
          setToast({
            id: Date.now(),
            message:
              'Saved progress is temporarily unavailable. You can continue, but this attempt may not persist until storage recovers.',
          })
          return
        }

        setStorageError(message)
        setStorageState('error')
      }
    }

    void loadAttempt()

    return () => {
      cancelled = true
    }
  }, [
    activeSubject,
    forceReviewAttemptId,
    leafQuestions,
    selectedLevel,
    selectedMode,
    selectedPaper,
    selection,
    resumeAttemptId,
  ])

  useEffect(() => {
    if (!attemptId || !isQuestionLocked || !activeQuestion) {
      return
    }

    const leafId = activeQuestion.leafId
    if (lockedLeafId !== leafId) {
      return
    }

    const answerText = answers[leafId] ?? ''
    const isSubmitted = Boolean(submitted[leafId])

    if (answerText.trim().length === 0 && !isSubmitted) {
      return
    }

    void persistLockedDraft(leafId, answerText).catch((error) => {
      console.error('Failed to persist locked question state.', error)
    })
  }, [
    activeQuestion,
    answers,
    attemptId,
    isQuestionLocked,
    lockedLeafId,
    persistLockedDraft,
    submitted,
  ])

  const totals = useMemo(() => {
    let achieved = 0
    let skippedMax = 0
    let skippedCount = 0

    for (const question of leafQuestions) {
      const isSubmitted = Boolean(submitted[question.leafId])
      if (!isSubmitted) {
        skippedMax += question.maxMark ?? 0
        skippedCount += 1
        continue
      }
      const submission = submissionById[question.leafId]
      achieved += submission?.verifiedMark ?? submission?.estimatedMark ?? 0
    }

    return {
      achieved,
      skippedMax,
      skippedCount,
    }
  }, [leafQuestions, submissionById, submitted])

  const subsectionPerformance = useMemo(() => {
    const sections = new Map<
      string,
      {
        label: string
        parentLabel: string | null
        awarded: number
        attemptedMax: number
        totalMax: number
        submittedCount: number
        totalCount: number
        firstIndex: number
      }
    >()

    scopedLeafQuestions.forEach((question, index) => {
      const parentLabel = question.courseSection?.trim() || question.examSection?.trim() || null
      const label = question.courseSubsection?.trim() || parentLabel || 'Other'
      const existing =
        sections.get(label) ??
        ({
          label,
          parentLabel,
          awarded: 0,
          attemptedMax: 0,
          totalMax: 0,
          submittedCount: 0,
          totalCount: 0,
          firstIndex: index,
        } satisfies {
          label: string
          parentLabel: string | null
          awarded: number
          attemptedMax: number
          totalMax: number
          submittedCount: number
          totalCount: number
          firstIndex: number
        })

      const maxMark = question.maxMark ?? 0
      existing.totalMax += maxMark
      existing.totalCount += 1

      if (submitted[question.leafId]) {
        const submission = submissionById[question.leafId]
        existing.awarded += submission?.verifiedMark ?? submission?.estimatedMark ?? 0
        existing.attemptedMax += maxMark
        existing.submittedCount += 1
      }

      sections.set(label, existing)
    })

    const rows = Array.from(sections.values()).map((section) => ({
      ...section,
      percent:
        section.attemptedMax > 0 ? Math.round((section.awarded / section.attemptedMax) * 100) : 0,
      isCompletelySkipped: section.submittedCount === 0,
    }))

    return {
      completed: rows
        .filter((row) => !row.isCompletelySkipped)
        .sort(
          (a, b) => b.percent - a.percent || b.awarded - a.awarded || a.firstIndex - b.firstIndex
        ),
      skipped: rows
        .filter((row) => row.isCompletelySkipped)
        .sort((a, b) => a.firstIndex - b.firstIndex),
    }
  }, [scopedLeafQuestions, submissionById, submitted])

  const phoneViewportStyle = useMemo(() => {
    if (!isPhoneViewport) {
      return undefined
    }

    const style: {
      height?: string
      paddingBottom?: string
    } = {}

    if (viewportHeightPx !== null) {
      style.height = `${viewportHeightPx}px`
    }

    if (keyboardInsetPx > 0) {
      style.paddingBottom = `${keyboardInsetPx}px`
    }

    return style
  }, [isPhoneViewport, keyboardInsetPx, viewportHeightPx])

  if (!selection) {
    return (
      <div className="min-h-[100dvh]">
        <main className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-6 pb-20 pt-16">
          <div className="rounded-[32px] border border-white/60 bg-white/80 p-8 shadow-lg backdrop-blur dark:border-white/10 dark:bg-slate-900/70">
            <div className="flex flex-col gap-4">
              <h1 className="font-display text-2xl text-slate-900 dark:text-slate-100">
                No paper selected
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Start a paper from the home page to load the runner.
              </p>
              <Button variant="secondary" onClick={() => onNavigate('/')}>
                Back to home page
              </Button>
            </div>
          </div>
        </main>
      </div>
    )
  }

  if (paperState === 'error') {
    return (
      <div className="min-h-[100dvh]">
        <main className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-6 pb-20 pt-16">
          <div className="rounded-[32px] border border-white/60 bg-white/80 p-8 shadow-lg backdrop-blur dark:border-white/10 dark:bg-slate-900/70">
            <h1 className="font-display text-2xl text-slate-900 dark:text-slate-100">
              Unable to load paper
            </h1>
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
              {paperError ?? 'The paper data could not be loaded.'}
            </p>
            <Button className="mt-4" onClick={() => onNavigate('/')}>
              Back to home page
            </Button>
          </div>
        </main>
      </div>
    )
  }

  if (paperState === 'loading') {
    return (
      <div className="min-h-[100dvh]">
        <main className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-6 pb-20 pt-16">
          <div className="flex items-center gap-3 rounded-[32px] border border-white/60 bg-white/80 p-8 shadow-lg backdrop-blur dark:border-white/10 dark:bg-slate-900/70">
            <Loader2 className="h-5 w-5 animate-spin text-slate-500 dark:text-slate-300" />
            <p className="text-sm text-slate-600 dark:text-slate-300">Loading paper data...</p>
          </div>
        </main>
      </div>
    )
  }

  if (!activeSubject || !selectedLevel || !selectedMode || !selectedPaper) {
    return (
      <div className="min-h-[100dvh]">
        <main className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-6 pb-20 pt-16">
          <div className="rounded-[32px] border border-white/60 bg-white/80 p-8 shadow-lg backdrop-blur dark:border-white/10 dark:bg-slate-900/70">
            <h1 className="font-display text-2xl text-slate-900 dark:text-slate-100">
              Selection not found
            </h1>
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
              The selected subject or paper could not be found in the current data set.
            </p>
            <Button className="mt-4" onClick={() => onNavigate('/')}>
              Back to home page
            </Button>
          </div>
        </main>
      </div>
    )
  }

  if (leafQuestionsState === 'loading') {
    return (
      <div className="min-h-[100dvh]">
        <main className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-6 pb-20 pt-16">
          <div className="flex items-center gap-3 rounded-[32px] border border-white/60 bg-white/80 p-8 shadow-lg backdrop-blur dark:border-white/10 dark:bg-slate-900/70">
            <Loader2 className="h-5 w-5 animate-spin text-slate-500 dark:text-slate-300" />
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Preparing paper questions...
            </p>
          </div>
        </main>
      </div>
    )
  }

  if (isFinished) {
    const attemptedMax = Math.max(0, totalMarks - totals.skippedMax)
    const openItems = questionGroups
      .filter((group) => {
        return !group.subquestions.every((sub) => {
          const answerText = answers[sub.leafId]?.trim() ?? ''
          return answerText.length === 0
        })
      })
      .map((group) => group.mainId)

    return (
      <div className="min-h-[100dvh]">
        <main className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-6 pb-20 pt-16">
          <div className="rounded-[32px] border border-white/60 bg-white/80 p-8 shadow-lg backdrop-blur dark:border-white/10 dark:bg-slate-900/70">
            <div className="rounded-[28px] border border-slate-200/80 bg-white/80 p-5 dark:border-slate-800/70 dark:bg-slate-950/40">
              <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-500 dark:text-slate-400">
                    Paper overview
                  </p>
                  <h1 className="mt-1 font-display text-2xl text-slate-950 dark:text-slate-50 sm:text-3xl">
                    Paper review
                  </h1>
                  <p className="mt-2 text-sm text-slate-500 dark:text-slate-400 sm:text-base">
                    {activeSubject.shortName ?? activeSubject.name} · {selectedLevel.label} ·{' '}
                    {selectedMode.label} · {selectedPaper.label}
                  </p>
                  <div className="mt-4 max-w-xl">
                    <div className="mb-2 flex items-center justify-between gap-3 text-xs font-medium text-slate-500 dark:text-slate-400">
                      <span>
                        Attempted {attemptedCount} of {scopedLeafQuestions.length}
                      </span>
                      <span>
                        {scopedLeafQuestions.length > 0
                          ? Math.round((attemptedCount / scopedLeafQuestions.length) * 100)
                          : 0}
                        %
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-emerald-600 dark:bg-emerald-400"
                        style={{
                          width: `${
                            scopedLeafQuestions.length > 0
                              ? Math.round((attemptedCount / scopedLeafQuestions.length) * 100)
                              : 0
                          }%`,
                        }}
                      />
                    </div>
                  </div>
                </div>

                <div className="w-full rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800/70 dark:bg-slate-900/40 lg:max-w-sm">
                  <div className="flex items-baseline justify-between gap-4">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
                        Total marks
                      </p>
                      <p className="mt-1 text-3xl font-semibold text-slate-950 dark:text-slate-50">
                        {totals.achieved} / {totalMarks || 0}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
                        Marked
                      </p>
                      <p className="mt-1 text-lg font-semibold text-slate-700 dark:text-slate-200">
                        {attemptedMax > 0 ? totals.achieved : 0} / {attemptedMax || 0}
                      </p>
                    </div>
                  </div>
                  <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
                    {totals.skippedCount} skipped question{totals.skippedCount === 1 ? '' : 's'}.
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-6">
              <Accordion type="multiple" defaultValue={openItems} className="space-y-3">
                {questionGroups.map((group) => {
                  const isGroupSkipped = group.subquestions.every((sub) => {
                    const answerText = answers[sub.leafId]?.trim() ?? ''
                    return answerText.length === 0
                  })

                  return (
                    <AccordionItem
                      key={group.mainId}
                      value={group.mainId}
                      className="rounded-2xl border border-slate-200/80 bg-white/80 px-4 dark:border-slate-800/70 dark:bg-slate-950/40"
                    >
                      <AccordionTrigger className="py-4 text-left text-base font-semibold text-slate-900 dark:text-slate-100">
                        <span className="flex w-full flex-wrap items-center justify-between gap-2">
                          <span>Question {group.questionNumber}</span>
                          {isGroupSkipped ? (
                            <Badge
                              variant="outline"
                              className="border-slate-200 text-slate-500 dark:border-slate-700 dark:text-slate-300"
                            >
                              Skipped
                            </Badge>
                          ) : null}
                        </span>
                      </AccordionTrigger>
                      <AccordionContent className="pb-5">
                        <div className="grid gap-3 text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400 md:grid-cols-[minmax(0,140px)_minmax(0,1fr)_minmax(0,140px)_minmax(0,1fr)]">
                          <div>Subquestion</div>
                          <div>Your answer</div>
                          <div>Mark</div>
                          <div>Feedback</div>
                        </div>
                        <div className="mt-3 flex flex-col gap-3">
                          {group.subquestions.map((sub) => {
                            const answerText = answers[sub.leafId]?.trim() ?? ''
                            const hasAnswer = answerText.length > 0
                            const submission = submissionById[sub.leafId]
                            const markValue =
                              submission?.verifiedMark ??
                              (submission?.estimatedMark !== undefined &&
                              submission?.estimatedMark !== null
                                ? submission.estimatedMark
                                : null)

                            return (
                              <div
                                key={sub.leafId}
                                className="grid gap-3 rounded-2xl border border-slate-200/70 bg-white/70 p-3 text-sm text-slate-700 dark:border-slate-800/60 dark:bg-slate-950/40 dark:text-slate-200 md:grid-cols-[minmax(0,140px)_minmax(0,1fr)_minmax(0,140px)_minmax(0,1fr)]"
                              >
                                <div
                                  className="font-semibold text-slate-900 dark:text-slate-100"
                                  style={{ fontVariantLigatures: 'none' }}
                                >
                                  {sub.leafId}
                                </div>
                                <div
                                  className="text-sm text-slate-600 dark:text-slate-200"
                                  style={{ fontVariantLigatures: 'none' }}
                                >
                                  {hasAnswer ? answerText : 'Skipped'}
                                </div>
                                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                  {hasAnswer
                                    ? `${markValue ?? 0} / ${sub.maxMark ?? '-'}`
                                    : 'Skipped'}
                                </div>
                                <div
                                  className="text-sm text-slate-600 dark:text-slate-200"
                                  style={{ fontVariantLigatures: 'none' }}
                                >
                                  {hasAnswer
                                    ? (submission?.feedback ?? 'Not graded yet.')
                                    : 'No feedback for skipped questions.'}
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      </AccordionContent>
                    </AccordionItem>
                  )
                })}
              </Accordion>
            </div>

            <div className="mt-6 rounded-2xl border border-slate-200/80 bg-white/80 p-4 dark:border-slate-800/70 dark:bg-slate-950/40">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
                    Subsection performance
                  </p>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    Ranked by percentage across marked answers using the JSON course subsections.
                  </p>
                </div>
                <Badge
                  variant="outline"
                  className="border-slate-200 text-slate-500 dark:border-slate-700 dark:text-slate-300"
                >
                  {subsectionPerformance.completed.length} completed
                </Badge>
              </div>
              <div className="mt-4 flex flex-col gap-2">
                {subsectionPerformance.completed.length > 0 ? (
                  subsectionPerformance.completed.map((row) => (
                    <div
                      key={row.label}
                      className="grid gap-3 rounded-xl border border-slate-200/70 bg-white/80 p-3 text-sm text-slate-700 dark:border-slate-800/60 dark:bg-slate-950/50 dark:text-slate-200 sm:grid-cols-[minmax(0,1fr)_minmax(0,160px)_minmax(0,130px)]"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-900 dark:text-slate-100">
                          {row.label}
                        </p>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          {row.parentLabel ? `${row.parentLabel} • ` : ''}
                          {row.submittedCount} of {row.totalCount} questions marked
                        </p>
                      </div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {row.awarded} / {row.attemptedMax}
                      </div>
                      <div className="font-semibold text-emerald-700 dark:text-emerald-300">
                        {row.percent}%
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="rounded-xl border border-slate-200/70 bg-white/70 p-3 text-sm text-slate-500 dark:border-slate-800/60 dark:bg-slate-950/40 dark:text-slate-400">
                    No marked subsections yet.
                  </p>
                )}
                {subsectionPerformance.skipped.length > 0 ? (
                  <div className="mt-2 border-t border-slate-200/70 pt-3 dark:border-slate-800/70">
                    <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-slate-400 dark:text-slate-500">
                      Completely skipped
                    </p>
                    <div className="flex flex-col gap-2">
                      {subsectionPerformance.skipped.map((row) => (
                        <div
                          key={row.label}
                          className="grid gap-3 rounded-xl border border-slate-200/60 bg-slate-50/60 p-3 text-sm text-slate-400 dark:border-slate-800/50 dark:bg-slate-950/30 dark:text-slate-500 sm:grid-cols-[minmax(0,1fr)_minmax(0,160px)_minmax(0,130px)]"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-semibold">{row.label}</p>
                            <p className="mt-1 text-xs">
                              {row.parentLabel ? `${row.parentLabel} • ` : ''}
                              {row.totalCount} questions skipped
                            </p>
                          </div>
                          <div>
                            {0} / {row.totalMax}
                          </div>
                          <div>Skipped</div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>

            <div className="mt-6 flex flex-wrap gap-3">
              <Button onClick={() => setIsFinished(false)} className="gap-2">
                <ArrowLeft className="h-4 w-4" />
                Back to paper
              </Button>
              <Button variant="secondary" onClick={() => onNavigate('/')}>
                Back to home page
              </Button>
            </div>
          </div>
        </main>
      </div>
    )
  }

  if (!activeQuestion || scopedLeafQuestions.length === 0) {
    return (
      <div className="min-h-[100dvh]">
        <main className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-6 pb-20 pt-16">
          <div className="rounded-[32px] border border-white/60 bg-white/80 p-8 shadow-lg backdrop-blur dark:border-white/10 dark:bg-slate-900/70">
            <h1 className="font-display text-2xl text-slate-900 dark:text-slate-100">
              No questions available
            </h1>
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
              This paper mode has no subquestions in the JSON file.
            </p>
            <Button className="mt-4" onClick={() => onNavigate('/')}>
              Back to home page
            </Button>
          </div>
        </main>
      </div>
    )
  }

  if (storageState === 'error') {
    return (
      <div className="min-h-[100dvh]">
        <main className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-6 pb-20 pt-16">
          <div className="rounded-[32px] border border-white/60 bg-white/80 p-8 shadow-lg backdrop-blur dark:border-white/10 dark:bg-slate-900/70">
            <h1 className="font-display text-2xl text-slate-900 dark:text-slate-100">
              Unable to load progress
            </h1>
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
              {storageError ?? 'Your saved answers could not be loaded.'}
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Button
                variant="secondary"
                onClick={() => {
                  setStorageState('ready')
                  setStorageError(null)
                }}
              >
                Continue without loading
              </Button>
              <Button onClick={() => onNavigate('/')}>Back to home page</Button>
            </div>
          </div>
        </main>
      </div>
    )
  }

  if (storageState === 'loading') {
    return (
      <div className="min-h-[100dvh]">
        <main className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-6 pb-20 pt-16">
          <div className="flex items-center gap-3 rounded-[32px] border border-white/60 bg-white/80 p-8 shadow-lg backdrop-blur dark:border-white/10 dark:bg-slate-900/70">
            <Loader2 className="h-5 w-5 animate-spin text-slate-500 dark:text-slate-300" />
            <p className="text-sm text-slate-600 dark:text-slate-300">Loading your progress...</p>
          </div>
        </main>
      </div>
    )
  }

  return (
    <div
      className={cn(
        'h-[100dvh] overflow-hidden',
        isPhoneViewport && 'transition-[padding] duration-200'
      )}
      style={phoneViewportStyle}
    >
      <PaperSettingsDrawer
        open={settingsDrawerOpen}
        onOpenChange={setSettingsDrawerOpen}
        openSettingsSections={openSettingsSections}
        onOpenSettingsSectionsChange={setOpenSettingsSections}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        autoScrollEnabled={autoScrollEnabled}
        onToggleAutoScroll={handleToggleAutoScroll}
        lockAnswerAfterSubmit={lockAnswerAfterSubmit}
        onToggleLockAnswerAfterSubmit={handleToggleLockAnswerAfterSubmit}
        isQuestionLocked={isQuestionLocked}
        isFullPaperMode={isFullPaperMode}
        openQuestionSections={openQuestionSections}
        onOpenQuestionSectionsChange={setOpenQuestionSections}
        sectionedQuestions={sectionedQuestions}
        scopedLeafQuestions={scopedLeafQuestions}
        leafQuestions={leafQuestions}
        currentIndex={currentIndex}
        submitted={submitted}
        onJumpToQuestion={jumpToQuestion}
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
      />

      {toast ? (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl border border-slate-200/90 bg-white px-4 py-2 text-sm text-slate-700 shadow-lg dark:border-slate-700/90 dark:bg-slate-900 dark:text-slate-100">
          {toast.message}
        </div>
      ) : null}
      <Dialog open={questionQrOpen} onOpenChange={setQuestionQrOpen}>
        <DialogContent className="max-w-sm rounded-2xl border-white/60 bg-white/95 dark:border-white/10 dark:bg-slate-950/95">
          <DialogHeader>
            <DialogTitle>Question QR code</DialogTitle>
          </DialogHeader>
          {questionShareUrl ? (
            <BrandedQrCodeCard
              value={questionShareUrl}
              fileStem={`question-${activeQuestion?.leafId ?? 'share'}-qr`}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <main
        className={cn(
          'mx-auto grid h-full min-h-0 w-full max-w-[1400px] grid-rows-[auto,1fr] gap-4 px-6 pb-4 pt-5',
          isPhoneViewport && 'max-w-none gap-3 px-2 pb-3 pt-3'
        )}
        onFocusCapture={(event) => {
          if (!isPhoneViewport || !isPhonePortrait) return
          const target = event.target
          if (!(target instanceof HTMLElement)) return
          if (!target.matches('textarea,input,[contenteditable="true"]')) return
          window.setTimeout(() => {
            const questionScrollRoot = target.closest(
              '[data-question-scroll-root="true"]'
            ) as HTMLElement | null
            if (questionScrollRoot) {
              const rootRect = questionScrollRoot.getBoundingClientRect()
              const targetRect = target.getBoundingClientRect()
              const offsetTop =
                questionScrollRoot.scrollTop +
                (targetRect.top - rootRect.top) -
                rootRect.height * 0.32
              questionScrollRoot.scrollTo({
                top: Math.max(0, offsetTop),
                behavior: 'smooth',
              })
              return
            }

            target.scrollIntoView({
              block: 'center',
              behavior: 'smooth',
            })
          }, 120)
        }}
      >
        {!isPhoneViewport ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 flex-wrap items-center gap-3">
              <h1 className="mt-0 font-display text-3xl text-slate-900 dark:text-slate-100">
                {activeSubject?.name ?? selection.subjectId}
              </h1>
              <div className="flex flex-wrap items-center gap-2">
                <Badge className="rounded-full border border-slate-200/80 bg-white/80 px-3 py-1 text-sm text-slate-700 shadow-sm dark:border-slate-700/80 dark:bg-slate-900/70 dark:text-slate-100">
                  {selectedPaper?.label ?? selection.paperId}
                </Badge>
                <Badge className="rounded-full border border-slate-200/80 bg-slate-100/80 px-3 py-1 text-sm text-slate-700 dark:border-slate-700/80 dark:bg-slate-800/70 dark:text-slate-100">
                  {selectedLevel?.label ?? selection.levelId}
                </Badge>
                <Badge className="rounded-full border border-slate-200/80 bg-white/70 px-3 py-1 text-sm text-slate-600 dark:border-slate-700/80 dark:bg-slate-900/60 dark:text-slate-200">
                  {selectedMode?.label ?? selection.modeId}
                </Badge>
                {isQuestionLocked ? (
                  <Badge className="rounded-full border border-amber-200/90 bg-amber-100/90 px-3 py-1 text-sm text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/20 dark:text-amber-100">
                    Question lock
                  </Badge>
                ) : null}
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Button variant="ghost" className="rounded-full" onClick={() => onNavigate('/')}>
                <ArrowLeft className="h-4 w-4" />
                Home
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  void copyQuestionLink()
                }}
                disabled={!questionShareUrl}
                className="rounded-full border-white/60 bg-white/75 dark:border-white/10 dark:bg-slate-900/75"
              >
                <Copy className="h-4 w-4" />
                Copy question link
              </Button>
              {isPortraitMobileLayout ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsPdfFullscreenOpen(true)}
                  className="rounded-full border-white/60 bg-white/75 dark:border-white/10 dark:bg-slate-900/75"
                >
                  <Expand className="h-4 w-4" />
                  Full-screen PDF
                </Button>
              ) : null}
              <Button
                type="button"
                size="icon"
                variant="outline"
                onClick={() => setQuestionQrOpen(true)}
                disabled={!questionShareUrl}
                className="h-9 w-9 rounded-full border-white/60 bg-white/75 shadow-lg backdrop-blur hover:bg-white dark:border-white/10 dark:bg-slate-900/75 dark:hover:bg-slate-900"
              >
                <QrCode className="h-4 w-4" />
                <span className="sr-only">QR this question</span>
              </Button>
              <Button
                type="button"
                size="icon"
                variant="outline"
                onClick={() => setSettingsDrawerOpen((open) => !open)}
                className="h-9 w-9 rounded-full border-white/60 bg-white/75 shadow-lg backdrop-blur hover:bg-white dark:border-white/10 dark:bg-slate-900/75 dark:hover:bg-slate-900"
              >
                <Settings2 className="h-7 w-7 stroke-[2.6] text-slate-700 dark:text-slate-100" />
                <span className="sr-only">Open paper settings</span>
              </Button>
            </div>
          </div>
        ) : null}

        <div
          className={cn(
            'grid h-full min-h-0 items-stretch gap-4 lg:grid-cols-[minmax(0,54%)_minmax(0,46%)]',
            isPhoneViewport && 'flex min-h-0 flex-1 flex-col gap-3'
          )}
        >
          {isPhoneViewport ? (
            <section className="shrink-0 rounded-2xl border border-white/60 bg-white/80 p-3 shadow-sm backdrop-blur dark:border-white/10 dark:bg-slate-900/70">
              <button
                type="button"
                onClick={() => setIsPhoneControlsOpen((value) => !value)}
                className="flex w-full items-center justify-between rounded-xl px-1 py-1 text-left"
              >
                <span className="font-display text-xl text-slate-900 dark:text-slate-100">
                  {activeSubject?.name ?? selection.subjectId}
                </span>
                <span className="inline-flex items-center gap-1 text-sm text-slate-600 dark:text-slate-200">
                  Controls
                  {isPhoneControlsOpen ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </span>
              </button>
              {isPhoneControlsOpen ? (
                <div className="mt-3 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge className="rounded-full border border-slate-200/80 bg-white/80 px-3 py-1 text-sm text-slate-700 shadow-sm dark:border-slate-700/80 dark:bg-slate-900/70 dark:text-slate-100">
                      {selectedPaper?.label ?? selection.paperId}
                    </Badge>
                    <Badge className="rounded-full border border-slate-200/80 bg-slate-100/80 px-3 py-1 text-sm text-slate-700 dark:border-slate-700/80 dark:bg-slate-800/70 dark:text-slate-100">
                      {selectedLevel?.label ?? selection.levelId}
                    </Badge>
                    <Badge className="rounded-full border border-slate-200/80 bg-white/70 px-3 py-1 text-sm text-slate-600 dark:border-slate-700/80 dark:bg-slate-900/60 dark:text-slate-200">
                      {selectedMode?.label ?? selection.modeId}
                    </Badge>
                    {isQuestionLocked ? (
                      <Badge className="rounded-full border border-amber-200/90 bg-amber-100/90 px-3 py-1 text-sm text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/20 dark:text-amber-100">
                        Question lock
                      </Badge>
                    ) : null}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      variant="ghost"
                      className="h-10 rounded-full"
                      onClick={() => onNavigate('/')}
                    >
                      <ArrowLeft className="h-4 w-4" />
                      Home
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        void copyQuestionLink()
                      }}
                      disabled={!questionShareUrl}
                      className="h-10 rounded-full border-white/60 bg-white/75 dark:border-white/10 dark:bg-slate-900/75"
                    >
                      <Copy className="h-4 w-4" />
                      Copy link
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setQuestionQrOpen(true)}
                      disabled={!questionShareUrl}
                      className="h-10 rounded-full border-white/60 bg-white/75 dark:border-white/10 dark:bg-slate-900/75"
                    >
                      <QrCode className="h-4 w-4" />
                      QR
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setSettingsDrawerOpen((open) => !open)}
                      className="h-10 rounded-full border-white/60 bg-white/75 dark:border-white/10 dark:bg-slate-900/75"
                    >
                      <Settings2 className="h-5 w-5 stroke-[2.4]" />
                      Settings
                    </Button>
                  </div>
                </div>
              ) : null}
            </section>
          ) : null}
          <div
            ref={pdfScrollContainerRef}
            className={cn(
              'flex h-full w-full min-h-0 flex-col overflow-y-auto pr-1',
              isPhoneViewport && 'min-h-[140px] flex-1 pr-0'
            )}
          >
            <PdfPreviewPane
              paperJson={paperJson ?? { level: '', paper: '', questions: [] }}
              pdfUrl={pdfUrl}
              activeLeafId={activeQuestion.leafId}
              state={previewState}
              scrollContainerRef={pdfScrollContainerRef}
              shouldAutoScrollToBottom={autoScrollEnabled && currentIndex > 0}
            />
          </div>

          <div
            className={cn(
              'flex h-full min-h-0 flex-col rounded-[32px] border border-white/60 bg-white/80 p-6 shadow-lg backdrop-blur dark:border-white/10 dark:bg-slate-900/70',
              isPhoneViewport && 'h-auto shrink-0 rounded-[24px] p-4'
            )}
          >
            <QuestionPane
              question={activeQuestion}
              index={isQuestionLocked ? 0 : currentIndex}
              total={scopedLeafQuestions.length}
              isPhoneLayout={isPhoneViewport}
              answer={answers[activeQuestion.leafId] ?? ''}
              submission={submissionById[activeQuestion.leafId]}
              markSchemeUrl={markSchemeUrl}
              selection={selection}
              userId={userId}
              onAnswerChange={handleAnswerChange}
              onSubmit={() => setSubmitted((prev) => ({ ...prev, [activeQuestion.leafId]: true }))}
              onSubmissionStart={handleSubmissionStart}
              onSubmissionComplete={handleSubmissionComplete}
              onVerificationChange={handleVerificationChange}
              onPrev={() => {
                if (isQuestionLocked) return
                setCurrentIndex((prev) => Math.max(0, prev - 1))
              }}
              onNext={() => {
                if (isQuestionLocked) return
                setCurrentIndex((prev) => Math.min(leafQuestions.length - 1, prev + 1))
              }}
              onFinish={() => {
                setIsFinished(true)
                if (attemptId) {
                  void markSummaryFinished(attemptId).catch((error) => {
                    console.error('Failed to mark attempt finished.', error)
                  })
                }
              }}
              hasPrev={!isQuestionLocked && currentIndex > 0}
              hasNext={!isQuestionLocked && currentIndex < leafQuestions.length - 1}
              canFinishPaper={canFinishPaper}
              unansweredCount={unansweredCount}
              inferenceStatus={isDesktopApp ? openAISettings.status : null}
              lockAnswerAfterSubmit={lockAnswerAfterSubmit}
            />
          </div>
        </div>
      </main>
      {isPortraitMobileLayout && !isPhoneViewport && isPdfFullscreenOpen ? (
        <div className="fixed inset-0 z-[60] bg-slate-950/70 backdrop-blur-sm">
          <div className="flex h-full flex-col p-3 sm:p-4">
            <div className="mb-2 flex justify-end">
              <Button
                type="button"
                size="icon"
                variant="outline"
                onClick={() => setIsPdfFullscreenOpen(false)}
                className="h-10 w-10 rounded-full border-white/30 bg-slate-900/80 text-white hover:bg-slate-900 dark:border-slate-600/70 dark:bg-slate-950"
              >
                <X className="h-4 w-4" />
                <span className="sr-only">Close full-screen PDF</span>
              </Button>
            </div>
            <div
              ref={pdfFullscreenScrollContainerRef}
              className="min-h-0 flex-1 overflow-y-auto rounded-[24px] border border-white/60 bg-white/95 p-2 shadow-2xl dark:border-white/10 dark:bg-slate-950/95"
            >
              <PdfPreviewPane
                paperJson={paperJson ?? { level: '', paper: '', questions: [] }}
                pdfUrl={pdfUrl}
                activeLeafId={activeQuestion.leafId}
                state={previewState}
                scrollContainerRef={pdfFullscreenScrollContainerRef}
                shouldAutoScrollToBottom={autoScrollEnabled && currentIndex > 0}
              />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
