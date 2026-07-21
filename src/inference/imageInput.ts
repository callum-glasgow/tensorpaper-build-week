const MAX_IMAGE_DATA_URL_CHARS = 6_000_000

const IMAGE_DATA_URL_PATTERN = /^data:image\/(png|jpe?g|webp|gif);base64,([a-z0-9+/=\s]+)$/i

export type ParsedImageDataUrl = {
  dataUrl: string
  extension: 'png' | 'jpg' | 'webp' | 'gif'
  base64: string
}

export const parseSupportedImageDataUrl = (value: string): ParsedImageDataUrl | null => {
  const dataUrl = value.trim()
  if (!dataUrl || dataUrl.length > MAX_IMAGE_DATA_URL_CHARS) return null

  const match = IMAGE_DATA_URL_PATTERN.exec(dataUrl)
  if (!match) return null

  const base64 = match[2].replace(/\s+/g, '')
  if (!base64) return null

  const subtype = match[1].toLowerCase()
  const extension = subtype === 'jpeg' || subtype === 'jpg' ? 'jpg' : subtype
  return {
    dataUrl,
    extension: extension as ParsedImageDataUrl['extension'],
    base64,
  }
}

export const requireSupportedImageDataUrl = (value: string) => {
  const parsed = parseSupportedImageDataUrl(value)
  if (!parsed) {
    throw new Error('Use a PNG, JPEG, WEBP, or non-animated GIF image smaller than 6 MB.')
  }
  return parsed
}
