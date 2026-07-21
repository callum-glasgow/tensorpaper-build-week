import {
  ArrowLeft,
  Brain,
  CheckCircle2,
  FileText,
  KeyRound,
  ShieldCheck,
  Terminal,
} from 'lucide-react'

import { Button } from '@/components/ui/button'

type RoadmapProps = { onNavigate: (path: string) => void }

const sections = [
  {
    title: 'Past papers in one place',
    icon: FileText,
    text: 'Choose a subject, level, paper, and question without switching between separate files.',
  },
  {
    title: 'OpenAI-powered first-pass marking',
    icon: Brain,
    text: 'GPT-5.4 mini, GPT-5.4 nano, or GPT-5.6 Luna returns a first-pass mark and feedback through either the OpenAI API or the Codex CLI.',
  },
  {
    title: 'Temporary Codex runs',
    icon: Terminal,
    text: 'Desktop users can connect their Codex CLI login. Each marking request runs as a temporary, read-only chat with shell and web access disabled and a required JSON result.',
  },
  {
    title: 'Student verification',
    icon: CheckCircle2,
    text: 'Students compare the AI result with the official marking instructions and can save a corrected mark.',
  },
  {
    title: 'Explicit key control',
    icon: KeyRound,
    text: 'A securely saved user key takes priority. An OPENAI_API_KEY environment value is used only after the user grants permission.',
  },
  {
    title: 'Free connection tests',
    icon: ShieldCheck,
    text: 'Saved and environment keys can be tested independently with the free omni-moderation-latest safety endpoint.',
  },
] as const

export default function Roadmap({ onNavigate }: RoadmapProps) {
  return (
    <div className="min-h-[100dvh]">
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-6 pb-20 pt-16">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.32em] text-slate-500 dark:text-slate-400">
              About TensorPaper
            </p>
            <h1 className="mt-3 font-display text-3xl text-slate-900 dark:text-slate-100">
              Past-paper practice with OpenAI marking
            </h1>
          </div>
          <Button variant="ghost" className="rounded-full" onClick={() => onNavigate('/')}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to home page
          </Button>
        </div>

        <section className="rounded-[36px] border border-slate-200/80 bg-white/95 p-8 shadow-lg dark:border-slate-700/60 dark:bg-slate-900 sm:p-10">
          <h2 className="font-display text-3xl text-slate-900 dark:text-slate-100">
            Answer, receive a first pass, then verify it
          </h2>
          <p className="mt-4 max-w-4xl text-base leading-8 text-slate-700 dark:text-slate-300">
            TensorPaper keeps the question, paper, marking guidance, answer, feedback, and revision
            history together. The AI does not replace a teacher or the official scheme; it gives a
            result that the student is expected to check.
          </p>
        </section>

        <div className="grid gap-5 sm:grid-cols-2">
          {sections.map(({ title, icon: Icon, text }) => (
            <section
              key={title}
              className="rounded-[28px] border border-white/60 bg-white/80 p-6 shadow-sm backdrop-blur dark:border-white/10 dark:bg-slate-900/70"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                <Icon className="h-5 w-5" />
              </div>
              <h2 className="mt-4 font-display text-xl text-slate-900 dark:text-slate-100">
                {title}
              </h2>
              <p className="mt-2 text-sm leading-7 text-slate-600 dark:text-slate-300">{text}</p>
            </section>
          ))}
        </div>
      </main>
    </div>
  )
}
