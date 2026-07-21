import type { RunnerSelection } from '@/lib/types'
import { APP_DEEP_LINK_ORIGIN } from '@/shared/appLinks'

export type SelectionPathState = {
  subjectId: string | null
  levelId: string | null
  modeId: string | null
  paperId: string | null
}

const trimSlashes = (value: string) => value.replace(/^\/+|\/+$/g, '')

const decodeSegment = (value: string) => {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

const encodeSegment = (value: string) => encodeURIComponent(value.trim())

const toSelection = (segments: string[]): RunnerSelection | null => {
  if (segments.length !== 4) return null

  const [subjectId, levelId, modeId, paperId] = segments.map((segment) =>
    decodeSegment(segment).trim()
  )

  if (!subjectId || !levelId || !modeId || !paperId) return null

  return {
    subjectId,
    levelId,
    modeId,
    paperId,
  }
}

const parsePathSegments = (pathname: string) => {
  const normalized = trimSlashes(pathname)
  if (!normalized) return []
  return normalized.split('/').filter(Boolean)
}

const toSelectionPathState = (segments: string[]): SelectionPathState | null => {
  if (segments.length === 0 || segments.length > 4) return null

  const [subjectId, levelId, modeId, paperId] = segments.map((segment) =>
    decodeSegment(segment).trim()
  )

  if (!subjectId) return null
  if (segments.length >= 2 && !levelId) return null
  if (segments.length >= 3 && !modeId) return null
  if (segments.length >= 4 && !paperId) return null

  return {
    subjectId,
    levelId: levelId ?? null,
    modeId: modeId ?? null,
    paperId: paperId ?? null,
  }
}

export const encodeSelectionToPath = (selection: RunnerSelection) => {
  return [
    '',
    encodeSegment(selection.subjectId),
    encodeSegment(selection.levelId),
    encodeSegment(selection.modeId),
    encodeSegment(selection.paperId),
  ].join('/')
}

export const encodeSelectionStateToPath = (selection: SelectionPathState) => {
  const segments: string[] = []
  if (!selection.subjectId) return '/'
  segments.push(encodeSegment(selection.subjectId))
  if (!selection.levelId) return `/${segments.join('/')}`
  segments.push(encodeSegment(selection.levelId))
  if (!selection.modeId) return `/${segments.join('/')}`
  segments.push(encodeSegment(selection.modeId))
  if (!selection.paperId) return `/${segments.join('/')}`
  segments.push(encodeSegment(selection.paperId))
  return `/${segments.join('/')}`
}

export const encodeSelectionToRunnerPath = (selection: RunnerSelection) => {
  return `/paper${encodeSelectionToPath(selection)}`
}

export const encodeAppDeepLink = (path: string, search = '') => {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  const normalizedSearch = search ? (search.startsWith('?') ? search : `?${search}`) : ''

  return `${APP_DEEP_LINK_ORIGIN}${normalizedPath}${normalizedSearch}`
}

export const encodeSelectionToDeepLink = (selection: RunnerSelection) =>
  encodeAppDeepLink(encodeSelectionToRunnerPath(selection))

export const encodeQuestionToDeepLink = (selection: RunnerSelection, leafId: string) =>
  encodeAppDeepLink(
    encodeSelectionToRunnerPath(selection),
    encodeQuestionToSearch(leafId, { lock: true })
  )

export const decodeHomePathToSelection = (pathname: string): RunnerSelection | null => {
  const state = decodeHomePathToSelectionState(pathname)
  if (!state) return null
  if (!state.subjectId || !state.levelId || !state.modeId || !state.paperId) {
    return null
  }
  return {
    subjectId: state.subjectId,
    levelId: state.levelId,
    modeId: state.modeId,
    paperId: state.paperId,
  }
}

export const decodeHomePathToSelectionState = (pathname: string): SelectionPathState | null => {
  const segments = parsePathSegments(pathname)
  if (segments.length === 0) return null
  if (segments[0] === 'paper' || segments[0] === 'roadmap') return null
  return toSelectionPathState(segments)
}

export const decodeRunnerPathToSelection = (pathname: string): RunnerSelection | null => {
  const segments = parsePathSegments(pathname)
  if (segments[0] !== 'paper') return null
  return toSelection(segments.slice(1))
}

export const decodePathToSelection = (pathname: string): RunnerSelection | null =>
  decodeRunnerPathToSelection(pathname) ?? decodeHomePathToSelection(pathname)

export const encodeQuestionToSearch = (leafId: string, options?: { lock?: boolean }) => {
  const normalized = leafId.trim()
  if (!normalized) return ''
  const params = new URLSearchParams()
  params.set('q', normalized)
  if (options?.lock) {
    params.set('lock', '1')
  }
  const query = params.toString()
  return query ? `?${query}` : ''
}

export const decodeQuestionFromSearch = (search: string) => {
  const params = new URLSearchParams(search)
  const value = params.get('q')
  if (!value) return null
  const normalized = value.trim()
  return normalized.length > 0 ? normalized : null
}

export const decodeQuestionLockFromSearch = (search: string) => {
  const params = new URLSearchParams(search)
  const rawValue = params.get('lock')
  if (!rawValue) return false
  const normalized = rawValue.trim().toLowerCase()
  return normalized === '1' || normalized === 'true' || normalized === 'yes'
}
