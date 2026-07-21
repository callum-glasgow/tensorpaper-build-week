import type { PaperJson, PaperRegion, PaperSubquestion } from '@/lib/types'
import type { State } from '@/rendering/core'

export type PreviewSelection = {
  mainId: string | null
  leafId: string | null
  regions: PaperRegion[]
  anchor?: { page: number; top: number }
}

export const shouldUseSubNav = (state: State) => {
  return state.useSubNav ?? true
}

export const getPreviewSelection = ({
  paperJson,
  state,
  activeLeafId,
}: {
  paperJson: PaperJson
  state: State
  activeLeafId: string | null
}): PreviewSelection => {
  if (!activeLeafId) {
    return { mainId: null, leafId: null, regions: [] }
  }

  const findFirstRegion = (subquestion: PaperSubquestion) => {
    const regions = subquestion.qp_bounds ?? []
    if (regions.length === 0) return null
    return regions.reduce((earliest, region) => {
      if (
        region.page < earliest.page ||
        (region.page === earliest.page && region.top < earliest.top)
      ) {
        return region
      }
      return earliest
    }, regions[0])
  }

  const findLastRegion = (subquestion: PaperSubquestion) => {
    const regions = subquestion.qp_bounds ?? []
    if (regions.length === 0) return null
    return regions.reduce((latest, region) => {
      if (
        region.page > latest.page ||
        (region.page === latest.page && region.bottom > latest.bottom)
      ) {
        return region
      }
      return latest
    }, regions[0])
  }

  for (const question of paperJson.questions ?? []) {
    const subquestions = question.subquestions ?? []
    const activeIndex = subquestions.findIndex(
      (subquestion) => subquestion.question_id === activeLeafId
    )
    const activeSub = activeIndex >= 0 ? subquestions[activeIndex] : undefined
    if (!activeSub) continue

    if (shouldUseSubNav(state)) {
      const activeTop = findFirstRegion(activeSub)
      if (activeIndex > 0 && subquestions.length > 0) {
        const firstSub = subquestions[0]
        const firstRegion = findFirstRegion(firstSub)
        const lastRegion = findLastRegion(activeSub)
        if (firstRegion && lastRegion) {
          return {
            mainId: question.question_id,
            leafId: activeLeafId,
            regions: [firstRegion, lastRegion],
            anchor: activeTop ? { page: activeTop.page, top: activeTop.top } : undefined,
          }
        }
      }
      return {
        mainId: question.question_id,
        leafId: activeLeafId,
        regions: activeSub.qp_bounds ?? [],
        anchor: activeTop ? { page: activeTop.page, top: activeTop.top } : undefined,
      }
    }

    const mergedRegions = subquestions.flatMap((subquestion) => subquestion.qp_bounds ?? [])
    return {
      mainId: question.question_id,
      leafId: activeLeafId,
      regions: mergedRegions,
      anchor: findFirstRegion(activeSub)
        ? {
            page: findFirstRegion(activeSub)!.page,
            top: findFirstRegion(activeSub)!.top,
          }
        : undefined,
    }
  }

  return { mainId: null, leafId: activeLeafId, regions: [] }
}
