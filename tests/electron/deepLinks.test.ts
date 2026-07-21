import { describe, expect, test } from 'bun:test'

import { findDeepLinkArg, normalizeDeepLinkUrl, resolveAppUrl } from '../../electron/deepLinks'

describe('Electron deep links', () => {
  test('resolves app URLs against the custom scheme and host', () => {
    expect(resolveAppUrl()).toBe('tensorpaper://app/')
    expect(resolveAppUrl('paper/CS/H/fullpaper/2024')).toBe(
      'tensorpaper://app/paper/CS/H/fullpaper/2024'
    )
    expect(resolveAppUrl('/paper/CS/H/fullpaper/2024?q=7&lock=1')).toBe(
      'tensorpaper://app/paper/CS/H/fullpaper/2024?q=7&lock=1'
    )
  })

  test('normalizes valid paper and locked question links without adding private state', () => {
    expect(normalizeDeepLinkUrl('tensorpaper://app/paper/CS/N5/fullpaper/2025')).toBe(
      'tensorpaper://app/paper/CS/N5/fullpaper/2025'
    )
    expect(
      normalizeDeepLinkUrl('tensorpaper://app/paper/CS/H/exam%20prep/2024?q=7%28b%29%28i%29&lock=1')
    ).toBe('tensorpaper://app/paper/CS/H/exam%20prep/2024?q=7%28b%29%28i%29&lock=1')
  })

  test('rejects web links, wrong custom hosts, and malformed links', () => {
    expect(
      normalizeDeepLinkUrl('https://tensorpaper.pages.dev/paper/CS/H/fullpaper/2024')
    ).toBeNull()
    expect(normalizeDeepLinkUrl('tensorpaper://paper/CS/H/fullpaper/2024')).toBeNull()
    expect(normalizeDeepLinkUrl('tensorpaper://example/paper/CS/H/fullpaper/2024')).toBeNull()
    expect(normalizeDeepLinkUrl('not a url')).toBeNull()
  })

  test('finds the app link argument passed by the operating system', () => {
    const argv = [
      '/Applications/TensorPaper.app/Contents/MacOS/TensorPaper',
      '--some-electron-flag',
      'tensorpaper://app/paper/CS/AH/fullpaper/2023?q=1&lock=1',
    ]

    expect(findDeepLinkArg(argv)).toBe('tensorpaper://app/paper/CS/AH/fullpaper/2023?q=1&lock=1')
    expect(findDeepLinkArg(['app', 'https://tensorpaper.pages.dev/CS/H/fullpaper/2024'])).toBeNull()
  })
})
