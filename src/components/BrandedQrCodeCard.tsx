import { useCallback, useRef, useState } from 'react'
import { Copy, Download } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'

import { Button } from '@/components/ui/button'
import { applyPngDpiBufferInWorker } from '@/lib/pngDpiWorkerClient'
import { cn } from '@/lib/utils'

type BrandedQrCodeCardProps = {
  value: string
  className?: string
  fileStem?: string
}

const QR_SIZE = 216
const PNG_SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])
const IHDR_CHUNK_TYPE = 'IHDR'
const PHYS_CHUNK_TYPE = 'pHYs'
const CRC32_POLYNOMIAL = 0xedb88320
const PNG_DPI = 300
const PNG_PIXELS_PER_METER = Math.round(PNG_DPI / 0.0254)

const loadImage = (source: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Unable to load QR image.'))
    image.src = source
  })

const sanitizeFileStem = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')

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

const applyPngDpi = async (blob: Blob) => {
  const inputBuffer = await blob.arrayBuffer()
  try {
    const outputBuffer = await applyPngDpiBufferInWorker(inputBuffer, PNG_PIXELS_PER_METER)
    return new Blob([outputBuffer], { type: 'image/png' })
  } catch {
    // Fallback keeps behavior stable if worker APIs are unavailable.
  }

  const input = new Uint8Array(inputBuffer)
  if (input.length < PNG_SIGNATURE.length) {
    return blob
  }

  for (let index = 0; index < PNG_SIGNATURE.length; index += 1) {
    if (input[index] !== PNG_SIGNATURE[index]) {
      return blob
    }
  }

  const outputChunks: Uint8Array[] = [input.slice(0, PNG_SIGNATURE.length)]
  const dpiChunk = createPhysChunk(PNG_PIXELS_PER_METER)
  let offset = PNG_SIGNATURE.length
  let insertedDpiChunk = false

  while (offset + 8 <= input.length) {
    const dataLength = readUInt32BE(input, offset) >>> 0
    const chunkLength = dataLength + 12
    if (offset + chunkLength > input.length) {
      return blob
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
    return blob
  }

  const totalLength = outputChunks.reduce((sum, chunk) => sum + chunk.length, 0)
  const mergedChunks = new Uint8Array(totalLength)
  let writeOffset = 0
  for (const chunk of outputChunks) {
    mergedChunks.set(chunk, writeOffset)
    writeOffset += chunk.length
  }

  return new Blob([mergedChunks], { type: 'image/png' })
}

export function BrandedQrCodeCard({
  value,
  className,
  fileStem = 'tensorpaper-qr-code',
}: BrandedQrCodeCardProps) {
  const [message, setMessage] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const svgRef = useRef<SVGSVGElement | null>(null)

  const createQrPngBlob = useCallback(async () => {
    const svgNode = svgRef.current
    if (!svgNode) {
      throw new Error('QR code is not ready yet.')
    }

    const serialized = new XMLSerializer().serializeToString(svgNode)
    const svgBlob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' })
    const svgObjectUrl = URL.createObjectURL(svgBlob)

    try {
      const image = await loadImage(svgObjectUrl)
      const canvas = document.createElement('canvas')
      canvas.width = image.naturalWidth || QR_SIZE
      canvas.height = image.naturalHeight || QR_SIZE
      const context = canvas.getContext('2d')
      if (!context) {
        throw new Error('Unable to prepare QR export.')
      }

      context.fillStyle = '#ffffff'
      context.fillRect(0, 0, canvas.width, canvas.height)
      context.drawImage(image, 0, 0, canvas.width, canvas.height)

      const pngBlob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((result) => {
          if (result) {
            resolve(result)
            return
          }
          reject(new Error('Unable to export QR image.'))
        }, 'image/png')
      })

      return await applyPngDpi(pngBlob)
    } finally {
      URL.revokeObjectURL(svgObjectUrl)
    }
  }, [])

  const handleCopyImage = useCallback(async () => {
    setIsSaving(true)
    setMessage(null)
    try {
      const pngBlob = await createQrPngBlob()
      if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
        throw new Error('Image clipboard is not supported on this browser.')
      }
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })])
      setMessage('QR image copied to clipboard.')
    } catch (error) {
      if (error instanceof DOMException && error.name === 'NotAllowedError') {
        try {
          await navigator.clipboard.writeText(value)
          setMessage('Image clipboard is blocked. Copied the share link instead.')
        } catch {
          setMessage('Clipboard permission was blocked. Allow clipboard access or use Save PNG.')
        }
      } else {
        const fallback =
          error instanceof Error ? error.message : 'Unable to copy QR image to clipboard.'
        setMessage(fallback)
      }
    } finally {
      setIsSaving(false)
    }
  }, [createQrPngBlob, value])

  const handleSaveImage = useCallback(async () => {
    setIsSaving(true)
    setMessage(null)
    try {
      const pngBlob = await createQrPngBlob()
      const objectUrl = URL.createObjectURL(pngBlob)
      try {
        const link = document.createElement('a')
        link.href = objectUrl
        link.download = `${sanitizeFileStem(fileStem || 'tensorpaper-qr-code') || 'tensorpaper-qr-code'}.png`
        link.click()
      } finally {
        URL.revokeObjectURL(objectUrl)
      }
      setMessage('QR image saved as 300 DPI PNG.')
    } catch (error) {
      const fallback = error instanceof Error ? error.message : 'Unable to save QR image.'
      setMessage(fallback)
    } finally {
      setIsSaving(false)
    }
  }, [createQrPngBlob, fileStem])

  return (
    <div className={cn('flex flex-col items-center gap-3', className)}>
      <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-700 dark:bg-slate-900">
        <QRCodeSVG ref={svgRef} value={value} size={QR_SIZE} includeMargin level="H" />
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={isSaving}
          onClick={() => void handleCopyImage()}
        >
          <Copy className="h-4 w-4" />
          Copy image
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={isSaving}
          onClick={() => void handleSaveImage()}
        >
          <Download className="h-4 w-4" />
          Save PNG
        </Button>
      </div>
      <p className="line-clamp-3 max-w-[22rem] break-all text-center text-xs text-slate-500 dark:text-slate-400">
        {value}
      </p>
      <p className="text-center text-xs text-slate-500 dark:text-slate-400">
        {message ?? 'Right-click or long-press the QR to save as well.'}
      </p>
    </div>
  )
}
