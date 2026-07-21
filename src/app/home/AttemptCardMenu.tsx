import { useEffect, useRef, useState } from 'react'
import { MoreHorizontal, Pin, PinOff, Trash2 } from 'lucide-react'

import { Button } from '@/components/ui/button'

type AttemptCardMenuProps = {
  isPinned: boolean
  disabled: boolean
  onTogglePin: () => void
  onDelete: () => void
}

export function AttemptCardMenu({
  isPinned,
  disabled,
  onTogglePin,
  onDelete,
}: AttemptCardMenuProps) {
  const [open, setOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!open) return

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node
      if (!menuRef.current?.contains(target)) {
        setOpen(false)
      }
    }

    document.addEventListener('mousedown', handlePointerDown)
    return () => document.removeEventListener('mousedown', handlePointerDown)
  }, [open])

  return (
    <div ref={menuRef} className="relative">
      <Button
        type="button"
        size="icon"
        variant="ghost"
        disabled={disabled}
        onClick={() => setOpen((value) => !value)}
        className="h-8 w-8 rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
      >
        <MoreHorizontal className="h-4 w-4" />
        <span className="sr-only">Attempt actions</span>
      </Button>

      {open ? (
        <div className="absolute right-0 top-full z-30 mt-2 min-w-[132px] rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg dark:border-slate-700 dark:bg-slate-900">
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              onTogglePin()
              setOpen(false)
            }}
            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {isPinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
            {isPinned ? 'Unpin' : 'Pin'}
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              onDelete()
              setOpen(false)
            }}
            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-rose-600 hover:bg-rose-50 disabled:opacity-50 dark:text-rose-300 dark:hover:bg-rose-950/40"
          >
            <Trash2 className="h-4 w-4" />
            Delete
          </button>
        </div>
      ) : null}
    </div>
  )
}
