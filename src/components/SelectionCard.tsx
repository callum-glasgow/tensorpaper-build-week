import * as React from 'react'
import { Check } from 'lucide-react'

import { cn } from '@/lib/utils'
import type { ToneConfig } from '@/lib/types'

type SelectionCardProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  selected?: boolean
  tone?: ToneConfig
}

export function SelectionCard({
  selected,
  tone,
  className,
  children,
  disabled,
  ...props
}: SelectionCardProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      className={cn(
        'group relative w-full aspect-[210/294] rounded-[28px] border border-black/10 bg-white/70 p-6 text-left shadow-sm backdrop-blur transition',
        'dark:border-white/10 dark:bg-slate-900/60',
        tone &&
          'bg-[var(--tone-bg)] border-[var(--tone-border)] text-[var(--tone-text)] dark:bg-[var(--tone-bg-dark)] dark:border-[var(--tone-border-dark)] dark:text-[var(--tone-text-dark)]',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/20 dark:focus-visible:ring-white/20',
        'hover:-translate-y-0.5 hover:shadow-md',
        selected &&
          'border-[4px] !border-blue-600 shadow-none hover:shadow-none dark:!border-sky-300',
        disabled && 'cursor-not-allowed opacity-60 hover:translate-y-0 hover:shadow-sm',
        className
      )}
      style={
        tone
          ? ({
              '--tone-bg': tone.background,
              '--tone-border': tone.border,
              '--tone-text': tone.text ?? 'inherit',
              '--tone-bg-dark': tone.darkBackground ?? tone.background,
              '--tone-border-dark': tone.darkBorder ?? tone.border,
              '--tone-text-dark': tone.darkText ?? tone.text ?? 'inherit',
            } as React.CSSProperties)
          : undefined
      }
      {...props}
    >
      {selected ? (
        <span className="pointer-events-none absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full bg-blue-600 text-white dark:bg-sky-300 dark:text-slate-900">
          <Check className="h-5 w-5" />
        </span>
      ) : null}
      {children}
    </button>
  )
}
