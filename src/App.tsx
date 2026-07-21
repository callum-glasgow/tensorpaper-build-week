import { Outlet } from '@tanstack/react-router'
import { useEffect, useState } from 'react'

import { PhonePortraitOverlay } from '@/components/PhonePortraitOverlay'
import { GridPattern } from '@/components/GridPattern'
import { Button } from '@/components/ui/button'
import { usePhonePortraitLock, usePhoneViewport } from '@/lib/usePhoneViewport'
import type { StorageNotice } from '@/storage/db'

export default function App() {
  const [storageNotice, setStorageNotice] = useState<StorageNotice | null>(null)
  const { isPhoneViewport, isPhoneLandscape } = usePhoneViewport()

  usePhonePortraitLock(isPhoneViewport)

  useEffect(() => {
    let cancelled = false
    let unsubscribe: (() => void) | null = null

    const setupSubscription = async () => {
      const storageModule = await import('@/storage/db')
      if (cancelled) return
      unsubscribe = storageModule.subscribeToStorageNotices((notice) => setStorageNotice(notice))
    }

    void setupSubscription()

    return () => {
      cancelled = true
      unsubscribe?.()
    }
  }, [])

  useEffect(() => {
    let cancelled = false

    const applyInitialTheme = async () => {
      const root = document.documentElement
      const settingsModule = await import('@/storage/settings')
      const savedTheme = await settingsModule.getSavedTheme()
      if (cancelled) return

      const resolvedTheme =
        savedTheme ?? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')

      root.classList.toggle('dark', resolvedTheme === 'dark')
    }

    void applyInitialTheme()

    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div className="relative min-h-[100dvh] overflow-x-hidden bg-background text-foreground transition-colors duration-300">
      <GridPattern />
      <PhonePortraitOverlay visible={isPhoneLandscape} />
      {storageNotice ? (
        <div className="fixed left-1/2 top-6 z-30 w-[min(720px,calc(100vw-3rem))] -translate-x-1/2 rounded-2xl border border-amber-200/70 bg-amber-50/90 px-4 py-3 text-sm text-amber-900 shadow-xl backdrop-blur dark:border-amber-900/40 dark:bg-amber-950/70 dark:text-amber-100">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">{storageNotice.message}</div>
            <div className="flex shrink-0 gap-2">
              <Button size="sm" variant="secondary" onClick={() => window.location.reload()}>
                Reload
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setStorageNotice(null)}>
                Dismiss
              </Button>
            </div>
          </div>
        </div>
      ) : null}
      <div className="relative z-10">
        <Outlet />
      </div>
    </div>
  )
}
