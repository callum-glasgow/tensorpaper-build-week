import { RotateCcw, Smartphone } from 'lucide-react'

type PhonePortraitOverlayProps = {
  visible: boolean
}

export function PhonePortraitOverlay({ visible }: PhonePortraitOverlayProps) {
  if (!visible) return null

  return (
    <div className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/90 px-6 text-center text-white backdrop-blur">
      <div className="max-w-xs rounded-3xl border border-white/20 bg-slate-900/70 p-6">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-white/30 bg-white/10">
          <Smartphone className="h-7 w-7" />
        </div>
        <h2 className="mt-4 font-display text-2xl">Rotate to portrait</h2>
        <p className="mt-3 text-sm text-slate-200">
          Phone mode is portrait only. Rotate your device vertically to continue.
        </p>
        <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs uppercase tracking-[0.2em] text-slate-100">
          <RotateCcw className="h-3.5 w-3.5" />
          Portrait lock
        </div>
      </div>
    </div>
  )
}
