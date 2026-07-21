import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

import { cn } from '@/lib/utils'

type MarkdownBlockProps = {
  content: string
  className?: string
}

export const MarkdownBlock = ({ content, className }: MarkdownBlockProps) => (
  <div className={cn('text-sm leading-relaxed text-slate-700 dark:text-slate-200', className)}>
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        p: ({ children }) => <p className="mt-3 first:mt-0">{children}</p>,
        ul: ({ children }) => <ul className="mt-3 list-disc space-y-1 pl-5">{children}</ul>,
        ol: ({ children }) => <ol className="mt-3 list-decimal space-y-1 pl-5">{children}</ol>,
        li: ({ children }) => <li className="text-sm">{children}</li>,
        table: ({ children }) => (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-separate border-spacing-0 text-sm">{children}</table>
          </div>
        ),
        th: ({ children }) => (
          <th className="border-b border-slate-200/80 bg-slate-100/70 px-3 py-2 text-left font-semibold text-slate-700 dark:border-slate-700/70 dark:bg-slate-800/70 dark:text-slate-200">
            {children}
          </th>
        ),
        td: ({ children }) => (
          <td className="border-b border-slate-200/70 px-3 py-2 text-slate-600 dark:border-slate-700/60 dark:text-slate-200">
            {children}
          </td>
        ),
        code: ({ children }) => (
          <code className="rounded bg-slate-100 px-1 py-0.5 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-100">
            {children}
          </code>
        ),
      }}
    >
      {content}
    </ReactMarkdown>
  </div>
)
