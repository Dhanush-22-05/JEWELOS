import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  logisticsApi,
  type DeliveryNote,
  type EligibleCustomerOrder,
  type CargoConsignment,
  type EligibleCargoSourcesResponse,
} from '../api/logisticsApi'
import type { StockTransfer } from '../api/inventoryApi'
import { Logistics } from './Logistics'

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
})

const SAMPLE_DELIVERY_NOTES: DeliveryNote[] = [
  {
    id: 'dn-live-1',
    deliveryNumber: 'DN-2026-AA1122',
    customerId: 'cust-1',
    salesOrderId: 'so-1',
    salesInvoiceId: 'inv-1',
    deliveryDate: '2026-11-18T10:30:00Z',
    status: 'DELIVERED',
    deliveryMethod: 'SHOWROOM_PICKUP',
    deliveredBy: 'Vikram Joshi',
    receivedByCustomerName: 'Priya Mehta',
    receivedByPhone: '+91 98201 12345',
    recipientRelationship: 'SELF',
    recipientIdProofType: 'AADHAAR',
    recipientIdProofNumber: 'XXXX-8842',
    identityProofRef: 'AADHAAR: XXXX-8842',
    packagingType: 'VELVET_BOX',
    securitySealNo: 'SEAL-2026-8842',
    notes: '22K Bridal Kundan Set handed over with warranty card.',
    salesOrder: { id: 'so-1', orderNumber: 'SO-2026-0091', totalAmount: 485000, status: 'FULFILLED' },
    salesInvoice: { id: 'inv-1', invoiceNumber: 'INV-2026-8812', grandTotal: 485000, status: 'PAID' },
    customer: { id: 'cust-1', firstName: 'Priya', lastName: 'Mehta', mobile: '+91 98201 12345' },
    items: [
      {
        id: 'dni-1',
        deliveryNoteId: 'dn-live-1',
        name: '22K Bridal Kundan Set',
        sku: 'KUNDAN-22K',
        quantity: 1,
        grossWeight: 48.5,
        netWeight: 46.2,
        fineWeight: 42.3,
        unitPrice: 485000,
        totalValue: 485000,
        status: 'DELIVERED',
      },
    ],
    gatePasses: [
      {
        id: 'gp-1',
        gatePassNumber: 'GP-DEL-9901',
        passType: 'CUSTOMER_DELIVERY',
        carrierOrPersonName: 'Priya Mehta',
        sealNumber: 'SEAL-2026-8842',
        itemCount: 1,
        grossWeightGrams: 48.5,
        status: 'DISPATCHED',
        validFrom: '2026-11-18T10:30:00Z',
        createdAt: '2026-11-18T10:30:00Z',
      },
    ],
    statusHistory: [
      {
        id: 'hist-1',
        previousStatus: 'READY_FOR_DISPATCH',
        newStatus: 'DELIVERED',
        changedByName: 'Vikram Joshi',
        notes: 'Customer signed handover confirmation.',
        timestamp: '2026-11-18T10:45:00Z',
      },
    ],
  },
  {
    id: 'dn-live-2',
    deliveryNumber: 'DN-2026-BB3344',
    customerId: 'cust-2',
    salesOrderId: 'so-2',
    salesInvoiceId: 'inv-2',
    deliveryDate: '2026-11-18T12:15:00Z',
    status: 'READY_FOR_DISPATCH',
    deliveryMethod: 'COURIER',
    deliveredBy: 'Ramesh Kadam',
    receivedByCustomerName: 'Rajesh Shah',
    receivedByPhone: '+91 98334 56789',
    securitySealNo: 'SEAL-SOL-410',
    notes: 'GIA 1.5ct Solitaire Ring sealed for courier pickup.',
    salesOrder: { id: 'so-2', orderNumber: 'SO-2026-0095', totalAmount: 720000, status: 'PARTIALLY_FULFILLED' },
    salesInvoice: { id: 'inv-2', invoiceNumber: 'INV-2026-8815', grandTotal: 720000, status: 'PAID' },
    customer: { id: 'cust-2', firstName: 'Rajesh', lastName: 'Shah', mobile: '+91 98334 56789' },
  },
]

