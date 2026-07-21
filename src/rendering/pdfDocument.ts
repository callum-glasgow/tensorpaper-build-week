import { GlobalWorkerOptions, getDocument, type PDFDocumentProxy } from 'pdfjs-dist'
import workerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

GlobalWorkerOptions.workerSrc = workerSrc

const docCache = new Map<string, Promise<PDFDocumentProxy>>()

export const loadPdfDocument = (url: string) => {
  const cached = docCache.get(url)
  if (cached) return cached

  // Disable range/stream loading so we always fetch the complete PDF file.
  // This avoids "Invalid page request" errors on later pages when partial
  // content responses are inconsistent across environments.
  const task = getDocument({
    url,
    disableRange: true,
    disableStream: true,
  })
  const promise = task.promise
  docCache.set(url, promise)
  return promise
}

export const clearPdfDocumentCache = () => {
  docCache.clear()
}
