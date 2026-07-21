import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  Clock3,
  Download,
  EyeOff,
  Github,
  ScanSearch,
  Scaling,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import {
  benchmarkMeta,
  markingBenchmarksByLevel,
  type BenchmarkEffort,
  type BenchmarkLevel,
  type BenchmarkModel,
  type BenchmarkPoint,
} from '@/data/markingBenchmarks'
import { openExternalUrl } from '@/lib/desktop'

type BenchmarksProps = { onNavigate: (path: string) => void }
type XMetric = 'costUsd' | 'outputTokensPerQuestion' | 'totalTokensPerQuestion' | 'medianSeconds'
type YMetric =
  | 'exactMatchPct'
  | 'notOvermarkedPct'
  | 'markWeightedAccuracyPct'
  | 'markWeightedNotOvermarkedPct'

type ActivePoint = {
  modelId: string
  modelLabel: string
  color: string
  point: BenchmarkPoint
}

const resultsRepositoryUrl = 'https://github.com/callum-glasgow/openai-sqa-marking-results'

const xOptions: { value: XMetric; label: string; axisLabel: string }[] = [
  { value: 'costUsd', label: 'API cost', axisLabel: 'API cost for all answers (USD)' },
  {
    value: 'outputTokensPerQuestion',
    label: 'Output tokens',
    axisLabel: 'Average output tokens per question',
  },
  {
    value: 'totalTokensPerQuestion',
    label: 'Total tokens',
    axisLabel: 'Average total tokens per question',
  },
  {
    value: 'medianSeconds',
    label: 'Request time',
    axisLabel: 'Median request time (seconds)',
  },
]

const yOptions: { value: YMetric; label: string; axisLabel: string }[] = [
  { value: 'exactMatchPct', label: 'Exact match', axisLabel: 'Exact-mark accuracy' },
  { value: 'notOvermarkedPct', label: 'Not overmarked', axisLabel: 'Answers not overmarked' },
  {
    value: 'markWeightedAccuracyPct',
    label: 'Mark-weighted accuracy',
    axisLabel: 'Mark-weighted accuracy',
  },
  {
    value: 'markWeightedNotOvermarkedPct',
    label: 'Mark-weighted not overmarked',
    axisLabel: 'Mark-weighted not overmarked',
  },
]

const levelOptions: { value: BenchmarkLevel; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'N5', label: 'National 5' },
  { value: 'higher', label: 'Higher' },
  { value: 'AH', label: 'Advanced Higher' },
]

const effortLabels: Record<BenchmarkEffort, string> = {
  none: 'None',
  low: 'Low',
  medium: 'Medium',
  adaptive: 'Adaptive',
}

function pointLabel(point: BenchmarkPoint) {
  return point.label ?? effortLabels[point.effort]
}

const gradeLines = [
  { label: 'A grade', value: 70 },
  { label: 'B grade', value: 60 },
  { label: 'C grade', value: 50 },
] as const

const tokenNumber = new Intl.NumberFormat('en-GB', {
  maximumFractionDigits: 0,
})

function formatX(metric: XMetric, value: number) {
  if (metric === 'costUsd') return `$${value.toFixed(2)}`
  if (metric === 'medianSeconds') return `${value.toFixed(2)} s`
  return tokenNumber.format(value)
}

function makeTicks(min: number, max: number, count = 5) {
  if (max <= min) return [min]
  return Array.from({ length: count + 1 }, (_, index) => min + ((max - min) * index) / count)
}

function PointMark({ effort, color }: { effort: BenchmarkEffort; color: string }) {
  if (effort === 'low') {
    return <rect x={-5} y={-5} width={10} height={10} rx={1.5} fill={color} />
  }
  if (effort === 'medium') {
    return <path d="M 0 -7 L 6.5 5 L -6.5 5 Z" fill={color} />
  }
  if (effort === 'adaptive') {
    return <path d="M 0 -8 L 8 0 L 0 8 L -8 0 Z" fill={color} stroke="currentColor" />
  }
  return <circle r={5.5} fill={color} />
}

