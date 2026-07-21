import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { AlertTriangle, Loader2, ScanLine } from 'lucide-react'

import { Button } from '@/components/ui/button'
import type { PaperJson } from '@/lib/types'
import { cn } from '@/lib/utils'
import type { State } from '@/rendering/core'
import { clearPdfDocumentCache, loadPdfDocument } from '@/rendering/pdfDocument'
import { getPreviewSelection } from '@/rendering/previewSelection'
import { buildPreviewSlices } from '@/rendering/previewSlices'
import { renderPreview, type RenderedPreviewSlice } from '@/rendering/renderPreview'

type LoadState = 'idle' | 'loading' | 'ready' | 'error'
type PreviewTransitionPhase = 'idle' | 'fadingOut' | 'fadingIn'

const PREVIEW_FADE_OUT_MS = 200
const PREVIEW_FADE_IN_MS = 300

const isInvalidPageRequest = (error: unknown) =>
  error instanceof Error && /invalid page request|page .* out of range/i.test(error.message)

type PdfPreviewPaneProps = {
  paperJson: PaperJson
  pdfUrl: string
  activeLeafId: string | null
  state: State
  scrollContainerRef?: RefObject<HTMLDivElement | null>
  shouldAutoScrollToBottom?: boolean
}

const CanvasSlice = ({ canvas }: { canvas: HTMLCanvasElement }) => {
  const containerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!containerRef.current) return
    const node = containerRef.current
    while (node.firstChild) {
      node.removeChild(node.firstChild)
    }
    node.appendChild(canvas)
  }, [canvas])

  return <div ref={containerRef} className="w-full overflow-hidden rounded-2xl" />
}

