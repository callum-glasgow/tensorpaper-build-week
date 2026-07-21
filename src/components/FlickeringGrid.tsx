'use client'

import type React from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { cn } from '@/lib/utils'

const TARGET_ANIMATION_FPS = 30
const TARGET_FRAME_MS = 1000 / TARGET_ANIMATION_FPS

export interface FlickeringGridProps {
  squareSize?: number
  gridGap?: number
  flickerChance?: number
  colors?: string[]
  width?: number
  height?: number
  className?: string
  maxOpacity?: number
}

export const FlickeringGrid: React.FC<FlickeringGridProps> = ({
  squareSize = 4,
  gridGap = 6,
  flickerChance = 0.3,
  colors = ['#7b9cff', '#c88bff', '#ff7f8a', '#ffb461'],
  width,
  height,
  className,
  maxOpacity = 0.35,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const [isInView, setIsInView] = useState(false)
  const [isDocumentVisible, setIsDocumentVisible] = useState(
    () => typeof document === 'undefined' || document.visibilityState === 'visible'
  )
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false)

  const colorPrefixes = useMemo(() => {
    const toRGBA = (inputColor: string) => {
      if (typeof window === 'undefined') {
        return 'rgba(0, 0, 0,'
      }
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 1
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        return 'rgba(0, 0, 0,'
      }
      ctx.clearRect(0, 0, 1, 1)
      ctx.fillStyle = inputColor
      ctx.fillRect(0, 0, 1, 1)
      const [r, g, b] = Array.from(ctx.getImageData(0, 0, 1, 1).data)
      return `rgba(${r}, ${g}, ${b},`
    }

    const safeColors = colors.length > 0 ? colors : ['#7b9cff', '#c88bff', '#ff7f8a', '#ffb461']
    return safeColors.map(toRGBA)
  }, [colors])

  const setupCanvas = useCallback(
    (canvas: HTMLCanvasElement, nextWidth: number, nextHeight: number) => {
      const dpr = window.devicePixelRatio || 1
      const cssWidth = Math.max(1, Math.floor(nextWidth))
      const cssHeight = Math.max(1, Math.floor(nextHeight))
      canvas.width = Math.max(1, Math.floor(cssWidth * dpr))
      canvas.height = Math.max(1, Math.floor(cssHeight * dpr))
      canvas.style.width = '100%'
      canvas.style.height = '100%'

      const step = squareSize + gridGap
      const cols = Math.max(1, Math.ceil((cssWidth + gridGap) / step))
      const rows = Math.max(1, Math.ceil((cssHeight + gridGap) / step))

      const opacities = new Float32Array(cols * rows)
      const colorIdx = new Uint8Array(cols * rows)
      const paletteLen = Math.max(1, colorPrefixes.length)

      for (let i = 0; i < opacities.length; i += 1) {
        opacities[i] = Math.random() * maxOpacity
        colorIdx[i] = Math.floor(Math.random() * paletteLen)
      }

      return { cols, rows, opacities, colorIdx, dpr }
    },
    [squareSize, gridGap, maxOpacity, colorPrefixes.length]
  )

  const updateSquares = useCallback(
    (opacities: Float32Array, colorIdx: Uint8Array, deltaTime: number) => {
      const paletteLen = Math.max(1, colorPrefixes.length)
      for (let i = 0; i < opacities.length; i += 1) {
        if (Math.random() < flickerChance * deltaTime) {
          opacities[i] = Math.random() * maxOpacity
          colorIdx[i] = Math.floor(Math.random() * paletteLen)
        }
      }
    },
    [flickerChance, maxOpacity, colorPrefixes.length]
  )

  const drawGrid = useCallback(
    (
      ctx: CanvasRenderingContext2D,
      canvasWidth: number,
      canvasHeight: number,
      cols: number,
      rows: number,
      opacities: Float32Array,
      colorIdx: Uint8Array,
      dpr: number
    ) => {
      ctx.clearRect(0, 0, canvasWidth, canvasHeight)

      const step = (squareSize + gridGap) * dpr
      const size = squareSize * dpr
      const paletteLen = Math.max(1, colorPrefixes.length)

      for (let i = 0; i < cols; i += 1) {
        const x = i * step
        for (let j = 0; j < rows; j += 1) {
          const idx = i * rows + j
          const opacity = opacities[idx]
          const color = colorPrefixes[colorIdx[idx] % paletteLen] ?? 'rgba(0, 0, 0,'
          ctx.fillStyle = `${color}${opacity})`
          ctx.fillRect(x, j * step, size, size)
        }
      }
    },
    [colorPrefixes, squareSize, gridGap]
  )

  useEffect(() => {
    const handleVisibilityChange = () => {
      setIsDocumentVisible(document.visibilityState === 'visible')
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)
    handleVisibilityChange()

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [])

  useEffect(() => {
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    const syncMotionPreference = () => {
      setPrefersReducedMotion(motionQuery.matches)
    }

    if (typeof motionQuery.addEventListener === 'function') {
      motionQuery.addEventListener('change', syncMotionPreference)
    } else {
      motionQuery.addListener(syncMotionPreference)
    }
    syncMotionPreference()

    return () => {
      if (typeof motionQuery.removeEventListener === 'function') {
        motionQuery.removeEventListener('change', syncMotionPreference)
      } else {
        motionQuery.removeListener(syncMotionPreference)
      }
    }
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    const container = containerRef.current
    if (!(canvas && container)) {
      return undefined
    }

    const ctx = canvas.getContext('2d')
    if (!ctx) {
      return undefined
    }

    let animationFrameId = 0
    let gridParams: ReturnType<typeof setupCanvas>

    const updateCanvasSize = () => {
      const rect = container.getBoundingClientRect()
      const newWidth = width ?? rect.width
      const newHeight = height ?? rect.height
      gridParams = setupCanvas(canvas, newWidth, newHeight)
      drawGrid(
        ctx,
        canvas.width,
        canvas.height,
        gridParams.cols,
        gridParams.rows,
        gridParams.opacities,
        gridParams.colorIdx,
        gridParams.dpr
      )
    }

    updateCanvasSize()

    let lastTime = 0
    const animate = (time: number) => {
      if (!isInView || !isDocumentVisible || prefersReducedMotion) {
        return
      }

      if (lastTime === 0) {
        lastTime = time
      }

      const elapsedMs = time - lastTime
      if (elapsedMs < TARGET_FRAME_MS) {
        animationFrameId = requestAnimationFrame(animate)
        return
      }

      const deltaTime = elapsedMs / 1000
      lastTime = time

      updateSquares(gridParams.opacities, gridParams.colorIdx, deltaTime)
      drawGrid(
        ctx,
        canvas.width,
        canvas.height,
        gridParams.cols,
        gridParams.rows,
        gridParams.opacities,
        gridParams.colorIdx,
        gridParams.dpr
      )
      animationFrameId = requestAnimationFrame(animate)
    }

    const resizeObserver = new ResizeObserver(() => {
      updateCanvasSize()
    })

    resizeObserver.observe(container)

    const intersectionObserver = new IntersectionObserver(
      ([entry]) => {
        setIsInView(entry.isIntersecting)
      },
      { threshold: 0 }
    )

    intersectionObserver.observe(container)

    if (isInView && isDocumentVisible && !prefersReducedMotion) {
      animationFrameId = requestAnimationFrame(animate)
    }

    return () => {
      cancelAnimationFrame(animationFrameId)
      resizeObserver.disconnect()
      intersectionObserver.disconnect()
    }
  }, [
    setupCanvas,
    updateSquares,
    drawGrid,
    width,
    height,
    isInView,
    isDocumentVisible,
    prefersReducedMotion,
  ])

  return (
    <div className={cn('relative h-full w-full', className)} ref={containerRef}>
      <canvas
        className="pointer-events-none absolute inset-0 block h-full w-full"
        ref={canvasRef}
      />
    </div>
  )
}

export default FlickeringGrid
