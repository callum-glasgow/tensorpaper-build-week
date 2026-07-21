import { Keyboard, Loader2, Mic } from 'lucide-react'
import { useEffect, useState, type RefObject } from 'react'

import { Button } from '@/components/ui/button'
import { onSystemEscapePressed, startSystemDictation } from '@/lib/desktop'
import { cn } from '@/lib/utils'

type DictationButtonProps = {
  inputRef: RefObject<HTMLTextAreaElement | null>
  disabled?: boolean
  className?: string
}

export function DictationButton({ inputRef, disabled = false, className }: DictationButtonProps) {
  const [isChanging, setIsChanging] = useState(false)
  const [isDictating, setIsDictating] = useState(false)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [isError, setIsError] = useState(false)

  useEffect(() => {
    if (!isDictating) return

    const handleEscape = () => {
      setIsDictating(false)
      setIsError(false)
      setStatusMessage('macOS Dictation stopped.')
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') handleEscape()
    }

    window.addEventListener('keydown', handleKeyDown, true)
    const unsubscribeFromDesktop = onSystemEscapePressed(handleEscape)
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true)
      unsubscribeFromDesktop()
    }
  }, [isDictating])

  const focusAnswerInput = async () => {
    const input = inputRef.current
    if (!input) throw new Error('The answer box is not available.')
    input.focus({ preventScroll: true })
    input.setSelectionRange(input.value.length, input.value.length)

    // Let Chromium commit the textarea as AppKit's first responder before
    // Electron sends the native Dictation action down the responder chain.
    await new Promise<void>((resolve) => window.setTimeout(resolve, 100))
  }

  const startDictation = async () => {
    if (disabled || isChanging) return
    setIsChanging(true)
    setIsError(false)
    setStatusMessage(null)

    try {
      await focusAnswerInput()
      const result = await startSystemDictation()
      setIsError(!result.started)
      setStatusMessage(result.message)
      setIsDictating(result.started)
    } catch (error) {
      setIsError(true)
      setStatusMessage(error instanceof Error ? error.message : 'Unable to start dictation.')
    } finally {
      setIsChanging(false)
    }
  }

  const buttonLabel = isChanging
    ? 'Starting dictation'
    : isDictating
      ? 'Press Esc to stop'
      : 'Dictate answer'

  return (
    <div className={cn('min-w-0 flex-1 basis-[11rem]', className)}>
      <Button
        type="button"
        variant="secondary"
        disabled={disabled || isChanging}
        onClick={() => {
          if (isDictating) {
            inputRef.current?.focus({ preventScroll: true })
            return
          }
          void startDictation()
        }}
        aria-pressed={isDictating}
        aria-keyshortcuts={isDictating ? 'Escape' : undefined}
        className={cn(
          'h-11 w-full gap-2 rounded-lg border shadow-sm',
          isDictating
            ? 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200 dark:hover:bg-rose-950/70'
            : 'border-slate-200 bg-white text-slate-900 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100'
        )}
      >
        {isChanging ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : isDictating ? (
          <Keyboard className="h-4 w-4" />
        ) : (
          <Mic className="h-4 w-4" />
        )}
        {buttonLabel}
      </Button>
      {statusMessage ? (
        <span className="sr-only" role={isError ? 'alert' : 'status'}>
          {statusMessage}
        </span>
      ) : null}
    </div>
  )
}
