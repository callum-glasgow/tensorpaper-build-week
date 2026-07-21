import '../setup/dom'

import { afterEach, beforeAll, describe, expect, mock, test } from 'bun:test'
import { cleanup, render, waitFor } from '@testing-library/react'
import path from 'node:path'

import type { PaperJson } from '../../src/lib/types'

const clearPdfDocumentCacheMock = mock(() => {})
const loadPdfDocumentMock = mock(async () => ({
  numPages: 8,
  getPage: async () => ({
    getViewport: () => ({ width: 1000 }),
  }),
}))
const renderPreviewMock = mock(
  async ({
    slices,
  }: {
    slices: Array<{ page: number; top: number; bottom: number; isInvalid: boolean }>
  }) =>
    slices.map((slice) => ({
      ...slice,
      canvas: document.createElement('canvas'),
      width: 100,
      height: 120,
      pageHeight: 1000,
    }))
)

const pdfDocumentModuleMock = () => ({
  clearPdfDocumentCache: clearPdfDocumentCacheMock,
  loadPdfDocument: loadPdfDocumentMock,
})
const renderPreviewModuleMock = () => ({
  renderPreview: renderPreviewMock,
})

mock.module('@/rendering/pdfDocument', pdfDocumentModuleMock)
const pdfDocumentAbsPath = path.resolve(process.cwd(), 'src/rendering/pdfDocument.ts')
mock.module(pdfDocumentAbsPath, pdfDocumentModuleMock)

mock.module('@/rendering/renderPreview', renderPreviewModuleMock)
const renderPreviewAbsPath = path.resolve(process.cwd(), 'src/rendering/renderPreview.ts')
mock.module(renderPreviewAbsPath, renderPreviewModuleMock)

let PdfPreviewPane: typeof import('../../src/components/PdfPreviewPane').PdfPreviewPane

beforeAll(async () => {
  const module = await import('../../src/components/PdfPreviewPane')
  PdfPreviewPane = module.PdfPreviewPane
})

afterEach(() => {
  cleanup()
  clearPdfDocumentCacheMock.mock.calls.splice(0)
  loadPdfDocumentMock.mock.calls.splice(0)
  renderPreviewMock.mock.calls.splice(0)
})

const paperJson: PaperJson = {
  level: 'H',
  paper: '2024',
  questions: [
    {
      question_id: 'Q1',
      question_number: 1,
      subquestions: [
        {
          question_id: '1a',
          qp_bounds: [{ page: 1, top: 10, bottom: 20 }],
        },
        {
          question_id: '1b',
          qp_bounds: [{ page: 2, top: 30, bottom: 70 }],
        },
      ],
    },
  ],
}

describe('PdfPreviewPane', () => {
  test('shows empty prompt when no active question is selected', async () => {
    const view = render(
      <PdfPreviewPane
        paperJson={paperJson}
        pdfUrl="/papers/CS_H_2024_QP.pdf"
        activeLeafId={null}
        state={{ scale: 1, useSubNav: true }}
      />
    )

    expect(await view.findByText('Select a question to preview its PDF regions.')).toBeTruthy()
  })

  test('passes normalized preview slices to renderer for active selection', async () => {
    render(
      <PdfPreviewPane
        paperJson={paperJson}
        pdfUrl="/papers/CS_H_2024_QP.pdf"
        activeLeafId="1b"
        state={{ scale: 1, useSubNav: true }}
      />
    )

    await waitFor(() => {
      expect(loadPdfDocumentMock.mock.calls.length).toBe(1)
      expect(renderPreviewMock.mock.calls.length).toBe(1)
    })

    expect(loadPdfDocumentMock.mock.calls[0]?.[0]).toBe('/papers/CS_H_2024_QP.pdf')
    const firstCall = renderPreviewMock.mock.calls[0]?.[0] as
      | { slices: Array<{ page: number; top: number; bottom: number; isInvalid: boolean }> }
      | undefined

    expect(
      firstCall?.slices.map((slice) => ({
        page: slice.page,
        top: slice.top,
        bottom: slice.bottom,
        isInvalid: slice.isInvalid,
      }))
    ).toEqual([
      { page: 1, top: 10, bottom: 100, isInvalid: false },
      { page: 2, top: 0, bottom: 70, isInvalid: false },
    ])
  })

  test('clears the PDF cache and retries once after an invalid page request', async () => {
    loadPdfDocumentMock.mockImplementationOnce(async () => ({
      numPages: 8,
      getPage: async () => {
        throw new Error('Invalid page request.')
      },
    }))
    loadPdfDocumentMock.mockImplementationOnce(async () => ({
      numPages: 8,
      getPage: async () => ({
        getViewport: () => ({ width: 1000 }),
      }),
    }))

    render(
      <PdfPreviewPane
        paperJson={paperJson}
        pdfUrl="/papers/CS_H_2024_QP.pdf"
        activeLeafId="1b"
        state={{ scale: 1, useSubNav: true }}
      />
    )

    await waitFor(() => {
      expect(clearPdfDocumentCacheMock.mock.calls.length).toBe(1)
      expect(loadPdfDocumentMock.mock.calls.length).toBe(2)
      expect(renderPreviewMock.mock.calls.length).toBe(1)
    })
  })
})
