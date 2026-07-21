import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'

type TransferWorkerRequest =
  | {
      id: number
      type: 'zip'
      json: string
    }
  | {
      id: number
      type: 'unzip'
      buffer: ArrayBuffer
    }

type TransferWorkerResponse =
  | {
      id: number
      ok: true
      type: 'zip'
      buffer: ArrayBuffer
    }
  | {
      id: number
      ok: true
      type: 'unzip'
      text: string
    }
  | {
      id: number
      ok: false
      error: string
    }

const zipJson = (json: string) => {
  const zipped = zipSync({
    'tensorpaper-attempts.json': strToU8(json),
  })
  return new Uint8Array(zipped).buffer
}

const unzipJson = (buffer: ArrayBuffer) => {
  const archive = unzipSync(new Uint8Array(buffer))
  const jsonEntry = Object.entries(archive).find(([name]) => name.toLowerCase().endsWith('.json'))
  if (!jsonEntry) {
    throw new Error('Zip file does not contain a JSON transfer file.')
  }
  return strFromU8(jsonEntry[1])
}

self.onmessage = (event: MessageEvent<TransferWorkerRequest>) => {
  const request = event.data
  try {
    if (request.type === 'zip') {
      const buffer = zipJson(request.json)
      const response: TransferWorkerResponse = {
        id: request.id,
        ok: true,
        type: 'zip',
        buffer,
      }
      ;(self.postMessage as (message: TransferWorkerResponse, transfer: Transferable[]) => void)(
        response,
        [buffer]
      )
      return
    }

    const text = unzipJson(request.buffer)
    const response: TransferWorkerResponse = {
      id: request.id,
      ok: true,
      type: 'unzip',
      text,
    }
    self.postMessage(response)
  } catch (error) {
    const response: TransferWorkerResponse = {
      id: request.id,
      ok: false,
      error: error instanceof Error ? error.message : 'Attempt transfer worker failed.',
    }
    self.postMessage(response)
  }
}

export {}
