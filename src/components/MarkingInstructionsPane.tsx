import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, Loader2, ScanLine } from 'lucide-react'

import { Button } from '@/components/ui/button'
import type { PaperRegion } from '@/lib/types'
import { cn } from '@/lib/utils'
import { loadPdfDocument } from '@/rendering/pdfDocument'
import { buildPreviewSlices } from '@/rendering/previewSlices'
import { renderPreview, type RenderedPreviewSlice } from '@/rendering/renderPreview'

type LoadState = 'idle' | 'loading' | 'ready' | 'error'

type MarkingInstructionsPaneProps = {
  pdfUrl: string | null
  bounds: PaperRegion[]
  scale?: number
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

export function MarkingInstructionsPane({
  pdfUrl,
  bounds,
  scale = 1.1,
}: MarkingInstructionsPaneProps) {
  const [loadState, setLoadState] = useState<LoadState>('idle')
  const [error, setError] = useState<string | null>(null)
  const [renderedSlices, setRenderedSlices] = useState<RenderedPreviewSlice[]>([])
  const [emptyMessage, setEmptyMessage] = useState<string | null>(null)
  const [retryToken, setRetryToken] = useState(0)

  useEffect(() => {
    let cancelled = false

    const run = async () => {
      if (!pdfUrl) {
        setRenderedSlices([])
        setEmptyMessage('Marking instructions are not available for this paper.')
        setLoadState('ready')
        return
      }

      if (!bounds || bounds.length === 0) {
        setRenderedSlices([])
        setEmptyMessage('No marking instruction bounds are available for this question.')
        setLoadState('ready')
        return
      }

      setLoadState('loading')
      setError(null)
      setEmptyMessage(null)

      try {
        const pdfDoc = await loadPdfDocument(pdfUrl)
        const slices = buildPreviewSlices(bounds)
        if (slices.length === 0) {
          if (!cancelled) {
            setRenderedSlices([])
            setEmptyMessage('No marking instruction bounds are available for this question.')
            setLoadState('ready')
          }
          return
        }

        const rendered = await renderPreview({
          slices,
          pdfDoc,
          scale,
        })

        if (!cancelled) {
          setRenderedSlices(rendered)
          setLoadState('ready')
        }
      } catch (err) {
        if (cancelled) return
        setError(err instanceof Error ? err.message : 'Unable to render marking instructions.')
        setLoadState('error')
      }
    }

    run()

    return () => {
      cancelled = true
    }
  }, [bounds, pdfUrl, retryToken, scale])

  return (
    <div className="flex min-h-[200px] flex-col">
      <div className="flex min-h-0 flex-1 flex-col gap-4">
        {loadState === 'loading' ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-300">
            <Loader2 className="h-6 w-6 animate-spin" />
            <p className="text-sm font-medium">Loading marking instructions...</p>
          </div>
        ) : null}

        {loadState === 'error' ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-300">
            <AlertTriangle className="h-6 w-6" />
            <p className="text-sm font-medium">{error ?? 'Unable to load marking instructions.'}</p>
            <Button
              variant="outline"
              size="sm"
              type="button"
              onClick={() => setRetryToken((value) => value + 1)}
            >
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
          <div className="flex flex-col gap-4">
            {renderedSlices.map((slice, index) => (
              <div
                key={`${slice.page}-${index}`}
                className={cn(
                  'relative w-full overflow-hidden rounded-[22px]',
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
