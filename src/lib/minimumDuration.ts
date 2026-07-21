export const CONNECTION_TEST_MINIMUM_MS = 500

export const withMinimumDuration = async <T>(task: Promise<T>, minimumMs: number): Promise<T> => {
  const startedAt = Date.now()

  try {
    return await task
  } finally {
    const remainingMs = minimumMs - (Date.now() - startedAt)
    if (remainingMs > 0) {
      await new Promise<void>((resolve) => window.setTimeout(resolve, remainingMs))
    }
  }
}
