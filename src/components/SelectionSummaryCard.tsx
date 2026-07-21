import { useEffect, useRef, useState } from 'react'
import { Check, Copy, QrCode } from 'lucide-react'

import { BrandedQrCodeCard } from '@/components/BrandedQrCodeCard'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { FlickeringGrid } from '@/components/FlickeringGrid'
import { cn } from '@/lib/utils'

type SelectionSummaryCardProps = {
  subject: string
  level: string
  mode: string
  paper: string
  shareUrl: string | null
  onCopyLink: () => boolean | Promise<boolean>
  onStart: () => void
  disabled?: boolean
  isPhoneLayout?: boolean
}

export function SelectionSummaryCard({
  subject,
  level,
  mode,
  paper,
  shareUrl,
  onCopyLink,
  onStart,
  disabled,
  isPhoneLayout = false,
}: SelectionSummaryCardProps) {
  const [qrOpen, setQrOpen] = useState(false)
  const [linkCopied, setLinkCopied] = useState(false)
  const copiedTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (copiedTimeoutRef.current) {
        clearTimeout(copiedTimeoutRef.current)
      }
    }
  }, [])

  const handleCopyClick = async () => {
    const copied = await onCopyLink()
    if (!copied) return

    setLinkCopied(true)
    if (copiedTimeoutRef.current) {
      clearTimeout(copiedTimeoutRef.current)
    }
    copiedTimeoutRef.current = setTimeout(() => {
      setLinkCopied(false)
      copiedTimeoutRef.current = null
    }, 1000)
  }

  return (
    <div
      className={cn(
        'relative w-full max-w-none overflow-hidden rounded-[32px] border border-white/60 bg-white/80 px-8 pb-8 pt-5 shadow-lg backdrop-blur dark:border-white/10 dark:bg-slate-900/70',
        isPhoneLayout ? 'min-h-[390px] px-5 pb-6 pt-4' : 'aspect-[4/1]'
      )}
    >
      <FlickeringGrid
        className="pointer-events-none absolute inset-0 -z-10"
        colors={['#5c8dff', '#b46bff', '#ff5f7a', '#ffb04f']}
        maxOpacity={0.55}
        squareSize={4}
        gridGap={7}
      />
      <TooltipProvider>
        <div className="absolute right-1 top-1 z-20 flex items-center gap-2">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon"
                disabled={!shareUrl}
                onClick={() => void handleCopyClick()}
                className="h-10 w-10 rounded-full border-white/70 bg-white/80 text-slate-800 hover:bg-white dark:border-white/15 dark:bg-slate-900/80 dark:text-slate-100 dark:hover:bg-slate-900"
              >
                {linkCopied ? (
                  <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
                <span className="sr-only">{linkCopied ? 'Link copied' : 'Copy link'}</span>
              </Button>
            </TooltipTrigger>
            <TooltipContent>{linkCopied ? 'Link copied' : 'Copy link'}</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon"
                disabled={!shareUrl}
                onClick={() => setQrOpen(true)}
                className="h-10 w-10 rounded-full border-white/70 bg-white/80 text-slate-800 hover:bg-white dark:border-white/15 dark:bg-slate-900/80 dark:text-slate-100 dark:hover:bg-slate-900"
              >
                <QrCode className="h-4 w-4" />
                <span className="sr-only">Generate QR code</span>
              </Button>
            </TooltipTrigger>
            <TooltipContent>Generate QR code</TooltipContent>
          </Tooltip>
        </div>
      </TooltipProvider>
      <div className={cn('relative z-10 grid gap-4', isPhoneLayout && 'gap-5')}>
        <div className={cn('max-w-2xl pr-28', isPhoneLayout && 'max-w-none pr-0')}>
          <span className="inline-flex items-center rounded-full border border-white/70 bg-white/70 px-3 py-1 text-xs font-semibold uppercase tracking-[0.28em] text-slate-600 dark:border-white/10 dark:bg-slate-900/70 dark:text-slate-300">
            Ready to start
          </span>
          <h3
            className={cn(
              'mt-4 bg-[linear-gradient(90deg,#5c8dff,#8a72ff,#b46bff)] bg-clip-text font-display text-4xl text-transparent',
              isPhoneLayout && 'text-3xl leading-tight'
            )}
          >
            Your paper is queued
          </h3>
          <p className="mt-3 text-base text-slate-600 dark:text-slate-300">
            Start the runner when you are ready. You can change any selection above.
          </p>
        </div>
        <div
          className={cn(
            'flex flex-wrap items-center gap-4 md:flex-nowrap md:justify-between',
            isPhoneLayout &&
              'mt-1 flex-col items-stretch border-t border-white/30 pt-4 dark:border-white/10'
          )}
        >
          <div className="flex flex-wrap gap-3">
            {[subject, level, mode, paper].map((value) => (
              <Badge
                key={value}
                variant="secondary"
                className={cn(
                  'border-transparent bg-[linear-gradient(135deg,rgba(92,141,255,0.95),rgba(180,107,255,0.95))] px-4 py-1.5 text-base text-white',
                  isPhoneLayout && 'text-sm'
                )}
              >
                {value}
              </Badge>
            ))}
          </div>
          <Button
            className={cn(
              'h-14 shrink-0 rounded-full px-10 text-lg font-semibold text-white shadow-[0_12px_25px_rgba(92,141,255,0.3)]',
              'bg-[linear-gradient(90deg,#5c8dff,#8a72ff,#b46bff)] hover:opacity-90',
              disabled && 'opacity-60',
              isPhoneLayout && 'w-full'
            )}
            onClick={onStart}
            disabled={disabled}
          >
            Start paper
          </Button>
        </div>
      </div>
      <Dialog open={qrOpen} onOpenChange={setQrOpen}>
        <DialogContent className="max-w-sm rounded-2xl border-white/50 bg-white/95 dark:border-white/15 dark:bg-slate-950/95">
          <DialogHeader>
            <DialogTitle>Selection QR code</DialogTitle>
          </DialogHeader>
          {shareUrl ? (
            <BrandedQrCodeCard
              value={shareUrl}
              fileStem={`${subject}-${level}-${mode}-${paper}-selection-qr`}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}
