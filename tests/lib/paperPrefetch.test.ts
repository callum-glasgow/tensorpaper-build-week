import { afterEach, describe, expect, test } from 'bun:test'

import { clearPaperJsonCache } from '../../src/lib/paper'
import { prefetchLevelAssets, prefetchPaperAssets } from '../../src/lib/paperPrefetch'

const originalFetch = globalThis.fetch

const createDeferred = <T>() => {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((resolver) => {
    resolve = resolver
  })
  return { promise, resolve }
}

afterEach(() => {
  globalThis.fetch = originalFetch
  clearPaperJsonCache()
})

describe('paper prefetch', () => {
  test('prefetches a single paper in JSON -> QP -> MI order', async () => {
    const calls: string[] = []
    globalThis.fetch = async (input) => {
      const url = String(input)
      calls.push(url)
      if (url.endsWith('.json')) {
        return new Response(JSON.stringify({ level: 'H', paper: '2026', questions: [] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      }
      return new Response('ok', { status: 200 })
    }

    await prefetchPaperAssets({
      subjectId: 'CS_PREFETCH_SINGLE',
      levelId: 'H',
      paperId: '2026',
    })

    expect(calls).toEqual([
      '/CS_PREFETCH_SINGLE_JSON/CS_PREFETCH_SINGLE_H_2026.json',
      '/papers/CS_PREFETCH_SINGLE_H_2026_QP.pdf',
      '/papers/CS_PREFETCH_SINGLE_H_2026_MI.pdf',
    ])
  })

  test('prefetches level assets in strict phase order', async () => {
    const calls: string[] = []
    const json2024 = createDeferred<Response>()
    const json2025 = createDeferred<Response>()
    const qp2024 = createDeferred<Response>()
    const qp2025 = createDeferred<Response>()
    const waitForCalls = async (minimum: number) => {
      for (let index = 0; index < 20; index += 1) {
        if (calls.length >= minimum) return
        await new Promise((resolve) => setTimeout(resolve, 0))
      }
    }

    globalThis.fetch = async (input) => {
      const url = String(input)
      calls.push(url)

      switch (url) {
        case '/CS_PREFETCH_LEVEL_JSON/CS_PREFETCH_LEVEL_H_2024.json':
          return json2024.promise
        case '/CS_PREFETCH_LEVEL_JSON/CS_PREFETCH_LEVEL_H_2025.json':
          return json2025.promise
        case '/papers/CS_PREFETCH_LEVEL_H_2024_QP.pdf':
          return qp2024.promise
        case '/papers/CS_PREFETCH_LEVEL_H_2025_QP.pdf':
          return qp2025.promise
        case '/papers/CS_PREFETCH_LEVEL_H_2024_MI.pdf':
        case '/papers/CS_PREFETCH_LEVEL_H_2025_MI.pdf':
          return new Response('mi', { status: 200 })
        default:
          throw new Error(`Unexpected prefetch URL: ${url}`)
      }
    }

    const prefetchPromise = prefetchLevelAssets({
      subjectId: 'CS_PREFETCH_LEVEL',
      levelId: 'H',
      paperIds: ['2024', '2025'],
    })

    await Promise.resolve()
    expect(calls).toEqual([
      '/CS_PREFETCH_LEVEL_JSON/CS_PREFETCH_LEVEL_H_2024.json',
      '/CS_PREFETCH_LEVEL_JSON/CS_PREFETCH_LEVEL_H_2025.json',
    ])

    json2024.resolve(
      new Response(JSON.stringify({ level: 'H', paper: '2024', questions: [] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    )
    await Promise.resolve()
    expect(calls).toEqual([
      '/CS_PREFETCH_LEVEL_JSON/CS_PREFETCH_LEVEL_H_2024.json',
      '/CS_PREFETCH_LEVEL_JSON/CS_PREFETCH_LEVEL_H_2025.json',
    ])

    json2025.resolve(
      new Response(JSON.stringify({ level: 'H', paper: '2025', questions: [] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    )
    await waitForCalls(4)
    expect(calls).toEqual([
      '/CS_PREFETCH_LEVEL_JSON/CS_PREFETCH_LEVEL_H_2024.json',
      '/CS_PREFETCH_LEVEL_JSON/CS_PREFETCH_LEVEL_H_2025.json',
      '/papers/CS_PREFETCH_LEVEL_H_2024_QP.pdf',
      '/papers/CS_PREFETCH_LEVEL_H_2025_QP.pdf',
    ])

    qp2024.resolve(new Response('qp', { status: 200 }))
    await Promise.resolve()
    expect(calls).toEqual([
      '/CS_PREFETCH_LEVEL_JSON/CS_PREFETCH_LEVEL_H_2024.json',
      '/CS_PREFETCH_LEVEL_JSON/CS_PREFETCH_LEVEL_H_2025.json',
      '/papers/CS_PREFETCH_LEVEL_H_2024_QP.pdf',
      '/papers/CS_PREFETCH_LEVEL_H_2025_QP.pdf',
    ])

    qp2025.resolve(new Response('qp', { status: 200 }))
    await prefetchPromise

    expect(calls).toEqual([
      '/CS_PREFETCH_LEVEL_JSON/CS_PREFETCH_LEVEL_H_2024.json',
      '/CS_PREFETCH_LEVEL_JSON/CS_PREFETCH_LEVEL_H_2025.json',
      '/papers/CS_PREFETCH_LEVEL_H_2024_QP.pdf',
      '/papers/CS_PREFETCH_LEVEL_H_2025_QP.pdf',
      '/papers/CS_PREFETCH_LEVEL_H_2024_MI.pdf',
      '/papers/CS_PREFETCH_LEVEL_H_2025_MI.pdf',
    ])
  })

  test('deduplicates repeated paper IDs during level prefetch', async () => {
    const calls: string[] = []
    globalThis.fetch = async (input) => {
      const url = String(input)
      calls.push(url)
      if (url.endsWith('.json')) {
        return new Response(JSON.stringify({ level: 'H', paper: '2027', questions: [] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      }
      return new Response('ok', { status: 200 })
    }

    await prefetchLevelAssets({
      subjectId: 'CS_PREFETCH_DEDUPE',
      levelId: 'H',
      paperIds: ['2027', '2027'],
    })

    expect(calls).toEqual([
      '/CS_PREFETCH_DEDUPE_JSON/CS_PREFETCH_DEDUPE_H_2027.json',
      '/papers/CS_PREFETCH_DEDUPE_H_2027_QP.pdf',
      '/papers/CS_PREFETCH_DEDUPE_H_2027_MI.pdf',
    ])
  })
})
