import type { PDFDocumentProxy } from 'pdfjs-dist'

import { percentToPixel } from '@/rendering/core'
import { getPageCanvas } from '@/rendering/pdfCache'
import { cropPreviewSlice } from '@/rendering/previewSliceWorkerClient'
import type { PreviewSlice } from '@/rendering/previewSlices'

export type RenderedPreviewSlice = PreviewSlice & {
  canvas: HTMLCanvasElement
  width: number
  height: number
  pageHeight: number
}

export const renderPreview = async ({
  slices,
  pdfDoc,
  scale,
}: {
  slices: PreviewSlice[]
  pdfDoc: PDFDocumentProxy
  scale: number
}) => {
  const rendered: RenderedPreviewSlice[] = []
  const deviceScale = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1
  const renderScale = scale * deviceScale
  let lastError: Error | null = null
  const pageCount = Number.isFinite(pdfDoc.numPages) ? Math.trunc(pdfDoc.numPages) : 0
  if (pageCount < 1) {
    return rendered
  }

  for (const slice of slices) {
    if (!Number.isFinite(slice.page)) {
      continue
    }

    const roundedPage = Math.trunc(slice.page)
    const pageNumber = Math.max(1, Math.min(pageCount, roundedPage))
    const pageAdjusted = pageNumber !== slice.page

    try {
      const pageCanvas = await getPageCanvas({
        pdfDoc,
        pageNumber,
        scale: renderScale,
      })
      const pageWidth = pageCanvas.width
      const pageHeight = pageCanvas.height

      const topPx = percentToPixel(slice.top, pageHeight)
      const bottomPx = percentToPixel(slice.bottom, pageHeight)
      const rawHeight = bottomPx - topPx
      const sliceHeight = rawHeight > 0 ? rawHeight : 1
      const sourceTop = Math.max(0, Math.min(topPx, pageHeight - 1))
      const sourceHeight = Math.min(sliceHeight, pageHeight - sourceTop)

      const canvas = await cropPreviewSlice({
        pageCanvas,
        width: pageWidth,
        sourceTop,
        sourceHeight,
      })

      rendered.push({
        ...slice,
        page: pageNumber,
        isInvalid: slice.isInvalid || pageAdjusted,
        canvas,
        width: pageWidth,
        height: sourceHeight,
        pageHeight,
      })
    } catch (error) {
      lastError = error instanceof Error ? error : new Error('Failed to render preview slice.')
    }
  }

  if (rendered.length === 0 && lastError) {
    throw lastError
  }

  return rendered
}
