import { useEffect, useMemo, useRef, useState } from 'react'
import { Document, Page, pdfjs } from 'react-pdf'

import type { Slice } from '@/pdf/buildSlices'
import { useScrollToSlice } from '@/pdf/useScrollToSlice'
import { useStableWidth } from '@/pdf/useStableWidth'
import { cn } from '@/lib/utils'

const workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString()
pdfjs.GlobalWorkerOptions.workerSrc = `${workerSrc}?v=${pdfjs.version}`

/*
Manual QA checklist:
1) Switching subquestion does NOT change window.scrollY (body is locked).
2) PDF scroller smoothly scrolls to the new anchor slice after the anchor page is painted.
3) No forced jump to top unless anchor is at top.
4) No clipped pages: slice wrapper shows correct region, across first/middle/last pages.
5) Rapidly clicking Next does not create rendering corruption; only latest selection scrolls.
*/

type PdfSlicesViewerProps = {
  file: File | undefined
  slices: Slice[]
  activeSliceId: string
  className?: string
}

const DEFAULT_PAGE_RATIO = 1.414

export function PdfSlicesViewer({ file, slices, activeSliceId, className }: PdfSlicesViewerProps) {
  const scrollerRef = useRef<HTMLDivElement | null>(null)
  const widthPx = useStableWidth(scrollerRef)

  const [pageRatios, setPageRatios] = useState<Record<number, number>>({})
  const [paintedPages, setPaintedPages] = useState<Set<number>>(() => new Set())
  const [docError, setDocError] = useState<string | null>(null)

  type PageLike = {
    pageNumber: number
    getViewport: (options: { scale: number }) => { height: number; width: number }
  }

  const isPageLike = (value: unknown): value is PageLike => {
    if (typeof value !== 'object' || value === null) return false
    const record = value as Record<string, unknown>
    return typeof record.pageNumber === 'number' && typeof record.getViewport === 'function'
  }

  const { resetPendingScroll } = useScrollToSlice({
    scrollerRef,
    slices,
    activeSliceId,
    paintedPages,
    setPaintedPages,
  })

  useEffect(() => {
    queueMicrotask(() => {
      setPaintedPages(new Set())
      setPageRatios({})
      setDocError(null)
      resetPendingScroll()
    })
  }, [file, resetPendingScroll])

  const handlePageLoad = (page: unknown) => {
    if (!isPageLike(page)) return
    const viewport = page.getViewport({ scale: 1 })
    const ratio = viewport.height / viewport.width
    setPageRatios((prev) => {
      if (prev[page.pageNumber] === ratio) return prev
      return { ...prev, [page.pageNumber]: ratio }
    })
  }

  const handlePageRender = (page: unknown) => {
    if (!isPageLike(page)) return
    setPaintedPages((prev) => {
      if (prev.has(page.pageNumber)) return prev
      const next = new Set(prev)
      next.add(page.pageNumber)
      return next
    })
  }

  const sliceLayouts = useMemo(() => {
    if (widthPx <= 0) return []
    return slices.map((slice) => {
      const ratio = pageRatios[slice.pageNumber] ?? DEFAULT_PAGE_RATIO
      const fullHeightPx = widthPx * ratio
      const visibleHeightPx = Math.max(0, fullHeightPx * ((slice.bottomPct - slice.topPct) / 100))
      const translateYPx = -fullHeightPx * (slice.topPct / 100)
      return {
        slice,
        fullHeightPx,
        visibleHeightPx,
        translateYPx,
      }
    })
  }, [pageRatios, slices, widthPx])

  if (!file) {
    return (
      <div className="pdfShell">
        <div className="flex flex-1 items-center justify-center text-sm text-slate-500 dark:text-slate-300">
          No PDF file available.
        </div>
      </div>
    )
  }

  if (slices.length === 0) {
    return (
      <div className="pdfShell">
        <div className="flex flex-1 items-center justify-center text-sm text-slate-500 dark:text-slate-300">
          No preview regions are available for this subquestion.
        </div>
      </div>
    )
  }

  return (
    <div className={cn('pdfShell', className)}>
      <div ref={scrollerRef} className="pdfScroller">
        <Document
          file={file}
          onLoadError={(error: unknown) => {
            setDocError(error instanceof Error ? error.message : 'Failed to load PDF.')
          }}
          loading={
            <div className="flex h-full items-center justify-center text-sm text-slate-500 dark:text-slate-300">
              Loading PDF…
            </div>
          }
          error={
            <div className="flex h-full items-center justify-center text-sm text-rose-600 dark:text-rose-300">
              {docError ?? 'Unable to load the PDF.'}
            </div>
          }
          noData={
            <div className="flex h-full items-center justify-center text-sm text-slate-500 dark:text-slate-300">
              No PDF data available.
            </div>
          }
        >
          {widthPx <= 0 ? (
            <div className="flex h-full items-center justify-center text-sm text-slate-500 dark:text-slate-300">
              Measuring preview width…
            </div>
          ) : null}

          {sliceLayouts.map(({ slice, visibleHeightPx, translateYPx }) => (
            <div
              key={slice.id}
              className="pdfSlice rounded-[24px] bg-white/70 shadow-sm"
              data-slice-id={slice.id}
              style={{ height: visibleHeightPx }}
            >
              <div className="pdfSliceInner" style={{ transform: `translateY(${translateYPx}px)` }}>
                <Page
                  pageNumber={slice.pageNumber}
                  width={widthPx}
                  onLoadSuccess={handlePageLoad}
                  onRenderSuccess={handlePageRender}
                  onRenderError={(error: unknown) => {
                    setDocError(error instanceof Error ? error.message : 'Failed to render PDF.')
                  }}
                  renderTextLayer={false}
                  renderAnnotationLayer={false}
                />
              </div>
            </div>
          ))}
        </Document>
      </div>
    </div>
  )
}
