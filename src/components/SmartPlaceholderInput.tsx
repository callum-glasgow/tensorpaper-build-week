import { PenSquare } from 'lucide-react'
import type { RefObject } from 'react'

import { cn } from '@/lib/utils'

type SmartPlaceholderInputProps = {
  className?: string
  textareaClassName?: string
  placeholderClassName?: string
  value?: string
  onChange?: (value: string) => void
  readOnly?: boolean
  inputRef?: RefObject<HTMLTextAreaElement | null>
}

export function SmartPlaceholderInput({
  className,
  textareaClassName,
  placeholderClassName,
  value: valueProp,
  onChange,
  readOnly = false,
  inputRef,
}: SmartPlaceholderInputProps) {
  const value = valueProp ?? ''

  const showPlaceholder = value.length === 0

  return (
    <div className={cn('relative w-full', className)}>
      {showPlaceholder ? (
        <div
          className={cn(
            'pointer-events-none absolute left-4 top-4 flex items-center gap-2 text-sm text-slate-400',
            'dark:text-slate-500',
            placeholderClassName
          )}
        >
          <PenSquare className="h-4 w-4" />
          <span>Your answer</span>
        </div>
      ) : null}
      <textarea
        ref={inputRef}
        value={value}
        readOnly={readOnly}
        onChange={(event) => {
          if (readOnly) return
          const nextValue = event.target.value
          onChange?.(nextValue)
        }}
        onFocus={(event) => {
          const isPhoneViewport = window.matchMedia(
            '(max-width: 767px) and (hover: none) and (pointer: coarse)'
          ).matches
          if (!isPhoneViewport) return
          window.setTimeout(() => {
            event.currentTarget.scrollIntoView({
              block: 'center',
              behavior: 'smooth',
            })
          }, 120)
        }}
        aria-label="Your answer"
        className={cn(
          'min-h-[140px] w-full resize-y rounded-lg border border-slate-200/80 bg-white/70 px-4 py-4',
          'text-sm text-slate-900 shadow-sm',
          'scroll-mb-40',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/40 focus-visible:border-slate-300',
          'dark:border-slate-800/70 dark:bg-slate-950/40 dark:text-slate-100 dark:focus-visible:border-slate-700 dark:focus-visible:ring-slate-700/40',
          readOnly &&
            'cursor-not-allowed bg-slate-100/80 text-slate-500 dark:bg-slate-900/60 dark:text-slate-400',
          textareaClassName
        )}
      />
    </div>
  )
}
