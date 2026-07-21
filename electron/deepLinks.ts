import {
  APP_DEEP_LINK_HOST,
  APP_DEEP_LINK_ORIGIN,
  APP_DEEP_LINK_SCHEME,
} from '../src/shared/appLinks.js'

export const resolveAppUrl = (pathAndSearch = '/') => {
  const normalizedPath = pathAndSearch.startsWith('/') ? pathAndSearch : `/${pathAndSearch}`
  return `${APP_DEEP_LINK_ORIGIN}${normalizedPath}`
}

export const normalizeDeepLinkUrl = (rawUrl: string) => {
  try {
    const url = new URL(rawUrl)
    if (url.protocol !== `${APP_DEEP_LINK_SCHEME}:`) return null
    if (url.hostname !== APP_DEEP_LINK_HOST) return null

    const pathAndSearch = `${url.pathname || '/'}${url.search}${url.hash}`
    return resolveAppUrl(pathAndSearch)
  } catch {
    return null
  }
}

export const findDeepLinkArg = (argv: string[]) =>
  argv.find((arg) => normalizeDeepLinkUrl(arg) !== null) ?? null
