export type Bound = {
  page: number
  topPct?: number
  bottomPct?: number
}

export type Slice = {
  id: string
  pageNumber: number
  topPct: number
  bottomPct: number
}

const clampPct = (value: number) => (Number.isNaN(value) ? 0 : Math.max(0, Math.min(100, value)))

export const buildSlices = (
  start: { page: number; topPct: number },
  end: { page: number; bottomPct: number },
  idPrefix: string
): Slice[] => {
  if (!Number.isFinite(start.page) || !Number.isFinite(end.page)) return []
  if (start.page > end.page) return []

  const firstTop = clampPct(start.topPct)
  const lastBottom = clampPct(end.bottomPct)

  if (start.page === end.page) {
    return [
      {
        id: `${idPrefix}-p${start.page}`,
        pageNumber: start.page,
        topPct: firstTop,
        bottomPct: lastBottom,
      },
    ]
  }

  const slices: Slice[] = [
    {
      id: `${idPrefix}-p${start.page}`,
      pageNumber: start.page,
      topPct: firstTop,
      bottomPct: 100,
    },
  ]

  for (let page = start.page + 1; page < end.page; page += 1) {
    slices.push({
      id: `${idPrefix}-p${page}`,
      pageNumber: page,
      topPct: 0,
      bottomPct: 100,
    })
  }

  slices.push({
    id: `${idPrefix}-p${end.page}`,
    pageNumber: end.page,
    topPct: 0,
    bottomPct: lastBottom,
  })

  return slices
}