function PerformanceChart({
  models,
  scopeLabel,
  xMetric,
  yMetric,
  zeroBased,
}: {
  models: BenchmarkModel[]
  scopeLabel: string
  xMetric: XMetric
  yMetric: YMetric
  zeroBased: boolean
}) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const [width, setWidth] = useState(920)
  const [activePoint, setActivePoint] = useState<ActivePoint | null>(null)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const update = () => setWidth(Math.max(320, Math.round(host.getBoundingClientRect().width)))
    update()
    const observer = new ResizeObserver(update)
    observer.observe(host)
    return () => observer.disconnect()
  }, [])

  const height = width < 560 ? 440 : 520
  const margin =
    width < 560
      ? { top: 28, right: 14, bottom: 72, left: 58 }
      : { top: 32, right: 28, bottom: 78, left: 76 }
  const plotWidth = width - margin.left - margin.right
  const plotHeight = height - margin.top - margin.bottom
  const allPoints = models.flatMap((model) => model.points)
  const xValues = allPoints.map((point) => point[xMetric])
  const yValues = allPoints.map((point) => point[yMetric])
  const rawXMin = Math.min(...xValues)
  const rawXMax = Math.max(...xValues)
  const xPadding = Math.max((rawXMax - rawXMin) * 0.1, rawXMax * 0.02)
  const xMin = zeroBased ? 0 : Math.max(0, rawXMin - xPadding)
  const xMax = rawXMax + xPadding
  const yMin = zeroBased ? 0 : Math.max(45, Math.floor((Math.min(...yValues) - 5) / 5) * 5)
  const yMax = 100
  const xTicks = makeTicks(xMin, xMax)
  const yTicks = makeTicks(yMin, yMax)
  const xOption = xOptions.find((option) => option.value === xMetric) ?? xOptions[0]
  const yOption = yOptions.find((option) => option.value === yMetric) ?? yOptions[0]
  const scaleX = (value: number) => margin.left + ((value - xMin) / (xMax - xMin)) * plotWidth
  const scaleY = (value: number) => margin.top + ((yMax - value) / (yMax - yMin)) * plotHeight

  const activePosition = activePoint
    ? {
        x: scaleX(activePoint.point[xMetric]),
        y: scaleY(activePoint.point[yMetric]),
      }
    : null

  const tooltipWidth = Math.min(236, width - 24)
  const tooltipHeight = 104
  const tooltipX = activePosition
    ? Math.min(
        Math.max(activePosition.x - tooltipWidth / 2, margin.left),
        width - margin.right - tooltipWidth
      )
    : 0
  const tooltipY = activePosition ? Math.max(margin.top, activePosition.y - tooltipHeight - 14) : 0

  return (
    <div ref={hostRef} className="relative w-full">
      <svg
        className="block w-full"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`${yOption.axisLabel} compared with ${xOption.axisLabel} for ${scopeLabel}: GPT-5.6 Luna, GPT-5.6 Terra, GPT-5.4 mini, and GPT-5.4 nano.`}
      >
        <title>{`${yOption.axisLabel} by ${xOption.axisLabel}`}</title>
        <desc>
          Lines connect the available fixed reasoning levels for each model. Diamond markers show
          whole-question adaptive strategies. Dotted horizontal lines show Scottish grade
          boundaries.
        </desc>
        <defs>
          <clipPath id="benchmark-plot-clip">
            <rect x={margin.left} y={margin.top} width={plotWidth} height={plotHeight} />
          </clipPath>
        </defs>

        {yTicks.map((tick) => {
          const y = scaleY(tick)
          return (
            <g key={`y-${tick}`}>
              <line
                x1={margin.left}
                x2={width - margin.right}
                y1={y}
                y2={y}
                className="stroke-slate-300/45 dark:stroke-slate-700/45"
              />
              <text
                x={margin.left - 10}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-500 text-[11px] dark:fill-slate-400"
              >
                {tick.toFixed(0)}%
              </text>
            </g>
          )
        })}

        {gradeLines.map((grade) => {
          const y = scaleY(grade.value)
          return (
            <g key={grade.label} clipPath="url(#benchmark-plot-clip)">
              <line
                x1={margin.left}
                x2={width - margin.right}
                y1={y}
                y2={y}
                stroke="hsl(var(--muted-foreground))"
                strokeDasharray="4 7"
                opacity={0.72}
              />
              <text
                x={width - margin.right - 6}
                y={y - 7}
                textAnchor="end"
                className="fill-slate-500 text-[11px] dark:fill-slate-400"
              >
                {grade.label} · {grade.value}%
              </text>
            </g>
          )
        })}

        {xTicks.map((tick) => {
          const x = scaleX(tick)
          return (
            <g key={`x-${tick}`}>
              <line
                x1={x}
                x2={x}
                y1={margin.top}
                y2={height - margin.bottom}
                className="stroke-slate-300/30 dark:stroke-slate-700/30"
              />
              <text
                x={x}
                y={height - margin.bottom + 23}
                textAnchor="middle"
                className="fill-slate-500 text-[11px] dark:fill-slate-400"
              >
                {formatX(xMetric, tick)}
              </text>
            </g>
          )
        })}

        <line
          x1={margin.left}
          x2={margin.left}
          y1={margin.top}
          y2={height - margin.bottom}
          className="stroke-slate-700 dark:stroke-slate-200"
        />
        <line
          x1={margin.left}
          x2={width - margin.right}
          y1={height - margin.bottom}
          y2={height - margin.bottom}
          className="stroke-slate-700 dark:stroke-slate-200"
        />

        <text
          x={margin.left + plotWidth / 2}
          y={height - 18}
          textAnchor="middle"
          className="fill-slate-700 text-[12px] font-medium dark:fill-slate-200"
        >
          {xOption.axisLabel}
        </text>
        <text
          transform={`translate(18 ${margin.top + plotHeight / 2}) rotate(-90)`}
          textAnchor="middle"
          className="fill-slate-700 text-[12px] font-medium dark:fill-slate-200"
        >
          {yOption.axisLabel} (%)
        </text>

        <g clipPath="url(#benchmark-plot-clip)">
          {models.map((model) => {
            const fixed = model.points.filter((point) => point.effort !== 'adaptive')
            const path = fixed
              .map((point, index) => {
                const x = scaleX(point[xMetric])
                const y = scaleY(point[yMetric])
                return `${index === 0 ? 'M' : 'L'} ${x} ${y}`
              })
              .join(' ')
            return (
              <path
                key={model.id}
                d={path}
                fill="none"
                stroke={model.color}
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )
          })}

          {models.flatMap((model) =>
            model.points.map((point) => {
              const active =
                activePoint?.modelId === model.id && activePoint.point.effort === point.effort
              const label = `${model.label}, ${pointLabel(point)} reasoning: ${point[yMetric].toFixed(2)} percent ${yOption.label}, ${formatX(xMetric, point[xMetric])} ${xOption.label}`
              return (
                <g
                  key={`${model.id}-${point.effort}`}
                  transform={`translate(${scaleX(point[xMetric])} ${scaleY(point[yMetric])})`}
                  className="cursor-pointer text-slate-950 outline-none dark:text-white"
                  role="button"
                  tabIndex={0}
                  aria-label={label}
                  onMouseEnter={() =>
                    setActivePoint({
                      modelId: model.id,
                      modelLabel: model.label,
                      color: model.color,
                      point,
                    })
                  }
                  onMouseLeave={() => setActivePoint(null)}
                  onFocus={() =>
                    setActivePoint({
                      modelId: model.id,
                      modelLabel: model.label,
                      color: model.color,
                      point,
                    })
                  }
                  onBlur={() => setActivePoint(null)}
                >
                  <circle r={15} fill="transparent" />
                  {active ? (
                    <circle r={11} fill="none" stroke={model.color} strokeWidth={2} opacity={0.5} />
                  ) : null}
                  <PointMark effort={point.effort} color={model.color} />
                </g>
              )
            })
          )}
        </g>

        {activePoint && activePosition ? (
          <g transform={`translate(${tooltipX} ${tooltipY})`} pointerEvents="none">
            <rect
              width={tooltipWidth}
              height={tooltipHeight}
              rx={12}
              fill="hsl(var(--popover))"
              stroke="hsl(var(--border))"
            />
            <circle cx={16} cy={19} r={4} fill={activePoint.color} />
            <text x={27} y={23} className="fill-popover-foreground text-[12px] font-medium">
              {activePoint.modelLabel} · {pointLabel(activePoint.point)}
            </text>
            <text x={14} y={48} className="fill-muted-foreground text-[11px]">
              {yOption.label}
            </text>
            <text
              x={tooltipWidth - 14}
              y={48}
              textAnchor="end"
              className="fill-popover-foreground text-[12px] font-medium"
            >
              {activePoint.point[yMetric].toFixed(2)}%
            </text>
            <text x={14} y={70} className="fill-muted-foreground text-[11px]">
              {xOption.label}
            </text>
            <text
              x={tooltipWidth - 14}
              y={70}
              textAnchor="end"
              className="fill-popover-foreground text-[12px] font-medium"
            >
              {formatX(xMetric, activePoint.point[xMetric])}
            </text>
            <text x={14} y={91} className="fill-muted-foreground text-[11px]">
              Not overmarked
            </text>
            <text
              x={tooltipWidth - 14}
              y={91}
              textAnchor="end"
              className="fill-popover-foreground text-[12px] font-medium"
            >
              {activePoint.point.notOvermarkedPct.toFixed(2)}%
            </text>
          </g>
        ) : null}
      </svg>
    </div>
  )
}

