import type { LeafQuestion, ModeConfig, PaperJson } from '@/lib/types'

type ParsePaperJsonPayload = {
  kind: 'parsePaperJson'
  rawText: string
}

type BuildLeafQuestionsPayload = {
  kind: 'buildLeafQuestions'
  paperJson: PaperJson
  mode: ModeConfig | null
}

type ComputeModeAvailabilityPayload = {
  kind: 'computeModeAvailability'
  paperJson: PaperJson
  modes: ModeConfig[]
}

type WorkerPayload =
  | ParsePaperJsonPayload
  | BuildLeafQuestionsPayload
  | ComputeModeAvailabilityPayload

type WorkerRequest = WorkerPayload & { id: number }

type WorkerResponse = {
  id: number
  ok: boolean
  result?: unknown
  error?: string
}

type PendingRequest = {
  resolve: (value: unknown) => void
  reject: (error: Error) => void
}

let workerInstance: Worker | null = null
let requestCounter = 0
const pendingRequests = new Map<number, PendingRequest>()

const getWorker = () => {
  if (typeof Worker === 'undefined') {
    throw new Error('Web workers are not available in this environment.')
  }

  if (workerInstance) {
    return workerInstance
  }

  workerInstance = new Worker(new URL('../workers/paperData.worker.ts', import.meta.url), {
    type: 'module',
  })

  workerInstance.onmessage = (event: MessageEvent<WorkerResponse>) => {
    const response = event.data
    const pending = pendingRequests.get(response.id)
    if (!pending) {
      return
    }

    pendingRequests.delete(response.id)
    if (response.ok) {
      pending.resolve(response.result)
      return
    }

    pending.reject(new Error(response.error ?? 'Paper worker request failed.'))
  }

  workerInstance.onerror = () => {
    for (const [requestId, pending] of pendingRequests.entries()) {
      pendingRequests.delete(requestId)
      pending.reject(new Error('Paper worker crashed while processing request.'))
    }
  }

  return workerInstance
}

const requestWorker = async <T>(request: WorkerPayload) => {
  const worker = getWorker()
  const id = ++requestCounter
  const payload: WorkerRequest = { ...request, id }

  return await new Promise<T>((resolve, reject) => {
    pendingRequests.set(id, {
      resolve: (value) => resolve(value as T),
      reject,
    })
    worker.postMessage(payload)
  })
}

export const parsePaperJsonInWorker = async (rawText: string) => {
  return await requestWorker<PaperJson>({
    kind: 'parsePaperJson',
    rawText,
  })
}

export const buildLeafQuestionsInWorker = async (
  paperJson: PaperJson,
  mode?: ModeConfig | null
) => {
  return await requestWorker<LeafQuestion[]>({
    kind: 'buildLeafQuestions',
    paperJson,
    mode: mode ?? null,
  })
}

export const computeModeAvailabilityInWorker = async (
  paperJson: PaperJson,
  modes: ModeConfig[]
) => {
  return await requestWorker<Record<string, boolean>>({
    kind: 'computeModeAvailability',
    paperJson,
    modes,
  })
}
