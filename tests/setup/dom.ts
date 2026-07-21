import { GlobalRegistrator } from '@happy-dom/global-registrator'

declare global {
  var __PASTPAPER_DOM_REGISTERED__: boolean | undefined
}

if (!globalThis.__PASTPAPER_DOM_REGISTERED__) {
  const originalRequest = globalThis.Request
  const originalResponse = globalThis.Response
  const originalHeaders = globalThis.Headers
  const originalFetch = globalThis.fetch
  const originalBlob = globalThis.Blob
  const originalFile = globalThis.File

  GlobalRegistrator.register()
  globalThis.__PASTPAPER_DOM_REGISTERED__ = true

  if (originalRequest) globalThis.Request = originalRequest
  if (originalResponse) globalThis.Response = originalResponse
  if (originalHeaders) globalThis.Headers = originalHeaders
  if (originalFetch) globalThis.fetch = originalFetch
  if (originalBlob) globalThis.Blob = originalBlob
  if (originalFile) globalThis.File = originalFile
}

if (!('ResizeObserver' in globalThis)) {
  class NoopResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  globalThis.ResizeObserver = NoopResizeObserver as typeof ResizeObserver
}

if (!('matchMedia' in globalThis)) {
  globalThis.matchMedia = (() => ({
    matches: false,
    media: '',
    onchange: null,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent: () => false,
  })) as typeof matchMedia
}
