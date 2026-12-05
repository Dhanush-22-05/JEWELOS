import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { Karigars } from './Karigars'

const { api } = vi.hoisted(() => ({
  api: {
    list: vi.fn(),
    getById: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    setStatus: vi.fn(),
    lookups: vi.fn(),
    ledger: vi.fn(),
    issue: vi.fn(),
    returnMaterial: vi.fn(),
    settlements: vi.fn(),
    getEligibleJobCards: vi.fn(),
    createSettlement: vi.fn(),
    recordPayment: vi.fn(),
    wastageLimits: vi.fn(),
    createWastageLimit: vi.fn(),
    updateWastageLimit: vi.fn(),
    wastageRecords: vi.fn(),
    wastageDashboard: vi.fn(),
    recordWastage: vi.fn(),
    reviewWastage: vi.fn(),
    recoverWastage: vi.fn(),
    getCandidates: vi.fn(),
    assignEmployee: vi.fn(),
    unassignEmployee: vi.fn(),
  },
}))

vi.mock('@/api/karigarApi', () => ({
  karigarApi: api,
  newIdempotencyKey: () => 'test-idempotency-key',
}))
vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn() }),
}))

const contractWorker = {
  id: 'worker-1',
  code: 'CW-0001',
  name: 'Asha Mehta',
  artisanType: 'CONTRACT_WORKER' as const,
  workshopName: null,
  phone: '9876543210',
  mobile: '9876543210',
  address: null,
  specialization: 'Gold smith',
  category: 'Gold smith',
  contractStartDate: '2025-01-01T00:00:00.000Z',
  contractEndDate: '2025-12-31T00:00:00.000Z',
  paymentType: 'PER_JOB' as const,
  labourRate: 125,
  labourRateType: 'PER_PIECE',
  status: 'ACTIVE' as const,
  notes: null,
  joinedDate: '2025-01-01T00:00:00.000Z',
  activeJobs: 2,
  materialBalance: 3.25,
  fineBalance: 2.8,
  labourOwed: 750,
}

const externalArtisan = {
  id: 'artisan-2',
  code: 'EA-0001',
  name: 'Rameshwar Sonar',
  artisanType: 'EXTERNAL_ARTISAN' as const,
  workshopName: 'Shri Ganesh Jewellery Workshop',
  phone: '9811122233',
  mobile: '9811122233',
  address: 'Zaveri Bazaar, Mumbai',
  specialization: 'Stone Setting',
  category: 'Stone Setting',
  contractStartDate: null,
  contractEndDate: null,
  paymentType: 'PER_PIECE' as const,
  labourRate: 250,
  labourRateType: 'PER_PIECE',
  status: 'ACTIVE' as const,
  notes: null,
  joinedDate: '2025-02-01T00:00:00.000Z',
  activeJobs: 1,
  materialBalance: 12.5,
  fineBalance: 11.2,
  labourOwed: 2500,
}

const permanentEmployee = {
  id: 'emp-101',
  code: 'EMP-101',
  name: 'Rameshwar Senior Goldsmith',
  artisanType: 'PERMANENT_EMPLOYEE' as const,
  workshopName: 'Bench Jewellery Division',
  phone: '9899988877',
  mobile: '9899988877',
  address: 'Mumbai Workshop',
  specialization: 'Master Goldsmith & Casting',
  category: 'Master Goldsmith & Casting',
  contractStartDate: null,
  contractEndDate: null,
  paymentType: null,
  labourRate: 0,
  labourRateType: 'MONTHLY_SALARY',
  status: 'ACTIVE' as const,
  notes: null,
  joinedDate: '2024-01-01T00:00:00.000Z',
  activeJobs: 3,
  materialBalance: 8.5,
  fineBalance: 0,
  labourOwed: 0,
  employeeId: 'EMP-101',
  manufacturingAssignment: 'Bench Jewellery Division',
  payrollReference: 'HR Payroll',
}

const emptyPage = { items: [], meta: { page: 1, limit: 100, total: 0, totalPages: 0 } }

function renderKarigars(path = '/karigars') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes><Route path="/karigars" element={<Karigars />} /></Routes>
    </MemoryRouter>
  )
}

