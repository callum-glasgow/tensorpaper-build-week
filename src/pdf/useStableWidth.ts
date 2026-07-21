import { useEffect, useRef, useState } from 'react'

const DEFAULT_MIN_WIDTH = 320
const DEFAULT_MAX_WIDTH = 1400
const DEFAULT_DEBOUNCE_MS = 100

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

export const useStableWidth = (
  targetRef: React.RefObject<HTMLElement | null>,
  {
    min = DEFAULT_MIN_WIDTH,
    max = DEFAULT_MAX_WIDTH,
    debounceMs = DEFAULT_DEBOUNCE_MS,
  }: {
    min?: number
    max?: number
    debounceMs?: number
  } = {}
) => {
  const [width, setWidth] = useState(0)
  const latestWidth = useRef(0)
  const timeoutRef = useRef<number | null>(null)

  useEffect(() => {
    const element = targetRef.current
    if (!element) return

    const updateWidth = (value: number) => {
      const next = clamp(Math.round(value), min, max)
      if (next !== latestWidth.current) {
        latestWidth.current = next
        setWidth(next)
      }
    }

    updateWidth(element.clientWidth)

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (!entry) return
      const next = entry.contentRect.width
      if (timeoutRef.current) {
        window.clearTimeout(timeoutRef.current)
      }
      timeoutRef.current = window.setTimeout(() => {
        updateWidth(next)
      }, debounceMs)
    })

    observer.observe(element)

    return () => {
      observer.disconnect()
      if (timeoutRef.current) {
        window.clearTimeout(timeoutRef.current)
      }
    }
  }, [debounceMs, max, min, targetRef])

  return width
}
