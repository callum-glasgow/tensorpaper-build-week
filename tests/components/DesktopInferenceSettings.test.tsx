import '../setup/dom'

import { afterEach, describe, expect, mock, test } from 'bun:test'
import { cleanup, render, within } from '@testing-library/react'

import { DesktopInferenceSettings } from '../../src/app/DesktopInferenceSettings'

const createProps = (
  overrides?: Partial<Parameters<typeof DesktopInferenceSettings>[0]>
): Parameters<typeof DesktopInferenceSettings>[0] => ({
  settings: {
    mode: 'openai_api',
    model: 'gpt-5.6-luna',
    reasoningEffort: 'medium',
    allowEnvironmentApiKey: true,
  },
  status: null,
  keyStatus: {
    savedConfigured: true,
    environmentAvailable: true,
    environmentPermission: true,
    activeSource: 'saved',
  },
  codexCliStatus: {
    installed: true,
    authenticated: true,
    authMethod: 'chatgpt',
    version: 'codex-cli 0.144.2',
    detail: 'Connected using ChatGPT.',
  },
  apiKeyInput: '',
  notice: null,
  testingSource: null,
  connectingCodex: false,
  onModeChange: mock(() => {}),
  onModelChange: mock(() => {}),
  onReasoningEffortChange: mock(() => {}),
  onApiKeyInputChange: mock(() => {}),
  onSaveApiKey: mock(() => {}),
  onClearApiKey: mock(() => {}),
  onTestSavedApiKey: mock(() => {}),
  onEnvironmentPermissionChange: mock(() => {}),
  onTestEnvironmentApiKey: mock(() => {}),
  onConnectCodexCli: mock(() => {}),
  onTestCodexCli: mock(() => {}),
  onRefresh: mock(() => {}),
  ...overrides,
})

afterEach(cleanup)

describe('DesktopInferenceSettings', () => {
  test('shows a saved-key result inside the saved-key card', () => {
    const view = render(
      <DesktopInferenceSettings
        {...createProps({
          notice: { tone: 'error', message: 'Incorrect API key.', scope: 'saved' },
        })}
      />
    )

    const savedCard = view.getByRole('region', { name: 'Your API key' })
    const environmentCard = view.getByRole('region', { name: 'Environment key permission' })
    expect(within(savedCard).getByRole('status').textContent).toContain('Incorrect API key.')
    expect(within(environmentCard).queryByText('Incorrect API key.')).toBeNull()
  })

  test('shows an animated testing state only on the active key button', () => {
    const view = render(
      <DesktopInferenceSettings {...createProps({ testingSource: 'environment' })} />
    )

    const environmentCard = view.getByRole('region', { name: 'Environment key permission' })
    const testingButton = within(environmentCard).getByRole('button', { name: 'Testing...' })
    expect((testingButton as HTMLButtonElement).disabled).toBe(true)
    expect(testingButton.querySelector('.animate-spin')).toBeTruthy()
    expect(view.getByRole('button', { name: 'Test saved key' })).toBeTruthy()
  })

  test('shows a Codex test result and animation inside the Codex card', () => {
    const view = render(
      <DesktopInferenceSettings
        {...createProps({
          settings: {
            mode: 'codex_cli',
            model: 'gpt-5.6-luna',
            reasoningEffort: 'none',
            allowEnvironmentApiKey: true,
          },
          testingSource: 'codex',
          notice: { tone: 'success', message: 'Codex connected.', scope: 'codex' },
        })}
      />
    )

    const codexCard = view.getByRole('region', { name: 'Codex CLI connection' })
    const testingButton = within(codexCard).getByRole('button', { name: 'Testing...' })
    expect(testingButton.querySelector('.animate-spin')).toBeTruthy()
    expect(within(codexCard).getByRole('status').textContent).toContain('Codex connected.')
    expect(view.getByRole('option', { name: 'none (Codex minimal)' })).toBeTruthy()
  })

  test('places the Codex card after both API-key cards and includes the install link', () => {
    const view = render(<DesktopInferenceSettings {...createProps()} />)
    const regions = view.getAllByRole('region')

    expect(regions.map((region) => region.getAttribute('aria-labelledby'))).toEqual([
      'saved-api-key-heading',
      'environment-api-key-heading',
      'codex-cli-heading',
    ])
    expect(
      within(view.getByRole('region', { name: 'Codex CLI connection' })).getByRole('button', {
        name: 'Download Codex CLI',
      })
    ).toBeTruthy()
  })
})
