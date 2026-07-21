import '../setup/dom'

import { afterEach, describe, expect, mock, test } from 'bun:test'
import { cleanup, render, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { SelectionSummaryCard } from '../../src/components/SelectionSummaryCard'

const createProps = (overrides?: Partial<Parameters<typeof SelectionSummaryCard>[0]>) => ({
  subject: 'Computing Science',
  level: 'Higher',
  mode: 'Full paper',
  paper: '2024',
  shareUrl: 'tensorpaper://app/paper/CS/H/fullpaper/2024',
  onCopyLink: mock(async () => true),
  onStart: mock(() => {}),
  ...overrides,
})

afterEach(() => {
  cleanup()
})

describe('SelectionSummaryCard', () => {
  test('changes copy button to a tick for one second after a successful copy', async () => {
    const view = render(<SelectionSummaryCard {...createProps()} />)
    const user = userEvent.setup({ document: view.container.ownerDocument })

    await user.click(view.getByRole('button', { name: 'Copy link' }))

    await waitFor(() => {
      expect(view.getByRole('button', { name: 'Link copied' })).toBeTruthy()
    })

    await waitFor(
      () => {
        expect(view.getByRole('button', { name: 'Copy link' })).toBeTruthy()
      },
      { timeout: 1500 }
    )
  })

  test('keeps copy icon when copying fails', async () => {
    const view = render(
      <SelectionSummaryCard
        {...createProps({
          onCopyLink: mock(async () => false),
        })}
      />
    )
    const user = userEvent.setup({ document: view.container.ownerDocument })

    await user.click(view.getByRole('button', { name: 'Copy link' }))

    expect(view.getByRole('button', { name: 'Copy link' })).toBeTruthy()
    expect(view.queryByRole('button', { name: 'Link copied' })).toBeNull()
  })
})