const SAMPLE_ELIGIBLE_ORDERS: EligibleCustomerOrder[] = [
  {
    id: 'so-custom-1',
    orderNumber: 'SO-CUSTOM-2026-01',
    orderDate: '2026-11-10T09:00:00Z',
    status: 'CONFIRMED',
    totalAmount: 950000,
    advanceAmount: 300000,
    balanceAmount: 650000,
    branchId: 'branch-main',
    branchName: 'Main Branch',
    totalDeliverableQuantity: 2,
    customer: {
      id: 'cust-neha',
      firstName: 'Neha',
      lastName: 'Kapoor',
      mobile: '9822200112',
      email: 'neha@example.com',
      address: 'Mumbai, Maharashtra',
    },
    salesInvoices: [
      {
        id: 'inv-neha-1',
        invoiceNumber: 'INV-2026-9001',
        invoiceDate: '2026-11-17T10:00:00Z',
        grandTotal: 950000,
        paidAmount: 950000,
        balanceAmount: 0,
        paymentStatus: 'PAID',
        status: 'PAID',
      },
    ],
    items: [
      {
        id: 'soi-approved',
        salesOrderId: 'so-custom-1',
        productId: 'prod-1',
        sku: 'SOL-NECK-18K',
        barcode: 'HUID-881234',
        description: 'Bespoke 18K Solitaire Necklace',
        purity: '18K',
        itemType: 'JEWELLERY',
        orderQuantity: 2,
        fulfilledQuantity: 0,
        previouslyDeliveredQuantity: 0,
        producedQuantity: 2,
        qcApprovedQuantity: 2,
        availableToDeliver: 2,
        deliveryBlockReason: null,
        grossWeight: 28.5,
        netWeight: 26.3,
        fineWeight: 19.72,
        unitRate: 475000,
        totalAmount: 950000,
        isCustomManufacturing: true,
        manufacturingTrace: {
          productionOrderId: 'mo-1',
          productionOrderNumber: 'MO-2026-441',
          productionOrderStatus: 'COMPLETED',
          bomNumber: 'BOM-2026-019',
          jobCardId: 'jc-1',
          jobCardNumber: 'JC-2026-771',
          karigarName: 'Master Artisan Ramesh',
          productionOutputId: 'mout-1',
          productionOutputNumber: 'MOUT-2026-991',
          qcStatus: 'APPROVED',
          barcode: 'HUID-881234',
          certificateNumber: 'GIA-2026-8812',
          actualGrossWeight: 28.5,
          actualNetWeight: 26.3,
          actualFineWeight: 19.72,
        },
      },
      {
        id: 'soi-blocked',
        salesOrderId: 'so-custom-1',
        productId: 'prod-2',
        sku: 'EAR-18K',
        description: 'Matching Solitaire Earrings (Pending QC)',
        purity: '18K',
        itemType: 'JEWELLERY',
        orderQuantity: 1,
        fulfilledQuantity: 0,
        previouslyDeliveredQuantity: 0,
        producedQuantity: 1,
        qcApprovedQuantity: 0,
        availableToDeliver: 0,
        deliveryBlockReason: 'QC Rejected — re-assay / rework required before delivery',
        grossWeight: 8.2,
        netWeight: 7.8,
        fineWeight: 5.85,
        unitRate: 120000,
        totalAmount: 120000,
        isCustomManufacturing: true,
        manufacturingTrace: {
          productionOrderId: 'mo-2',
          productionOrderNumber: 'MO-2026-442',
          qcStatus: 'REJECTED',
        },
      },
    ],
  },
]

const renderLogistics = (initialEntry = '/logistics') => {
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/logistics" element={<Logistics />} />
          <Route path="/logistics/:tab" element={<Logistics />} />
          <Route path="/inventory/transfers" element={<div>Inventory Transfers Page</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  )
}

