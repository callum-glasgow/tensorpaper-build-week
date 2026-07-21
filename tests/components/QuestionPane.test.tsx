import '../setup/dom'

import { afterEach, beforeAll, describe, expect, mock, test } from 'bun:test'
import { cleanup, render, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import path from 'node:path'
import { useState } from 'react'

import type { LeafQuestion, RunnerSelection } from '../../src/lib/types'

const mockMarkingInstructionsModule = () => ({
  MarkingInstructionsPane: () => <div data-testid="marking-instructions-pane" />,
})

mock.module('@/components/MarkingInstructionsPane', mockMarkingInstructionsModule)
const markingInstructionsAbsPath = path.resolve(
  process.cwd(),
  'src/components/MarkingInstructionsPane.tsx'
)
mock.module(markingInstructionsAbsPath, mockMarkingInstructionsModule)

let QuestionPane: typeof import('../../src/components/QuestionPane').QuestionPane

beforeAll(async () => {
  const module = await import('../../src/components/QuestionPane')
  QuestionPane = module.QuestionPane
})

const selection: RunnerSelection = {
  subjectId: 'CS',
  levelId: 'H',
  modeId: 'fullpaper',
  paperId: '2024',
}

const question: LeafQuestion = {
  levelId: 'H',
  mainId: 'Q1',
  leafId: '1a',
  questionNumber: 1,
  questionText: 'Explain one benefit of input validation.',
  maxMark: 2,
  qpBounds: [{ page: 1, top: 10, bottom: 25 }],
  miBounds: [],
}

const createProps = (overrides?: Partial<Parameters<typeof QuestionPane>[0]>) => ({
  question,
  index: 0,
  total: 10,
  answer: '',
  selection,
  userId: 'user-1',
  onAnswerChange: mock(() => {}),
  onSubmit: mock(() => {}),
  onSubmissionStart: mock(() => {}),
  onSubmissionComplete: mock(() => {}),
  onVerificationChange: mock(() => {}),
  onPrev: mock(() => {}),
  onNext: mock(() => {}),
  onFinish: mock(() => {}),
  hasPrev: false,
  hasNext: true,
  submission: { status: 'idle' as const },
  ...overrides,
})

const inferenceStatus = {
  mode: 'openai_api' as const,
  label: 'OpenAI API',
  detail: 'gpt-5.6-luna, API key saved',
  warning: 'Sends question, marking instructions and student answer to OpenAI.',
  available: true,
  canGenerate: true,
  keySource: 'saved' as const,
  codexCli: null,
}

afterEach(() => {
  cleanup()
})

describe('QuestionPane', () => {
  test('renders question text and disables submit when there is no answer', () => {
    const view = render(<QuestionPane {...createProps()} />)

    expect(view.getByText('Explain one benefit of input validation.')).toBeTruthy()
    const submitButton = view.getByRole('button', { name: /submit answer/i })
    expect((submitButton as HTMLButtonElement).disabled).toBe(true)
  })

  test('calls onAnswerChange when typing in the answer textarea', async () => {
    const onAnswerChange = mock(() => {})

    const Harness = () => {
      const [value, setValue] = useState('')
      return (
        <QuestionPane
          {...createProps({
            answer: value,
            onAnswerChange: (next) => {
              onAnswerChange(next)
              setValue(next)
            },
          })}
        />
      )
    }

    const view = render(<Harness />)
    const user = userEvent.setup({ document: view.container.ownerDocument })

    const textarea = view.getByLabelText('Your answer')
    await user.type(textarea, 'Test Answer')

    expect(onAnswerChange.mock.calls.length).toBeGreaterThan(0)
    expect(onAnswerChange.mock.calls.at(-1)?.[0]).toBe('Test Answer')
  })

  test('starts submission flow when submit is clicked', async () => {
    const onSubmit = mock(() => {})
    const onSubmissionStart = mock(() => {})

    const view = render(
      <QuestionPane
        {...createProps({
          answer: 'Some answer',
          userId: null,
          onSubmit,
          onSubmissionStart,
        })}
      />
    )
    const user = userEvent.setup({ document: view.container.ownerDocument })

    await user.click(view.getByRole('button', { name: /submit answer/i }))

    await waitFor(() => {
      expect(onSubmit.mock.calls.length).toBe(1)
      expect(onSubmissionStart.mock.calls.length).toBe(1)
    })

    const payload = onSubmissionStart.mock.calls[0]?.[0] as
      | { leafId: string; startedAt: number }
      | undefined
    expect(payload?.leafId).toBe('1a')
    expect(typeof payload?.startedAt).toBe('number')
  })

  test('shows loading state while submission is in progress', () => {
    const view = render(
      <QuestionPane
        {...createProps({
          answer: 'Some answer',
          submission: { status: 'loading' },
        })}
      />
    )

    expect(view.getByText('Grading your answer...')).toBeTruthy()
    const cowReading = view.getByAltText('Cow reading')
    expect(cowReading.getAttribute('aria-hidden')).toBe('false')
  })

  test('locks the answer textarea after submit by default', async () => {
    const loadingView = render(
      <QuestionPane
        {...createProps({
          answer: 'Some answer',
          submission: { status: 'loading' },
        })}
      />
    )

    await waitFor(() => {
      expect((loadingView.getByLabelText('Your answer') as HTMLTextAreaElement).readOnly).toBe(true)
    })
    cleanup()

    const doneView = render(
      <QuestionPane
        {...createProps({
          answer: 'Some answer',
          submission: {
            status: 'done',
            estimatedMark: 1,
            feedback: 'Good answer.',
          },
        })}
      />
    )

    await waitFor(() => {
      expect((doneView.getByLabelText('Your answer') as HTMLTextAreaElement).readOnly).toBe(true)
    })
  })

  test('allows answer edits after submit when answer locking is off', async () => {
    const view = render(
      <QuestionPane
        {...createProps({
          answer: 'Some answer',
          lockAnswerAfterSubmit: false,
          submission: {
            status: 'done',
            estimatedMark: 1,
            feedback: 'Good answer.',
          },
        })}
      />
    )

    await waitFor(() => {
      expect((view.getByLabelText('Your answer') as HTMLTextAreaElement).readOnly).toBe(false)
    })
  })

  test('shows current inference before feedback is available', async () => {
    const idleView = render(
      <QuestionPane
        {...createProps({
          inferenceStatus,
          submission: { status: 'idle' },
        })}
      />
    )

    await waitFor(() => {
      expect(idleView.getByText('Current inference')).toBeTruthy()
    })
    cleanup()

    const loadingView = render(
      <QuestionPane
        {...createProps({
          answer: 'Some answer',
          inferenceStatus,
          submission: { status: 'loading' },
        })}
      />
    )

    await waitFor(() => {
      expect(loadingView.getByText('Current inference')).toBeTruthy()
    })
  })

  test('starts dictation on the first click and resets after the user presses Escape', async () => {
    const previousDesktopBridge = window.tensorpaperDesktop
    const startDictation = mock(async () => ({
      started: true,
      message: 'macOS Dictation started.',
    }))
    window.tensorpaperDesktop = {
      isElectron: true,
      system: { startDictation, onEscapePressed: () => () => {} },
    } as Window['tensorpaperDesktop']

    const Harness = () => {
      const [value, setValue] = useState('Existing answer.')
      return (
        <QuestionPane
          {...createProps({
            answer: value,
            onAnswerChange: setValue,
            inferenceStatus,
            submission: { status: 'idle' },
          })}
        />
      )
    }

    try {
      const view = render(<Harness />)
      const user = userEvent.setup({ document: view.container.ownerDocument })
      await user.click(view.getByRole('button', { name: /dictate answer/i }))

      await waitFor(() => {
        expect(view.getByRole('button', { name: /press esc to stop/i })).toBeTruthy()
      })
      expect(startDictation).toHaveBeenCalledTimes(1)

      const textarea = view.getByLabelText('Your answer') as HTMLTextAreaElement
      expect(textarea.ownerDocument.activeElement).toBe(textarea)
      await user.type(textarea, ' Spoken addition. Edited afterwards.')
      expect((view.getByLabelText('Your answer') as HTMLTextAreaElement).value).toEndWith(
        'Edited afterwards.'
      )

      await user.keyboard('{Escape}')
      await waitFor(() => {
        expect(view.getByRole('button', { name: /dictate answer/i })).toBeTruthy()
      })
      expect(view.queryByRole('button', { name: /add audio/i })).toBeNull()
    } finally {
      window.tensorpaperDesktop = previousDesktopBridge
    }
  })

  test('offers editable text and dictation on the phone layout', () => {
    const view = render(
      <QuestionPane
        {...createProps({
          isPhoneLayout: true,
          inferenceStatus,
          submission: { status: 'idle' },
        })}
      />
    )

    expect(view.getByLabelText('Your answer')).toBeTruthy()
    expect(view.getByRole('button', { name: /dictate answer/i })).toBeTruthy()
    expect(view.queryByRole('button', { name: /add audio/i })).toBeNull()
  })

  test('hides current inference after mark feedback is available', async () => {
    const view = render(
      <QuestionPane
        {...createProps({
          answer: 'Some answer',
          inferenceStatus,
          submission: {
            status: 'done',
            estimatedMark: 1,
            feedback: 'Nice work overall. Next time include one extra point.',
          },
        })}
      />
    )

    await waitFor(() => {
      expect(view.queryByText('Current inference')).toBeNull()
      expect(view.queryByText('gpt-5.6-luna, API key saved')).toBeNull()
    })
  })

  test('renders feedback after a completed submission', async () => {
    const view = render(
      <QuestionPane
        {...createProps({
          answer: 'Some answer',
          submission: {
            status: 'done',
            estimatedMark: 1,
            feedback: 'Nice work overall. Next time include one extra point.',
          },
        })}
      />
    )

    await waitFor(() => {
      expect(view.getByText('Nice work overall. Next time include one extra point.')).toBeTruthy()
    })
  })

  test('thumbs up saves and removes human verification for the llm mark', async () => {
    const onVerificationChange = mock(() => {})
    const user = userEvent.setup()
    const view = render(
      <QuestionPane
        {...createProps({
          answer: 'Some answer',
          onVerificationChange,
          submission: {
            status: 'done',
            estimatedMark: 1,
            feedback: 'Good answer.',
          },
        })}
      />
    )

    await user.click(view.getByRole('button', { name: 'Verify LLM mark' }))

    expect(onVerificationChange).toHaveBeenCalledWith({
      leafId: '1a',
      verifiedMark: 1,
      verificationJustification: null,
      humanVerifiedAt: expect.any(Number),
      humanVerificationSource: 'thumbs_up',
    })

    cleanup()
    const removeView = render(
      <QuestionPane
        {...createProps({
          answer: 'Some answer',
          onVerificationChange,
          submission: {
            status: 'done',
            estimatedMark: 1,
            feedback: 'Good answer.',
            verifiedMark: 1,
            verificationJustification: null,
            humanVerifiedAt: Date.now(),
            humanVerificationSource: 'thumbs_up',
          },
        })}
      />
    )

    await user.click(removeView.getByRole('button', { name: 'Remove human verification' }))

    expect(onVerificationChange).toHaveBeenLastCalledWith({
      leafId: '1a',
      verifiedMark: null,
      verificationJustification: null,
      humanVerifiedAt: null,
      humanVerificationSource: null,
    })
  })

  test('flag dialog saves a manual verified mark with optional justification', async () => {
    const onVerificationChange = mock(() => {})
    const user = userEvent.setup()
    const view = render(
      <QuestionPane
        {...createProps({
          answer: 'Some answer',
          onVerificationChange,
          submission: {
            status: 'done',
            estimatedMark: 1,
            feedback: 'Good answer.',
          },
        })}
      />
    )

    await user.click(view.getByRole('button', { name: 'Set verified mark' }))
    await user.clear(view.getByPlaceholderText('0 to 2'))
    await user.type(view.getByPlaceholderText('0 to 2'), '2')
    await user.type(
      view.getByPlaceholderText('Optional reason for the verified mark.'),
      'Student answer deserves both marks.'
    )
    await user.click(view.getByRole('button', { name: 'Save' }))

    expect(onVerificationChange).toHaveBeenCalledWith({
      leafId: '1a',
      verifiedMark: 2,
      verificationJustification: 'Student answer deserves both marks.',
      humanVerifiedAt: expect.any(Number),
      humanVerificationSource: 'manual',
    })
  })
})
