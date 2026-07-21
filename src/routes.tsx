/* eslint-disable react-refresh/only-export-components */
import {
  createRootRoute,
  createRoute,
  createRouter,
  useNavigate,
  useParams,
} from '@tanstack/react-router'
import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react'

import App from '@/App'
import { isRunnerSelection, type RunnerSelection } from '@/lib/types'

const Home = lazy(() => import('@/app/Home'))
const PaperRunner = lazy(() => import('@/app/PaperRunner'))
const Roadmap = lazy(() => import('@/app/Roadmap'))
const Benchmarks = lazy(() => import('@/app/Benchmarks'))

type StartPaperInput = {
  selection: RunnerSelection
  attemptId?: string | null
  openReview?: boolean
}

type RunnerNavigationState = {
  forceReviewAttemptId: string | null
  resumeAttemptId: string | null
}

const readStoredRunnerSelection = () => {
  const stored = sessionStorage.getItem('runnerSelection')
  if (!stored) return null
  try {
    const parsed = JSON.parse(stored) as unknown
    return isRunnerSelection(parsed) ? parsed : null
  } catch {
    return null
  }
}

const consumeRunnerNavigationState = (): RunnerNavigationState => {
  const resumeAttemptId = sessionStorage.getItem('runnerResumeAttemptId')
  const forceReviewAttemptId = sessionStorage.getItem('runnerForceReviewAttemptId')
  sessionStorage.removeItem('runnerResumeAttemptId')
  sessionStorage.removeItem('runnerForceReviewAttemptId')
  return {
    resumeAttemptId,
    forceReviewAttemptId,
  }
}

const useShellNavigate = () => {
  const navigate = useNavigate()
  return useCallback(
    (nextPath: string) => {
      const target = nextPath.trim() || '/'
      if (target === '/') {
        void navigate({ to: '/' })
        return
      }
      if (target === '/roadmap') {
        void navigate({ to: '/roadmap' })
        return
      }
      if (target === '/benchmarks') {
        void navigate({ to: '/benchmarks' })
        return
      }
      window.history.pushState(null, '', target)
      window.dispatchEvent(new PopStateEvent('popstate'))
    },
    [navigate]
  )
}

function RoutePending({ label }: { label: string }) {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center px-6">
      <div className="flex items-center rounded-full border border-white/70 bg-white/70 px-5 py-3 text-sm text-slate-700 shadow-sm backdrop-blur dark:border-white/10 dark:bg-slate-900/70 dark:text-slate-200">
        {label}
      </div>
    </div>
  )
}

function HomePage() {
  const navigate = useNavigate()
  const onNavigate = useShellNavigate()

  const onStartPaper = useCallback(
    ({ selection, attemptId, openReview }: StartPaperInput) => {
      sessionStorage.setItem('runnerSelection', JSON.stringify(selection))
      if (attemptId) {
        sessionStorage.setItem('runnerResumeAttemptId', attemptId)
      } else {
        sessionStorage.removeItem('runnerResumeAttemptId')
      }
      if (openReview && attemptId) {
        sessionStorage.setItem('runnerForceReviewAttemptId', attemptId)
      } else {
        sessionStorage.removeItem('runnerForceReviewAttemptId')
      }

      void navigate({
        to: '/paper/$subjectId/$levelId/$modeId/$paperId',
        params: selection,
      })
    },
    [navigate]
  )

  return (
    <Suspense fallback={<RoutePending label="Loading home..." />}>
      <Home onNavigate={onNavigate} onStartPaper={onStartPaper} />
    </Suspense>
  )
}

function RoadmapPage() {
  const onNavigate = useShellNavigate()
  return (
    <Suspense fallback={<RoutePending label="Loading roadmap..." />}>
      <Roadmap onNavigate={onNavigate} />
    </Suspense>
  )
}

function BenchmarksPage() {
  const onNavigate = useShellNavigate()
  return (
    <Suspense fallback={<RoutePending label="Loading benchmark results..." />}>
      <Benchmarks onNavigate={onNavigate} />
    </Suspense>
  )
}

function PaperIndexPage() {
  const onNavigate = useShellNavigate()
  const [navigationState] = useState(consumeRunnerNavigationState)
  const selection = readStoredRunnerSelection()

  return (
    <Suspense fallback={<RoutePending label="Loading paper..." />}>
      <PaperRunner
        onNavigate={onNavigate}
        selection={selection}
        resumeAttemptId={navigationState.resumeAttemptId}
        forceReviewAttemptId={navigationState.forceReviewAttemptId}
      />
    </Suspense>
  )
}

function PaperSelectionPage() {
  const onNavigate = useShellNavigate()
  const params = useParams({
    from: '/paper/$subjectId/$levelId/$modeId/$paperId',
  })
  const [navigationState] = useState(consumeRunnerNavigationState)
  const selection = useMemo<RunnerSelection>(
    () => ({
      subjectId: params.subjectId,
      levelId: params.levelId,
      modeId: params.modeId,
      paperId: params.paperId,
    }),
    [params.levelId, params.modeId, params.paperId, params.subjectId]
  )

  useEffect(() => {
    sessionStorage.setItem('runnerSelection', JSON.stringify(selection))
  }, [selection])

  return (
    <Suspense fallback={<RoutePending label="Loading paper..." />}>
      <PaperRunner
        onNavigate={onNavigate}
        selection={selection}
        resumeAttemptId={navigationState.resumeAttemptId}
        forceReviewAttemptId={navigationState.forceReviewAttemptId}
      />
    </Suspense>
  )
}

const rootRoute = createRootRoute({
  component: () => (
    <>
      <App />
    </>
  ),
})

const homeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: HomePage,
})

const homeSubjectRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/$subjectId',
  component: HomePage,
})

const homeLevelRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/$subjectId/$levelId',
  component: HomePage,
})

const homeModeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/$subjectId/$levelId/$modeId',
  component: HomePage,
})

const homePaperRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/$subjectId/$levelId/$modeId/$paperId',
  component: HomePage,
})

const roadmapRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/roadmap',
  component: RoadmapPage,
})

const benchmarksRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/benchmarks',
  component: BenchmarksPage,
})

const paperIndexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/paper',
  component: PaperIndexPage,
})

const paperRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/paper/$subjectId/$levelId/$modeId/$paperId',
  component: PaperSelectionPage,
})

const routeTree = rootRoute.addChildren([
  homeRoute,
  roadmapRoute,
  benchmarksRoute,
  paperIndexRoute,
  paperRoute,
  homeSubjectRoute,
  homeLevelRoute,
  homeModeRoute,
  homePaperRoute,
])

export const router = createRouter({
  routeTree,
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