function AdaptiveMixChart({
  models,
  questionCount,
}: {
  models: BenchmarkModel[]
  questionCount: number
}) {
  const segmentClasses = {
    none: 'bg-slate-500 dark:bg-slate-400',
    low: 'bg-blue-500 dark:bg-blue-400',
    medium: 'bg-violet-500 dark:bg-violet-400',
  } as const

  return (
    <div className="space-y-6" role="img" aria-label="Adaptive reasoning distribution by model">
      {models
        .filter((model) => model.adaptiveQuestionMix)
        .map((model) => {
          const segments = (['none', 'low', 'medium'] as const).map((effort) => ({
            key: effort,
            label: effortLabels[effort],
            value: model.adaptiveQuestionMix?.[effort] ?? 0,
            tone: effort,
          }))

          return (
            <div key={model.id}>
              <div className="mb-2 flex items-end justify-between gap-4 text-sm">
                <span>
                  <span className="block font-medium text-slate-900 dark:text-slate-100">
                    {model.label}
                  </span>
                </span>
                <span className="shrink-0 text-xs text-slate-500 dark:text-slate-400">
                  {questionCount} questions
                </span>
              </div>
              <div className="flex h-9 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                {segments.map((segment) => (
                  <div
                    key={segment.key}
                    className={`flex items-center justify-center text-[11px] font-medium text-white dark:text-slate-950 ${segmentClasses[segment.tone]}`}
                    style={{ width: `${segment.value}%` }}
                    aria-label={`${segment.label} ${segment.value.toFixed(1)} percent`}
                    title={`${segment.label}: ${segment.value.toFixed(1)}%`}
                  >
                    {segment.value >= 8 ? `${segment.value.toFixed(1)}%` : null}
                  </div>
                ))}
              </div>
            </div>
          )
        })}
      <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-600 dark:text-slate-300">
        <span className="inline-flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-slate-500 dark:bg-slate-400" />
          None
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-blue-500 dark:bg-blue-400" />
          Low
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-violet-500 dark:bg-violet-400" />
          Medium
        </span>
      </div>
    </div>
  )
}

