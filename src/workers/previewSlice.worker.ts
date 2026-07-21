type CropSliceRequest = {
  id: number
  width: number
  sourceTop: number
  sourceHeight: number
  bitmap: ImageBitmap
}

type CropSliceSuccess = {
  id: number
  ok: true
  bitmap: ImageBitmap
}

type CropSliceFailure = {
  id: number
  ok: false
  error: string
}

type WorkerScope = {
  onmessage: ((event: MessageEvent<CropSliceRequest>) => void) | null
  postMessage: (message: unknown, transfer?: Transferable[]) => void
}

const workerScope = self as unknown as WorkerScope

workerScope.onmessage = (event: MessageEvent<CropSliceRequest>) => {
  const request = event.data

  void (async () => {
    try {
      if (typeof OffscreenCanvas === 'undefined') {
        throw new Error('OffscreenCanvas is not available in this browser.')
      }

      const targetHeight = Math.max(1, Math.round(request.sourceHeight))
      const targetWidth = Math.max(1, Math.round(request.width))
      const sourceTop = Math.max(0, Math.round(request.sourceTop))

      const canvas = new OffscreenCanvas(targetWidth, targetHeight)
      const context = canvas.getContext('2d')
      if (!context) {
        throw new Error('Unable to create preview worker drawing context.')
      }

      context.drawImage(
        request.bitmap,
        0,
        sourceTop,
        targetWidth,
        targetHeight,
        0,
        0,
        targetWidth,
        targetHeight
      )
      request.bitmap.close()
      const croppedBitmap = canvas.transferToImageBitmap()

      const success: CropSliceSuccess = {
        id: request.id,
        ok: true,
        bitmap: croppedBitmap,
      }
      workerScope.postMessage(success, [croppedBitmap])
    } catch (error) {
      try {
        request.bitmap.close()
      } catch {
        void 0
      }

      const failure: CropSliceFailure = {
        id: request.id,
        ok: false,
        error: error instanceof Error ? error.message : 'Preview slice worker failed.',
      }
      workerScope.postMessage(failure)
    }
  })()
}

export {}
