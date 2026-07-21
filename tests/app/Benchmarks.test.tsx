import '../setup/dom'

import { afterEach, describe, expect, mock, test } from 'bun:test'
import { cleanup, fireEvent, render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import Benchmarks from '../../src/app/Benchmarks'
import { markingBenchmarksByLevel } from '../../src/data/markingBenchmarks'

afterEach(() => cleanup())

describe('Benchmarks', () => {
  test('offers the benchmark CSV and full GitHub results in the footer', () => {
    const view = render(<Benchmarks onNavigate={() => {}} />)
    const downloadLink = view.getByRole('link', { name: 'Download results CSV' })
    const githubButton = view.getByRole('button', { name: 'Full results and data' })

    expect(downloadLink.getAttribute('href')).toBe(
      '/downloads/tensorpaper-high-level-stats-2026-07-16.csv'
    )
    expect(downloadLink.getAttribute('download')).toBe(
      'tensorpaper-high-level-stats-2026-07-16.csv'
    )
    expect(downloadLink.closest('footer')).not.toBeNull()
    expect(githubButton.closest('footer')).toBe(downloadLink.closest('footer'))

    const originalBridge = window.tensorpaperDesktop
    const openExternal = mock(async () => ({ ok: true }))
    window.tensorpaperDesktop = {
      isElectron: true,
      system: { openExternal },
    } as unknown as NonNullable<Window['tensorpaperDesktop']>
    try {
      fireEvent.click(githubButton)
      expect(openExternal).toHaveBeenCalledWith(
        'https://github.com/callum-glasgow/openai-sqa-marking-results'
      )
    } finally {
      window.tensorpaperDesktop = originalBridge
    }
  })

  test('adaptive distributions add up to 100 percent', () => {
    for (const dataset of Object.values(markingBenchmarksByLevel)) {
      for (const model of dataset.models) {
        const mix = model.adaptiveQuestionMix
        if (!mix) continue
        const total = Object.values(mix ?? {}).reduce((sum, value) => sum + value, 0)
        expect(total).toBeCloseTo(100, 4)
      }
    }
  })

  test('changes axes, exposes zero-based perspective, and shows point details', async () => {
    const view = render(<Benchmarks onNavigate={() => {}} />)
    const user = userEvent.setup({ document: view.container.ownerDocument })

    await user.selectOptions(view.getByLabelText('X axis'), 'outputTokensPerQuestion')
    expect((view.getByLabelText('X axis') as HTMLSelectElement).value).toBe(
      'outputTokensPerQuestion'
    )

    await user.click(view.getByRole('button', { name: 'Show zero-based perspective' }))
    expect(view.getByRole('button', { name: 'Focus chart on results' })).toBeTruthy()

    const adaptivePoint = view.getByRole('button', {
      name: /GPT-5.6 Luna, Adaptive reasoning/,
    })
    fireEvent.mouseEnter(adaptivePoint)
    expect(view.getByText('GPT-5.6 Luna · Adaptive')).toBeTruthy()
    expect(view.getByText('97.31%')).toBeTruthy()

    expect(view.getByRole('button', { name: /GPT-5.6 Terra, None reasoning/ })).toBeTruthy()
    expect(view.getByRole('button', { name: /GPT-5.6 Terra, Low reasoning/ })).toBeTruthy()
    expect(view.queryByRole('button', { name: /GPT-5.6 Terra, Adaptive reasoning/ })).toBeNull()
  })

  test('filters the full benchmark by qualification level', async () => {
    const view = render(<Benchmarks onNavigate={() => {}} />)
    const user = userEvent.setup({ document: view.container.ownerDocument })

    await user.click(view.getByRole('tab', { name: 'National 5' }))
    expect(view.getByRole('heading', { name: 'National 5 marking performance' })).toBeTruthy()
    expect(view.getByRole('tab', { name: 'National 5' }).getAttribute('aria-selected')).toBe('true')
    expect(view.getByText(/National 5 · 5 Computing Science papers/)).toBeTruthy()
    expect(
      view.getByRole('button', { name: /GPT-5.6 Luna, Adaptive reasoning: 98.39 percent/ })
    ).toBeTruthy()
    expect(view.queryByRole('heading', { name: 'What the evidence says' })).toBeNull()
    expect(view.getByRole('heading', { name: 'Benchmark methodology' })).toBeTruthy()
    expect(view.getByRole('heading', { name: 'How synthetic answers were created' })).toBeTruthy()
    expect(view.getByRole('heading', { name: 'How marking performance was measured' })).toBeTruthy()
    expect(view.queryByText('Synthetic dataset')).toBeNull()
    expect(view.queryByText('Benchmark evaluation')).toBeNull()
    expect(view.getByRole('heading', { name: 'Papers and question coverage' })).toBeTruthy()
    expect(view.getByRole('heading', { name: 'Scores, tokens, time and cost' })).toBeTruthy()
    expect(view.getByRole('heading', { name: 'Controlled marking conditions' })).toBeTruthy()
    expect(
      view.getByRole('heading', { name: 'Question demand and adaptive reasoning' })
    ).toBeTruthy()
    expect(view.getByText(/A-type and C-type questions show why effort varies/)).toBeTruthy()
    expect(
      view.getByText(/A three-mark question therefore has answers expected to score/)
    ).toBeTruthy()
    expect(view.getByText(/GPT-5.4 with high reasoning received all available JSON/)).toBeTruthy()
    expect(view.queryByText('GPT-5.4 · high reasoning')).toBeNull()
    expect(view.getByRole('heading', { name: 'Fair test boundary' })).toBeTruthy()
    expect(view.getByText(/did not receive the PDF images or generation feedback/)).toBeTruthy()
    expect(view.getByRole('heading', { name: 'Cost and time limits' })).toBeTruthy()
    expect(view.getByText(/Only one answer was generated per possible mark/)).toBeTruthy()
    expect(view.getByText(/each model\/reasoning setting marked it once/)).toBeTruthy()
    expect(view.getByText(/Diagram responses used PlantUML/)).toBeTruthy()
    expect(view.getByText(/had no web search, external tools or code execution/)).toBeTruthy()
    expect(view.getByText(/produce better subquestion-specific marking guides/)).toBeTruthy()
    expect(view.getByText(/Under- and overmarks never cancel/)).toBeTruthy()
    expect(
      view.getByText(/three-mark question's four answers contribute 0 \+ 1 \+ 2 \+ 3 = 6/)
    ).toBeTruthy()
    expect(view.queryByText('How to read the results')).toBeNull()
    expect(view.queryByText(/Sources:/)).toBeNull()
  })
})
