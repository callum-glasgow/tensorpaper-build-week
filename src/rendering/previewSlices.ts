import type { PaperRegion } from '@/lib/types'

export type PreviewSlice = {
  page: number
  top: number
  bottom: number
  isInvalid: boolean
}

const clampPercent = (value: number) => Math.min(100, Math.max(0, value))

const normalizeRegion = (region: PaperRegion): PaperRegion | null => {
  if (
    !Number.isFinite(region.page) ||
    !Number.isFinite(region.top) ||
    !Number.isFinite(region.bottom)
  ) {
    return null
  }

  const normalizedPage = Math.trunc(region.page)
  if (normalizedPage < 1) {
    return null
  }

  const top = clampPercent(region.top)
  const bottom = clampPercent(region.bottom)

  return {
    page: normalizedPage,
    top: Math.min(top, bottom),
    bottom: Math.max(top, bottom),
  }
}

export const endpointsForRegions = (regions: PaperRegion[]) => {
  const normalizedRegions = regions
    .map(normalizeRegion)
    .filter((region): region is PaperRegion => region !== null)

  if (normalizedRegions.length === 0) {
    return null
  }

  let first = normalizedRegions[0]
  let last = normalizedRegions[0]

  for (const region of normalizedRegions) {
    if (region.page < first.page || (region.page === first.page && region.top < first.top)) {
      first = region
    }
    if (region.page > last.page || (region.page === last.page && region.bottom > last.bottom)) {
      last = region
    }
  }

  return {
    first: { page: first.page, top: first.top },
    last: { page: last.page, bottom: last.bottom },
  }
}

export const buildPreviewSlices = (regions: PaperRegion[]): PreviewSlice[] => {
  const endpoints = endpointsForRegions(regions)
  if (!endpoints) return []

  const { first, last } = endpoints

  if (first.page === last.page) {
    return [
      {
        page: first.page,
        top: first.top,
        bottom: last.bottom,
        isInvalid: last.bottom <= first.top,
      },
    ]
  }

  const slices: PreviewSlice[] = [
    {
      page: first.page,
      top: first.top,
      bottom: 100,
      isInvalid: 100 <= first.top,
    },
  ]

  for (let page = first.page + 1; page < last.page; page += 1) {
    slices.push({
      page,
      top: 0,
      bottom: 100,
      isInvalid: false,
    })
  }

  slices.push({
    page: last.page,
    top: 0,
    bottom: last.bottom,
    isInvalid: last.bottom <= 0,
  })

  return slices
}