export function PdfPreviewPane({
  paperJson,
  pdfUrl,
  activeLeafId,
  state,
  scrollContainerRef,
  shouldAutoScrollToBottom = true,
}: PdfPreviewPaneProps) {
  const [loadState, setLoadState] = useState<LoadState>('idle')
  const [error, setError] = useState<string | null>(null)
  const [renderedSlices, setRenderedSlices] = useState<RenderedPreviewSlice[]>([])
  const [emptyMessage, setEmptyMessage] = useState<string | null>(null)
  const [transitionPhase, setTransitionPhase] = useState<PreviewTransitionPhase>('idle')
  const [isTransitionSettled, setIsTransitionSettled] = useState(true)
  const [retryToken, setRetryToken] = useState(0)
  const [containerWidthPx, setContainerWidthPx] = useState(0)
  const pendingAutoScrollRef = useRef(false)
  const scrollAnimationFrameRef = useRef<number | null>(null)
  const autoScrollTokenRef = useRef(0)
  const autoScrollDurationRef = useRef(3000)
  const previousAnchorPageRef = useRef<number | null>(null)
  const previousScrollTopRef = useRef<number | null>(null)
  const previousLeafIdRef = useRef<string | null>(null)
  const isTransitionSettledRef = useRef(true)
  const transitionTimersRef = useRef<number[]>([])
  const renderRequestTokenRef = useRef(0)

  useEffect(() => {
    const container = scrollContainerRef?.current
    if (!container) {
      return
    }

    const updateWidth = () => {
      setContainerWidthPx(Math.max(0, Math.round(container.clientWidth)))
    }

    const frameId = window.requestAnimationFrame(updateWidth)

    const observer = new ResizeObserver(updateWidth)
    observer.observe(container)

    return () => {
      window.cancelAnimationFrame(frameId)
      observer.disconnect()
    }
  }, [scrollContainerRef])

  const stopScrollAnimation = useCallback(() => {
    if (scrollAnimationFrameRef.current !== null) {
      window.cancelAnimationFrame(scrollAnimationFrameRef.current)
      scrollAnimationFrameRef.current = null
    }
  }, [])

  const clearTransitionTimers = useCallback(() => {
    for (const timer of transitionTimersRef.current) {
      window.clearTimeout(timer)
    }
    transitionTimersRef.current = []
  }, [])

  const animateScrollToBottom = useCallback(
    (container: HTMLDivElement, durationMs = 3000) => {
      stopScrollAnimation()

      const startTop = container.scrollTop

      let startTime: number | null = null
      const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2)

      const step = (time: number) => {
        if (startTime === null) startTime = time
        const elapsed = time - startTime
        const progress = Math.min(1, elapsed / durationMs)
        const eased = easeInOut(progress)
        const liveTargetTop = Math.max(0, container.scrollHeight - container.clientHeight)
        container.scrollTop = startTop + (liveTargetTop - startTop) * eased

        if (progress < 1) {
          scrollAnimationFrameRef.current = window.requestAnimationFrame(step)
        } else {
          // Snap to absolute bottom in case the content height changed during render.
          container.scrollTop = Math.max(0, container.scrollHeight - container.clientHeight)
          scrollAnimationFrameRef.current = null
        }
      }

      scrollAnimationFrameRef.current = window.requestAnimationFrame(step)
    },
    [stopScrollAnimation]
  )

  useEffect(() => {
    let cancelled = false
    const renderToken = renderRequestTokenRef.current + 1
    renderRequestTokenRef.current = renderToken
    clearTransitionTimers()

    const previousLeafId = previousLeafIdRef.current
    const isSubQuestionChange =
      previousLeafId !== null && activeLeafId !== null && previousLeafId !== activeLeafId
    previousLeafIdRef.current = activeLeafId

    const run = async () => {
      const loadNextPreview = async (retryInvalidPageRequest = true) => {
        if (!activeLeafId) {
          return {
            loadState: 'ready' as const,
            slices: [] as RenderedPreviewSlice[],
            emptyMessage: 'Select a question to preview its PDF regions.',
            error: null as string | null,
          }
        }

        const pdfDoc = await loadPdfDocument(pdfUrl)
        const pageCount = Number.isFinite(pdfDoc.numPages) ? Math.trunc(pdfDoc.numPages) : 0
        if (pageCount < 1) {
          return {
            loadState: 'ready' as const,
            slices: [] as RenderedPreviewSlice[],
            emptyMessage: 'No preview pages are available for this paper.',
            error: null as string | null,
          }
        }
        const selection = getPreviewSelection({
          paperJson,
          state,
          activeLeafId,
        })
        if (selection.regions.length === 0) {
          return {
            loadState: 'ready' as const,
            slices: [] as RenderedPreviewSlice[],
            emptyMessage: 'No preview regions are available for this question.',
            error: null as string | null,
          }
        }

        const slices = buildPreviewSlices(selection.regions)
        if (slices.length === 0) {
          return {
            loadState: 'ready' as const,
            slices: [] as RenderedPreviewSlice[],
            emptyMessage: 'No preview regions are available for this question.',
            error: null as string | null,
          }
        }
        const firstPageNumber = Math.max(
          1,
          Math.min(pageCount, Math.trunc(Number.isFinite(slices[0]?.page) ? slices[0].page : 1))
        )
        try {
          const probePage = await pdfDoc.getPage(firstPageNumber)
          const probeWidth = probePage.getViewport({ scale: 1 }).width
          const targetWidth = containerWidthPx > 0 ? containerWidthPx : 0
          const adaptiveScale =
            targetWidth > 0 && probeWidth > 0
              ? Math.max(state.scale, targetWidth / probeWidth)
              : state.scale
          const roundedScale = Math.min(3, Math.max(0.8, Math.round(adaptiveScale * 100) / 100))

          const rendered = await renderPreview({
            slices,
            pdfDoc,
            scale: roundedScale,
          })

          return {
            loadState: 'ready' as const,
            slices: rendered,
            emptyMessage:
              rendered.length > 0 ? null : 'No preview regions are available for this question.',
            error: null as string | null,
          }
        } catch (error) {
          if (retryInvalidPageRequest && isInvalidPageRequest(error)) {
            clearPdfDocumentCache()
            return loadNextPreview(false)
          }

          throw error
        }
      }

      const shouldAnimate = isSubQuestionChange
      if (shouldAnimate) {
        isTransitionSettledRef.current = false
        setIsTransitionSettled(false)
        setTransitionPhase('fadingOut')
        await new Promise<void>((resolve) => {
          const fadeOutTimer = window.setTimeout(resolve, PREVIEW_FADE_OUT_MS)
          transitionTimersRef.current.push(fadeOutTimer)
        })
      } else {
        setTransitionPhase('idle')
      }

      if (cancelled || renderToken !== renderRequestTokenRef.current) {
        return
      }

      if (!shouldAnimate) {
        setLoadState('loading')
        setError(null)
        setEmptyMessage(null)
      }

      try {
        const result = await loadNextPreview()
        if (cancelled || renderToken !== renderRequestTokenRef.current) {
          return
        }

        setRenderedSlices(result.slices)
        setError(result.error)
        setEmptyMessage(result.emptyMessage)
        setLoadState(result.loadState)

        if (shouldAnimate) {
          setTransitionPhase('fadingIn')
          const fadeInTimer = window.setTimeout(() => {
            if (cancelled || renderToken !== renderRequestTokenRef.current) {
              return
            }
            setTransitionPhase('idle')
            isTransitionSettledRef.current = true
            setIsTransitionSettled(true)
          }, PREVIEW_FADE_IN_MS)
          transitionTimersRef.current.push(fadeInTimer)
        } else {
          isTransitionSettledRef.current = true
          setIsTransitionSettled(true)
        }
      } catch (err) {
        if (cancelled || renderToken !== renderRequestTokenRef.current) return
        setError(err instanceof Error ? err.message : 'Unable to render preview.')
        setLoadState('error')
        setTransitionPhase('idle')
        isTransitionSettledRef.current = true
        setIsTransitionSettled(true)
      }
    }

    void run()

    return () => {
      cancelled = true
    }
  }, [activeLeafId, clearTransitionTimers, containerWidthPx, paperJson, pdfUrl, retryToken, state])

  useEffect(() => {
    if (!activeLeafId) return

    const currentContainer = scrollContainerRef?.current
    previousScrollTopRef.current = currentContainer ? currentContainer.scrollTop : null

    const selection = getPreviewSelection({
      paperJson,
      state,
      activeLeafId,
    })
    const earliestRegionPage =
      selection.regions.length > 0
        ? selection.regions.reduce(
            (minPage, region) => Math.min(minPage, region.page),
            selection.regions[0].page
          )
        : null
    const anchorPage = selection.anchor?.page ?? earliestRegionPage

    const previousPage = previousAnchorPageRef.current
    const samePage = previousPage !== null && anchorPage !== null && previousPage === anchorPage
    autoScrollDurationRef.current = samePage ? 1000 : 3000
    previousAnchorPageRef.current = anchorPage

    autoScrollTokenRef.current += 1
    pendingAutoScrollRef.current = shouldAutoScrollToBottom
    stopScrollAnimation()
  }, [
    activeLeafId,
    paperJson,
    scrollContainerRef,
    shouldAutoScrollToBottom,
    state,
    stopScrollAnimation,
  ])

  useEffect(() => {
    if (loadState !== 'ready' || emptyMessage || renderedSlices.length === 0) return
    if (!isTransitionSettledRef.current) return
    if (!isTransitionSettled) return
    if (!pendingAutoScrollRef.current) return

    const token = autoScrollTokenRef.current
    let tries = 0
    const maxTries = 60
    let frame: number | null = null
    let previousHeight = -1
    let stableFrames = 0

    const tryStart = () => {
      if (token !== autoScrollTokenRef.current) return
      const liveContainer = scrollContainerRef?.current
      if (!liveContainer) return

      const currentHeight = liveContainer.scrollHeight
      if (currentHeight === previousHeight) {
        stableFrames += 1
      } else {
        stableFrames = 0
        previousHeight = currentHeight
      }

      // Wait until the preview height settles so we can consistently reach bottom.
      if (stableFrames < 2 && tries < maxTries) {
        tries += 1
        frame = window.requestAnimationFrame(tryStart)
        return
      }

      if (previousScrollTopRef.current !== null) {
        const maxTop = Math.max(0, liveContainer.scrollHeight - liveContainer.clientHeight)
        liveContainer.scrollTop = Math.min(previousScrollTopRef.current, maxTop)
      }

      pendingAutoScrollRef.current = false
      animateScrollToBottom(liveContainer, autoScrollDurationRef.current)
      previousScrollTopRef.current = null
    }

    frame = window.requestAnimationFrame(tryStart)

    return () => {
      if (frame !== null) window.cancelAnimationFrame(frame)
    }
  }, [
    activeLeafId,
    animateScrollToBottom,
    emptyMessage,
    isTransitionSettled,
    loadState,
    renderedSlices,
    scrollContainerRef,
  ])

  useEffect(() => {
    return () => {
      stopScrollAnimation()
      clearTransitionTimers()
    }
  }, [clearTransitionTimers, stopScrollAnimation])

  const showLoadingState =
    loadState === 'loading' && renderedSlices.length === 0 && !emptyMessage && !error

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex min-h-0 flex-1 flex-col gap-5">
        {showLoadingState ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-300">
            <Loader2 className="h-6 w-6 animate-spin" />
            <p className="text-sm font-medium">Rendering preview slices...</p>
          </div>
        ) : null}

        {loadState === 'error' ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-300">
            <AlertTriangle className="h-6 w-6" />
            <p className="text-sm font-medium">{error ?? 'Unable to load preview.'}</p>
            <Button variant="outline" size="sm" onClick={() => setRetryToken((value) => value + 1)}>
              Try again
            </Button>
          </div>
        ) : null}

        {loadState === 'ready' && emptyMessage ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-300">
            <ScanLine className="h-6 w-6" />
            <p className="text-sm font-medium">{emptyMessage}</p>
          </div>
        ) : null}

        {loadState === 'ready' && !emptyMessage ? (
          <div
            className={cn(
              'flex flex-col gap-6 transition-opacity ease-out',
              transitionPhase === 'fadingOut' && 'opacity-0 duration-200',
              transitionPhase === 'fadingIn' && 'opacity-100 duration-300',
              transitionPhase === 'idle' && 'opacity-100 duration-0'
            )}
          >
            {renderedSlices.map((slice, index) => (
              <div
                key={`${slice.page}-${index}`}
                className={cn(
                  'relative w-full overflow-hidden rounded-[24px]',
                  slice.isInvalid && 'ring-2 ring-amber-400/70 dark:ring-amber-300/60'
                )}
              >
                <CanvasSlice canvas={slice.canvas} />
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  )
}
