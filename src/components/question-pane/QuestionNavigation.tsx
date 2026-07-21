import { ArrowLeft, ArrowRight } from 'lucide-react'

import { Button } from '@/components/ui/button'

type QuestionNavigationProps = {
  hasPrev: boolean
  onPrev: () => void
  index: number
  total: number
  hasNext: boolean
  onNext: () => void
  onFinish: () => void
  canFinishPaper: boolean
  unansweredCount: number
}

export function QuestionNavigation({
  hasPrev,
  onPrev,
  index,
  total,
  hasNext,
  onNext,
  onFinish,
  canFinishPaper,
  unansweredCount,
}: QuestionNavigationProps) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 pt-2">
      <Button
        variant="secondary"
        onClick={onPrev}
        disabled={!hasPrev}
        className="h-11 w-full max-w-[8.8rem] justify-center gap-2 justify-self-start"
      >
        <ArrowLeft className="h-4 w-4" />
        Back
      </Button>

      <div className="text-center text-base font-semibold text-slate-500 dark:text-slate-300">
        {index + 1} of {total}
      </div>

      <div className="flex justify-end">
        {hasNext ? (
          <Button
            variant="secondary"
            onClick={onNext}
            className="h-11 w-full max-w-[8.8rem] justify-center gap-2"
          >
            Next
            <ArrowRight className="h-4 w-4" />
          </Button>
        ) : (
          <Button
            variant="secondary"
            onClick={onFinish}
            className="h-11 w-full max-w-[8.8rem] justify-center"
          >
            Finish paper
          </Button>
        )}
      </div>
      {!hasNext && !canFinishPaper ? (
        <p className="col-span-3 text-right text-xs text-amber-700 dark:text-amber-300">
          You still have {unansweredCount} unanswered subquestion
          {unansweredCount === 1 ? '' : 's'}. You can finish now and resume later.
        </p>
      ) : null}
    </div>
  )
}
