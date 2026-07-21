import {
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Flag,
  Loader2,
  Maximize2,
  Minus,
  Plus,
  RotateCcw,
  ThumbsUp,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'

import { ImageAnswerDialog } from '@/components/question-pane/ImageAnswerDialog'
import { DictationButton } from '@/components/question-pane/DictationButton'
import { MarkdownBlock } from '@/components/question-pane/MarkdownBlock'
import { QuestionInfoDialog } from '@/components/question-pane/QuestionInfoDialog'
import { QuestionNavigation } from '@/components/question-pane/QuestionNavigation'
import {
  buildAutoMarkFailureMessage,
  isAutoMarkFailureMessage,
  SAFETY_BLOCKED_MESSAGE,
} from '@/components/question-pane/helpers'
import type { QuestionPaneProps } from '@/components/question-pane/types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { MarkingInstructionsPane } from '@/components/MarkingInstructionsPane'
import { Textarea } from '@/components/ui/textarea'
import { TextType } from '@/components/ui/text-type'
import { SmartPlaceholderInput } from '@/components/SmartPlaceholderInput'
import { cn } from '@/lib/utils'
import { markAnswer } from '@/lib/markingApi'
import { processImageForSavedAnswer, processImageForUpload } from '@/lib/imageProcessing'
import type { MarkRequest } from '@/shared/marking'

export function QuestionPane({
  question,
  index,
  total,
  isPhoneLayout = false,
  answer,
  selection,
  userId,
  onAnswerChange,
  onSubmit,
  onSubmissionStart,
  onSubmissionComplete,
  onVerificationChange,
  onPrev,
  onNext,
  onFinish,
  hasPrev,
  hasNext,
  canFinishPaper = true,
  unansweredCount = 0,
  inferenceStatus = null,
  lockAnswerAfterSubmit = true,
  submission,
  markSchemeUrl = null,
}: QuestionPaneProps) {
  const promptText = question.questionText ?? question.description
  const hasTemplate = Boolean(question.answerTemplateMd)
  const hasUmlTemplate = question.answerTemplateMd?.includes('@startuml') ?? false
  const showTemplateButton = !isPhoneLayout && hasTemplate && !hasUmlTemplate
  const [showFeedback, setShowFeedback] = useState(false)
  const [shouldAnimate, setShouldAnimate] = useState(false)
  const [reportDialogOpen, setReportDialogOpen] = useState(false)
  const [reportText, setReportText] = useState('')
  const [verifiedMarkInput, setVerifiedMarkInput] = useState('')
  const [isReporting, setIsReporting] = useState(false)
  const [cameraDialogOpen, setCameraDialogOpen] = useState(false)
  const [imageError, setImageError] = useState<string | null>(null)
  const [answerImageSrc, setAnswerImageSrc] = useState<string | null>(null)
  const [answerImageWebpDataUrl, setAnswerImageWebpDataUrl] = useState<string | null>(null)
  const [answerImageName, setAnswerImageName] = useState<string | null>(null)
  const [lastSafetyBlockedInputFingerprint, setLastSafetyBlockedInputFingerprint] = useState<
    string | null
  >(null)
  const uploadInputRef = useRef<HTMLInputElement | null>(null)
  const cameraInputRef = useRef<HTMLInputElement | null>(null)
  const answerInputRef = useRef<HTMLTextAreaElement | null>(null)
  const feedbackTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const maxMark = Math.max(question.maxMark ?? 0, 0)
  const submissionState = submission?.status ?? 'idle'
  const estimatedMark = submission?.estimatedMark ?? null
  const feedback = submission?.feedback ?? ''
  const verifiedMark = submission?.verifiedMark ?? null
  const verificationJustification = submission?.verificationJustification?.trim() ?? ''
  const humanVerificationSource = submission?.humanVerificationSource ?? null
  const hasHumanVerifiedMark = verifiedMark !== null
  const hasManualVerifiedMark = hasHumanVerifiedMark && humanVerificationSource === 'manual'
  const isFeedbackHelpful = hasHumanVerifiedMark && humanVerificationSource === 'thumbs_up'
  const hasReportedFeedback = hasManualVerifiedMark
  const isReading = submissionState !== 'idle'
  const persistedAnswerImageSrc = submission?.answerImageWebpDataUrl ?? null
  const displayAnswerImageSrc = answerImageSrc ?? persistedAnswerImageSrc
  const hasAnswer = answer.trim().length > 0 || answerImageSrc !== null
  const canSubmitCurrentAnswer = hasAnswer
  const parsedVerifiedMark = Number(verifiedMarkInput)
  const isVerifiedMarkValid =
    Number.isInteger(parsedVerifiedMark) &&
    verifiedMarkInput.trim().length > 0 &&
    parsedVerifiedMark >= 0 &&
    parsedVerifiedMark <= maxMark
  const canSaveVerification = isVerifiedMarkValid && !isReporting
  const isAutoMarkFailure = submissionState === 'done' && isAutoMarkFailureMessage(feedback)
  const isSafetyBlocked = submissionState === 'done' && submission?.safetyPassed === false
  const showCurrentInference =
    Boolean(inferenceStatus) && !(submissionState === 'done' && feedback.trim().length > 0)
  const isAnswerInputLocked = lockAnswerAfterSubmit && submissionState !== 'idle'
  const currentInputFingerprint = answerImageSrc
    ? `image:${answerImageSrc}`
    : `text:${answer.trim()}`
  const canRetryAfterSafetyBlock =
    isSafetyBlocked &&
    Boolean(lastSafetyBlockedInputFingerprint) &&
    currentInputFingerprint !== lastSafetyBlockedInputFingerprint

  const clearTimers = useCallback(() => {
    if (feedbackTimeoutRef.current) {
      clearTimeout(feedbackTimeoutRef.current)
      feedbackTimeoutRef.current = null
    }
  }, [])

  useEffect(() => {
    return () => {
      clearTimers()
    }
  }, [clearTimers])

  useEffect(() => {
    clearTimers()
    queueMicrotask(() => {
      setShowFeedback(false)
      setShouldAnimate(false)
      setReportDialogOpen(false)
      setReportText('')
      setVerifiedMarkInput('0')
      setCameraDialogOpen(false)
      setIsReporting(false)
      setImageError(null)
      setAnswerImageSrc(null)
      setAnswerImageWebpDataUrl(null)
      setAnswerImageName(null)
      setLastSafetyBlockedInputFingerprint(null)
    })
  }, [clearTimers, question.leafId])

  useEffect(() => {
    if (!isSafetyBlocked) return
    if (lastSafetyBlockedInputFingerprint) return
    queueMicrotask(() => setLastSafetyBlockedInputFingerprint(currentInputFingerprint))
  }, [currentInputFingerprint, isSafetyBlocked, lastSafetyBlockedInputFingerprint])

  const clearSelectedImage = useCallback(() => {
    setAnswerImageSrc(null)
    setAnswerImageWebpDataUrl(null)
    setAnswerImageName(null)
    setImageError(null)
  }, [])

  const handleImageSelection = useCallback(
    (files: FileList | null) => {
      const selectedFile = files?.item(0)

      if (!selectedFile || !selectedFile.type.startsWith('image/')) {
        setImageError('Choose a PNG, JPEG, WEBP, or GIF image.')
        return
      }

      void (async () => {
        try {
          setImageError(null)
          const [modelDataUrl, savedWebpDataUrl] = await Promise.all([
            processImageForUpload(selectedFile, { maxDimension: 2048, quality: 0.9 }),
            processImageForSavedAnswer(selectedFile),
          ])
          setAnswerImageSrc(modelDataUrl)
          setAnswerImageWebpDataUrl(savedWebpDataUrl)
          setAnswerImageName(selectedFile.name || 'Attached image')
          onAnswerChange('')
          setCameraDialogOpen(false)
        } catch (error) {
          console.error('Unable to process selected image.', error)
          setImageError(
            error instanceof Error ? error.message : 'Unable to prepare this image for marking.'
          )
        }
      })()
    },
    [onAnswerChange]
  )

  const handleReportSubmit = () => {
    if (!canSaveVerification) {
      return
    }

    setIsReporting(true)
    onVerificationChange({
      leafId: question.leafId,
      verifiedMark: parsedVerifiedMark,
      verificationJustification: reportText.trim() || null,
      humanVerifiedAt: Date.now(),
      humanVerificationSource: 'manual',
    })
    setReportDialogOpen(false)
    setIsReporting(false)
  }

  const handleRemoveManualVerification = () => {
    onVerificationChange({
      leafId: question.leafId,
      verifiedMark: null,
      verificationJustification: null,
      humanVerifiedAt: null,
      humanVerificationSource: null,
    })
    setReportDialogOpen(false)
  }

  const handleThumbsUpToggle = () => {
    if (hasManualVerifiedMark) {
      return
    }

    if (isFeedbackHelpful) {
      onVerificationChange({
        leafId: question.leafId,
        verifiedMark: null,
        verificationJustification: null,
        humanVerifiedAt: null,
        humanVerificationSource: null,
      })
      return
    }

    const nextMark = estimatedMark ?? 0
    onVerificationChange({
      leafId: question.leafId,
      verifiedMark: Math.min(maxMark, Math.max(0, nextMark)),
      verificationJustification: null,
      humanVerifiedAt: Date.now(),
      humanVerificationSource: 'thumbs_up',
    })
  }

  useEffect(() => {
    if (feedbackTimeoutRef.current) {
      clearTimeout(feedbackTimeoutRef.current)
      feedbackTimeoutRef.current = null
    }

    if (submissionState !== 'done') {
      queueMicrotask(() => setShowFeedback(false))
      return
    }

    if (!shouldAnimate) {
      queueMicrotask(() => setShowFeedback(true))
      return
    }

    feedbackTimeoutRef.current = setTimeout(() => {
      setShowFeedback(true)
    }, 350)

    return () => {
      if (feedbackTimeoutRef.current) {
        clearTimeout(feedbackTimeoutRef.current)
        feedbackTimeoutRef.current = null
      }
    }
  }, [question.leafId, shouldAnimate, submissionState])

  const runAutoMark = useCallback(() => {
    if (submissionState === 'loading' || !canSubmitCurrentAnswer) {
      return
    }

    const remainingMinimumWaitMs = (startedAt: number) => Math.max(0, startedAt + 2000 - Date.now())

    void (async () => {
      if (!userId) {
        const startedAt = Date.now()
        onSubmit()
        onSubmissionStart({ leafId: question.leafId, startedAt })
        onSubmissionComplete({
          leafId: question.leafId,
          startedAt,
          estimatedMark: 0,
          feedback: 'Unable to auto-mark: user id is not available yet. Reload and try again.',
        })
        return
      }

      const startedAt = Date.now()

      onSubmit()
      setShowFeedback(false)
      setShouldAnimate(true)
      setLastSafetyBlockedInputFingerprint(null)

      onSubmissionStart({
        leafId: question.leafId,
        startedAt,
        answerKind: answerImageSrc ? 'image' : 'text',
        answerImageWebpDataUrl: answerImageSrc ? answerImageWebpDataUrl : null,
      })

      try {
        const questionPayload = {
          questionId: question.leafId,
          levelId: question.levelId,
          maxMark,
          questionContext: question.questionContext ?? null,
          description: question.description ?? null,
          courseSubsection: question.courseSubsection ?? null,
          expectedResponse: question.expectedResponse ?? null,
          additionalGuidance: question.additionalGuidance ?? null,
          context: question.context ?? null,
          extraContext: question.extraContext ?? null,
          questionText: question.questionText ?? null,
          answerTemplateMd: question.answerTemplateMd ?? null,
          atomicMarkingItems: question.atomicMarkingItems ?? null,
          explicitNonAccepts: question.explicitNonAccepts ?? null,
          authoritativeNotes: question.authoritativeNotes ?? null,
          dependencyNotes: null,
        }

        const request: MarkRequest = answerImageSrc
          ? {
              userId,
              selection,
              question: questionPayload,
              answer: { type: 'image', dataUrl: answerImageSrc, filename: answerImageName },
            }
          : {
              userId,
              selection,
              question: questionPayload,
              answer: { type: 'text', text: answer.trim() },
            }

        const result = await markAnswer(request)

        const waitMs = remainingMinimumWaitMs(startedAt)
        setTimeout(() => {
          if (result.safetyPassed === false) {
            setLastSafetyBlockedInputFingerprint(currentInputFingerprint)
          } else {
            setLastSafetyBlockedInputFingerprint(null)
          }

          onSubmissionComplete({
            leafId: question.leafId,
            startedAt,
            estimatedMark: result.mark,
            feedback: result.feedback,
            markingId: result.markingId,
            safetyPassed: result.safetyPassed,
            answerKind: result.answerKind,
            storedAnswerText: result.storedAnswerText,
            answerImageWebpDataUrl: result.answerKind === 'image' ? answerImageWebpDataUrl : null,
          })
        }, waitMs)
      } catch (error) {
        const waitMs = remainingMinimumWaitMs(startedAt)
        const message = buildAutoMarkFailureMessage(error)
        setTimeout(() => {
          onSubmissionComplete({
            leafId: question.leafId,
            startedAt,
            estimatedMark: 0,
            feedback: message,
            answerKind: answerImageSrc ? 'image' : 'text',
            answerImageWebpDataUrl: answerImageSrc ? answerImageWebpDataUrl : null,
          })
        }, waitMs)
      }
    })()
  }, [
    answer,
    answerImageName,
    answerImageSrc,
    answerImageWebpDataUrl,
    canSubmitCurrentAnswer,
    maxMark,
    onSubmissionComplete,
    onSubmissionStart,
    onSubmit,
    question.additionalGuidance,
    question.answerTemplateMd,
    question.atomicMarkingItems,
    question.authoritativeNotes,
    question.context,
    question.courseSubsection,
    question.description,
    question.expectedResponse,
    question.extraContext,
    question.explicitNonAccepts,
    question.leafId,
    question.levelId,
    question.questionContext,
    question.questionText,
    currentInputFingerprint,
    selection,
    submissionState,
    userId,
  ])

  const handleSubmit = () => {
    if (submissionState !== 'idle' || !canSubmitCurrentAnswer) {
      return
    }
    runAutoMark()
  }

  const handleRetryAutoMark = () => {
    if (isSafetyBlocked) {
      if (!canRetryAfterSafetyBlock) {
        return
      }
      runAutoMark()
      return
    }

    if (!isAutoMarkFailure) {
      return
    }
    runAutoMark()
  }

  return (
    <div
      className={cn(
        'relative flex flex-col gap-4 overflow-visible',
        isPhoneLayout ? 'h-auto' : 'h-full'
      )}
    >
      <QuestionInfoDialog lockAnswerAfterSubmit={lockAnswerAfterSubmit} />
      <div
        data-question-scroll-root="true"
        className={cn(
          isPhoneLayout
            ? 'flex flex-col gap-3 pr-1 overflow-visible'
            : 'flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-1'
        )}
      >
        <div className="flex flex-wrap items-start gap-4">
          <div className="grid min-w-0 flex-1 grid-cols-[auto,1fr] gap-x-5 gap-y-2">
            <p className="col-span-2 text-xs font-semibold uppercase tracking-[0.32em] text-slate-500 dark:text-slate-400">
              Question
            </p>
            <h2 className="font-display text-3xl text-slate-900 dark:text-slate-100">
              Q {question.leafId}
            </h2>
            {isPhoneLayout ? (
              question.maxMark ? (
                <div className="flex items-center justify-end">
                  <Badge className="bg-emerald-500/90 text-white">
                    Max {question.maxMark} marks
                  </Badge>
                </div>
              ) : (
                <span />
              )
            ) : (
              <p className="clamp-2 min-w-0 self-center text-sm text-slate-500 dark:text-slate-300">
                {promptText ?? 'No prompt text is available for this subquestion.'}
              </p>
            )}
          </div>
        </div>

        {!isPhoneLayout ? (
          <div className="flex items-start gap-3 pt-1">
            <div className="relative h-20 w-auto shrink-0 overflow-hidden sm:h-24">
              <img
                src="/avatar/cow.webp"
                alt="Cow avatar"
                className={cn(
                  'h-full w-auto self-start object-contain',
                  shouldAnimate ? 'transition-all duration-500 ease-out' : 'transition-none',
                  isReading ? 'scale-90 opacity-0' : 'scale-100 opacity-100'
                )}
              />
              <img
                src="/avatar/reading.webp"
                alt="Cow reading"
                aria-hidden={!isReading}
                className={cn(
                  'absolute inset-0 h-full w-auto self-start object-contain',
                  shouldAnimate ? 'transition-all duration-500 ease-out' : 'transition-none',
                  isReading
                    ? shouldAnimate
                      ? 'delay-500 scale-100 opacity-100'
                      : 'scale-100 opacity-100'
                    : shouldAnimate
                      ? 'delay-0 scale-110 opacity-0'
                      : 'scale-110 opacity-0'
                )}
              />
            </div>
            <div className="ml-auto flex min-w-0 flex-1 flex-wrap content-start justify-start gap-2 sm:justify-end">
              {question.courseSection ? (
                <Badge
                  variant="secondary"
                  className="bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  {question.courseSection}
                </Badge>
              ) : null}
              {question.courseSubsection ? (
                <Badge
                  variant="outline"
                  className="border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-200"
                >
                  {question.courseSubsection}
                </Badge>
              ) : null}
              {question.maxMark ? (
                <Badge className="bg-emerald-500/90 text-white">Max {question.maxMark} marks</Badge>
              ) : null}
            </div>
          </div>
        ) : null}
        <div className="flex flex-col gap-1">
          {displayAnswerImageSrc ? (
            <div className="relative overflow-hidden rounded-lg border border-slate-200/80 bg-white/70 shadow-sm dark:border-slate-800/70 dark:bg-slate-950/40">
              <Dialog>
                <DialogTrigger asChild>
                  <button
                    type="button"
                    className="group relative block h-[140px] w-full cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 dark:focus-visible:ring-slate-100"
                    aria-label="Open attached answer image"
                  >
                    <img
                      src={displayAnswerImageSrc}
                      alt={answerImageName ?? 'Attached answer image'}
                      className="h-full w-full object-contain"
                    />
                    <span className="absolute bottom-2 right-2 inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200/80 bg-white/90 text-slate-600 opacity-0 shadow-sm transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 dark:border-slate-700 dark:bg-slate-900/90 dark:text-slate-200">
                      <Maximize2 className="h-4 w-4" />
                    </span>
                  </button>
                </DialogTrigger>
                <DialogContent className="max-h-[90vh] max-w-5xl overflow-hidden rounded-2xl border border-slate-200/80 bg-white/95 p-0 shadow-xl backdrop-blur dark:border-slate-800/80 dark:bg-slate-950/95">
                  <DialogHeader className="border-b border-slate-200/80 px-5 py-4 dark:border-slate-800/80">
                    <DialogTitle className="truncate text-base font-semibold text-slate-900 dark:text-slate-100">
                      {answerImageName ?? 'Attached answer image'}
                    </DialogTitle>
                  </DialogHeader>
                  <div className="flex max-h-[calc(90vh-4.5rem)] items-center justify-center bg-slate-50 p-3 dark:bg-slate-950">
                    <img
                      src={displayAnswerImageSrc}
                      alt={answerImageName ?? 'Attached answer image'}
                      className="max-h-[calc(90vh-6rem)] w-full object-contain"
                    />
                  </div>
                </DialogContent>
              </Dialog>
              {submissionState === 'idle' && answerImageSrc ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={clearSelectedImage}
                  className="absolute right-2 top-2 h-8 w-8 rounded-full border border-slate-200/80 bg-white/90 text-slate-600 shadow-sm hover:bg-white hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900/90 dark:text-slate-200 dark:hover:bg-slate-900"
                >
                  <X className="h-4 w-4" />
                  <span className="sr-only">Remove selected image</span>
                </Button>
              ) : null}
            </div>
          ) : (
            <SmartPlaceholderInput
              inputRef={answerInputRef}
              value={answer}
              onChange={onAnswerChange}
              readOnly={isAnswerInputLocked}
            />
          )}
          {imageError ? (
            <p
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/30 dark:text-rose-300"
            >
              {imageError}
            </p>
          ) : null}
          <div className={cn('flex flex-col', submissionState === 'idle' ? 'gap-2' : 'gap-1')}>
            <div
              className={cn(
                'flex flex-wrap gap-2 overflow-hidden',
                shouldAnimate ? 'transition-all duration-200' : 'transition-none',
                submissionState === 'idle'
                  ? 'max-h-[220px] opacity-100'
                  : 'max-h-0 opacity-0 pointer-events-none'
              )}
            >
              <Button
                onClick={handleSubmit}
                disabled={!hasAnswer || submissionState !== 'idle'}
                className={cn(
                  'h-11 gap-2 rounded-lg bg-emerald-500 text-white hover:bg-emerald-600',
                  isPhoneLayout ? 'w-full' : 'min-w-0 flex-1 basis-[11rem]'
                )}
              >
                <CheckCircle2 className="h-4 w-4" />
                Submit answer
              </Button>
              <ImageAnswerDialog
                open={cameraDialogOpen}
                onOpenChange={setCameraDialogOpen}
                hasImage={displayAnswerImageSrc !== null}
                onUploadClick={() => uploadInputRef.current?.click()}
                onCameraClick={() => cameraInputRef.current?.click()}
                onRemoveImage={() => {
                  clearSelectedImage()
                  setCameraDialogOpen(false)
                }}
                triggerClassName={isPhoneLayout ? 'w-full' : 'min-w-0 flex-1 basis-[11rem]'}
              />
              <DictationButton
                key={question.leafId}
                inputRef={answerInputRef}
                disabled={answerImageSrc !== null || isAnswerInputLocked}
                className={isPhoneLayout ? 'w-full basis-full' : undefined}
              />
              {showTemplateButton ? (
                <Dialog>
                  <DialogTrigger asChild>
                    <Button
                      variant="secondary"
                      className="h-11 min-w-0 flex-1 basis-[11rem] gap-2 rounded-lg border border-slate-200 bg-white text-slate-900 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      <FileText className="h-4 w-4" />
                      Answer template
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="max-h-[70vh] max-w-2xl overflow-y-auto">
                    <DialogHeader>
                      <DialogTitle>Answer template</DialogTitle>
                    </DialogHeader>
                    {question.answerTemplateMd ? (
                      <MarkdownBlock content={question.answerTemplateMd} className="mt-3" />
                    ) : null}
                  </DialogContent>
                </Dialog>
              ) : null}
            </div>
            <input
              ref={uploadInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              onChange={(event) => {
                handleImageSelection(event.target.files)
                event.target.value = ''
              }}
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              capture="environment"
              className="hidden"
              onChange={(event) => {
                handleImageSelection(event.target.files)
                event.target.value = ''
              }}
            />

            {showCurrentInference && inferenceStatus ? (
              <div className="rounded-2xl border border-slate-200/80 bg-slate-50/80 px-3 py-3 text-sm shadow-sm dark:border-slate-800/70 dark:bg-slate-950/40">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
                    Current inference
                  </span>
                  <Badge
                    variant="outline"
                    className="border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200"
                  >
                    {inferenceStatus.label}
                  </Badge>
                </div>
                <p className="mt-2 font-medium text-slate-900 dark:text-slate-100">
                  {inferenceStatus.detail}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {inferenceStatus.warning}
                </p>
              </div>
            ) : null}

            <div
              className={cn(
                'flex items-center justify-center gap-2 text-sm text-slate-600 dark:text-slate-200',
                shouldAnimate ? 'transition-all duration-200' : 'transition-none',
                submissionState === 'loading'
                  ? 'max-h-10 opacity-100 delay-150'
                  : 'max-h-0 opacity-0 pointer-events-none'
              )}
            >
              <Loader2 className="h-4 w-4 animate-spin text-emerald-500" />
              Grading your answer...
            </div>

            <div
              className={cn(
                'overflow-x-hidden rounded-2xl border border-slate-200/80 bg-white/80 px-3 py-2 shadow-sm dark:border-slate-800/70 dark:bg-slate-950/40',
                shouldAnimate ? 'transition-all duration-300' : 'transition-none',
                submissionState === 'done'
                  ? 'max-h-[520px] overflow-y-auto opacity-100'
                  : 'max-h-0 overflow-hidden opacity-0 pointer-events-none'
              )}
            >
              {isSafetyBlocked ? (
                <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3 dark:border-rose-900/60 dark:bg-rose-950/20">
                  <p className="text-sm font-semibold text-rose-700 dark:text-rose-300">
                    {SAFETY_BLOCKED_MESSAGE}
                  </p>
                  <p className="mt-1 text-xs text-rose-600/90 dark:text-rose-300/90">
                    Retry is enabled after you change your text or image answer.
                  </p>
                  <div className="mt-3">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={handleRetryAutoMark}
                      disabled={!canRetryAfterSafetyBlock}
                      className="h-9 gap-2 border border-rose-200 bg-white text-rose-700 hover:bg-rose-50 disabled:text-rose-400 dark:border-rose-900/70 dark:bg-slate-900 dark:text-rose-300 dark:hover:bg-slate-800 dark:disabled:text-rose-500"
                    >
                      <RotateCcw className="h-4 w-4" />
                      Retry safety check
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="relative">
                    <div className="absolute -top-0.5 right-0 z-20 flex items-center gap-1">
                      <div className="group relative">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={
                            isFeedbackHelpful ? 'Remove human verification' : 'Verify LLM mark'
                          }
                          onClick={handleThumbsUpToggle}
                          disabled={hasManualVerifiedMark}
                          className={cn(
                            'h-8 w-8 rounded-full border border-transparent bg-transparent text-slate-400 shadow-none opacity-80 transition-all duration-200',
                            'transform-gpu hover:-translate-y-0.5 hover:scale-105 hover:border-slate-200 hover:bg-white hover:text-slate-700 hover:opacity-100 active:translate-y-0 active:scale-95',
                            'dark:hover:border-slate-700 dark:hover:bg-slate-900 dark:hover:text-slate-200',
                            isFeedbackHelpful &&
                              'text-emerald-500 opacity-100 hover:border-emerald-200 hover:bg-emerald-50 hover:text-emerald-600 dark:hover:border-emerald-900/70 dark:hover:bg-emerald-950/40',
                            hasManualVerifiedMark &&
                              'cursor-not-allowed opacity-40 hover:translate-y-0 hover:scale-100 hover:border-transparent hover:bg-transparent hover:text-slate-400 dark:hover:bg-transparent dark:hover:text-slate-400'
                          )}
                        >
                          <ThumbsUp className="h-4 w-4" />
                          <span className="sr-only">
                            {isFeedbackHelpful
                              ? 'Human verified mark selected'
                              : 'Mark LLM score as human verified'}
                          </span>
                        </Button>
                        <span className="pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 rounded-md border border-slate-200/80 bg-white/95 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-600 opacity-0 shadow-sm transition-all duration-200 group-hover:-translate-y-0.5 group-hover:opacity-100 group-focus-within:-translate-y-0.5 group-focus-within:opacity-100 dark:border-slate-700/80 dark:bg-slate-900/95 dark:text-slate-200">
                          Like
                        </span>
                      </div>
                      <div className="group relative">
                        <Dialog
                          open={reportDialogOpen}
                          onOpenChange={(open) => {
                            setReportDialogOpen(open)
                            if (open) {
                              setVerifiedMarkInput(String(verifiedMark ?? estimatedMark ?? 0))
                              setReportText(verificationJustification)
                            } else {
                              setReportText('')
                              setVerifiedMarkInput(String(verifiedMark ?? estimatedMark ?? 0))
                            }
                          }}
                        >
                          <DialogTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={
                                hasReportedFeedback ? 'Edit verified mark' : 'Set verified mark'
                              }
                              className={cn(
                                'h-8 w-8 rounded-full border border-transparent bg-transparent text-slate-400 shadow-none opacity-80 transition-all duration-200',
                                'transform-gpu hover:-translate-y-0.5 hover:scale-105 hover:border-slate-200 hover:bg-white hover:text-slate-700 hover:opacity-100 active:translate-y-0 active:scale-95',
                                'dark:hover:border-slate-700 dark:hover:bg-slate-900 dark:hover:text-slate-200',
                                hasReportedFeedback &&
                                  'text-rose-500 opacity-100 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 dark:hover:border-rose-900/70 dark:hover:bg-rose-950/40'
                              )}
                            >
                              <Flag className="h-4 w-4" />
                              <span className="sr-only">
                                {hasReportedFeedback
                                  ? 'Manual verified mark saved'
                                  : 'Open verified mark dialog'}
                              </span>
                            </Button>
                          </DialogTrigger>
                          <span className="pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 rounded-md border border-slate-200/80 bg-white/95 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-600 opacity-0 shadow-sm transition-all duration-200 group-hover:-translate-y-0.5 group-hover:opacity-100 group-focus-within:-translate-y-0.5 group-focus-within:opacity-100 dark:border-slate-700/80 dark:bg-slate-900/95 dark:text-slate-200">
                            Verify
                          </span>
                          <DialogContent className="max-w-xl rounded-[28px] border border-slate-200/90 bg-white/95 p-0 shadow-2xl shadow-slate-950/10 backdrop-blur dark:border-slate-800/80 dark:bg-slate-950/95 dark:shadow-black/40">
                            <DialogHeader className="border-b border-slate-100/90 px-7 pb-5 pt-7 dark:border-slate-800/80">
                              <div className="flex items-start justify-between gap-4 pr-8">
                                <div>
                                  <DialogTitle className="text-xl font-semibold tracking-normal text-slate-950 dark:text-slate-50">
                                    Verified mark
                                  </DialogTitle>
                                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                                    Save the human checked score for this answer.
                                  </p>
                                </div>
                                <div className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                                  Max {maxMark}
                                </div>
                              </div>
                              <DialogDescription className="sr-only">
                                Save a human checked mark for this answer.
                              </DialogDescription>
                            </DialogHeader>
                            <div className="px-7 pb-7 pt-6">
                              <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 shadow-inner shadow-white/70 dark:border-slate-800 dark:bg-slate-900/40 dark:shadow-none">
                                <div className="flex items-center justify-between gap-3">
                                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
                                    Mark
                                  </p>
                                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                    LLM gave {estimatedMark ?? 0} / {maxMark}
                                  </p>
                                </div>
                                <div className="mt-4 grid grid-cols-[48px_minmax(0,1fr)_48px] items-center gap-3">
                                  <Button
                                    type="button"
                                    variant="secondary"
                                    size="icon"
                                    aria-label="Decrease verified mark"
                                    onClick={() =>
                                      setVerifiedMarkInput((value) =>
                                        String(Math.max(0, (Number(value) || 0) - 1))
                                      )
                                    }
                                    disabled={(Number(verifiedMarkInput) || 0) <= 0}
                                    className="h-12 w-12 rounded-full border border-slate-200 bg-white text-slate-600 shadow-sm hover:bg-slate-50 disabled:border-transparent disabled:bg-slate-100 disabled:text-slate-300 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-900 dark:disabled:bg-slate-900 dark:disabled:text-slate-600"
                                  >
                                    <Minus className="h-4 w-4" />
                                  </Button>
                                  <div className="relative">
                                    <input
                                      type="number"
                                      min={0}
                                      max={maxMark}
                                      step={1}
                                      value={verifiedMarkInput}
                                      onChange={(event) => setVerifiedMarkInput(event.target.value)}
                                      placeholder={`0 to ${maxMark}`}
                                      className={cn(
                                        'h-12 w-full rounded-full border bg-white px-6 text-center text-lg font-semibold text-slate-800 shadow-sm transition-shadow placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700/15 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500',
                                        isVerifiedMarkValid || verifiedMarkInput.trim().length === 0
                                          ? 'border-slate-200 dark:border-slate-700'
                                          : 'border-rose-400 focus-visible:ring-rose-400/20 dark:border-rose-600 dark:focus-visible:ring-rose-500/20'
                                      )}
                                    />
                                    <span className="pointer-events-none absolute right-5 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-400 dark:text-slate-500">
                                      / {maxMark}
                                    </span>
                                  </div>
                                  <Button
                                    type="button"
                                    variant="secondary"
                                    size="icon"
                                    aria-label="Increase verified mark"
                                    onClick={() =>
                                      setVerifiedMarkInput((value) =>
                                        String(Math.min(maxMark, (Number(value) || 0) + 1))
                                      )
                                    }
                                    disabled={(Number(verifiedMarkInput) || 0) >= maxMark}
                                    className="h-12 w-12 rounded-full border border-slate-200 bg-white text-slate-600 shadow-sm hover:bg-slate-50 disabled:border-transparent disabled:bg-slate-100 disabled:text-slate-300 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-900 dark:disabled:bg-slate-900 dark:disabled:text-slate-600"
                                  >
                                    <Plus className="h-4 w-4" />
                                  </Button>
                                </div>
                                <p
                                  className={cn(
                                    'mt-3 text-sm',
                                    isVerifiedMarkValid || verifiedMarkInput.trim().length === 0
                                      ? 'text-slate-500 dark:text-slate-400'
                                      : 'text-rose-600 dark:text-rose-400'
                                  )}
                                >
                                  Enter a whole number from 0 to {maxMark}.
                                </p>
                              </div>
                              <div className="mt-6 flex items-end justify-between gap-3">
                                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
                                  Justification
                                </p>
                                <p className="text-xs text-slate-400 dark:text-slate-500">
                                  Optional
                                </p>
                              </div>
                              <Textarea
                                value={reportText}
                                onChange={(event) => setReportText(event.target.value)}
                                placeholder="Optional reason for the verified mark."
                                className="mt-3 min-h-[132px] resize-none rounded-2xl border-slate-200 bg-white px-4 py-4 text-base shadow-sm placeholder:text-slate-400 focus-visible:ring-2 focus-visible:ring-emerald-700/15 dark:border-slate-700 dark:bg-slate-950 dark:placeholder:text-slate-500"
                              />
                              <div className="mt-6 flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-5 dark:border-slate-800">
                                {hasManualVerifiedMark ? (
                                  <Button
                                    type="button"
                                    variant="secondary"
                                    onClick={handleRemoveManualVerification}
                                    className="mr-auto h-11 rounded-xl border border-rose-200 bg-white px-4 text-rose-700 hover:bg-rose-50 dark:border-rose-900/70 dark:bg-slate-900 dark:text-rose-300 dark:hover:bg-rose-950/30"
                                  >
                                    Remove verification
                                  </Button>
                                ) : null}
                                <Button
                                  type="button"
                                  variant="secondary"
                                  onClick={() => setReportDialogOpen(false)}
                                  className="h-11 rounded-xl bg-slate-100 px-5 text-slate-800 shadow-sm hover:bg-slate-200 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                                >
                                  Cancel
                                </Button>
                                <Button
                                  type="button"
                                  onClick={handleReportSubmit}
                                  disabled={!canSaveVerification}
                                  className="h-11 rounded-xl bg-emerald-700 px-6 text-white shadow-sm shadow-emerald-900/20 hover:bg-emerald-800 disabled:bg-emerald-300 disabled:shadow-none"
                                >
                                  Save
                                </Button>
                              </div>
                            </div>
                          </DialogContent>
                        </Dialog>
                      </div>
                    </div>
                    <div className="pointer-events-none relative min-h-[2.1rem] pr-16">
                      <p className="absolute left-0 top-1/2 -translate-y-1/2 text-left text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
                        Mark
                      </p>
                      <div
                        className={cn(
                          'absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-baseline gap-8 whitespace-nowrap text-2xl font-semibold',
                          hasManualVerifiedMark
                            ? 'text-red-800 dark:text-red-300'
                            : isFeedbackHelpful
                              ? 'text-emerald-800 dark:text-emerald-300'
                              : 'text-slate-900 dark:text-slate-100'
                        )}
                      >
                        <span>
                          {estimatedMark ?? 0} / {maxMark}
                        </span>
                        {hasManualVerifiedMark ? (
                          <span className="text-emerald-800 dark:text-emerald-300">
                            {verifiedMark} / {maxMark}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>
                  <div className="mt-0.5 text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Feedback
                  </div>
                  {verificationJustification.length > 0 ? (
                    <p className="mt-1 text-sm text-emerald-800 break-words dark:text-emerald-300">
                      <span className="font-semibold">Justification: </span>
                      {verificationJustification}
                    </p>
                  ) : null}
                  <div
                    className={cn(
                      'mt-1 text-sm break-words',
                      hasManualVerifiedMark
                        ? 'text-red-800 dark:text-red-300'
                        : 'text-slate-600 dark:text-slate-200'
                    )}
                  >
                    {showFeedback ? (
                      shouldAnimate ? (
                        <TextType
                          as="p"
                          text={hasManualVerifiedMark ? `LLM feedback: ${feedback}` : feedback}
                          typingSpeed={24}
                          deletingSpeed={24}
                          pauseDuration={1200}
                          loop={false}
                          showCursor={false}
                        />
                      ) : (
                        <p>
                          {hasManualVerifiedMark ? (
                            <span className="font-semibold">LLM feedback: </span>
                          ) : null}
                          {feedback}
                        </p>
                      )
                    ) : (
                      <span className="inline-block h-5" />
                    )}
                  </div>
                  <p className="mt-2 text-xs text-slate-400 dark:text-slate-500">
                    LLMs can make mistakes. Check the marking instructions yourself, and ask your
                    teacher if you are confused.
                  </p>
                  {isAutoMarkFailure ? (
                    <div className="mt-3">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={handleRetryAutoMark}
                        disabled={!hasAnswer}
                        className="h-9 gap-2 border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                      >
                        <RotateCcw className="h-4 w-4" />
                        Retry auto-mark
                      </Button>
                    </div>
                  ) : null}
                </>
              )}
            </div>
            <div
              className={cn(
                'flex justify-center pt-2',
                shouldAnimate ? 'transition-all duration-300' : 'transition-none',
                submissionState === 'done' && !isSafetyBlocked
                  ? 'max-h-12 opacity-100'
                  : 'max-h-0 opacity-0 pointer-events-none'
              )}
            >
              <Dialog>
                <DialogTrigger asChild>
                  <Button
                    size="sm"
                    className="h-10 gap-2 rounded-md bg-slate-900 px-5 text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100"
                  >
                    <ClipboardCheck className="h-4 w-4" />
                    Check marking instructions
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-h-[80vh] max-w-3xl overflow-y-auto">
                  <DialogHeader>
                    <DialogTitle>Marking instructions</DialogTitle>
                  </DialogHeader>
                  <MarkingInstructionsPane
                    pdfUrl={markSchemeUrl}
                    bounds={question.miBounds ?? []}
                  />
                </DialogContent>
              </Dialog>
            </div>
          </div>
        </div>
      </div>
      <QuestionNavigation
        hasPrev={hasPrev}
        onPrev={onPrev}
        index={index}
        total={total}
        hasNext={hasNext}
        onNext={onNext}
        onFinish={onFinish}
        canFinishPaper={canFinishPaper}
        unansweredCount={unansweredCount}
      />
    </div>
  )
}
