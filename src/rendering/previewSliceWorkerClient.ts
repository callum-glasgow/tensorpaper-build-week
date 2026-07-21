type WorkerRequest = {
  id: number
  width: number
  sourceTop: number
  sourceHeight: number
  bitmap: ImageBitmap
}

type WorkerSuccess = {
  id: number
  ok: true
  bitmap: ImageBitmap
}

type WorkerFailure = {
  id: number
  ok: false
  error: string
}

type WorkerResponse = WorkerSuccess | WorkerFailure

type PendingRequest = {
  resolve: (value: ImageBitmap) => void
  reject: (error: Error) => void
}

let workerInstance: Worker | null = null
let requestCounter = 0
let queue: Promise<void> = Promise.resolve()
const pendingRequests = new Map<number, PendingRequest>()

const cropCanvasLocally = (input: {
  pageCanvas: HTMLCanvasElement
  width: number
  sourceTop: number
  sourceHeight: number
}) => {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(input.width))
  canvas.height = Math.max(1, Math.round(input.sourceHeight))
  const context = canvas.getContext('2d')
  if (context) {
    context.drawImage(
      input.pageCanvas,
      0,
      Math.max(0, Math.round(input.sourceTop)),
      canvas.width,
      canvas.height,
      0,
      0,
      canvas.width,
      canvas.height
    )
  }
  canvas.style.width = '100%'
  canvas.style.height = 'auto'
  canvas.style.display = 'block'
  return canvas
}

const getWorker = () => {
  if (typeof Worker === 'undefined' || typeof createImageBitmap !== 'function') {
    return null
  }

  if (workerInstance) {
    return workerInstance
  }

  workerInstance = new Worker(new URL('../workers/previewSlice.worker.ts', import.meta.url), {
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
      pending.resolve(response.bitmap)
      return
    }

    pending.reject(new Error(response.error))
  }

  workerInstance.onerror = () => {
    for (const [requestId, pending] of pendingRequests.entries()) {
      pendingRequests.delete(requestId)
      pending.reject(new Error('Preview worker crashed while cropping slice.'))
    }
  }

  return workerInstance
}

const requestWorkerCrop = async (input: {
  pageCanvas: HTMLCanvasElement
  width: number
  sourceTop: number
  sourceHeight: number
}) => {
  const worker = getWorker()
  if (!worker) {
    return cropCanvasLocally(input)
  }

  const sourceBitmap = await createImageBitmap(input.pageCanvas)
  const id = ++requestCounter
  const payload: WorkerRequest = {
    id,
    width: input.width,
    sourceTop: input.sourceTop,
    sourceHeight: input.sourceHeight,
    bitmap: sourceBitmap,
  }

  const croppedBitmap = await new Promise<ImageBitmap>((resolve, reject) => {
    pendingRequests.set(id, { resolve, reject })
    worker.postMessage(payload, [sourceBitmap])
  })

  const canvas = document.createElement('canvas')
  canvas.width = croppedBitmap.width
  canvas.height = croppedBitmap.height
  const context = canvas.getContext('2d')
  if (!context) {
    croppedBitmap.close()
    throw new Error('Unable to create preview slice canvas context.')
  }
  context.drawImage(croppedBitmap, 0, 0)
  croppedBitmap.close()
  canvas.style.width = '100%'
  canvas.style.height = 'auto'
  canvas.style.display = 'block'
  return canvas
}

export const cropPreviewSlice = async (input: {
  pageCanvas: HTMLCanvasElement
  width: number
  sourceTop: number
  sourceHeight: number
}) => {
  const task = queue.then(() => requestWorkerCrop(input))
  queue = task.then(
    () => undefined,
    () => undefined
  )
  return await task
}
