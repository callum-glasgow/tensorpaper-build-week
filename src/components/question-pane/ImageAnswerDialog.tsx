import { Camera, ImagePlus, X } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

type ImageAnswerDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  hasImage: boolean
  onUploadClick: () => void
  onCameraClick: () => void
  onRemoveImage: () => void
  triggerClassName?: string
}

export function ImageAnswerDialog({
  open,
  onOpenChange,
  hasImage,
  onUploadClick,
  onCameraClick,
  onRemoveImage,
  triggerClassName,
}: ImageAnswerDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button
          variant="secondary"
          className={cn(
            'h-11 gap-2 rounded-lg border border-slate-200 bg-white text-slate-900 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100',
            triggerClassName
          )}
        >
          <Camera className="h-4 w-4" />
          {hasImage ? 'Change image' : 'Add image'}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md rounded-2xl border border-slate-200/80 bg-white/95 p-0 shadow-xl backdrop-blur dark:border-slate-800/80 dark:bg-slate-950/95">
        <DialogHeader>
          <DialogTitle className="px-6 pt-6 text-base font-semibold text-slate-900 dark:text-slate-100">
            Add answer image
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3 px-6 pb-6 pt-2">
          <Button
            type="button"
            onClick={onUploadClick}
            className="h-11 w-full justify-start gap-2 bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
          >
            <ImagePlus className="h-4 w-4" />
            Upload image
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={onCameraClick}
            className="h-11 w-full justify-start gap-2"
          >
            <Camera className="h-4 w-4" />
            Take photo
          </Button>
          {hasImage ? (
            <Button
              type="button"
              variant="outline"
              onClick={onRemoveImage}
              className="h-11 w-full justify-start gap-2"
            >
              <X className="h-4 w-4" />
              Remove image
            </Button>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  )
}