describe('Karigar and Artisan module - Contract Workers & External Artisans', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.list.mockResolvedValue({ ...emptyPage, items: [contractWorker, externalArtisan] })
    api.ledger.mockResolvedValue(emptyPage)
    api.settlements.mockResolvedValue(emptyPage)
    api.getEligibleJobCards.mockResolvedValue([])
    api.lookups.mockResolvedValue({ stock: [], warehouses: [], jobCards: [] })
    api.wastageLimits.mockResolvedValue([])
    api.wastageRecords.mockResolvedValue([])
    api.wastageDashboard.mockResolvedValue({
      materialInCustodyFineWeight: 0,
      actualWastageFineWeight: 0,
      allowedWastageFineWeight: 0,
      excessWastageFineWeight: 0,
      pendingReviews: 0,
      recoveryOutstandingFineWeight: 0,
    })
  })

  afterEach(() => cleanup())

  it('loads Contract Workers and External Artisans from the API and shows summary cards', async () => {
    renderKarigars()

    await waitFor(() => {
      expect(screen.getByText('Asha Mehta')).toBeInTheDocument()
      expect(screen.getByText('CW-0001')).toBeInTheDocument()
      expect(screen.getByText('Rameshwar Sonar')).toBeInTheDocument()
      expect(screen.getByText('EA-0001')).toBeInTheDocument()
      expect(screen.getByText('Contract Workers')).toBeInTheDocument()
      expect(screen.getByText('External Artisans')).toBeInTheDocument()
    })
    expect(api.list).toHaveBeenCalled()
    expect(api.lookups).toHaveBeenCalledOnce()
  })

  it('submits a new Contract Worker through the API with CONTRACT_WORKER type', async () => {
    api.create.mockResolvedValue(contractWorker)
    renderKarigars()

    fireEvent.click(await screen.findByRole('button', { name: /Add Contract Worker/i }))
    fireEvent.change(screen.getByLabelText('Worker Name *'), { target: { value: 'New Contract Worker' } })
    fireEvent.change(screen.getByLabelText('Phone *'), { target: { value: '9123456780' } })
    fireEvent.change(screen.getByLabelText('Specialization *'), { target: { value: 'Filing & Polishing' } })
    fireEvent.change(screen.getByLabelText('Labour Rate (₹) *'), { target: { value: '150' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create Contract Worker' }))

    await waitFor(() => expect(api.create).toHaveBeenCalledWith(expect.objectContaining({
      artisanType: 'CONTRACT_WORKER',
      name: 'New Contract Worker',
      phone: '9123456780',
      specialization: 'Filing & Polishing',
      labourRate: 150,
    })))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('submits a new External Artisan through the API with EXTERNAL_ARTISAN type and workshop name', async () => {
    api.create.mockResolvedValue(externalArtisan)
    renderKarigars()

    fireEvent.click(await screen.findByRole('button', { name: /Add External Artisan/i }))
    fireEvent.change(screen.getByLabelText('Artisan Name *'), { target: { value: 'Shri Radhe Studio' } })
    fireEvent.change(screen.getByLabelText('Workshop Name (Optional)'), { target: { value: 'Radhe Jewellery Workshop' } })
    fireEvent.change(screen.getByLabelText('Phone *'), { target: { value: '9877766655' } })
    fireEvent.change(screen.getByLabelText('Specialization *'), { target: { value: 'Kundan Setting' } })
    fireEvent.change(screen.getByLabelText('Labour Rate (₹) *'), { target: { value: '300' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create External Artisan' }))

    await waitFor(() => expect(api.create).toHaveBeenCalledWith(expect.objectContaining({
      artisanType: 'EXTERNAL_ARTISAN',
      name: 'Shri Radhe Studio',
      workshopName: 'Radhe Jewellery Workshop',
      phone: '9877766655',
      specialization: 'Kundan Setting',
      labourRate: 300,
    })))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('uses the database ledger API for the ledger tab and displays artisan type', async () => {
    api.ledger.mockResolvedValue({
      ...emptyPage,
      items: [{
        id: 'movement-1',
        transactionNumber: 'KISS-001',
        movementType: 'ISSUE',
        createdAt: '2025-05-01T00:00:00.000Z',
        quantity: 2,
        unit: 'GRAM',
        grossWeight: 2,
        netWeight: 1.9,
        fineWeight: 1.8,
        unitCost: 5000,
        totalCost: 10000,
        reference: null,
        notes: null,
        karigar: contractWorker,
        product: { id: 'gold-1', name: 'Gold grain', sku: 'AU-1', productType: 'RAW_MATERIAL', metalType: 'GOLD', purity: '22K', unit: 'GRAM' },
        warehouse: { id: 'warehouse-1', name: 'Vault' },
      }],
    })
    renderKarigars('/karigars?tab=ledger')

    expect(await screen.findByText('KISS-001')).toBeInTheDocument()
    expect(screen.getByText('Gold grain')).toBeInTheDocument()
    expect(screen.getByText('Vault')).toBeInTheDocument()
    expect(api.ledger).toHaveBeenCalled()
  })

  it('issues selected item-backed stock and uses the artisan lookup records', async () => {
    api.lookups.mockResolvedValue({
      warehouses: [{ id: 'warehouse-1', name: 'Vault' }],
      jobCards: [],
      stock: [{
        inventoryItemId: 'inventory-item-1',
        productId: 'gold-1',
        product: { id: 'gold-1', name: 'Gold grain', sku: 'AU-1', productType: 'RAW_MATERIAL', metalType: 'GOLD', purity: '22K', unit: 'GRAM', costPrice: 6500 },
        warehouseId: 'warehouse-1',
        warehouse: { id: 'warehouse-1', name: 'Vault' },
        locationId: null,
        location: null,
        quantityAvailable: 1,
        grossWeightAvailable: 150,
        netWeightAvailable: 150,
        fineWeightAvailable: 137.4,
      }],
    })
    api.issue.mockImplementation(() => new Promise(resolve => window.setTimeout(() => resolve({ id: 'move-1' }), 20)))
    renderKarigars('/karigars?tab=ledger')

    fireEvent.click(await screen.findByRole('button', { name: /Issue material/i }))
    fireEvent.change(screen.getByLabelText('Artisan *'), { target: { value: contractWorker.id } })
    fireEvent.change(screen.getByLabelText('Inventory product / warehouse / bin *'), { target: { value: '0' } })
    fireEvent.change(screen.getByLabelText('Quantity (GRAM) *'), { target: { value: '1' } })
    fireEvent.change(screen.getByLabelText('Gross weight (g) *'), { target: { value: '50' } })
    fireEvent.change(screen.getByLabelText('Net weight (g) *'), { target: { value: '50' } })
    fireEvent.change(screen.getByLabelText('Fine weight (g) *'), { target: { value: '45.8' } })
    const submit = screen.getByRole('button', { name: /Confirm & issue/i })
    fireEvent.click(submit)
    fireEvent.click(submit)

    await waitFor(() => expect(api.issue).toHaveBeenCalledOnce())
    expect(api.issue).toHaveBeenCalledWith(expect.objectContaining({
      inventoryItemId: 'inventory-item-1',
      karigarId: contractWorker.id,
      productId: 'gold-1',
      quantity: 1,
      grossWeight: 50,
    }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('shows fine-weight reconciliation, links the job card/order and posts approved recovery', async () => {
    api.wastageRecords.mockResolvedValue([{
      id: 'loss-1',
      expectedMaterialWeight: 10,
      returnedMaterialWeight: 5,
      actualLossWeight: 5,
      allowableLossWeight: 0.25,
      excessLossWeight: 4.75,
      issueFineWeight: 9.16,
      returnedFineWeight: 4.08,
      recoverableScrapFineWeight: 0.5,
      actualLossFineWeight: 4.58,
      allowableLossFineWeight: 0.229,
      excessLossFineWeight: 4.351,
      recoveredFineWeight: 0,
      approvalStatus: 'RECOVERY_REQUIRED',
      reason: 'Auto reconciled',
      reviewReason: 'Approved by manager',
      recoveryReason: null,
      createdAt: '2026-11-04T00:00:00.000Z',
      karigar: contractWorker,
      jobCard: { id: 'job-1', jobCardNumber: 'JC-1001', operation: 'POLISHING' },
      manufacturingOrder: { id: 'order-1', orderNumber: 'MO-1001' },
      issueMovement: {
        id: 'issue-1',
        transactionNumber: 'KISS-1001',
        unit: 'GRAM',
        product: { name: 'Gold chain', metalType: 'GOLD', purity: '22K' },
        jobCard: { id: 'job-1', jobCardNumber: 'JC-1001', operation: 'POLISHING' },
        manufacturingOrder: { id: 'order-1', orderNumber: 'MO-1001' },
      },
    }])
    api.recoverWastage.mockResolvedValue({ approvalStatus: 'RECOVERED' })
    renderKarigars('/karigars?tab=wastage')

    await screen.findAllByText('JC-1001')
    expect(screen.getAllByText('JC-1001')).not.toHaveLength(0)
    expect(screen.getAllByText('MO-1001')).not.toHaveLength(0)
    expect(screen.getByText('4.580 g')).toBeInTheDocument()
    expect(screen.getByText('RECOVERY REQUIRED')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Record recovery' }))
    fireEvent.change(screen.getByLabelText('Recovered quantity *'), { target: { value: '0.5' } })
    fireEvent.change(screen.getByLabelText('Gross (g) *'), { target: { value: '5' } })
    fireEvent.change(screen.getByLabelText('Net (g) *'), { target: { value: '4.75' } })
    fireEvent.change(screen.getByLabelText('Recovery remarks *'), { target: { value: 'Returned approved excess' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm recovery' }))

    await waitFor(() => expect(api.recoverWastage).toHaveBeenCalledWith('loss-1', expect.objectContaining({
      quantity: 0.5,
      unit: 'GRAM',
      fineWeight: 4.351,
      reason: 'Returned approved excess',
    })))
  })

  it('shows backend load failures instead of substituting mock records', async () => {
    api.list.mockRejectedValue(new Error('Artisan service unavailable'))
    renderKarigars()

    expect(await screen.findByRole('alert')).toHaveTextContent('Artisan service unavailable')
    expect(screen.queryByText('Asha Mehta')).not.toBeInTheDocument()
  })

  it('displays Permanent Employees tab and shows permanent employee details with HR Payroll reference', async () => {
    api.list.mockResolvedValue({ ...emptyPage, items: [permanentEmployee] })
    renderKarigars()

    const permBtn = await screen.findByRole('button', { name: /Permanent Employees/i })
    fireEvent.click(permBtn)

    await waitFor(() => {
      expect(screen.getByText('Rameshwar Senior Goldsmith')).toBeInTheDocument()
      expect(screen.getByText('EMP-101')).toBeInTheDocument()
      expect(screen.getByText('Master Goldsmith & Casting')).toBeInTheDocument()
    })
    expect(screen.getAllByText(/Bench Jewellery Division/i).length).toBeGreaterThan(0)
    expect(screen.getAllByText('HR Payroll').length).toBeGreaterThan(0)
    expect(screen.queryByText('Unassign Karigar')).not.toBeInTheDocument()
  })

  it('does not display Assign Permanent Employee action and provides Add Contract Worker as primary action', async () => {
    api.list.mockResolvedValue({ ...emptyPage, items: [permanentEmployee] })
    renderKarigars()

    expect(screen.queryByRole('button', { name: /Assign Permanent Employee/i })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Add Contract Worker/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Add External Artisan/i })).toBeInTheDocument()
  })

  it('informs that permanent staff are hired exclusively via Employee HR when permanent employee list is empty', async () => {
    api.list.mockResolvedValue({ ...emptyPage, items: [] })
    renderKarigars()

    fireEvent.click(await screen.findByRole('button', { name: /Permanent Employees/i }))

    await waitFor(() => {
      expect(screen.getByText(/Permanent staff are hired and designated exclusively via Employee HR/i)).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /Assign Permanent Employee/i })).not.toBeInTheDocument()
    }, { timeout: 5000 })
  })

  it('shows contract workers and external artisans in settlement dropdown with job badges and displays finished and ongoing works upon selection', async () => {
    api.list.mockResolvedValue({ ...emptyPage, items: [contractWorker, externalArtisan] })
    api.lookups.mockResolvedValue({
      warehouses: [],
      stock: [],
      jobCards: [
        {
          id: 'jc-fin',
          jobCardNumber: 'JC-1001',
          operation: 'Hand Setting',
          status: 'COMPLETED',
          productionOutputs: [{ id: 'out-1', qcStatus: 'APPROVED', quantity: 1, grossWeight: 10 }],
          karigar: externalArtisan,
        },
        {
          id: 'jc-ong',
          jobCardNumber: 'JC-1002',
          operation: 'Polishing',
          status: 'IN_PROGRESS',
          karigar: externalArtisan,
        },
      ],
    })
    api.getEligibleJobCards.mockResolvedValue([
      {
        id: 'jc-fin',
        jobCardNumber: 'JC-1001',
        operation: 'Hand Setting',
        status: 'COMPLETED',
        productName: 'Fine Gold Ring',
        orderNumber: 'MO-1001',
        plannedQuantity: 1,
        completedQuantity: 1,
        eligibleQuantity: 1,
        eligibleWeight: 10,
        labourRate: 250,
        labourRateType: 'PER_PIECE',
        estimatedLabour: 2500,
        isFinished: true,
        isOngoing: false,
        isSettled: false,
      },
      {
        id: 'jc-ong',
        jobCardNumber: 'JC-1002',
        operation: 'Polishing',
        status: 'IN_PROGRESS',
        productName: 'Gold Bangle',
        orderNumber: 'MO-1002',
        plannedQuantity: 1,
        completedQuantity: 0,
        eligibleQuantity: 0,
        eligibleWeight: 0,
        issuedWeight: 12.5,
        labourRate: 150,
        labourRateType: 'PER_PIECE',
        estimatedLabour: 1500,
        isFinished: false,
        isOngoing: true,
        isSettled: false,
      },
    ])

    renderKarigars('/karigars?tab=settlements')

    fireEvent.click(await screen.findByRole('button', { name: /Create settlement/i }))

    await waitFor(() => {
      expect(screen.getByText('Create artisan settlement')).toBeInTheDocument()
    })

    // External Artisan dropdown has Rameshwar Sonar with job summary
    const select = screen.getByLabelText(/External Artisan \*/i) as HTMLSelectElement
    expect(select).toBeInTheDocument()
    await waitFor(() => {
      expect(screen.getByText(/EA-0001 — Rameshwar Sonar/i)).toBeInTheDocument()
    })

    // Select the artisan
    fireEvent.change(select, { target: { value: externalArtisan.id } })

    // Verify finished and ongoing works are rendered
    await waitFor(() => {
      expect(api.getEligibleJobCards).toHaveBeenCalledWith(externalArtisan.id)
      expect(screen.getByText(/Finished Works \(1\)/i)).toBeInTheDocument()
      expect(screen.getByText(/Ongoing Works \(1\)/i)).toBeInTheDocument()
      expect(screen.getByText('JC-1001')).toBeInTheDocument()
      expect(screen.getByText('Hand Setting')).toBeInTheDocument()
      expect(screen.getByText('JC-1002')).toBeInTheDocument()
      expect(screen.getByText('12.5 g issued')).toBeInTheDocument()
    })
  })

  it('renders tables wrapped in StickyTableContainer with sticky horizontal scrollbar across Karigar and Artisan tabs', async () => {
    // 1. Directory tab
    renderKarigars('/karigars?tab=directory')
    await waitFor(() => {
      expect(screen.getByText('Karigar & Artisan Management')).toBeInTheDocument()
    })
    const directoryScroll = document.querySelector('.sticky-table-scroll')
    expect(directoryScroll).toBeInTheDocument()
    expect(directoryScroll?.querySelector('table')).toBeInTheDocument()

    // 2. Settlements tab
    cleanup()
    renderKarigars('/karigars?tab=settlements')
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Create settlement/i })).toBeInTheDocument()
    })
    const settlementsScroll = document.querySelector('.sticky-table-scroll')
    expect(settlementsScroll).toBeInTheDocument()
    expect(settlementsScroll?.querySelector('table')).toBeInTheDocument()

    // 3. Ledger tab
    cleanup()
    renderKarigars('/karigars?tab=ledger')
    await waitFor(() => {
      expect(screen.getByPlaceholderText(/Search reference, Artisan, or product/i)).toBeInTheDocument()
    })
    const ledgerScroll = document.querySelector('.sticky-table-scroll')
    expect(ledgerScroll).toBeInTheDocument()
    expect(ledgerScroll?.querySelector('table')).toBeInTheDocument()

    // 4. Loss & Wastage Limits tab renders both tables wrapped and avoids stacked Directory KPIs
    cleanup()
    renderKarigars('/karigars?tab=wastage')
    await waitFor(() => {
      expect(screen.getByPlaceholderText(/Search artisan, material, purity, or work type/i)).toBeInTheDocument()
    })
    expect(screen.queryByText('Permanent Employees')).not.toBeInTheDocument()
    const wastageScrolls = document.querySelectorAll('.sticky-table-scroll')
    expect(wastageScrolls.length).toBeGreaterThanOrEqual(2)
  })
})
