import { useCallback, useEffect, useRef } from 'react'

import type { Slice } from '@/pdf/buildSlices'

const ANCHOR_PADDING = 12

type ScrollTarget = {
  id: string
  token: number
}

type UseScrollToSliceParams = {
  scrollerRef: React.RefObject<HTMLElement | null>
  slices: Slice[]
  activeSliceId: string
  paintedPages: Set<number>
  setPaintedPages: React.Dispatch<React.SetStateAction<Set<number>>>
}

export const useScrollToSlice = ({
  scrollerRef,
  slices,
  activeSliceId,
  paintedPages,
  setPaintedPages,
}: UseScrollToSliceParams) => {
  const pendingRef = useRef<ScrollTarget | null>(null)
  const tokenRef = useRef(0)
  const rafRef = useRef<number | null>(null)
  const rafRef2 = useRef<number | null>(null)

  const resetPendingScroll = useCallback(() => {
    tokenRef.current += 1
    pendingRef.current = null
  }, [])

  useEffect(() => {
    if (!activeSliceId) return
    tokenRef.current += 1
    pendingRef.current = { id: activeSliceId, token: tokenRef.current }
  }, [activeSliceId])

  useEffect(() => {
    if (slices.length !== 0 || paintedPages.size === 0) return
    setPaintedPages(new Set())
  }, [paintedPages.size, setPaintedPages, slices.length])

  useEffect(() => {
    const pending = pendingRef.current
    if (!pending) return

    const slice = slices.find((item) => item.id === pending.id)
    if (!slice) return
    if (!paintedPages.has(slice.pageNumber)) return

    const scroller = scrollerRef.current
    if (!scroller) return

    const element = scroller.querySelector<HTMLElement>(`[data-slice-id="${pending.id}"]`)
    if (!element) return

    const token = pending.token

    if (rafRef.current) cancelAnimationFrame(rafRef.current)
    if (rafRef2.current) cancelAnimationFrame(rafRef2.current)

    rafRef.current = requestAnimationFrame(() => {
      rafRef2.current = requestAnimationFrame(() => {
        if (!pendingRef.current || pendingRef.current.token !== token) return
        const targetTop = Math.max(0, element.offsetTop - ANCHOR_PADDING)
        scroller.scrollTo({ top: targetTop, behavior: 'smooth' })
        if (pendingRef.current?.token === token) {
          pendingRef.current = null
        }
      })
    })

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
      if (rafRef2.current) cancelAnimationFrame(rafRef2.current)
    }
  }, [activeSliceId, paintedPages, scrollerRef, slices])

  return { resetPendingScroll }
}
