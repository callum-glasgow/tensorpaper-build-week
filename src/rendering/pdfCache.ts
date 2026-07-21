import type { PDFDocumentProxy } from 'pdfjs-dist'

type CacheState = {
  docId: string | null
  scale: number | null
}

const MAX_CACHE_SIZE = 12
const pageCanvasCache = new Map<string, HTMLCanvasElement>()
const cacheState: CacheState = { docId: null, scale: null }

const getCacheKey = (docId: string, pageNumber: number, scale: number) =>
  `${docId}-${pageNumber}-${scale}`

const touchCache = (key: string, value: HTMLCanvasElement) => {
  pageCanvasCache.delete(key)
  pageCanvasCache.set(key, value)
  if (pageCanvasCache.size > MAX_CACHE_SIZE) {
    const firstKey = pageCanvasCache.keys().next().value
    if (firstKey) {
      pageCanvasCache.delete(firstKey)
    }
  }
}

export const getPageCanvas = async ({
  pdfDoc,
  pageNumber,
  scale,
}: {
  pdfDoc: PDFDocumentProxy
  pageNumber: number
  scale: number
}) => {
  const docId = pdfDoc.fingerprints?.[0] ?? `doc-${pdfDoc.numPages}`
  if (cacheState.docId !== docId || cacheState.scale !== scale) {
    pageCanvasCache.clear()
    cacheState.docId = docId
    cacheState.scale = scale
  }

  const cacheKey = getCacheKey(docId, pageNumber, scale)
  const cached = pageCanvasCache.get(cacheKey)
  if (cached) {
    touchCache(cacheKey, cached)
    return cached
  }

  if (pageNumber < 1 || pageNumber > pdfDoc.numPages) {
    throw new Error(`Page ${pageNumber} is out of range.`)
  }

  const page = await pdfDoc.getPage(pageNumber)
  const viewport = page.getViewport({ scale })
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(viewport.width)
  canvas.height = Math.round(viewport.height)
  const context = canvas.getContext('2d')
  if (!context) {
    throw new Error('Unable to access canvas context.')
  }
  await page.render({ canvas, canvasContext: context, viewport }).promise
  touchCache(cacheKey, canvas)
  return canvas
}
