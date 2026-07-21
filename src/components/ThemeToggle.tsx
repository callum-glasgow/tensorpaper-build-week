import { useEffect, useState } from 'react'
import { Moon, Sun } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type AppTheme = 'light' | 'dark'

let settingsModulePromise: Promise<typeof import('@/storage/settings')> | null = null

const loadSettingsModule = () => {
  if (!settingsModulePromise) {
    settingsModulePromise = import('@/storage/settings')
  }
  return settingsModulePromise
}

const resolveInitialTheme = (): AppTheme => {
  if (typeof window === 'undefined') {
    return 'light'
  }

  if (document.documentElement.classList.contains('dark')) {
    return 'dark'
  }

  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

type ThemeToggleProps = {
  className?: string
  iconClassName?: string
}

export function ThemeToggle({ className, iconClassName }: ThemeToggleProps) {
  const [theme, setTheme] = useState<AppTheme>(() => resolveInitialTheme())
  const [isHydrated, setIsHydrated] = useState(false)

  useEffect(() => {
    let cancelled = false

    const loadTheme = async () => {
      const settings = await loadSettingsModule()
      const savedTheme = await settings.getSavedTheme()
      if (cancelled) return
      if (savedTheme) {
        setTheme(savedTheme)
      }
      setIsHydrated(true)
    }

    void loadTheme()

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!isHydrated) return
    const root = document.documentElement
    root.classList.toggle('dark', theme === 'dark')
  }, [isHydrated, theme])

  useEffect(() => {
    if (!isHydrated) return
    void loadSettingsModule().then((settings) => settings.setSavedTheme(theme))
  }, [isHydrated, theme])

  return (
    <Button
      type="button"
      size="icon"
      variant="outline"
      aria-pressed={theme === 'dark'}
      onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
      className={cn(
        'rounded-full border-white/60 bg-white/70 shadow-sm backdrop-blur transition-colors',
        'text-slate-700 dark:text-slate-100',
        'hover:bg-white/90',
        'dark:border-white/10 dark:bg-slate-900/70 dark:hover:bg-slate-900/90',
        className
      )}
    >
      {theme === 'dark' ? (
        <Sun className={cn('h-4 w-4', iconClassName)} />
      ) : (
        <Moon className={cn('h-4 w-4', iconClassName)} />
      )}
      <span className="sr-only">Toggle dark mode</span>
    </Button>
  )
}