describe('Logistics & Delivery Module', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    queryClient.clear()
  })

  it('1. Renders server-backed Delivery Notes without injecting fake seed rows on empty response', async () => {
    vi.spyOn(logisticsApi, 'getDeliveryNotes').mockResolvedValue([])
    renderLogistics()

    expect(screen.getByRole('heading', { name: /Logistics & Delivery/i })).toBeInTheDocument()
    expect(screen.getByTestId('tab-delivery-notes')).toBeInTheDocument()
    expect(screen.getByTestId('tab-transit-dispatches')).toBeInTheDocument()
    expect(screen.getByTestId('tab-valuables-cargo')).toBeInTheDocument()

    expect(await screen.findByText(/No delivery notes match your filter criteria/i)).toBeInTheDocument()
    expect(screen.queryByText('DN-2026-0041')).not.toBeInTheDocument()
    expect(screen.getByTestId('kpi-dn-total')).toHaveTextContent('0')
  })

  it('2. Displays live PostgreSQL delivery notes, KPI counts, and filters via search & status', async () => {
    vi.spyOn(logisticsApi, 'getDeliveryNotes').mockResolvedValue(SAMPLE_DELIVERY_NOTES)
    renderLogistics()

    expect(await screen.findByText('DN-2026-AA1122')).toBeInTheDocument()
    expect(screen.getByText('DN-2026-BB3344')).toBeInTheDocument()
    expect(screen.getByTestId('kpi-dn-total')).toHaveTextContent('2')
    expect(screen.getByTestId('kpi-dn-delivered')).toHaveTextContent('1')
    expect(screen.getByTestId('kpi-dn-ready')).toHaveTextContent('1')

    const searchInput = screen.getByTestId('delivery-search-input')
    fireEvent.change(searchInput, { target: { value: 'SO-2026-0095' } })

    expect(screen.getByText('DN-2026-BB3344')).toBeInTheDocument()
    expect(screen.queryByText('DN-2026-AA1122')).not.toBeInTheDocument()

    fireEvent.click(screen.getByText('Reset'))
    expect(screen.getByText('DN-2026-AA1122')).toBeInTheDocument()
  })

  it('3. Walks through New Delivery Note wizard with custom manufacturing QC trace, partial delivery, and excess qty validation', async () => {
    vi.spyOn(logisticsApi, 'getDeliveryNotes').mockResolvedValue([])
    vi.spyOn(logisticsApi, 'getEligibleOrders').mockResolvedValue(SAMPLE_ELIGIBLE_ORDERS)
    const createSpy = vi.spyOn(logisticsApi, 'createDeliveryNote').mockResolvedValue(SAMPLE_DELIVERY_NOTES[1]!)

    renderLogistics()
    fireEvent.click(screen.getByTestId('add-delivery-note-btn'))

    expect(await screen.findByTestId('create-delivery-note-modal')).toBeInTheDocument()
    const orderSelector = await screen.findByTestId('modal-delivery-order-selector')
    await screen.findByRole('option', { name: /SO-CUSTOM-2026-01/i })

    // Select custom order
    fireEvent.change(orderSelector, { target: { value: 'so-custom-1' } })

    // Customer & linked invoice auto-populated
    expect(screen.getByTestId('modal-delivery-customer-card')).toHaveTextContent('Neha Kapoor')
    expect(screen.getByTestId('modal-delivery-invoice-selector')).toHaveValue('inv-neha-1')

    // Go to Step 2: Manufacturing & Items
    fireEvent.click(screen.getByTestId('delivery-wizard-next'))
    expect(screen.getByText('MO-2026-441')).toBeInTheDocument()
    expect(screen.getByText('BOM-2026-019')).toBeInTheDocument()
    expect(screen.getByText('Master Artisan Ramesh')).toBeInTheDocument()
    expect(screen.getByText(/QC Rejected/i)).toBeInTheDocument()

    // Blocked item input is disabled
    expect(screen.getByTestId('delivery-qty-input-soi-blocked')).toBeDisabled()

    // Excess quantity triggers clear error message
    const qtyInput = screen.getByTestId('delivery-qty-input-soi-approved')
    fireEvent.change(qtyInput, { target: { value: '5' } })
    expect(screen.getByTestId('delivery-modal-error')).toHaveTextContent(/exceeds remaining eligible quantity/i)

    // Partial delivery: deliver 1 of 2
    fireEvent.change(qtyInput, { target: { value: '1' } })
    expect(screen.queryByTestId('delivery-modal-error')).not.toBeInTheDocument()

    // Go to Step 3: Recipient & Security
    fireEvent.click(screen.getByTestId('delivery-wizard-next'))
    expect(screen.getByTestId('modal-delivery-receivername')).toHaveValue('Neha Kapoor')
    fireEvent.change(screen.getByTestId('modal-delivery-seal'), { target: { value: 'SEAL-CUSTOM-01' } })

    // Go to Step 4: Review & Issue
    fireEvent.click(screen.getByTestId('delivery-wizard-next'))
    fireEvent.click(screen.getByTestId('modal-delivery-issue'))

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledTimes(1)
    })

    const submitted = createSpy.mock.calls[0]![0]
    expect(submitted.salesOrderId).toBe('so-custom-1')
    expect(submitted.salesInvoiceId).toBe('inv-neha-1')
    expect(submitted.customerId).toBe('cust-neha')
    expect(submitted.status).toBe('READY_FOR_DISPATCH')
    expect(submitted.securitySealNo).toBe('SEAL-CUSTOM-01')
    expect(submitted.items).toHaveLength(1)
    expect(submitted.items?.[0]?.quantity).toBe(1)
    expect(submitted.items?.[0]?.productionOutputId).toBe('mout-1')
  })

  it('4. Opens Delivery Note Details modal with audit history and printable Gate Pass modal', async () => {
    vi.spyOn(logisticsApi, 'getDeliveryNotes').mockResolvedValue(SAMPLE_DELIVERY_NOTES)
    vi.spyOn(logisticsApi, 'getDeliveryNoteById').mockResolvedValue(SAMPLE_DELIVERY_NOTES[0]!)

    renderLogistics()
    expect(await screen.findByText('DN-2026-AA1122')).toBeInTheDocument()

    // Open Details Modal
    const viewBtns = screen.getAllByTitle(/View Delivery Note Details & Audit Trail/i)
    fireEvent.click(viewBtns[0]!)
    const detailsModal = await screen.findByTestId('delivery-note-details-modal')
    expect(within(detailsModal).getByText('GP-DEL-9901')).toBeInTheDocument()
    expect(within(detailsModal).getByText(/Customer signed handover confirmation/i)).toBeInTheDocument()

    // Open Gate Pass directly from details
    fireEvent.click(within(detailsModal).getByRole('button', { name: /Gate Pass/i }))
    expect(screen.getByText('SECURITY GATE PASS & OUTWARD DISPATCH SLIP')).toBeInTheDocument()
    expect(screen.getAllByText(/GP-DEL-9901/).length).toBeGreaterThan(0)
    expect(screen.getByText(/Vault Custodian/i)).toBeInTheDocument()
    expect(screen.getByText(/Receiver Signature/i)).toBeInTheDocument()
  })

  it('5. Switches to Transit Dispatches tab via URL parameter and displays server-backed empty state', async () => {
    vi.spyOn(logisticsApi, 'getTransitDispatches').mockResolvedValue([])
    renderLogistics('/logistics?tab=dispatches')

    expect(screen.getByTestId('tab-transit-dispatches')).toBeInTheDocument()
    expect(screen.getByTestId('add-dispatch-btn')).toBeInTheDocument()
    expect(await screen.findByText('No transit dispatches match your search.')).toBeInTheDocument()
  })

  it('6. Selects an eligible Stock Transfer in Transit Dispatches modal', async () => {
    const eligibleTransfer: StockTransfer = {
      id: 'transfer-001',
      transferNumber: 'ST-2026-001',
      transferType: 'INTER_BRANCH',
      companyId: 'company-001',
      sourceWarehouseId: 'warehouse-source',
      destWarehouseId: 'warehouse-destination',
      status: 'READY_FOR_DISPATCH',
      requestedByUserId: 'employee-001',
      approvedByUserId: 'manager-002',
      approvedAt: '2026-11-18T10:15:00.000Z',
      createdAt: '2026-11-18T10:00:00.000Z',
      updatedAt: '2026-11-18T10:15:00.000Z',
      requestedByUser: { id: 'employee-001', name: 'Rajesh Sharma' },
      approvedByUser: { id: 'manager-002', name: 'Vikram Singhania' },
      sourceWarehouse: {
        id: 'warehouse-source',
        name: 'Source Vault',
        branch: { id: 'branch-source', name: 'Source Branch' },
      },
      destWarehouse: {
        id: 'warehouse-destination',
        name: 'Destination Vault',
        branch: { id: 'branch-destination', name: 'Destination Branch' },
      },
      items: [
        {
          id: 'transfer-item-001',
          requestedSku: 'GOLD-001',
          requestedName: 'Gold Necklace',
          quantity: 2,
          grossWeight: 10,
          fineWeight: 9,
          status: 'RESERVED',
          inventoryItem: {
            id: 'inv-item-001',
            sku: 'GOLD-001',
            barcode: 'BC-99881',
            name: 'Gold Necklace',
            purity: '22K',
          },
        },
      ],
    }
    vi.spyOn(logisticsApi, 'getEligibleStockTransfers').mockResolvedValue([eligibleTransfer])
    vi.spyOn(logisticsApi, 'getTransitDispatches').mockResolvedValue([])
    renderLogistics('/logistics?tab=dispatches')

    fireEvent.click(screen.getByTestId('add-dispatch-btn'))
    const selector = await screen.findByTestId('modal-dispatch-transfer-selector')
    await screen.findByRole('option', { name: /ST-2026-001/ })
    fireEvent.change(selector, { target: { value: eligibleTransfer.id } })

    expect(screen.getByText('ST-2026-001')).toBeInTheDocument()
    expect(screen.getByText('Source Branch / Source Vault')).toBeInTheDocument()
    expect(screen.getByText('Destination Branch / Destination Vault')).toBeInTheDocument()
    expect(screen.getByText(/Sending Branch Dispatch Acceptance/i)).toBeInTheDocument()
    expect(screen.getByText('Vikram Singhania')).toBeInTheDocument()
    expect(screen.getByText(/Receiving Branch Request Initiation/i)).toBeInTheDocument()
    expect(screen.getByText('Rajesh Sharma')).toBeInTheDocument()
    expect(screen.getByText(/Purity: 22K/i)).toBeInTheDocument()
  })

  it('6b. Displays clear empty state message when no accepted inter-branch transfers are ready for dispatch', async () => {
    vi.spyOn(logisticsApi, 'getEligibleStockTransfers').mockResolvedValue([])
    vi.spyOn(logisticsApi, 'getTransitDispatches').mockResolvedValue([])
    renderLogistics('/logistics?tab=dispatches')

    fireEvent.click(screen.getByTestId('add-dispatch-btn'))
    expect(await screen.findByText('No accepted inter-branch transfers are ready for dispatch from this branch.')).toBeInTheDocument()
  })

  it('6c. Submits Transit Dispatch modal with valid custody seal, driver name, and generates dispatch', async () => {
    const eligibleTransfer: StockTransfer = {
      id: 'transfer-live-100',
      transferNumber: 'ST-2026-555',
      transferType: 'INTER_BRANCH',
      sourceWarehouseId: 'wh-src-1',
      destWarehouseId: 'wh-dest-1',
      status: 'READY_FOR_DISPATCH',
      sourceWarehouse: { id: 'wh-src-1', name: 'Zaveri Vault', branch: { id: 'b-src', name: 'Mumbai Main' } },
      destWarehouse: { id: 'wh-dest-1', name: 'Connaught Vault', branch: { id: 'b-dest', name: 'Delhi Flagship' } },
      requestedByUserId: 'usr-delhi',
      approvedByUserId: 'usr-mumbai',
      items: [
        {
          id: 'item-555',
          requestedSku: 'GOLD-KUNDAN-01',
          requestedName: 'Kundan Necklace',
          quantity: 1,
          grossWeight: 45.5,
          fineWeight: 41.2,
          status: 'RESERVED',
        },
      ],
    }

    const createSpy = vi.spyOn(logisticsApi, 'createTransitDispatch').mockResolvedValue({
      id: 'td-created-1',
      dispatchNumber: 'TD-2026-8800',
      transferNumber: 'ST-2026-555',
      sourceBranch: 'Mumbai Main',
      destinationBranch: 'Delhi Flagship',
      securitySealNo: 'SEAL-2026-9911',
      transportMode: 'ARMORED_VAN',
      custodianName: 'Sunil Shinde',
      itemCount: 1,
      grossWeightGrams: 45.5,
      fineWeightGrams: 41.2,
      status: 'IN_TRANSIT',
      dispatchedAt: new Date().toISOString(),
    })
    vi.spyOn(logisticsApi, 'getEligibleStockTransfers').mockResolvedValue([eligibleTransfer])
    vi.spyOn(logisticsApi, 'getTransitDispatches').mockResolvedValue([])
    renderLogistics('/logistics?tab=dispatches')

    fireEvent.click(screen.getByTestId('add-dispatch-btn'))
    const selector = await screen.findByTestId('modal-dispatch-transfer-selector')
    await screen.findByRole('option', { name: /ST-2026-555/ })
    fireEvent.change(selector, { target: { value: eligibleTransfer.id } })

    const sealInput = screen.getByTestId('modal-dispatch-sealno')
    fireEvent.change(sealInput, { target: { value: 'SEAL-2026-9911' } })

    const custodianInput = screen.getByTestId('modal-dispatch-custodian')
    fireEvent.change(custodianInput, { target: { value: 'Sunil Shinde' } })

    const saveBtn = screen.getByTestId('modal-save-dispatch-btn')
    expect(saveBtn).not.toBeDisabled()
    fireEvent.click(saveBtn)

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalled()
      expect(createSpy.mock.calls[0][0]).toMatchObject({
        stockTransferId: 'transfer-live-100',
        securitySealNo: 'SEAL-2026-9911',
        custodianName: 'Sunil Shinde',
        transportMode: 'ARMORED_VAN',
      })
    })
  })

  it('6d. Prevents empty submission when no stock transfer is selected', async () => {
    vi.spyOn(logisticsApi, 'getEligibleStockTransfers').mockResolvedValue([])
    vi.spyOn(logisticsApi, 'getTransitDispatches').mockResolvedValue([])
    renderLogistics('/logistics?tab=dispatches')

    fireEvent.click(screen.getByTestId('add-dispatch-btn'))
    const saveBtn = await screen.findByTestId('modal-save-dispatch-btn')
    expect(saveBtn).toBeDisabled()
  })

  it('7. Switches to Insurance & Valuables Cargo tab and renders secured couriers', async () => {
    renderLogistics('/logistics?tab=cargo')

    expect(screen.getByTestId('tab-valuables-cargo')).toBeInTheDocument()
    expect(screen.getByTestId('add-cargo-btn')).toBeInTheDocument()
    expect(screen.getAllByText('Sequel Logistics').length).toBeGreaterThan(0)
  })

  it('8. Switches to Insurance & Valuables Cargo tab, verifies 8 live KPI cards and filters', async () => {
    const mockCargoList: CargoConsignment[] = [
      {
        id: 'cargo-live-1',
        consignmentNumber: 'CRG-2026-0001',
        sourceType: 'CUSTOMER_DELIVERY',
        deliveryNoteId: 'dn-live-1',
        carrierName: 'Sequel Logistics',
        transportMode: 'ARMORED_VEHICLE',
        awbTrackingNumber: 'SQ-8899-1001',
        origin: 'Zaveri Bazaar Main Vault, Mumbai',
        destination: 'Pali Hill, Bandra West, Mumbai',
        cargoType: 'HIGH_JEWELLERY',
        declaredValue: 485000,
        insuredValue: 485000,
        insurancePolicyRef: 'NEW-INDIA-CARGO-8842',
        packageCount: 1,
        securityBagSeal: 'BAG-SEAL-99120',
        sealVerifiedAtDispatch: true,
        status: 'IN_TRANSIT',
        dispatchDate: '2026-11-18T10:00:00Z',
        expectedDeliveryDate: '2026-11-19T14:00:00Z',
        recipientName: 'Priya Mehta',
        claimStatus: 'NONE',
        deliveryNote: {
          id: 'dn-live-1',
          deliveryNumber: 'DN-2026-AA1122',
          customerName: 'Priya Mehta',
          customerMobile: '+91 98201 12345',
          totalValue: 485000,
          grossWeight: 48.5,
          itemCount: 1,
          status: 'OUT_FOR_DELIVERY',
          items: [],
        },
      },
      {
        id: 'cargo-live-2',
        consignmentNumber: 'CRG-2026-0002',
        sourceType: 'INTER_BRANCH_TRANSFER',
        transitDispatchId: 'td-1',
        carrierName: 'BVC Logistics',
        transportMode: 'AIR_CARGO',
        awbTrackingNumber: 'BVC-9900-2002',
        origin: 'Mumbai Hub',
        destination: 'Karol Bagh Flagship Store, Delhi',
        cargoType: 'GOLD_BULLION',
        declaredValue: 1250000,
        insuredValue: 1250000,
        insurancePolicyRef: 'TATA-AIG-CARGO-5511',
        packageCount: 2,
        securityBagSeal: 'BAG-SEAL-77331',
        sealVerifiedAtDispatch: true,
        status: 'COMPLETED',
        dispatchDate: '2026-11-17T09:00:00Z',
        expectedDeliveryDate: '2026-11-18T11:00:00Z',
        recipientName: 'Delhi Vault Custodian',
        claimStatus: 'NONE',
        transitDispatch: {
          id: 'td-1',
          dispatchNumber: 'TD-2026-001',
          transferNumber: 'ST-2026-001',
          sourceBranchName: 'Mumbai Central',
          destBranchName: 'Delhi Flagship',
          status: 'DELIVERED',
          grossWeightGrams: 250,
          itemCount: 4,
        },
      },
    ]

    vi.spyOn(logisticsApi, 'getCargoConsignments').mockResolvedValue(mockCargoList)
    renderLogistics('/logistics?tab=cargo')

    expect(screen.getByTestId('tab-valuables-cargo')).toBeInTheDocument()
    expect(await screen.findByText('CRG-2026-0001')).toBeInTheDocument()
    expect(screen.getByText('CRG-2026-0002')).toBeInTheDocument()

    // 8 KPI verification
    expect(screen.getByText(/Active Insured Value/i)).toBeInTheDocument()
    expect(screen.getByText(/Active Consignments/i)).toBeInTheDocument()
    expect(screen.getByText(/Dispatched Shipments/i)).toBeInTheDocument()
    expect(screen.getAllByText(/Out for Delivery/i).length).toBeGreaterThan(0)
    expect(screen.getByText(/Delivered \/ Received/i)).toBeInTheDocument()
    expect(screen.getByText(/Completed Shipments/i)).toBeInTheDocument()
    expect(screen.getByText(/Delayed Shipments/i)).toBeInTheDocument()
    expect(screen.getByText(/Insurance Policies/i)).toBeInTheDocument()

    // Filter verification
    const searchInput = screen.getByTestId('cargo-search-input')
    fireEvent.change(searchInput, { target: { value: 'BVC-9900-2002' } })
    expect(screen.getByText('CRG-2026-0002')).toBeInTheDocument()
    expect(screen.queryByText('CRG-2026-0001')).not.toBeInTheDocument()
  })

  it('9. Walks through 5-step Create Cargo Consignment wizard with source linking to Delivery Note', async () => {
    const mockEligibleSources: EligibleCargoSourcesResponse = {
      deliveryNotes: [
        {
          id: 'dn-src-1',
          deliveryNumber: 'DN-2026-ELG01',
          status: 'READY_FOR_DISPATCH',
          deliveryDate: '2026-11-18T10:00:00Z',
          customerId: 'cust-1',
          customerName: 'Ananya Sharma',
          customerMobile: '+91 99887 66554',
          originBranchName: 'Main Showroom',
          destinationAddress: 'Worli Sea Face, Mumbai',
          declaredValue: 650000,
          grossWeight: 52.4,
          itemCount: 2,
          items: [
            {
              id: 'item-1',
              name: '22K Kundan Choker',
              quantity: 1,
              grossWeight: 32.4,
              value: 400000,
            },
            {
              id: 'item-2',
              name: '22K Matching Earrings',
              quantity: 1,
              grossWeight: 20.0,
              value: 250000,
            },
          ],
        },
      ],
      transitDispatches: [],
    }

    vi.spyOn(logisticsApi, 'getEligibleCargoSources').mockResolvedValue(mockEligibleSources)
    const createSpy = vi.spyOn(logisticsApi, 'createCargoConsignment').mockResolvedValue({
      id: 'cargo-new-1',
      consignmentNumber: 'CRG-2026-9999',
      sourceType: 'CUSTOMER_DELIVERY',
      deliveryNoteId: 'dn-src-1',
      carrierName: 'Sequel Logistics',
      transportMode: 'ARMORED_VEHICLE',
      awbTrackingNumber: 'SQ-9999-0001',
      origin: 'Main Showroom',
      destination: 'Worli Sea Face, Mumbai',
      cargoType: 'HIGH_JEWELLERY',
      declaredValue: 650000,
      insuredValue: 650000,
      insurancePolicyRef: 'POL-NEW-99',
      packageCount: 1,
      securityBagSeal: 'SEAL-SEC-99',
      sealVerifiedAtDispatch: true,
      status: 'BOOKED',
      dispatchDate: '2026-11-18T10:00:00Z',
      recipientName: 'Ananya Sharma',
      claimStatus: 'NONE',
    })

    renderLogistics('/logistics?tab=cargo')

    fireEvent.click(screen.getByTestId('add-cargo-btn'))
    const modal = await screen.findByTestId('create-cargo-modal')
    expect(modal).toBeInTheDocument()

    // Step 1: Select Delivery Note
    const dnCard = await screen.findByTestId('source-dn-dn-src-1')
    expect(within(dnCard).getByText('DN-2026-ELG01')).toBeInTheDocument()
    fireEvent.click(dnCard)

    // Step 2: Review Source Items & Route
    fireEvent.click(within(modal).getByTestId('wizard-next-btn'))
    expect(await within(modal).findByText('22K Kundan Choker')).toBeInTheDocument()
    expect(within(modal).getByText('DN-2026-ELG01')).toBeInTheDocument()

    // Step 3: Transporter Details
    fireEvent.click(within(modal).getByTestId('wizard-next-btn'))
    const awbInput = within(modal).getByTestId('wizard-cargo-awb')
    fireEvent.change(awbInput, { target: { value: 'SQ-9999-0001' } })

    // Step 4: Security & Insurance
    fireEvent.click(within(modal).getByTestId('wizard-next-btn'))
    expect(within(modal).getByText(/Tamper-Proof Packaging & Security Seals/i)).toBeInTheDocument()

    // Step 5: Review & Confirm Booking
    fireEvent.click(within(modal).getByTestId('wizard-next-btn'))
    expect(within(modal).getByText(/Review & Authorize Consignment Booking/i)).toBeInTheDocument()

    fireEvent.click(within(modal).getByTestId('wizard-confirm-booking-btn'))

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledTimes(1)
    })
    const payload = createSpy.mock.calls[0]![0]
    expect(payload.sourceType).toBe('CUSTOMER_DELIVERY')
    expect(payload.deliveryNoteId).toBe('dn-src-1')
    expect(payload.declaredValue).toBe(650000)
  })

  it('10. Opens Cargo Details modal with tracking audit trail and records destination receipt', async () => {
    const mockCargoDetail: CargoConsignment = {
      id: 'cargo-live-10',
      consignmentNumber: 'CRG-2026-0010',
      sourceType: 'CUSTOMER_DELIVERY',
      deliveryNoteId: 'dn-live-1',
      carrierName: 'Sequel Logistics',
      transportMode: 'ARMORED_VEHICLE',
      awbTrackingNumber: 'SQ-8899-1010',
      origin: 'Zaveri Bazaar Main Vault, Mumbai',
      destination: 'Pali Hill, Bandra West, Mumbai',
      cargoType: 'HIGH_JEWELLERY',
      declaredValue: 485000,
      insuredValue: 485000,
      insurancePolicyRef: 'NEW-INDIA-CARGO-8842',
      packageCount: 1,
      securityBagSeal: 'BAG-SEAL-99120',
      sealVerifiedAtDispatch: true,
      status: 'OUT_FOR_DELIVERY',
      dispatchDate: '2026-11-18T10:00:00Z',
      expectedDeliveryDate: '2026-11-19T14:00:00Z',
      recipientName: 'Priya Mehta',
      claimStatus: 'NONE',
      deliveryNote: {
        id: 'dn-live-1',
        deliveryNumber: 'DN-2026-AA1122',
        customerName: 'Priya Mehta',
        customerMobile: '+91 98201 12345',
        totalValue: 485000,
        grossWeight: 48.5,
        itemCount: 1,
        status: 'OUT_FOR_DELIVERY',
        items: [],
      },
      statusHistory: [
        {
          id: 'csh-10',
          previousStatus: 'IN_TRANSIT',
          newStatus: 'OUT_FOR_DELIVERY',
          changedByName: 'Bandra Delivery Hub',
          notes: 'Van out for delivery to customer residence',
          timestamp: '2026-11-18T11:00:00Z',
        },
      ],
    }

    vi.spyOn(logisticsApi, 'getCargoConsignments').mockResolvedValue([mockCargoDetail])
    vi.spyOn(logisticsApi, 'getCargoById').mockResolvedValue(mockCargoDetail)

    renderLogistics('/logistics?tab=cargo')

    const viewBtn = await screen.findByTestId('cargo-view-btn-cargo-live-10')
    fireEvent.click(viewBtn)

    const modal = await screen.findByTestId('cargo-details-modal')
    expect(modal).toBeInTheDocument()
    expect(await within(modal).findByText('CRG-2026-0010')).toBeInTheDocument()
    expect(within(modal).getByText('SQ-8899-1010')).toBeInTheDocument()

    // Switch to Tracking Audit Trail tab to inspect audit events
    fireEvent.click(within(modal).getByRole('button', { name: /Tracking Audit Trail/i }))
    expect(within(modal).getByText(/Van out for delivery to customer residence/i)).toBeInTheDocument()
    expect(within(modal).getByTestId('btn-record-receipt')).toBeInTheDocument()
  })

  it('11. Verifies Partially Delivered status filter and vehicle/address capture in wizard', async () => {
    vi.spyOn(logisticsApi, 'getDeliveryNotes').mockResolvedValue(SAMPLE_DELIVERY_NOTES)
    vi.spyOn(logisticsApi, 'getEligibleOrders').mockResolvedValue(SAMPLE_ELIGIBLE_ORDERS)
    const createSpy = vi.spyOn(logisticsApi, 'createDeliveryNote').mockResolvedValue(SAMPLE_DELIVERY_NOTES[0]!)

    renderLogistics()

    // Status filter includes Partially Delivered option
    const statusSelect = screen.getByTestId('delivery-status-filter')
    expect(statusSelect).toBeInTheDocument()
    expect(within(statusSelect).getByRole('option', { name: /Partially Delivered/i })).toBeInTheDocument()

    // Open Wizard
    fireEvent.click(screen.getByTestId('add-delivery-note-btn'))
    const orderSelector = await screen.findByTestId('modal-delivery-order-selector')
    fireEvent.change(orderSelector, { target: { value: 'so-custom-1' } })

    // Step 1 -> Step 2
    fireEvent.click(screen.getByTestId('delivery-wizard-next'))
    // Step 2 -> Step 3
    fireEvent.click(screen.getByTestId('delivery-wizard-next'))

    // Verify Address and Vehicle inputs are available in Step 3
    const addressInput = screen.getByTestId('modal-delivery-receiveraddress')
    expect(addressInput).toBeInTheDocument()
    fireEvent.change(addressInput, { target: { value: 'Flat 402, Sea Green Apt, Worli, Mumbai' } })

    const vehicleInput = screen.getByTestId('modal-delivery-vehicle')
    expect(vehicleInput).toBeInTheDocument()
    fireEvent.change(vehicleInput, { target: { value: 'MH-02-XY-9876' } })

    // Step 3 -> Step 4
    fireEvent.click(screen.getByTestId('delivery-wizard-next'))

    // Step 4 review confirms address and vehicle
    expect(screen.getByText(/Flat 402, Sea Green Apt/i)).toBeInTheDocument()
    expect(screen.getByText('MH-02-XY-9876')).toBeInTheDocument()

    // Issue delivery note
    fireEvent.click(screen.getByTestId('modal-delivery-issue'))
    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledTimes(1)
    })
    const submittedPayload = createSpy.mock.calls[0]![0]
    expect(submittedPayload.vehicleNumber).toBe('MH-02-XY-9876')
    expect(submittedPayload.notes).toContain('Flat 402, Sea Green Apt')
  })
})
