import {
  loadPaperJsonCached,
  resolveMarkSchemePdfPath,
  resolveQuestionPaperPdfPath,
  type PaperAssetSelection,
} from '@/lib/paper'

const binaryPrefetchCache = new Map<string, Promise<void>>()
type PrefetchOptions = { signal?: AbortSignal }

const createAbortError = () => new DOMException('The operation was aborted.', 'AbortError')

const assertNotAborted = (signal?: AbortSignal) => {
  if (signal?.aborted) {
    throw createAbortError()
  }
}

const drainResponseBody = async (response: Response, signal?: AbortSignal) => {
  const reader = response.body?.getReader()
  if (!reader) {
    assertNotAborted(signal)
    await response.arrayBuffer()
    return
  }

  while (true) {
    assertNotAborted(signal)
    const { done } = await reader.read()
    if (done) return
  }
}

const prefetchBinaryAsset = async (url: string, options?: PrefetchOptions) => {
  const cached = binaryPrefetchCache.get(url)
  if (cached) return cached

  const request = (async () => {
    assertNotAborted(options?.signal)
    const response = await fetch(url, { signal: options?.signal })
    if (!response.ok) {
      throw new Error(`Unable to prefetch asset: ${url}`)
    }
    await drainResponseBody(response, options?.signal)
  })()

  binaryPrefetchCache.set(url, request)
  try {
    await request
  } catch (error) {
    binaryPrefetchCache.delete(url)
    throw error
  }
}

const runWithConcurrency = async <T>(
  items: readonly T[],
  limit: number,
  worker: (item: T) => Promise<void>
) => {
  if (items.length === 0) return

  const boundedLimit = Math.max(1, Math.min(limit, items.length))
  let cursor = 0

  const runWorker = async () => {
    while (cursor < items.length) {
      const nextIndex = cursor
      cursor += 1
      await worker(items[nextIndex])
    }
  }

  await Promise.all(Array.from({ length: boundedLimit }, () => runWorker()))
}

export const prefetchPaperAssets = async (
  selection: PaperAssetSelection,
  options?: PrefetchOptions
) => {
  assertNotAborted(options?.signal)
  await loadPaperJsonCached(selection)

  assertNotAborted(options?.signal)
  const questionPaperUrl = resolveQuestionPaperPdfPath(selection)
  await prefetchBinaryAsset(questionPaperUrl, options)

  assertNotAborted(options?.signal)
  const markSchemeUrl = resolveMarkSchemePdfPath(questionPaperUrl)
  if (markSchemeUrl) {
    await prefetchBinaryAsset(markSchemeUrl, options)
  }
}

export const prefetchLevelAssets = async (
  input: {
    subjectId: string
    levelId: string
    paperIds: string[]
  },
  options?: PrefetchOptions & { includeBinaryAssets?: boolean }
) => {
  const uniquePaperIds = Array.from(
    new Set(input.paperIds.map((paperId) => paperId.trim()))
  ).filter(Boolean)
  if (uniquePaperIds.length === 0) return

  const selections = uniquePaperIds.map<PaperAssetSelection>((paperId) => ({
    subjectId: input.subjectId,
    levelId: input.levelId,
    paperId,
  }))

  await runWithConcurrency(selections, 6, async (selection) => {
    assertNotAborted(options?.signal)
    await loadPaperJsonCached(selection)
  })

  const includeBinaryAssets = options?.includeBinaryAssets ?? true
  if (!includeBinaryAssets) {
    return
  }

  const questionPaperUrls = Array.from(new Set(selections.map(resolveQuestionPaperPdfPath)))
  await runWithConcurrency(questionPaperUrls, 2, async (questionPaperUrl) => {
    assertNotAborted(options?.signal)
    await prefetchBinaryAsset(questionPaperUrl, options)
  })

  const markSchemeUrls = Array.from(
    new Set(
      questionPaperUrls
        .map((questionPaperUrl) => resolveMarkSchemePdfPath(questionPaperUrl))
        .filter((url): url is string => Boolean(url))
    )
  )
  await runWithConcurrency(markSchemeUrls, 1, async (markSchemeUrl) => {
    assertNotAborted(options?.signal)
    await prefetchBinaryAsset(markSchemeUrl, options)
  })
}

export const isAbortError = (error: unknown) => {
  return error instanceof DOMException && error.name === 'AbortError'
}
