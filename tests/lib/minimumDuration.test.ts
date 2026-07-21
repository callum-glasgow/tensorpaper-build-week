import { describe, expect, test } from 'bun:test'

import { CONNECTION_TEST_MINIMUM_MS, withMinimumDuration } from '../../src/lib/minimumDuration'

describe('withMinimumDuration', () => {
  test('configures API-key tests to remain visible for at least 500ms', () => {
    expect(CONNECTION_TEST_MINIMUM_MS).toBe(500)
  })

  test('delays a fast result until the requested minimum duration', async () => {
    const startedAt = Date.now()
    await withMinimumDuration(Promise.resolve('ok'), 25)
    expect(Date.now() - startedAt).toBeGreaterThanOrEqual(20)
  })
})
