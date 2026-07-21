type WorkerRequest = {
  id: number
  buffer: ArrayBuffer
  pixelsPerMeter: number
}

type WorkerResponse = {
  id: number
  ok: boolean
  buffer?: ArrayBuffer
  error?: string
}

type PendingRequest = {
  resolve: (value: ArrayBuffer) => void
  reject: (error: Error) => void
}

let workerInstance: Worker | null = null
let requestCounter = 0
const pendingRequests = new Map<number, PendingRequest>()

const getWorker = () => {
  if (typeof Worker === 'undefined') {
    throw new Error('Web workers are not available in this browser.')
  }

  if (workerInstance) {
    return workerInstance
  }

  workerInstance = new Worker(new URL('../workers/pngDpi.worker.ts', import.meta.url), {
    type: 'module',
  })

  workerInstance.onmessage = (event: MessageEvent<WorkerResponse>) => {
    const response = event.data
    const pending = pendingRequests.get(response.id)
    if (!pending) {
      return
    }

    pendingRequests.delete(response.id)
    if (response.ok && response.buffer) {
      pending.resolve(response.buffer)
      return
    }

    pending.reject(new Error(response.error ?? 'PNG DPI worker request failed.'))
  }

  workerInstance.onerror = () => {
    for (const [requestId, pending] of pendingRequests.entries()) {
      pendingRequests.delete(requestId)
      pending.reject(new Error('PNG DPI worker crashed while processing request.'))
    }
  }

  return workerInstance
}

export const applyPngDpiBufferInWorker = async (buffer: ArrayBuffer, pixelsPerMeter: number) => {
  const worker = getWorker()
  const id = ++requestCounter
  const payload: WorkerRequest = {
    id,
    buffer,
    pixelsPerMeter,
  }

  return await new Promise<ArrayBuffer>((resolve, reject) => {
    pendingRequests.set(id, { resolve, reject })
    worker.postMessage(payload, [buffer])
  })
}
