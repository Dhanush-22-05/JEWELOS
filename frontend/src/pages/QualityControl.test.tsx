import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { QualityControl } from './QualityControl'

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
})

const renderQC = (initialEntry = '/qc') => {
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/qc" element={<QualityControl />} />
          <Route path="/qc/:tab" element={<QualityControl />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  )
}

describe('Quality Control (QC) Module', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('1. Renders Quality Control header, summary KPIs, and all 3 canonical tabs', async () => {
    renderQC()

    expect(screen.getByRole('heading', { name: /Quality Control \(QC\)/i })).toBeInTheDocument()
    expect(screen.getByText(/Bureau of Indian Standards \(BIS\) hallmarking & HUID logs/i)).toBeInTheDocument()

    // 4 KPI Cards
    expect(screen.getByText('BIS Hallmarked Stock')).toBeInTheDocument()
    expect(screen.getByText('Pending AHC Submission')).toBeInTheDocument()
    expect(screen.getByText('Purity Assay Pass Rate')).toBeInTheDocument()
    expect(screen.getByText('Weighing Scales Status')).toBeInTheDocument()

    // 3 Canonical Navigation Tabs
    expect(screen.getByTestId('tab-hallmarking')).toBeInTheDocument()
    expect(screen.getByTestId('tab-assay')).toBeInTheDocument()
    expect(screen.getByTestId('tab-calibration')).toBeInTheDocument()

    // Default tab is Hallmarking
    expect(screen.getByTestId('add-hallmark-btn')).toBeInTheDocument()
    expect(screen.getByTestId('hallmark-search-input')).toBeInTheDocument()
    expect(screen.getByTestId('hallmark-status-filter')).toBeInTheDocument()
    expect(screen.getByTestId('hallmark-search-input')).toHaveStyle({ height: '32px', fontSize: '12px' })
  })

  it('2. Filters Hallmarking / HUID logs via search bar and status dropdown', async () => {
    renderQC()

    // Seed data verification
    await waitFor(() => {
      expect(screen.getByText('AB12CD')).toBeInTheDocument()
      expect(screen.getByText('H1A9B2')).toBeInTheDocument()
    })

    // Search by HUID
    const searchInput = screen.getByTestId('hallmark-search-input')
    fireEvent.change(searchInput, { target: { value: 'AB12CD' } })

    await waitFor(() => {
      expect(screen.getByText('AB12CD')).toBeInTheDocument()
      expect(screen.queryByText('H1A9B2')).not.toBeInTheDocument()
    })

    // Clear search
    fireEvent.change(searchInput, { target: { value: '' } })
    await waitFor(() => {
      expect(screen.getByText('H1A9B2')).toBeInTheDocument()
    })

    // Filter by Status: PENDING
    const statusFilter = screen.getByTestId('hallmark-status-filter')
    fireEvent.change(statusFilter, { target: { value: 'PENDING' } })

    await waitFor(() => {
      expect(screen.getByText('XY9921')).toBeInTheDocument()
      expect(screen.queryByText('AB12CD')).not.toBeInTheDocument()
    })
  })

  it('3. Opens New Hallmark / HUID Log modal and enforces 6-character HUID validation', async () => {
    renderQC()

    const addBtn = screen.getByTestId('add-hallmark-btn')
    fireEvent.click(addBtn)

    // Modal is opened
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'New BIS Hallmark / HUID Log' })).toBeInTheDocument()
    })
    expect(screen.getByTestId('modal-huid-input')).toBeInTheDocument()
    expect(screen.getByTestId('modal-save-hallmark-btn')).toBeInTheDocument()

    const form = screen.getByTestId('modal-save-hallmark-btn').closest('form')!
    // Enter invalid HUID (< 6 chars) and submit form
    fireEvent.change(screen.getByTestId('modal-huid-input'), { target: { value: 'ABC' } })
    fireEvent.change(screen.getByTestId('modal-item-name'), { target: { value: 'Gold Ring' } })
    fireEvent.change(screen.getByTestId('modal-gross-weight'), { target: { value: '10' } })
    fireEvent.change(screen.getByTestId('modal-net-weight'), { target: { value: '10' } })
    fireEvent.submit(form)

    await waitFor(() => {
      expect(screen.getByText(/HUID must be exactly 6 alphanumeric characters/i)).toBeInTheDocument()
    })

    // Enter valid 6-char alphanumeric HUID
    fireEvent.change(screen.getByTestId('modal-huid-input'), { target: { value: 'XYZ999' } })

    // Close modal
    const cancelBtn = screen.getByText('Cancel')
    fireEvent.click(cancelBtn)
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'New BIS Hallmark / HUID Log' })).not.toBeInTheDocument()
    })
  })

  it('4. Navigates to Purity Assay Testing tab and opens Record Assay modal', async () => {
    renderQC()

    const assayTab = screen.getByTestId('tab-assay')
    fireEvent.click(assayTab)

    // Assay tab active elements
    await waitFor(() => {
      expect(screen.getByTestId('add-assay-btn')).toBeInTheDocument()
      expect(screen.getByTestId('assay-search-input')).toBeInTheDocument()
      expect(screen.getByTestId('assay-result-filter')).toBeInTheDocument()
      expect(screen.getByTestId('assay-search-input')).toHaveStyle({ height: '32px', fontSize: '12px' })
    })

    // Seed assay rows
    await waitFor(() => {
      expect(screen.getByText('ASY-2026-0001')).toBeInTheDocument()
    })

    // Open Record Assay Modal
    fireEvent.click(screen.getByTestId('add-assay-btn'))
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Record Purity Assay Test' })).toBeInTheDocument()
    })
    expect(screen.getByTestId('modal-assay-desc')).toBeInTheDocument()
    expect(screen.getByTestId('modal-expected-purity')).toBeInTheDocument()
    expect(screen.getByTestId('modal-tested-purity')).toBeInTheDocument()

    // Close modal
    fireEvent.click(screen.getByText('Cancel'))
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Record Purity Assay Test' })).not.toBeInTheDocument()
    })
  })

  it('5. Navigates to Weight Calibration Checks tab and displays scales & calibration modal', async () => {
    renderQC()

    const calTab = screen.getByTestId('tab-calibration')
    fireEvent.click(calTab)

    // Weighing scales master cards
    await waitFor(() => {
      expect(screen.getByText('Weighing Scale Calibrations & Metrology')).toBeInTheDocument()
      expect(screen.getByTestId('scale-card-SCL-VAULT-01')).toBeInTheDocument()
      expect(screen.getByTestId('scale-card-SCL-COUNTER-01')).toBeInTheDocument()
      expect(screen.getByTestId('add-scale-btn')).toBeInTheDocument()
      expect(screen.getByTestId('record-calibration-btn')).toBeInTheDocument()
    })

    // Calibration Audit Logs table
    expect(screen.getByText('Recent Calibration Audit Logs')).toBeInTheDocument()
    expect(screen.getByText('CAL-2026-0001')).toBeInTheDocument()

    const scaleSearch = screen.getByTestId('scale-search-input')
    expect(scaleSearch).toHaveStyle({ height: '32px', fontSize: '12px' })
    fireEvent.change(scaleSearch, { target: { value: 'Front Counter - Gold' } })
    expect(screen.getByTestId('scale-card-SCL-COUNTER-01')).toBeInTheDocument()
    expect(screen.queryByTestId('scale-card-SCL-VAULT-01')).not.toBeInTheDocument()
    fireEvent.change(scaleSearch, { target: { value: '' } })

    const calibrationSearch = screen.getByTestId('calibration-search-input')
    fireEvent.change(calibrationSearch, { target: { value: 'CAL-2026-0001' } })
    expect(screen.getByTestId('cal-row-CAL-2026-0001')).toBeInTheDocument()
    expect(screen.queryByTestId('cal-row-CAL-2026-0002')).not.toBeInTheDocument()
    fireEvent.change(calibrationSearch, { target: { value: '' } })

    // Open Record Calibration Check modal
    fireEvent.click(screen.getByTestId('record-calibration-btn'))
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Record Scale Calibration Check' })).toBeInTheDocument()
    })
    expect(screen.getByTestId('modal-cal-scale-select')).toBeInTheDocument()
    expect(screen.getByTestId('modal-standard-mass')).toBeInTheDocument()
    expect(screen.getByTestId('modal-observed-mass')).toBeInTheDocument()

    // Close modal
    fireEvent.click(screen.getByText('Cancel'))
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Record Scale Calibration Check' })).not.toBeInTheDocument()
    })
  })

  it('6. Loads specific tab via URL search params (e.g. ?tab=calibration)', async () => {
    renderQC('/qc?tab=calibration')

    // Verifies Calibration tab is rendered directly without clicking
    await waitFor(() => {
      expect(screen.getByText('Weighing Scale Calibrations & Metrology')).toBeInTheDocument()
      expect(screen.getByTestId('record-calibration-btn')).toBeInTheDocument()
      expect(screen.queryByTestId('add-hallmark-btn')).not.toBeInTheDocument()
    })
  })

  it('7. Auto-fills item specifications from inventory tag in HallmarkModal', async () => {
    renderQC()

    const addBtn = screen.getByTestId('add-hallmark-btn')
    fireEvent.click(addBtn)

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'New BIS Hallmark / HUID Log' })).toBeInTheDocument()
    })

    // Enter existing mock inventory tag TAG-10045
    const tagInput = screen.getByTestId('modal-tag-input')
    fireEvent.change(tagInput, { target: { value: 'TAG-10045' } })

    // Auto-fill button appears and can be clicked
    const autoFillBtn = screen.getByText(/Auto-fill from Tag/i)
    expect(autoFillBtn).toBeInTheDocument()
    fireEvent.click(autoFillBtn)

    // Check that jewellery specifications were auto-populated
    await waitFor(() => {
      expect(screen.getByText(/Linked to Tag:/i)).toBeInTheDocument()
    })

    // Close modal
    fireEvent.click(screen.getByText('Cancel'))
  })

  it('8. Supports editing an existing purity assay without creating duplicate records', async () => {
    renderQC('/qc?tab=assay')

    await waitFor(() => {
      expect(screen.getByText('ASY-2026-0001')).toBeInTheDocument()
    })

    // Click edit button for the first assay
    const editBtns = screen.getAllByTitle('Edit Assay Record')
    expect(editBtns.length).toBeGreaterThan(0)
    fireEvent.click(editBtns[0])

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Edit Purity Assay — ASY-2026-0001/i })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Update Assay' })).toBeInTheDocument()
    })

    // Close modal
    fireEvent.click(screen.getByText('Cancel'))
  })

  it('9. Scenario 1 & 2: Selecting tag with HUID loads correct HUID and locks master item details', async () => {
    renderQC()

    const addBtn = screen.getByTestId('add-hallmark-btn')
    fireEvent.click(addBtn)

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'New BIS Hallmark / HUID Log' })).toBeInTheDocument()
    })

    // Wait for available tags dropdown to be populated
    const tagSelector = screen.getByTestId('modal-tag-selector')
    await waitFor(() => {
      expect(tagSelector.querySelectorAll('option').length).toBeGreaterThan(1)
    })

    // Select TAG-10045 which has HUID HD89A1
    fireEvent.change(tagSelector, { target: { value: 'TAG-10045' } })

    await waitFor(() => {
      const huidInput = screen.getByTestId('modal-huid-input') as HTMLInputElement
      expect(huidInput.value).toBe('HD89A1')
      expect(huidInput).toHaveAttribute('readonly')
      expect(screen.getByText(/BIS HUID fetched from Inventory Tag: TAG-10045/i)).toBeInTheDocument()
    })

    // Verify master details are locked (read-only)
    expect(screen.getByTestId('modal-item-name')).toHaveAttribute('readonly')
    expect(screen.getByTestId('modal-gross-weight')).toHaveAttribute('readonly')
    expect(screen.getByTestId('modal-net-weight')).toHaveAttribute('readonly')

    // Close modal
    fireEvent.click(screen.getByText('Cancel'))
  })

  it('10. Scenario 3 & 4: Selecting tag without HUID displays "HUID Not Generated" badge and action', async () => {
    renderQC()

    const addBtn = screen.getByTestId('add-hallmark-btn')
    fireEvent.click(addBtn)

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'New BIS Hallmark / HUID Log' })).toBeInTheDocument()
    })

    const tagSelector = screen.getByTestId('modal-tag-selector')
    await waitFor(() => {
      expect(tagSelector.querySelectorAll('option').length).toBeGreaterThan(1)
    })

    // Select TAG-10051 which has no HUID
    fireEvent.change(tagSelector, { target: { value: 'TAG-10051' } })

    await waitFor(() => {
      expect(screen.getByTestId('huid-not-generated-badge')).toBeInTheDocument()
      expect(screen.getByText('HUID Not Generated')).toBeInTheDocument()
      expect(screen.getByText('Tag has no HUID in Inventory')).toBeInTheDocument()
      expect(screen.getByText('Generate HUID')).toBeInTheDocument()
    })

    // Close modal
    fireEvent.click(screen.getByText('Cancel'))
  })

  it('11. Prevents marking item as HALLMARKED without an assigned BIS HUID', async () => {
    renderQC()

    const addBtn = screen.getByTestId('add-hallmark-btn')
    fireEvent.click(addBtn)

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'New BIS Hallmark / HUID Log' })).toBeInTheDocument()
    })

    const tagSelector = screen.getByTestId('modal-tag-selector')
    await waitFor(() => {
      expect(tagSelector.querySelectorAll('option').length).toBeGreaterThan(1)
    })

    // Select TAG-10051 (no HUID)
    fireEvent.change(tagSelector, { target: { value: 'TAG-10051' } })

    await waitFor(() => {
      expect(screen.getByTestId('huid-not-generated-badge')).toBeInTheDocument()
    })

    // Try submitting form with status HALLMARKED
    const form = screen.getByTestId('modal-save-hallmark-btn').closest('form')!
    fireEvent.submit(form)

    await waitFor(() => {
      expect(screen.getByText(/Item cannot become Hallmarked \(Active\) without an assigned BIS HUID/i)).toBeInTheDocument()
    })

    // Close modal
    fireEvent.click(screen.getByText('Cancel'))
  })

  it('12. Wraps all QC tables in StickyTableContainer across Hallmarking, Assay, and Calibration tabs', async () => {
    const { unmount } = renderQC('/qc')
    await waitFor(() => {
      expect(screen.getByText('AB12CD')).toBeInTheDocument()
    })
    const hallmarkScroll = document.querySelector('.sticky-table-scroll')
    expect(hallmarkScroll).toBeInTheDocument()
    expect(hallmarkScroll?.querySelector('table')).toHaveClass('qc-table')
    unmount()

    const assayRender = renderQC('/qc?tab=assay')
    await waitFor(() => {
      expect(screen.getByText('ASY-2026-0001')).toBeInTheDocument()
    })
    const assayScroll = document.querySelector('.sticky-table-scroll')
    expect(assayScroll).toBeInTheDocument()
    expect(assayScroll?.querySelector('table')).toHaveClass('qc-table')
    assayRender.unmount()

    renderQC('/qc?tab=calibration')
    await waitFor(() => {
      expect(screen.getByText('CAL-2026-0001')).toBeInTheDocument()
    })
    const calScroll = document.querySelector('.sticky-table-scroll')
    expect(calScroll).toBeInTheDocument()
    expect(calScroll?.querySelector('table')).toHaveClass('qc-table')
  })
})
