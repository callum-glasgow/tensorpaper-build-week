type WorkerRequest = {
  id: number
  fileBuffer: ArrayBuffer
  fileType: string
  maxDimension?: number
  maxWidth?: number
  maxHeight?: number
  quality: number
  outputType?: string
}

type WorkerSuccess = {
  id: number
  ok: true
  dataUrl: string
}

type WorkerFailure = {
  id: number
  ok: false
  error: string
}

type WorkerResponse = WorkerSuccess | WorkerFailure

type PendingRequest = {
  resolve: (value: string) => void
  reject: (error: Error) => void
}

let imageWorker: Worker | null = null
let requestIdCounter = 0
const pendingRequests = new Map<number, PendingRequest>()

export const readImageFileAsDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result)
        return
      }
      reject(new Error('Image reader did not return a data URL.'))
    }
    reader.onerror = () => {
      reject(new Error('Unable to read image file.'))
    }
    reader.readAsDataURL(file)
  })

const getImageWorker = () => {
  if (typeof Worker === 'undefined') {
    return null
  }

  if (imageWorker) {
    return imageWorker
  }

  imageWorker = new Worker(new URL('../workers/imageProcessing.worker.ts', import.meta.url), {
    type: 'module',
  })

  imageWorker.onmessage = (event: MessageEvent<WorkerResponse>) => {
    const response = event.data
    const pending = pendingRequests.get(response.id)
    if (!pending) return

    pendingRequests.delete(response.id)
    if (response.ok) {
      pending.resolve(response.dataUrl)
      return
    }

    pending.reject(new Error(response.error))
  }

  imageWorker.onerror = () => {
    for (const [requestId, pending] of pendingRequests.entries()) {
      pendingRequests.delete(requestId)
      pending.reject(new Error('Image worker crashed while processing file.'))
    }
  }

  return imageWorker
}

const processImageInWorker = async (
  file: File,
  options?: {
    maxDimension?: number
    maxWidth?: number
    maxHeight?: number
    quality?: number
    outputType?: string
  }
) => {
  const worker = getImageWorker()
  if (!worker) {
    throw new Error('Web workers are not available.')
  }

  const requestId = ++requestIdCounter
  const fileBuffer = await file.arrayBuffer()
  const request: WorkerRequest = {
    id: requestId,
    fileBuffer,
    fileType: file.type,
    maxDimension: options?.maxDimension,
    maxWidth: options?.maxWidth,
    maxHeight: options?.maxHeight,
    quality: options?.quality ?? 0.9,
    outputType: options?.outputType,
  }

  return await new Promise<string>((resolve, reject) => {
    pendingRequests.set(requestId, { resolve, reject })
    worker.postMessage(request, [fileBuffer])
  })
}

export const processImageForUpload = async (
  file: File,
  options?: { maxDimension?: number; quality?: number }
) => {
  try {
    return await processImageInWorker(file, options)
  } catch {
    return await readImageFileAsDataUrl(file)
  }
}

export const processImageForSavedAnswer = async (file: File) => {
  try {
    return await processImageInWorker(file, {
      maxWidth: 1920,
      maxHeight: 1080,
      quality: 0.82,
      outputType: 'image/webp',
    })
  } catch {
    // Preserve the answer even if this browser cannot create the compressed local copy.
    return await readImageFileAsDataUrl(file)
  }
}
