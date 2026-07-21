import { useEffect, useState } from 'react'

const PHONE_MEDIA_QUERY = '(max-width: 767px) and (hover: none) and (pointer: coarse)'
const KEYBOARD_INSET_THRESHOLD_PX = 80

type PhoneViewportState = {
  isPhoneViewport: boolean
  isPortraitOrientation: boolean
  isPhonePortrait: boolean
  isPhoneLandscape: boolean
}

type LockableScreenOrientation = ScreenOrientation & {
  lock?: (orientation: string) => Promise<void>
}

const readPortraitOrientation = () => {
  const orientationType = window.screen?.orientation?.type
  if (typeof orientationType === 'string') {
    return orientationType.startsWith('portrait')
  }
  return window.matchMedia('(orientation: portrait)').matches
}

const readPhoneViewportState = (): PhoneViewportState => {
  const isPhoneViewport = window.matchMedia(PHONE_MEDIA_QUERY).matches
  const isPortraitOrientation = readPortraitOrientation()
  return {
    isPhoneViewport,
    isPortraitOrientation,
    isPhonePortrait: isPhoneViewport && isPortraitOrientation,
    isPhoneLandscape: isPhoneViewport && !isPortraitOrientation,
  }
}

const addMediaQueryListener = (query: MediaQueryList, listener: () => void) => {
  if (typeof query.addEventListener === 'function') {
    query.addEventListener('change', listener)
    return () => query.removeEventListener('change', listener)
  }

  query.addListener(listener)
  return () => query.removeListener(listener)
}

export const usePhoneViewport = () => {
  const [state, setState] = useState<PhoneViewportState>(() => ({
    isPhoneViewport: false,
    isPortraitOrientation: true,
    isPhonePortrait: false,
    isPhoneLandscape: false,
  }))

  useEffect(() => {
    const sync = () => {
      setState(readPhoneViewportState())
    }

    const phoneQuery = window.matchMedia(PHONE_MEDIA_QUERY)
    const removePhoneQueryListener = addMediaQueryListener(phoneQuery, sync)

    const orientation = window.screen?.orientation
    if (orientation && typeof orientation.addEventListener === 'function') {
      orientation.addEventListener('change', sync)
    }

    window.addEventListener('resize', sync)
    sync()

    return () => {
      removePhoneQueryListener()
      if (orientation && typeof orientation.removeEventListener === 'function') {
        orientation.removeEventListener('change', sync)
      }
      window.removeEventListener('resize', sync)
    }
  }, [])

  return state
}

export const usePhonePortraitLock = (enabled: boolean) => {
  useEffect(() => {
    if (!enabled) return
    const orientation = window.screen?.orientation as LockableScreenOrientation | undefined
    const lock = orientation?.lock
    if (!orientation || typeof lock !== 'function') {
      return
    }

    void lock.call(orientation, 'portrait').catch(() => undefined)
  }, [enabled])
}

type PhoneKeyboardViewportState = {
  keyboardInsetPx: number
  viewportHeightPx: number | null
}

export const usePhoneKeyboardViewport = (enabled: boolean): PhoneKeyboardViewportState => {
  const [state, setState] = useState<PhoneKeyboardViewportState>({
    keyboardInsetPx: 0,
    viewportHeightPx: null,
  })

  useEffect(() => {
    if (!enabled) return

    const viewport = window.visualViewport

    const sync = () => {
      const baseHeight = window.innerHeight
      if (!viewport) {
        setState({
          keyboardInsetPx: 0,
          viewportHeightPx: baseHeight,
        })
        return
      }

      const viewportHeightPx = Math.max(0, Math.round(viewport.height))
      const visualBottom = viewport.height + viewport.offsetTop
      const rawInset = Math.max(0, Math.round(baseHeight - visualBottom))
      const keyboardInsetPx = rawInset >= KEYBOARD_INSET_THRESHOLD_PX ? rawInset : 0

      setState({
        keyboardInsetPx,
        viewportHeightPx,
      })
    }

    window.addEventListener('resize', sync)
    if (viewport) {
      viewport.addEventListener('resize', sync)
      viewport.addEventListener('scroll', sync)
    }
    sync()

    return () => {
      window.removeEventListener('resize', sync)
      if (viewport) {
        viewport.removeEventListener('resize', sync)
        viewport.removeEventListener('scroll', sync)
      }
    }
  }, [enabled])

  if (!enabled) {
    return {
      keyboardInsetPx: 0,
      viewportHeightPx: null,
    }
  }

  return state
}