export default function Benchmarks({ onNavigate }: BenchmarksProps) {
  const [level, setLevel] = useState<BenchmarkLevel>('all')
  const [xMetric, setXMetric] = useState<XMetric>('costUsd')
  const [yMetric, setYMetric] = useState<YMetric>('exactMatchPct')
  const [zeroBased, setZeroBased] = useState(false)
  const dataset = markingBenchmarksByLevel[level]
  const scopeLabel = levelOptions.find((option) => option.value === level)?.label ?? 'All'

  return (
    <div className="min-h-[100dvh]">
      <main className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 pb-24 pt-10 sm:px-6 sm:pt-16">
        <header className="flex flex-wrap items-start justify-between gap-5">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-[0.32em] text-slate-500 dark:text-slate-400">
              OpenAI marking benchmark
            </p>
            <h1 className="mt-3 font-display text-3xl text-slate-900 dark:text-slate-100 sm:text-4xl">
              Accuracy, safety, speed, and cost
            </h1>
            <p className="mt-4 text-sm leading-7 text-slate-600 dark:text-slate-300 sm:text-base">
              Compare the evidence behind TensorPaper’s model choices. Lines show fixed reasoning;
              diamonds show one retrospectively selected route per whole question.
            </p>
          </div>
          <Button variant="ghost" className="rounded-full" onClick={() => onNavigate('/')}>
            <ArrowLeft className="h-4 w-4" />
            Back to TensorPaper
          </Button>
        </header>

        <div
          className="-my-4 mx-auto flex w-fit max-w-full flex-wrap items-center justify-center gap-1 rounded-3xl border border-slate-200 bg-white/75 p-1 shadow-sm dark:border-slate-700 dark:bg-slate-900/75 sm:rounded-full"
          role="tablist"
          aria-label="Qualification level"
        >
          {levelOptions.map((option) => (
            <button
              key={option.value}
              type="button"
              role="tab"
              aria-selected={level === option.value}
              onClick={() => setLevel(option.value)}
              className={`rounded-full px-2.5 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950 sm:px-3 ${
                level === option.value
                  ? 'bg-slate-900 text-white shadow-sm dark:bg-slate-100 dark:text-slate-950'
                  : 'text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>

        <section
          role="tabpanel"
          aria-label={`${scopeLabel} benchmark results`}
          className="rounded-[32px] border border-slate-200/80 bg-white/90 p-4 shadow-sm backdrop-blur dark:border-slate-700/60 dark:bg-slate-900/85 sm:p-7"
        >
          <div className="flex flex-wrap items-end justify-between gap-5">
            <div>
              <h2 className="font-display text-2xl text-slate-900 dark:text-slate-100">
                {scopeLabel} marking performance
              </h2>
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                Hover or focus a point for its exact values.
              </p>
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <label className="grid gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                Score
                <select
                  aria-label="Score metric"
                  value={yMetric}
                  onChange={(event) => setYMetric(event.target.value as YMetric)}
                  className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 shadow-sm outline-none focus:ring-2 focus:ring-slate-400 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {yOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                X axis
                <select
                  aria-label="X axis"
                  value={xMetric}
                  onChange={(event) => setXMetric(event.target.value as XMetric)}
                  className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 shadow-sm outline-none focus:ring-2 focus:ring-slate-400 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {xOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-9 w-9 rounded-lg bg-transparent shadow-none"
                      aria-label={
                        zeroBased ? 'Focus chart on results' : 'Show zero-based perspective'
                      }
                      aria-pressed={zeroBased}
                      onClick={() => setZeroBased((current) => !current)}
                    >
                      {zeroBased ? (
                        <ScanSearch className="h-4 w-4" />
                      ) : (
                        <Scaling className="h-4 w-4" />
                      )}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>
                    {zeroBased ? 'Focus on results' : 'Start both axes at zero'}
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap gap-x-6 gap-y-3 text-sm">
            {dataset.models.map((model) => (
              <span
                key={model.id}
                className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-200"
              >
                <span className="h-3 w-3 rounded-full" style={{ backgroundColor: model.color }} />
                {model.label}
              </span>
            ))}
            <span className="inline-flex items-center gap-2 text-slate-500 dark:text-slate-400">
              <span className="h-3 w-3 rotate-45 border border-current" />
              Adaptive
            </span>
          </div>

          <div className="mt-2">
            <PerformanceChart
              models={dataset.models}
              scopeLabel={scopeLabel}
              xMetric={xMetric}
              yMetric={yMetric}
              zeroBased={zeroBased}
            />
          </div>
        </section>

        <section className="rounded-[28px] border border-slate-200/80 bg-white/85 p-6 shadow-sm dark:border-slate-700/60 dark:bg-slate-900/80 sm:p-8">
          <h2 className="font-display text-2xl text-slate-900 dark:text-slate-100">
            Adaptive reasoning mix
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
            Percentage of {scopeLabel} question IDs routed to each reasoning effort. Every row adds
            to 100%.
          </p>
          <div className="mt-7">
            <AdaptiveMixChart models={dataset.models} questionCount={dataset.meta.questionCount} />
          </div>
        </section>

        <section className="border-t border-slate-200/80 pt-10 dark:border-slate-700/60">
          <div className="max-w-3xl">
            <h2 className="font-display text-3xl text-slate-900 dark:text-slate-100">
              Benchmark methodology
            </h2>
            <p className="mt-4 text-sm leading-7 text-slate-600 dark:text-slate-300 sm:text-base">
              The benchmark compares marking decisions, not general model intelligence. It tests
              whether each model awards the same mark as the expected mark, avoids overmarking, and
              does so consistently across different Scottish qualification levels and reasoning
              settings.
            </p>
          </div>

          <section className="mt-10">
            <div className="max-w-3xl">
              <h3 className="font-display text-2xl text-slate-900 dark:text-slate-100">
                How synthetic answers were created
              </h3>
              <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-300">
                2,160 candidate answers span every target mark from zero to each question's maximum.
                A three-mark question therefore has answers expected to score 0, 1, 2 and 3.
              </p>
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <article className="rounded-2xl border border-slate-200/80 bg-white/75 p-5 shadow-sm dark:border-slate-700/60 dark:bg-slate-900/55">
                <Sparkles className="h-5 w-5 text-violet-600 dark:text-violet-300" />
                <h4 className="mt-3 font-semibold text-slate-900 dark:text-slate-100">
                  Generation context
                </h4>
                <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
                  GPT-5.4 with high reasoning received all available JSON plus the relevant
                  question-paper and marking-instruction PDF images. It generated one answer for
                  every possible mark and explained why each answer should receive that mark.
                </p>
              </article>

              <article className="rounded-2xl border border-slate-200/80 bg-white/75 p-5 shadow-sm dark:border-slate-700/60 dark:bg-slate-900/55">
                <EyeOff className="h-5 w-5 text-blue-600 dark:text-blue-300" />
                <h4 className="mt-3 font-semibold text-slate-900 dark:text-slate-100">
                  Fair test boundary
                </h4>
                <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
                  The marking models did not receive the PDF images or generation feedback. They
                  used the same V3 prompt and qualification marking instructions, once at none, low
                  and medium reasoning for each answer.
                </p>
              </article>

              <article className="rounded-2xl border border-slate-200/80 bg-white/75 p-5 shadow-sm dark:border-slate-700/60 dark:bg-slate-900/55">
                <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-300" />
                <h4 className="mt-3 font-semibold text-slate-900 dark:text-slate-100">
                  Why synthetic data
                </h4>
                <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
                  This avoided student data-protection issues and the time and difficulty of
                  collecting a balanced range of answer quality without exposing marking
                  instructions or encouraging cheating.
                </p>
              </article>

              <article className="rounded-2xl border border-slate-200/80 bg-white/75 p-5 shadow-sm dark:border-slate-700/60 dark:bg-slate-900/55">
                <Clock3 className="h-5 w-5 text-amber-600 dark:text-amber-300" />
                <h4 className="mt-3 font-semibold text-slate-900 dark:text-slate-100">
                  Cost and time limits
                </h4>
                <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
                  Only one answer was generated per possible mark, and each model/reasoning setting
                  marked it once. Multiple independent answers and repeated marking runs would give
                  stronger evidence but were not practical for this benchmark.
                </p>
              </article>
            </div>
          </section>

          <div className="mt-10 border-t border-slate-200/80 pt-8 dark:border-slate-700/60">
            <h3 className="font-display text-2xl text-slate-900 dark:text-slate-100">
              How marking performance was measured
            </h3>
            <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-600 dark:text-slate-300">
              The same controlled process was used for every model and reasoning setting. These four
              stages explain the coverage, scoring, test conditions and adaptive comparison.
            </p>
          </div>

          <div className="mt-6 grid auto-rows-fr gap-4 md:grid-cols-2">
            <article className="h-full rounded-2xl border border-slate-200/80 bg-white/75 p-5 shadow-sm dark:border-slate-700/60 dark:bg-slate-900/55">
              <div className="flex items-start gap-4">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-900 text-sm font-semibold text-white dark:bg-slate-100 dark:text-slate-950">
                  1
                </span>
                <div>
                  <h3 className="font-display text-xl text-slate-900 dark:text-slate-100">
                    Papers and question coverage
                  </h3>
                  <p className="mt-3 text-sm leading-7 text-slate-600 dark:text-slate-300">
                    The dataset contains 15 Computing Science papers: 2022, 2023, 2024, 2025 and the
                    specimen paper at National 5, Higher and Advanced Higher. Their 735 question IDs
                    cover all three qualification levels. Each question has a synthetic answer for
                    every possible mark from zero to its maximum, giving 2,160 answers in total.
                  </p>
                </div>
              </div>
            </article>

            <article className="h-full rounded-2xl border border-slate-200/80 bg-white/75 p-5 shadow-sm dark:border-slate-700/60 dark:bg-slate-900/55">
              <div className="flex items-start gap-4">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-900 text-sm font-semibold text-white dark:bg-slate-100 dark:text-slate-950">
                  2
                </span>
                <div>
                  <h3 className="font-display text-xl text-slate-900 dark:text-slate-100">
                    Scores, tokens, time and cost
                  </h3>
                  <p className="mt-3 text-sm leading-7 text-slate-600 dark:text-slate-300">
                    Exact match means awarded mark equals expected mark. Mark-weighted accuracy is
                    100 × (1 − sum of absolute marks off ÷ sum of expected marks). Under- and
                    overmarks never cancel: one of each is two marks off. A three-mark question's
                    four answers contribute 0 + 1 + 2 + 3 = 6 expected marks. Tokens are averaged
                    per question ID, time is the saved median, and cost uses recorded token usage.
                  </p>
                </div>
              </div>
            </article>

            <article className="h-full rounded-2xl border border-slate-200/80 bg-white/75 p-5 shadow-sm dark:border-slate-700/60 dark:bg-slate-900/55">
              <div className="flex items-start gap-4">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-900 text-sm font-semibold text-white dark:bg-slate-100 dark:text-slate-950">
                  3
                </span>
                <div>
                  <h3 className="font-display text-xl text-slate-900 dark:text-slate-100">
                    Controlled marking conditions
                  </h3>
                  <p className="mt-3 text-sm leading-7 text-slate-600 dark:text-slate-300">
                    Every model and reasoning setting received the same V3 prompt and qualification
                    marking instructions. They did not receive the generation PDF images or feedback
                    and had no web search, external tools or code execution. Diagram responses used
                    PlantUML, so the benchmark contains no generated image answers. Each setting
                    marked every synthetic answer once.
                  </p>
                </div>
              </div>
            </article>

            <article className="h-full rounded-2xl border border-slate-200/80 bg-white/75 p-5 shadow-sm dark:border-slate-700/60 dark:bg-slate-900/55">
              <div className="flex items-start gap-4">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-900 text-sm font-semibold text-white dark:bg-slate-100 dark:text-slate-950">
                  4
                </span>
                <div>
                  <h3 className="font-display text-xl text-slate-900 dark:text-slate-100">
                    Question demand and adaptive reasoning
                  </h3>
                  <p className="mt-3 text-sm leading-7 text-slate-600 dark:text-slate-300">
                    None, low and medium reasoning are compared for every answer to a question. The
                    policy selects the lowest effort where every answer is exact; otherwise it
                    prioritises no overmarks, then fewer overmarks, lower absolute error and lower
                    reasoning. A-type and C-type questions show why effort varies, while short exact
                    answers test whether a model can avoid unnecessary reinterpretation.
                  </p>
                </div>
              </div>
            </article>
          </div>

          <aside className="mt-10 border-l-2 border-slate-300 pl-5 dark:border-slate-600">
            <h3 className="font-display text-xl text-slate-900 dark:text-slate-100">
              Simple exact responses still need adaptive reasoning
            </h3>
            <p className="mt-3 max-w-4xl text-sm leading-7 text-slate-600 dark:text-slate-300">
              Exact-answer questions are an important stress test because strict marking leaves
              little room for an apparently reasonable reinterpretation. A model can reject a
              concise correct response, infer an extra requirement or accept an answer that only
              sounds equivalent. More reasoning is useful for some of these questions, while for
              others it introduces unnecessary reinterpretation. The adaptive comparison tests all
              score-level answers to each question before selecting its reasoning effort.
            </p>
          </aside>

          <aside className="mt-8 border-l-2 border-slate-300 pl-5 dark:border-slate-600">
            <h3 className="font-display text-xl text-slate-900 dark:text-slate-100">
              Potential future improvement
            </h3>
            <p className="mt-3 max-w-4xl text-sm leading-7 text-slate-600 dark:text-slate-300">
              With much higher API usage, a stronger orchestrating model could learn from many
              answers to the same question and produce better subquestion-specific marking guides.
              That would require far more examples, time and cost.
            </p>
          </aside>
        </section>

        <footer className="flex flex-wrap items-start justify-between gap-5 border-t border-slate-200/80 pt-6 text-xs leading-6 text-slate-500 dark:border-slate-700/60 dark:text-slate-400">
          <p className="max-w-4xl">
            {scopeLabel} · {dataset.meta.paperCount} Computing Science papers ·{' '}
            {dataset.meta.questionCount} question IDs ·{' '}
            {dataset.meta.syntheticAnswerCount.toLocaleString('en-GB')} synthetic answers ·{' '}
            {benchmarkMeta.prompt} · evaluated {benchmarkMeta.runDate}. Adaptive results are a
            retrospective oracle upper bound and do not replace teacher verification or official
            marking instructions.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" className="rounded-full" asChild>
              <a
                href="/downloads/tensorpaper-high-level-stats-2026-07-16.csv"
                download="tensorpaper-high-level-stats-2026-07-16.csv"
              >
                <Download className="h-4 w-4" />
                Download results CSV
              </a>
            </Button>
            <Button
              variant="outline"
              className="rounded-full"
              onClick={() => void openExternalUrl(resultsRepositoryUrl)}
            >
              <Github className="h-4 w-4" />
              Full results and data
            </Button>
          </div>
        </footer>
      </main>
    </div>
  )
}
