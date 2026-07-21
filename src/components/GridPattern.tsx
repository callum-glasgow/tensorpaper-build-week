'use client'

import React from 'react'

import { cn } from '@/lib/utils'

type GridPatternProps = React.SVGProps<SVGSVGElement> & {
  width?: number
  height?: number
  x?: number
  y?: number
  squares?: [number, number][]
  strokeDasharray?: string
}

export function GridPattern({
  width = 40,
  height = 40,
  x = -1,
  y = -1,
  strokeDasharray = '0',
  squares,
  className,
  ...props
}: GridPatternProps) {
  const id = React.useId()

  return (
    <svg
      aria-hidden="true"
      className={cn(
        'pointer-events-none fixed inset-x-0 -top-[10vh] h-[120vh] w-screen fill-slate-400/25 stroke-slate-400/25 dark:fill-white/5 dark:stroke-white/10',
        className
      )}
      {...props}
    >
      <defs>
        <pattern height={height} id={id} patternUnits="userSpaceOnUse" width={width} x={x} y={y}>
          <path d={`M.5 ${height}V.5H${width}`} fill="none" strokeDasharray={strokeDasharray} />
        </pattern>
      </defs>
      <rect fill={`url(#${id})`} height="100%" strokeWidth={0} width="100%" />
      {squares ? (
        <svg aria-label="Grid squares" className="overflow-visible" role="img" x={x} y={y}>
          {squares.map(([squareX, squareY], index) => (
            <rect
              height={height - 1}
              key={`${squareX}-${squareY}-${index}`}
              strokeWidth="0"
              width={width - 1}
              x={squareX * width + 1}
              y={squareY * height + 1}
            />
          ))}
        </svg>
      ) : null}
    </svg>
  )
}

export type { GridPatternProps }

export default GridPattern
