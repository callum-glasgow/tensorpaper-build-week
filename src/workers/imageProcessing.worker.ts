type ImageProcessingRequest = {
  id: number
  fileBuffer: ArrayBuffer
  fileType: string
  maxDimension?: number
  maxWidth?: number
  maxHeight?: number
  quality: number
  outputType?: string
}

type ImageProcessingSuccess = {
  id: number
  ok: true
  dataUrl: string
}

type ImageProcessingFailure = {
  id: number
  ok: false
  error: string
}

const bufferToBase64 = (buffer: ArrayBuffer) => {
  const bytes = new Uint8Array(buffer)
  const chunkSize = 0x8000
  let binary = ''
  for (let index = 0; index < bytes.length; index += chunkSize) {
    const chunk = bytes.subarray(index, index + chunkSize)
    binary += String.fromCharCode(...chunk)
  }
  return btoa(binary)
}

const pickOutputType = (inputType: string, requestedType?: string) => {
  if (
    requestedType === 'image/webp' ||
    requestedType === 'image/jpeg' ||
    requestedType === 'image/png'
  ) {
    return requestedType
  }

  const normalized = inputType.trim().toLowerCase()
  if (normalized === 'image/png' || normalized === 'image/webp') {
    return normalized
  }
  return 'image/jpeg'
}

const clampQuality = (value: number) => {
  if (!Number.isFinite(value)) return 0.9
  return Math.max(0.2, Math.min(1, value))
}

const clampDimension = (value: number) => {
  if (!Number.isFinite(value)) return 2048
  return Math.max(320, Math.min(4096, Math.round(value)))
}

const resolveScale = (width: number, height: number, request: ImageProcessingRequest) => {
  if (request.maxWidth || request.maxHeight) {
    const maxWidth = clampDimension(request.maxWidth ?? width)
    const maxHeight = clampDimension(request.maxHeight ?? height)
    return Math.min(1, maxWidth / width, maxHeight / height)
  }

  const maxDimension = clampDimension(request.maxDimension ?? 2048)
  const maxSide = Math.max(width, height)
  return maxSide > maxDimension ? maxDimension / maxSide : 1
}

const processImageBuffer = async (request: ImageProcessingRequest) => {
  if (typeof createImageBitmap !== 'function' || typeof OffscreenCanvas === 'undefined') {
    throw new Error('Worker image processing is not supported in this browser.')
  }

  const inputBlob = new Blob([request.fileBuffer], { type: request.fileType || 'image/jpeg' })
  const bitmap = await createImageBitmap(inputBlob)
  try {
    const quality = clampQuality(request.quality)
    const scale = resolveScale(bitmap.width, bitmap.height, request)

    const targetWidth = Math.max(1, Math.round(bitmap.width * scale))
    const targetHeight = Math.max(1, Math.round(bitmap.height * scale))
    const canvas = new OffscreenCanvas(targetWidth, targetHeight)
    const context = canvas.getContext('2d')
    if (!context) {
      throw new Error('Unable to create worker image context.')
    }

    context.drawImage(bitmap, 0, 0, targetWidth, targetHeight)
    const outputType = pickOutputType(request.fileType, request.outputType)
    const outputBlob = await canvas.convertToBlob({
      type: outputType,
      quality,
    })
    const outputBuffer = await outputBlob.arrayBuffer()
    return `data:${outputBlob.type};base64,${bufferToBase64(outputBuffer)}`
  } finally {
    bitmap.close()
  }
}

self.onmessage = (event: MessageEvent<ImageProcessingRequest>) => {
  const request = event.data

  void (async () => {
    try {
      const dataUrl = await processImageBuffer(request)
      const message: ImageProcessingSuccess = {
        id: request.id,
        ok: true,
        dataUrl,
      }
      self.postMessage(message)
    } catch (error) {
      const message: ImageProcessingFailure = {
        id: request.id,
        ok: false,
        error: error instanceof Error ? error.message : 'Unable to process image in worker.',
      }
      self.postMessage(message)
    }
  })()
}

export {}
