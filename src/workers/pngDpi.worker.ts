type ApplyPngDpiRequest = {
  id: number
  buffer: ArrayBuffer
  pixelsPerMeter: number
}

type ApplyPngDpiSuccess = {
  id: number
  ok: true
  buffer: ArrayBuffer
}

type ApplyPngDpiFailure = {
  id: number
  ok: false
  error: string
}

const PNG_SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])
const IHDR_CHUNK_TYPE = 'IHDR'
const PHYS_CHUNK_TYPE = 'pHYs'
const CRC32_POLYNOMIAL = 0xedb88320

const readUInt32BE = (bytes: Uint8Array, offset: number) =>
  (bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3]

const writeUInt32BE = (bytes: Uint8Array, offset: number, value: number) => {
  bytes[offset] = (value >>> 24) & 0xff
  bytes[offset + 1] = (value >>> 16) & 0xff
  bytes[offset + 2] = (value >>> 8) & 0xff
  bytes[offset + 3] = value & 0xff
}

const chunkTypeAt = (bytes: Uint8Array, offset: number) =>
  String.fromCharCode(bytes[offset + 4], bytes[offset + 5], bytes[offset + 6], bytes[offset + 7])

const crc32 = (bytes: Uint8Array) => {
  let crc = 0xffffffff
  for (const byte of bytes) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit += 1) {
      const shouldApplyPolynomial = crc & 1
      crc >>>= 1
      if (shouldApplyPolynomial) {
        crc ^= CRC32_POLYNOMIAL
      }
    }
  }
  return (crc ^ 0xffffffff) >>> 0
}

const createPhysChunk = (pixelsPerMeter: number) => {
  const chunkData = new Uint8Array(9)
  writeUInt32BE(chunkData, 0, pixelsPerMeter)
  writeUInt32BE(chunkData, 4, pixelsPerMeter)
  chunkData[8] = 1

  const chunkTypeBytes = new TextEncoder().encode(PHYS_CHUNK_TYPE)
  const crcInput = new Uint8Array(chunkTypeBytes.length + chunkData.length)
  crcInput.set(chunkTypeBytes, 0)
  crcInput.set(chunkData, chunkTypeBytes.length)

  const chunk = new Uint8Array(4 + chunkTypeBytes.length + chunkData.length + 4)
  writeUInt32BE(chunk, 0, chunkData.length)
  chunk.set(chunkTypeBytes, 4)
  chunk.set(chunkData, 8)
  writeUInt32BE(chunk, 8 + chunkData.length, crc32(crcInput))
  return chunk
}

const applyPngDpi = (buffer: ArrayBuffer, pixelsPerMeter: number) => {
  const input = new Uint8Array(buffer)
  if (input.length < PNG_SIGNATURE.length) {
    return buffer
  }

  for (let index = 0; index < PNG_SIGNATURE.length; index += 1) {
    if (input[index] !== PNG_SIGNATURE[index]) {
      return buffer
    }
  }

  const outputChunks: Uint8Array[] = [input.slice(0, PNG_SIGNATURE.length)]
  const dpiChunk = createPhysChunk(pixelsPerMeter)
  let offset = PNG_SIGNATURE.length
  let insertedDpiChunk = false

  while (offset + 8 <= input.length) {
    const dataLength = readUInt32BE(input, offset) >>> 0
    const chunkLength = dataLength + 12
    if (offset + chunkLength > input.length) {
      return buffer
    }

    const chunkType = chunkTypeAt(input, offset)
    const chunk = input.slice(offset, offset + chunkLength)

    if (chunkType === PHYS_CHUNK_TYPE) {
      offset += chunkLength
      continue
    }

    outputChunks.push(chunk)
    if (chunkType === IHDR_CHUNK_TYPE && !insertedDpiChunk) {
      outputChunks.push(dpiChunk)
      insertedDpiChunk = true
    }

    offset += chunkLength
  }

  if (!insertedDpiChunk) {
    return buffer
  }

  const totalLength = outputChunks.reduce((sum, chunk) => sum + chunk.length, 0)
  const mergedChunks = new Uint8Array(totalLength)
  let writeOffset = 0
  for (const chunk of outputChunks) {
    mergedChunks.set(chunk, writeOffset)
    writeOffset += chunk.length
  }

  return mergedChunks.buffer
}

type WorkerScope = {
  onmessage: ((event: MessageEvent<ApplyPngDpiRequest>) => void) | null
  postMessage: (message: unknown, transfer?: Transferable[]) => void
}

const workerScope = self as unknown as WorkerScope

workerScope.onmessage = (event: MessageEvent<ApplyPngDpiRequest>) => {
  const request = event.data

  try {
    const updatedBuffer = applyPngDpi(request.buffer, request.pixelsPerMeter)
    const success: ApplyPngDpiSuccess = {
      id: request.id,
      ok: true,
      buffer: updatedBuffer,
    }
    workerScope.postMessage(success, [updatedBuffer])
  } catch (error) {
    const failure: ApplyPngDpiFailure = {
      id: request.id,
      ok: false,
      error: error instanceof Error ? error.message : 'Failed to apply PNG DPI metadata in worker.',
    }
    workerScope.postMessage(failure)
  }
}

export {}
