export type State = {
  scale: number
  useSubNav?: boolean
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

export const percentToPixel = (percent: number, pageHeightPx: number) => {
  const bounded = clamp(percent, 0, 100)
  return Math.round((bounded / 100) * pageHeightPx)
}

export const percentToCssY = (percent: number, pageHeightPx: number) => {
  return `${percentToPixel(percent, pageHeightPx)}px`
}
