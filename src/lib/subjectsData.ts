import { useCallback, useEffect, useState } from 'react'

import bundledData from '@/data/subjects.json'
import { isSubjectsData, type SubjectsData } from '@/lib/types'

const subjectsDataPayload: unknown = bundledData

if (!isSubjectsData(subjectsDataPayload)) {
  throw new Error('Bundled subjects data has an invalid schema.')
}

export const bundledSubjectsData: SubjectsData = subjectsDataPayload

let cachedSubjectsData = bundledSubjectsData
let loadSubjectsPromise: Promise<SubjectsData> | null = null

const readSubjectsResponse = async (response: Response) => {
  if (!response.ok) {
    throw new Error('Unable to load the subjects catalog.')
  }

  const payload = (await response.json()) as unknown
  if (!isSubjectsData(payload)) {
    throw new Error('Subjects catalog schema is invalid.')
  }

  cachedSubjectsData = payload
  return payload
}

export const getCachedSubjectsData = () => cachedSubjectsData

export const loadSubjectsData = async (options?: { force?: boolean }) => {
  if (!options?.force && loadSubjectsPromise) {
    return loadSubjectsPromise
  }

  loadSubjectsPromise = fetch('/catalog/subjects.json', {
    cache: options?.force ? 'no-store' : 'default',
  })
    .then(readSubjectsResponse)
    .catch((error) => {
      if (cachedSubjectsData) {
        return cachedSubjectsData
      }
      throw error
    })
    .finally(() => {
      loadSubjectsPromise = null
    })

  return loadSubjectsPromise
}

export const useSubjectsData = () => {
  const [data, setData] = useState<SubjectsData>(getCachedSubjectsData())
  const [error, setError] = useState<string | null>(null)
  const [isRefreshing, setIsRefreshing] = useState(false)

  const refresh = useCallback(async (force?: boolean) => {
    setIsRefreshing(true)
    try {
      const next = await loadSubjectsData({ force })
      setData(next)
      setError(null)
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load subjects data.')
    } finally {
      setIsRefreshing(false)
    }
  }, [])

  useEffect(() => {
    void refresh(false)
  }, [refresh])

  return {
    data,
    error,
    isRefreshing,
    refresh,
  }
}
