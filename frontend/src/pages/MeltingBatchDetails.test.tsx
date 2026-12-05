import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MeltingBatchDetails } from './MeltingBatchDetails'
import { metalsApi } from '@/api/metalsApi'

vi.mock('@/api/metalsApi', () => ({
  metalsApi: {
    getMeltingById: vi.fn(),
    submitMelting: vi.fn().mockResolvedValue({ id: 'm1', status: 'PENDING_APPROVAL' }),
    approveMelting: vi.fn().mockResolvedValue({ id: 'm1', status: 'APPROVED' }),
    rejectMelting: vi.fn().mockResolvedValue({ id: 'm1', status: 'REJECTED' }),
    startMelting: vi.fn().mockResolvedValue({ id: 'm1', status: 'IN_PROGRESS' }),
    completeMelting: vi.fn().mockResolvedValue({ id: 'm1', status: 'COMPLETED' }),
    postMelting: vi.fn().mockResolvedValue({ melting: { id: 'm1', status: 'POSTED' } }),
    cancelMelting: vi.fn().mockResolvedValue({ id: 'm1', status: 'CANCELLED' }),
    attachMeltingDocuments: vi.fn().mockResolvedValue([]),
    getMeltingLookups: vi.fn().mockResolvedValue({
      nextMeltingNumber: 'MELT-000009',
      nextBatchLot: 'MELT-LOT-000009',
      purities: {},
      warehouses: [],
      eligibleStock: [],
      employees: [],
      approvers: [],
      karigars: [],
      karigarIssues: [],
      suppliers: [],
      customers: [],
    }),
  },
}))

vi.mock('@/api/apiClient', () => ({
  apiClient: {
    getBlob: vi.fn().mockResolvedValue(new Blob(['pdf-content'], { type: 'application/pdf' })),
  },
}))

const sampleBatch = {
  id: 'm1',
  meltingNumber: 'MELT-000025',
  companyId: 'comp-1',
  metalType: 'GOLD',
  processType: 'MELTING_AND_ALLOYING',
  inputSource: 'OLD_JEWELLERY',
  ownershipType: 'COMPANY',
  inputPurity: '24K',
  inputPurityPercent: 99.9,
  inputGrossWeight: 20,
  inputNetWeight: 20,
  inputFineWeight: 19.98,
  targetOutputPurity: '22K',
  targetOutputPurityPercent: 91.6,
  targetOutputForm: 'HALLMARK_INGOT',
  expectedOutputWeight: 21.8122,
  outputPurity: '22K',
  outputPurityPercent: 91.6,
  outputGrossWeight: 21.6,
  outputNetWeight: 21.6,
  outputFineWeight: 19.7856,
  totalAlloyWeight: 1.81,
  addedPreciousFineWeight: 0,
  totalFineInputWeight: 19.98,
  meltingLossWeight: 0.1944,
  fineMetalLossWeight: 0.1944,
  physicalWeightDifference: 0.21,
  recoveryPercentage: 99.03,
  lossPercentage: 0.97,
  warehouseId: 'wh-1',
  warehouse: { id: 'wh-1', name: 'Main Bullion Vault' },
  destinationVaultName: 'VAULT-A',
  destinationLocation: { id: 'loc-1', warehouseId: 'wh-1', zone: 'VAULT-A', rack: 'R1', bin: 'BIN-GOLD-1', status: 'ACTIVE' },
  sourceWarehouse: { id: 'wh-1', name: 'Main Bullion Vault' },
  sourceLocation: { id: 'loc-0', warehouseId: 'wh-1', zone: 'VAULT-IN', rack: 'R0', bin: 'BIN-SCRAP-1', status: 'ACTIVE' },
  outputBatchNumber: 'MELT-LOT-000025',
  operatorName: 'Rameshwar Soni',
  supervisorName: 'Chief Assayer',
  furnaceId: 'IND-FURN-02',
  temperatureC: 1080,
  fluxMaterialDetails: 'Borax 2g',
  fluxWeight: 2,
  referenceDocumentNumber: 'OGB-2026-88',
  status: 'IN_PROGRESS',
  requiresVarianceApproval: false,
  inputs: [
    {
      id: 'inp-1',
      meltingId: 'm1',
      itemCode: 'SCRAP-OGB-2026-88',
      purity: '24K',
      purityPercent: 99.9,
      grossWeight: 20,
      netWeight: 20,
      fineWeight: 19.98,
    },
  ],
  alloys: [
    {
      id: 'al-1',
      meltingId: 'm1',
      alloyType: 'Deoxidized Copper',
      alloyPurity: 'Cu',
      alloyPurityPercent: 0,
      alloyWeight: 1.81,
      preciousFineWeight: 0,
      sourceType: 'WORKSHOP_CONSUMABLE',
    },
  ],
  attachments: [
    {
      id: 'att-1',
      meltingId: 'm1',
      category: 'WEIGHING_SLIP',
      fileName: 'slip_1.pdf',
      originalName: 'weigh_slip_025.pdf',
      mimeType: 'application/pdf',
      fileSize: 2048,
      fileUrl: '/api/v1/metals/melting/attachments/file/att-1',
      uploadedAt: new Date().toISOString(),
    },
  ],
  auditLogs: [
    {
      id: 'aud-1',
      meltingId: 'm1',
      action: 'STARTED',
      fromStatus: 'APPROVED',
      toStatus: 'IN_PROGRESS',
      actorName: 'Rameshwar Soni',
      remarks: 'Charged furnace IND-FURN-02',
      createdAt: new Date().toISOString(),
    },
  ],
  stockMovements: {
    inventoryLedgers: [],
    metalLedgers: [],
    outputItem: null,
  },
  createdAt: new Date().toISOString(),
}

function renderDetails(initialUrl = '/metals/melting/m1') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[initialUrl]}>
        <Routes>
          <Route path="/metals/melting/:id" element={<MeltingBatchDetails />} />
          <Route path="/metals" element={<div>Metals Hub</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  )
}

describe('MeltingBatchDetails page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(metalsApi.getMeltingById).mockResolvedValue(sampleBatch as any)
  })

  it('renders complete batch inputs, alloy additions, destination bin, attachments and audit log', async () => {
    renderDetails()

    await waitFor(() => {
      expect(screen.getAllByText('MELT-000025').length).toBeGreaterThanOrEqual(1)
    })

    expect(screen.getByText('SCRAP-OGB-2026-88')).toBeDefined()
    expect(screen.getByText('Deoxidized Copper')).toBeDefined()
    expect(screen.getByText(/BIN-GOLD-1/)).toBeDefined()
    expect(screen.getByText('weigh_slip_025.pdf')).toBeDefined()
    expect(screen.getByText('Charged furnace IND-FURN-02')).toBeDefined()
  })

  it('opens completion workflow panel for IN_PROGRESS batch and submits actual output measurements', async () => {
    renderDetails()

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Record Output & Complete/i })).toBeDefined()
    })

    fireEvent.click(screen.getByRole('button', { name: /Record Output & Complete/i }))

    const netField = screen.getByLabelText(/Actual Net Weight \(g\)/i)
    fireEvent.change(netField, { target: { value: '21.5' } })

    fireEvent.click(screen.getByRole('button', { name: /Save Completion/i }))

    await waitFor(() => {
      expect(metalsApi.completeMelting).toHaveBeenCalledWith(
        'm1',
        expect.objectContaining({ outputPurity: '22K', outputNetWeight: 21.5 })
      )
    })
  })
})
