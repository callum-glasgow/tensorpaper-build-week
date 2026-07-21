import { Info } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'

type QuestionInfoDialogProps = {
  lockAnswerAfterSubmit: boolean
}

export function QuestionInfoDialog({ lockAnswerAfterSubmit }: QuestionInfoDialogProps) {
  return (
    <div className="absolute -right-3 -top-3 z-20">
      <Dialog>
        <DialogTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 rounded-full text-slate-500 hover:text-slate-700 dark:text-slate-300 dark:hover:text-slate-100"
          >
            <Info className="h-4 w-4" />
            <span className="sr-only">Question info</span>
          </Button>
        </DialogTrigger>
        <DialogContent className="max-w-lg rounded-2xl border border-slate-200/80 bg-white/95 p-0 shadow-xl backdrop-blur dark:border-slate-800/80 dark:bg-slate-950/95">
          <DialogHeader>
            <DialogTitle className="px-6 pt-6 text-base font-semibold text-slate-900 dark:text-slate-100">
              How this question works
            </DialogTitle>
          </DialogHeader>
          <div className="px-6 pb-6 pt-3 text-sm text-slate-600 dark:text-slate-200">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
              Answer templates
            </p>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-600 dark:text-slate-200">
              <li>
                If this question has an answer template, it is sent with your answer so the marker
                understands the expected structure.
              </li>
              <li>
                Templates are mainly used for tables, short labelled answers, and questions where
                the paper expects a particular layout.
              </li>
              <li>
                You can still answer freely; the template is there to guide you, not trap you.
              </li>
            </ul>

            <div className="mt-5 border-t border-slate-200/80 pt-4 dark:border-slate-700/70">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
                Using the PDF
              </p>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-600 dark:text-slate-200">
                <li>Scroll the PDF pane to see the full question and any supporting context.</li>
                <li>Keep scrolling if the question continues on the next page.</li>
                <li>
                  Shared question links can lock the view to one sub-question, so the PDF may focus
                  on only the task you were sent.
                </li>
              </ul>
            </div>
            <div className="mt-5 border-t border-slate-200/80 pt-4 dark:border-slate-700/70">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
                Voice input
              </p>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-600 dark:text-slate-200">
                <li>TensorPaper starts your operating system&apos;s Dictation feature.</li>
                <li>No audio recording is saved or sent to OpenAI or the Codex CLI.</li>
                <li>The recognised text is added to the answer box and remains fully editable.</li>
                <li>Your operating system controls Dictation processing and privacy settings.</li>
              </ul>
            </div>
            <div className="mt-5 border-t border-slate-200/80 pt-4 dark:border-slate-700/70">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
                Image answers
              </p>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-600 dark:text-slate-200">
                <li>You can upload an image, and it will be used as your answer for marking.</li>
                <li>This is especially useful when a question requires a diagram.</li>
                <li>
                  Submitted image answers are compressed and saved locally with this attempt so you
                  can review them later.
                </li>
                <li>
                  Images are sent through the marking connection selected in TensorPaper&apos;s
                  desktop settings.
                </li>
              </ul>
            </div>
            <div className="mt-5 border-t border-slate-200/80 pt-4 dark:border-slate-700/70">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
                Auto marking
              </p>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-600 dark:text-slate-200">
                {lockAnswerAfterSubmit ? (
                  <>
                    <li>After you submit, this answer is locked for this attempt.</li>
                    <li>You cannot re-enter or edit this submitted answer here.</li>
                  </>
                ) : (
                  <li>
                    Answer locking is switched off, so you can still edit the answer box after
                    submitting.
                  </li>
                )}
                <li>The mark and feedback are a first pass from the selected LLM provider.</li>
                <li>LLMs will make mistakes, so double-check the feedback.</li>
                <li>If you are unsure, ask your teacher to clarify.</li>
              </ul>
            </div>
            <div className="mt-5 border-t border-slate-200/80 pt-4 dark:border-slate-700/70">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
                Marking instructions
              </p>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-600 dark:text-slate-200">
                <li>
                  After marking, you can open the official marking instructions for this exact
                  sub-question.
                </li>
                <li>
                  TensorPaper does not show the rest of the paper's answers from that button, so you
                  can check the mark without seeing later answers.
                </li>
                <li>
                  If the LLM mark is wrong, save a verified mark and a short reason so the review
                  reflects what you checked.
                </li>
              </ul>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
