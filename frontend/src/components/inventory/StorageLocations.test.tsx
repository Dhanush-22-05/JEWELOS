import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StorageLocationsView } from './StorageLocations'
import { warehouseApi } from '@/api/warehouseApi'
import * as inventoryApiModule from '@/api/inventoryApi'

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, gcTime: 0 } },
})

const mockWarehouses = [
  {
    id: 'wh-main-vault',
    code: 'WH-01',
    name: 'Main Vault & Safe Room',
    description: 'High-security reinforced safe room',
    address: '101 Zaveri Bazaar',
    city: 'Mumbai',
    state: 'Maharashtra',
    status: 'ACTIVE' as const,
    companyId: 'comp-1',
    branchId: 'branch-1',
    branch: { id: 'branch-1', name: 'Main Showroom' },
    locations: [
      {
        id: 'loc-01',
        warehouseId: 'wh-main-vault',
        zone: 'VAULT-ALPHA',
        rack: 'RACK-1',
        bin: 'BIN-101',
        barcode: 'BIN-WH01-101',
        description: '24K Raw Gold Bullion Bars',
        status: 'ACTIVE' as const,
      },
    ],
  },
  {
    id: 'wh-showroom-floor',
    code: 'WH-02',
    name: 'Showroom Display Counter',
    description: 'Ground floor showcase',
    address: '101 Zaveri Bazaar Ground',
    city: 'Mumbai',
    state: 'Maharashtra',
    status: 'ACTIVE' as const,
    companyId: 'comp-1',
    branchId: 'branch-1',
    branch: { id: 'branch-1', name: 'Main Showroom' },
    locations: [
      {
        id: 'loc-05',
        warehouseId: 'wh-showroom-floor',
        zone: 'COUNTER-A',
        rack: 'TOWER-1',
        bin: 'TRAY-01',
        barcode: 'BIN-WH02-T01',
        description: 'Bridal Display Tray',
        status: 'ACTIVE' as const,
      },
    ],
  },
]

const mockBinDetail = {
  id: 'loc-04',
  warehouseId: 'wh-main-vault',
  zone: 'VAULT-BETA',
  rack: 'RACK-3',
  bin: 'LOCKER-08',
  barcode: 'BIN-WH01-L08',
  description: 'High-End Solitaire Rings',
  status: 'ACTIVE' as const,
  warehouse: {
    id: 'wh-main-vault',
    name: 'Main Vault & Safe Room',
    description: 'High-security reinforced safe room',
    address: '101 Zaveri Bazaar',
    city: 'Mumbai',
    state: 'Maharashtra',
    branch: { id: 'branch-1', name: 'Main Showroom' },
  },
  inventoryItems: [
    {
      id: 'item-ring-01',
      sku: 'SKU-RNG-01',
      barcode: 'JWL-BC-RNG',
      itemCode: 'JWL-001',
      name: '18K Diamond Solitaire Ring',
      grossWeight: 4.8,
      netWeight: 4.5,
      purity: '18K',
      quantity: 1,
      status: 'IN_STOCK',
      sellingPrice: 95000,
    },
  ],
  _count: { inventoryItems: 1 },
}

const mockProductLookup = {
  id: 'item-bgl-01',
  sku: 'SKU-BGL-01',
  barcode: 'JWL-BC-BGL',
  itemCode: 'JWL-002',
  name: '22K Traditional Antique Gold Bangle',
  grossWeight: 24.5,
  netWeight: 24.2,
  purity: '22K',
  status: 'IN_STOCK',
  sellingPrice: 165000,
  warehouse: { id: 'wh-main-vault', name: 'Main Vault & Safe Room' },
  location: {
    id: 'loc-01',
    bin: 'BIN-101',
    zone: 'VAULT-ALPHA',
    rack: 'RACK-1',
    barcode: 'BIN-WH01-101',
    description: '24K Raw Gold Bullion Bars',
    status: 'ACTIVE',
  },
}

const renderView = () => {
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <StorageLocationsView />
      </MemoryRouter>
    </QueryClientProvider>
  )
}

describe('Vault Bins & Storage Locations — Barcode-First Frontend Suite', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    queryClient.clear()

    vi.spyOn(warehouseApi, 'list').mockResolvedValue(mockWarehouses)
    vi.spyOn(warehouseApi, 'listAllBins').mockResolvedValue(mockWarehouses[0].locations as any)
  })

  it('1. Barcode-first primary input is prominently rendered and auto-focused at the top', async () => {
    renderView()

    expect(screen.getByRole('heading', { name: /Vault Bins & Storage Locations/i })).toBeInTheDocument()
    expect(screen.getByTestId('barcode-command-center')).toBeInTheDocument()
    expect(screen.getByText(/Scan Barcode \(Primary Action\)/i)).toBeInTheDocument()

    const scannerInput = screen.getByTestId('scanner-input')
    expect(scannerInput).toBeInTheDocument()
    expect(scannerInput).toHaveAttribute('placeholder', expect.stringMatching(/Scan or enter Vault Bin barcode/i))

    // Hardware camera button & action buttons present
    expect(screen.getByTestId('camera-scan-btn')).toBeInTheDocument()
    expect(screen.getByTestId('scan-to-move-btn')).toBeInTheDocument()
    expect(screen.getByTestId('bulk-assign-btn')).toBeInTheDocument()
    expect(screen.getByTestId('add-bin-btn')).toBeInTheDocument()
  })

  it('2. Scanning an existing bin barcode auto-populates all details and displays stored jewellery items', async () => {
    vi.spyOn(warehouseApi, 'scanBin').mockResolvedValue(mockBinDetail)

    renderView()

    const scannerInput = screen.getByTestId('scanner-input')
    fireEvent.change(scannerInput, { target: { value: 'BIN-WH01-L08' } })
    fireEvent.click(screen.getByTestId('scanner-submit-btn'))

    await waitFor(() => {
      expect(warehouseApi.scanBin).toHaveBeenCalledWith('BIN-WH01-L08')
    })

    // Recognized bin card renders with all populated fields
    const binCard = await screen.findByTestId('recognized-bin-card')
    expect(binCard).toBeInTheDocument()

    const binScope = within(binCard)
    expect(binScope.getByText('LOCKER-08')).toBeInTheDocument()
    expect(binScope.getByText('[BIN-WH01-L08]')).toBeInTheDocument()
    expect(binScope.getByText(/Main Vault & Safe Room/i)).toBeInTheDocument()
    expect(binScope.getByText('VAULT-BETA')).toBeInTheDocument()
    expect(binScope.getByText('RACK-3')).toBeInTheDocument()
    expect(binScope.getByText('High-End Solitaire Rings')).toBeInTheDocument()

    // Stored jewellery items table
    expect(screen.getByTestId('bin-stored-items-table')).toBeInTheDocument()
    expect(binScope.getByText('18K Diamond Solitaire Ring')).toBeInTheDocument()
    expect(binScope.getByText('SKU-RNG-01')).toBeInTheDocument()
  })

  it('3. Scanning an individual product barcode locates product details and storage location hierarchy', async () => {
    vi.spyOn(warehouseApi, 'scanBin').mockRejectedValue(new Error('NOT_FOUND'))
    vi.spyOn(warehouseApi, 'lookupProduct').mockResolvedValue(mockProductLookup)

    renderView()

    const scannerInput = screen.getByTestId('scanner-input')
    fireEvent.change(scannerInput, { target: { value: 'JWL-BC-BGL' } })
    fireEvent.click(screen.getByTestId('scanner-submit-btn'))

    await waitFor(() => {
      expect(warehouseApi.lookupProduct).toHaveBeenCalledWith('JWL-BC-BGL')
    })

    // Recognized product card renders
    const prodCard = await screen.findByTestId('recognized-product-card')
    expect(prodCard).toBeInTheDocument()

    const prodScope = within(prodCard)
    expect(prodScope.getByText('22K Traditional Antique Gold Bangle')).toBeInTheDocument()
    expect(prodScope.getByText('SKU-BGL-01')).toBeInTheDocument()
    expect(prodScope.getByText('BIN-101')).toBeInTheDocument()
    expect(prodScope.getByText('VAULT-ALPHA')).toBeInTheDocument()

    // 1-Click Relocate button present
    expect(screen.getByTestId('product-relocate-btn')).toBeInTheDocument()
  })

  it('4. Scanning an unknown barcode displays unknown banner and enables 1-click bin creation with pre-filled barcode', async () => {
    vi.spyOn(warehouseApi, 'scanBin').mockRejectedValue(new Error('NOT_FOUND'))
    vi.spyOn(warehouseApi, 'lookupProduct').mockRejectedValue(new Error('NOT_FOUND'))

    renderView()

    const scannerInput = screen.getByTestId('scanner-input')
    fireEvent.change(scannerInput, { target: { value: 'UNKNOWN-BARCODE-999' } })
    fireEvent.click(screen.getByTestId('scanner-submit-btn'))

    const unknownBanner = await screen.findByTestId('unknown-barcode-banner')
    expect(unknownBanner).toBeInTheDocument()
    expect(within(unknownBanner).getByText(/UNKNOWN-BARCODE-999/)).toBeInTheDocument()

    const createBtn = screen.getByTestId('create-bin-from-unknown-btn')
    fireEvent.click(createBtn)

    // Modal opens with the unknown barcode pre-filled and an auto-generated Bin ID
    expect(screen.getByRole('heading', { name: /Create Bin from Scanned Barcode/i })).toBeInTheDocument()
    expect(screen.getByTestId('modal-bin-barcode')).toHaveValue('UNKNOWN-BARCODE-999')
    expect(screen.getByTestId('modal-bin-code')).not.toHaveValue('')
  })

  it('5. Duplicate barcode conflict displays error alert in bin creation modal', async () => {
    vi.spyOn(warehouseApi, 'createBarcodeBin').mockRejectedValue(
      new Error("Barcode 'BIN-WH01-101' is already assigned to bin 'BIN-101' in warehouse 'Main Vault'")
    )

    renderView()

    fireEvent.click(screen.getByTestId('add-bin-btn'))
    expect(screen.getByRole('heading', { name: /Add New Vault Bin/i })).toBeInTheDocument()

    const barcodeInput = screen.getByTestId('modal-bin-barcode')
    fireEvent.change(barcodeInput, { target: { value: 'BIN-WH01-101' } })

    fireEvent.click(screen.getByTestId('modal-save-bin-btn'))

    expect(await screen.findByTestId('duplicate-barcode-alert')).toBeInTheDocument()
    expect(screen.getByText(/already assigned to bin/i)).toBeInTheDocument()
  })

  it('6. Stock movement workflow: Scan product -> view read-only location -> choose destination warehouse (no bin input) -> confirm relocation', async () => {
    vi.spyOn(warehouseApi, 'lookupProduct').mockResolvedValue(mockProductLookup)
    vi.spyOn(warehouseApi, 'moveStock').mockResolvedValue({
      item: { id: 'item-bgl-01', name: '22K Traditional Antique Gold Bangle' },
      to: {
        warehouse: { id: 'wh-showroom-floor', name: 'Showroom Display Counter' },
        location: { id: 'loc-05', bin: 'TRAY-01' },
      },
    })

    renderView()

    fireEvent.click(screen.getByTestId('scan-to-move-btn'))
    expect(await screen.findByTestId('stock-movement-modal')).toBeInTheDocument()

    // Destination Vault Bin Barcode input and bin camera button must NOT be present
    expect(screen.queryByTestId('move-destination-bin-input')).not.toBeInTheDocument()
    expect(screen.queryByTestId('move-bin-camera-btn')).not.toBeInTheDocument()

    const productInput = screen.getByTestId('move-product-input')
    fireEvent.change(productInput, { target: { value: 'JWL-BC-BGL' } })

    await waitFor(() => {
      expect(warehouseApi.lookupProduct).toHaveBeenCalledWith('JWL-BC-BGL')
    })

    // Matched product & read-only current warehouse/bin location displayed
    expect(await screen.findByTestId('move-scanned-product-card')).toBeInTheDocument()
    expect(screen.getByTestId('move-current-warehouse')).toHaveTextContent('Main Vault & Safe Room')
    expect(screen.getByTestId('move-current-bin')).toHaveTextContent('BIN-101')

    // Source warehouse (Main Vault & Safe Room) must be excluded from destination dropdown
    const destWarehouseSelect = screen.getByTestId('move-destination-warehouse-select') as HTMLSelectElement
    const optionValues = Array.from(destWarehouseSelect.options).map((o) => o.value)
    expect(optionValues).not.toContain('wh-main-vault')
    expect(optionValues).toContain('wh-showroom-floor')

    fireEvent.change(destWarehouseSelect, { target: { value: 'wh-showroom-floor' } })
    fireEvent.change(screen.getByTestId('move-notes-input'), { target: { value: 'Moved for customer demo' } })

    fireEvent.click(screen.getByTestId('confirm-move-stock-btn'))

    await waitFor(() => {
      expect(warehouseApi.moveStock).toHaveBeenCalledWith({
        productBarcode: 'JWL-BC-BGL',
        destinationWarehouseId: 'wh-showroom-floor',
        notes: 'Moved for customer demo',
      })
    })

    const successBanner = await screen.findByTestId('move-stock-success')
    expect(successBanner).toHaveTextContent(/Showroom Display Counter/i)
    expect(successBanner).toHaveTextContent(/TRAY-01/i)
  })

  it('7. Bulk assignment workflow: selects warehouse, active bin, unlocks scan, and confirms assignment button', async () => {
    vi.spyOn(warehouseApi, 'bulkAssign').mockResolvedValue({
      updatedCount: 2,
      destination: { bin: 'BIN-101' },
      items: [],
    })

    renderView()

    fireEvent.click(screen.getByTestId('bulk-assign-btn'))
    expect(await screen.findByTestId('bulk-assign-modal')).toBeInTheDocument()

    // Bin dropdown hidden until warehouse is selected
    expect(screen.queryByTestId('bulk-dest-bin-select')).not.toBeInTheDocument()
    expect(screen.getByTestId('bulk-product-scan-input')).toBeDisabled()

    // Select warehouse -> bin dropdown appears with warehouse's bins
    const whSelect = screen.getByTestId('bulk-dest-warehouse-select')
    fireEvent.change(whSelect, { target: { value: 'wh-main-vault' } })

    const binSelect = (await screen.findByTestId('bulk-dest-bin-select')) as HTMLSelectElement
    await waitFor(() => {
      expect(Array.from(binSelect.options).some((o) => o.value === 'loc-01')).toBe(true)
    })

    fireEvent.change(binSelect, { target: { value: 'loc-01' } })
    await waitFor(() => {
      expect(screen.getByTestId('bulk-product-scan-input')).not.toBeDisabled()
    })

    expect(screen.getByTestId('confirm-bulk-assign-btn')).toBeInTheDocument()
  })

  it('8. Device Camera Scanner opens camera viewfinder modal and captures barcode', async () => {
    renderView()

    fireEvent.click(screen.getByTestId('camera-scan-btn'))
    expect(await screen.findByTestId('camera-modal')).toBeInTheDocument()
    expect(screen.getByTestId('camera-video-feed')).toBeInTheDocument()

    // Test capture via manual capture fallback in modal
    const manualInput = screen.getByTestId('camera-manual-input')
    fireEvent.change(manualInput, { target: { value: 'CAM-SCANNED-BIN-01' } })
    fireEvent.click(screen.getByTestId('camera-capture-submit-btn'))

    // Camera modal closes and barcode is transferred to main scanner
    expect(screen.queryByTestId('camera-modal')).not.toBeInTheDocument()
    expect(screen.getByTestId('scanner-input')).toHaveValue('CAM-SCANNED-BIN-01')
  })

  it('9. USB/Bluetooth wedge scanner listener: Fast keystrokes + Enter key triggers scan', async () => {
    vi.spyOn(warehouseApi, 'scanBin').mockResolvedValue(mockBinDetail)

    renderView()

    // Simulate rapid keystrokes from a physical scanner
    const code = 'BIN-WH01-L08'
    for (const char of code) {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: char }))
    }
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))

    await waitFor(() => {
      expect(warehouseApi.scanBin).toHaveBeenCalledWith('BIN-WH01-L08')
    })
  })

  it('10. Stock movement modal handles invalid barcode, unavailable warehouses/bins, camera capture, and failed move errors', async () => {
    const warehousesWithEdgeCases = [
      ...mockWarehouses,
      {
        id: 'wh-empty-no-bins',
        code: 'WH-03',
        name: 'Empty Staging Vault',
        status: 'ACTIVE' as const,
        companyId: 'comp-1',
        branchId: 'branch-1',
        locations: [],
      },
      {
        id: 'wh-inactive',
        code: 'WH-04',
        name: 'Decommissioned Vault',
        status: 'INACTIVE' as const,
        companyId: 'comp-1',
        branchId: 'branch-1',
        locations: [
          {
            id: 'loc-inactive',
            warehouseId: 'wh-inactive',
            bin: 'OLD-01',
            status: 'ACTIVE' as const,
          },
        ],
      },
    ]

    vi.spyOn(warehouseApi, 'list').mockResolvedValue(warehousesWithEdgeCases as any)
    vi.spyOn(warehouseApi, 'lookupProduct').mockImplementation(async (code: string) => {
      if (code === 'JWL-BC-BGL') return mockProductLookup
      throw Object.assign(new Error('Not found'), { status: 404 })
    })
    vi.spyOn(warehouseApi, 'moveStock').mockRejectedValue(new Error('Server refused relocation'))

    renderView()

    fireEvent.click(screen.getByTestId('scan-to-move-btn'))
    expect(await screen.findByTestId('stock-movement-modal')).toBeInTheDocument()

    // Unified input without separate mode toggles; lookup & camera buttons remain available
    expect(screen.queryByTestId('move-mode-scan')).not.toBeInTheDocument()
    expect(screen.queryByTestId('move-mode-manual')).not.toBeInTheDocument()
    expect(screen.getByTestId('move-product-input')).toBeInTheDocument()
    expect(screen.getByTestId('move-product-lookup-btn')).toBeInTheDocument()
    expect(screen.getByTestId('move-product-camera-btn')).toBeInTheDocument()

    // Inactive warehouses must not appear in destination dropdown
    const destWarehouseSelect = screen.getByTestId('move-destination-warehouse-select') as HTMLSelectElement
    await waitFor(() => {
      const vals = Array.from(destWarehouseSelect.options).map((o) => o.value)
      expect(vals).not.toContain('wh-inactive')
      expect(vals).toContain('wh-empty-no-bins')
    })

    // 1) Invalid barcode feedback
    const productInput = screen.getByTestId('move-product-input')
    fireEvent.change(productInput, { target: { value: 'INVALID-SKU-999' } })
    expect(await screen.findByTestId('move-product-warning')).toHaveTextContent(/not found/i)

    // 2) Valid barcode lookup
    fireEvent.change(productInput, { target: { value: 'JWL-BC-BGL' } })
    expect(await screen.findByTestId('move-scanned-product-card')).toBeInTheDocument()

    // 3) Selecting warehouse with no active bins blocks move and shows clear message
    fireEvent.change(destWarehouseSelect, { target: { value: 'wh-empty-no-bins' } })
    expect(await screen.findByTestId('move-no-bin-alert')).toHaveTextContent(/No active storage bin is available/i)
    expect(screen.getByTestId('confirm-move-stock-btn')).toBeDisabled()

    // 4) Selecting valid warehouse & encountering backend move failure shows error alert
    fireEvent.change(destWarehouseSelect, { target: { value: 'wh-showroom-floor' } })
    expect(screen.getByTestId('confirm-move-stock-btn')).not.toBeDisabled()
    fireEvent.click(screen.getByTestId('confirm-move-stock-btn'))

    expect(await screen.findByTestId('move-stock-error')).toHaveTextContent(/Server refused relocation/i)
  })

  it('11. Add New Vault Bin modal collects bin creation data cleanly without barcode scanner UI', async () => {
    const createSpy = vi.spyOn(warehouseApi, 'createBarcodeBin').mockResolvedValue({
      ...mockBinDetail,
      id: 'loc-new-99',
      bin: 'VAULT-B1',
      zone: 'VAULT-BETA',
      rack: 'RACK-5',
      barcode: 'BIN-TAG-77',
      description: 'Bridal Diamond Sets',
    })

    renderView()

    fireEvent.click(screen.getByTestId('add-bin-btn'))
    expect(screen.getByRole('heading', { name: /Add New Vault Bin/i })).toBeInTheDocument()

    // No barcode scanner / verify lookup UI should appear inside Add New Vault Bin modal
    expect(screen.queryByTestId('modal-bin-camera-btn')).not.toBeInTheDocument()
    expect(screen.queryByTestId('modal-bin-lookup-btn')).not.toBeInTheDocument()

    // Collect all related bin creation fields
    fireEvent.change(screen.getByTestId('modal-bin-warehouse'), { target: { value: 'wh-showroom-floor' } })
    fireEvent.change(screen.getByTestId('modal-bin-code'), { target: { value: 'VAULT-B1' } })
    fireEvent.change(screen.getByTestId('modal-bin-zone'), { target: { value: 'VAULT-BETA' } })
    fireEvent.change(screen.getByTestId('modal-bin-rack'), { target: { value: 'RACK-5' } })
    fireEvent.change(screen.getByTestId('modal-bin-barcode'), { target: { value: 'BIN-TAG-77' } })
    fireEvent.change(screen.getByTestId('modal-bin-desc'), { target: { value: 'Bridal Diamond Sets' } })

    fireEvent.click(screen.getByTestId('modal-save-bin-btn'))

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          warehouseId: 'wh-showroom-floor',
          bin: 'VAULT-B1',
          zone: 'VAULT-BETA',
          rack: 'RACK-5',
          barcode: 'BIN-TAG-77',
          description: 'Bridal Diamond Sets',
          status: 'ACTIVE',
        })
      )
    })
  })

  it('12. Bin Management enforces Warehouse First -> Bin Second -> Warehouse Relocation option, plus row Manage shortcut', async () => {
    const manageSpy = vi.spyOn(warehouseApi, 'manageBinLocation').mockResolvedValue({
      ...mockWarehouses[0].locations[0],
      warehouseId: 'wh-showroom-floor',
      zone: 'SHOWROOM-COUNTER',
      rack: 'CASE-2',
    })

    renderView()

    // 1. Open Bin Management from top header button -> warehouse must be chosen first
    const binMgmtBtn = screen.getByTestId('bin-management-btn')
    fireEvent.click(binMgmtBtn)
    expect(await screen.findByTestId('bin-management-modal')).toBeInTheDocument()

    const sourceWhSelect = screen.getByTestId('bin-mgmt-source-warehouse-select') as HTMLSelectElement
    const binSelect = screen.getByTestId('bin-mgmt-select-bin') as HTMLSelectElement
    expect(sourceWhSelect).toHaveValue('')
    expect(binSelect).toBeDisabled()
    expect(screen.getByTestId('bin-mgmt-warehouse-first-hint')).toBeInTheDocument()

    // 2. Select Source Warehouse -> only that warehouse's bins become selectable
    fireEvent.change(sourceWhSelect, { target: { value: 'wh-main-vault' } })
    expect(binSelect).not.toBeDisabled()
    const binOptions = Array.from(binSelect.options).map((o) => o.value)
    expect(binOptions).toContain('loc-01')
    expect(binOptions).not.toContain('loc-05') // TRAY-01 belongs to wh-showroom-floor

    // 3. Select Vault Bin inside chosen warehouse -> defaults to Edit Bin Details Only
    fireEvent.change(binSelect, { target: { value: 'loc-01' } })
    expect(await screen.findByTestId('bin-mgmt-current-summary')).toHaveTextContent('Main Vault & Safe Room')

    // Default mode is Edit Bin Details Only (Change Bin Location warehouse select is hidden until navigated)
    expect(screen.queryByTestId('bin-mgmt-warehouse-select')).not.toBeInTheDocument()
    expect(screen.getByTestId('confirm-bin-mgmt-btn')).toHaveTextContent(/Save Bin Changes/i)
    expect(screen.getByTestId('confirm-bin-mgmt-btn')).not.toBeDisabled()

    // 4. Click navigation option for Change Bin Location (Move Warehouse)
    fireEvent.click(screen.getByTestId('bin-mgmt-mode-relocate'))

    const destWhSelect = screen.getByTestId('bin-mgmt-warehouse-select') as HTMLSelectElement
    const destOptions = Array.from(destWhSelect.options).map((o) => o.value)
    expect(destOptions).not.toContain('wh-main-vault')
    expect(destOptions).toContain('wh-showroom-floor')
    expect(screen.getByTestId('confirm-bin-mgmt-btn')).toBeDisabled()

    // 5. Select Destination Warehouse -> relocate banner shown & confirm enables
    fireEvent.change(destWhSelect, { target: { value: 'wh-showroom-floor' } })
    expect(await screen.findByTestId('bin-mgmt-relocation-banner')).toHaveTextContent(
      /Relocating Bin BIN-101: Main Vault & Safe Room → Showroom Display Counter/i
    )

    fireEvent.change(screen.getByTestId('bin-mgmt-zone'), { target: { value: 'SHOWROOM-COUNTER' } })
    fireEvent.change(screen.getByTestId('bin-mgmt-rack'), { target: { value: 'CASE-2' } })
    fireEvent.change(screen.getByTestId('bin-mgmt-notes'), { target: { value: 'Shifted tray to showroom floor' } })

    const confirmBtn = screen.getByTestId('confirm-bin-mgmt-btn')
    expect(confirmBtn).not.toBeDisabled()
    expect(confirmBtn).toHaveTextContent(/Relocate Bin & Save/i)
    fireEvent.click(confirmBtn)

    await waitFor(() => {
      expect(manageSpy).toHaveBeenCalledWith(
        'loc-01',
        expect.objectContaining({
          warehouseId: 'wh-showroom-floor',
          zone: 'SHOWROOM-COUNTER',
          rack: 'CASE-2',
          notes: 'Shifted tray to showroom floor',
        })
      )
    })

    expect(await screen.findByTestId('bin-mgmt-success')).toHaveTextContent(/relocated/i)
  })

  it('13. Bulk Assign modal requires warehouse -> bin selection before scanning and rejects unknown products', async () => {
    vi.spyOn(warehouseApi, 'lookupProduct').mockImplementation(async (code: string) => {
      if (code === 'JWL-BC-BGL') return mockProductLookup
      throw Object.assign(new Error('Not found'), { status: 404 })
    })

    renderView()

    fireEvent.click(screen.getByTestId('bulk-assign-btn'))
    expect(await screen.findByTestId('bulk-assign-modal')).toBeInTheDocument()

    // Scanning is initially disabled until warehouse and bin are chosen
    const prodScanInput = screen.getByTestId('bulk-product-scan-input')
    expect(prodScanInput).toBeDisabled()

    fireEvent.change(screen.getByTestId('bulk-dest-warehouse-select'), { target: { value: 'wh-main-vault' } })
    const binSelect = (await screen.findByTestId('bulk-dest-bin-select')) as HTMLSelectElement
    await waitFor(() => {
      expect(Array.from(binSelect.options).some((o) => o.value === 'loc-01')).toBe(true)
    })
    fireEvent.change(binSelect, { target: { value: 'loc-01' } })
    await waitFor(() => expect(prodScanInput).not.toBeDisabled())

    // Try scanning unknown barcode first
    fireEvent.change(prodScanInput, { target: { value: 'BAD-UNKNOWN-ITEM' } })
    fireEvent.click(screen.getByTestId('bulk-product-scan-btn'))

    expect(await screen.findByTestId('bulk-assign-error')).toHaveTextContent(/Unknown product barcode/i)

    // Scan valid existing product barcode
    fireEvent.change(prodScanInput, { target: { value: 'JWL-BC-BGL' } })
    fireEvent.click(screen.getByTestId('bulk-product-scan-btn'))

    await waitFor(() => {
      expect(screen.getByTestId('bulk-item-checkbox-item-bgl-01')).toBeChecked()
    })
  })

  it('14. Bin Audit History panel loads movement records and CameraScannerModal uses BarcodeDetector when available', async () => {
    vi.spyOn(warehouseApi, 'listBinHistory').mockResolvedValue([
      {
        id: 'hist-1',
        movementNumber: 'MOV-BIN-9901',
        movementType: 'TRANSFER_IN',
        referenceType: 'BIN_BARCODE_TRANSFER',
        referenceId: 'loc-04',
        performedByUserId: 'usr-1',
        performedByName: 'Vault Manager',
        reason: 'Vault bin stock relocation',
        notes: 'Bridal display placement',
        quantity: 1,
        grossWeight: 12.5,
        netWeight: 12.1,
        createdAt: new Date().toISOString(),
        inventoryItem: { id: 'it-1', sku: 'SKU-01', barcode: 'JWL-000101', itemCode: 'JWL-000101', name: '22K Gold Choker', purity: '22K' },
        sourceWarehouse: { id: 'wh-1', name: 'Main Vault' },
        sourceLocation: { id: 'loc-01', bin: 'BIN-101', barcode: 'BIN-WH01-101', zone: 'VAULT-A' },
        destWarehouse: { id: 'wh-1', name: 'Main Vault' },
        destLocation: { id: 'loc-04', bin: 'LOCKER-08', barcode: 'BIN-WH01-L08', zone: 'VAULT-B' },
      },
    ])

    renderView()

    fireEvent.click(screen.getByTestId('toggle-bin-history-btn'))
    expect(await screen.findByTestId('bin-audit-history-section')).toBeInTheDocument()
    expect(await screen.findByText('MOV-BIN-9901')).toBeInTheDocument()
    expect(screen.getByText('Vault Manager')).toBeInTheDocument()
    expect(screen.getByText('22K Gold Choker')).toBeInTheDocument()

    // Test real Camera BarcodeDetector path when supported by browser
    const stopTrack = vi.fn()
    const origMediaDevices = navigator.mediaDevices
    const origBarcodeDetector = (window as any).BarcodeDetector
    vi.spyOn(warehouseApi, 'scanBin').mockResolvedValue(mockBinDetail)

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockResolvedValue({
          getTracks: () => [{ stop: stopTrack }],
        }),
      },
    })

    const detectMock = vi.fn().mockResolvedValue([{ rawValue: 'BIN-WH01-L08' }])
    ;(window as any).BarcodeDetector = vi.fn().mockImplementation(function MockDetector() {
      return { detect: detectMock }
    })

    try {
      fireEvent.click(screen.getByTestId('camera-scan-btn'))
      const videoEl = (await screen.findByTestId('camera-video-feed')) as HTMLVideoElement
      Object.defineProperty(videoEl, 'readyState', { configurable: true, value: 4 })
      videoEl.play = vi.fn().mockResolvedValue(undefined)

      await waitFor(() => {
        expect(detectMock).toHaveBeenCalled()
      })
      await waitFor(() => {
        expect(warehouseApi.scanBin).toHaveBeenCalledWith('BIN-WH01-L08')
      })
      expect(stopTrack).toHaveBeenCalled()
    } finally {
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: origMediaDevices,
      })
      ;(window as any).BarcodeDetector = origBarcodeDetector
    }
  })

  it('15. Complete Bulk Assign cascading workflow: warehouse -> active bins only -> auto-fetch branch/vault/zone/rack/bin -> unlock product scans -> duplicate prevention & confirm', async () => {
    const warehousesWithEmpty = [
      {
        ...mockWarehouses[0],
        locations: [mockWarehouses[0].locations[0], { ...mockBinDetail }],
      },
      mockWarehouses[1],
      {
        id: 'wh-empty',
        code: 'WH-03',
        name: 'Empty Storage Vault',
        status: 'ACTIVE' as const,
        companyId: 'comp-1',
        branchId: 'branch-1',
        branch: { id: 'branch-1', name: 'Main Showroom' },
        locations: [],
      },
    ]

    vi.spyOn(warehouseApi, 'list').mockResolvedValue(warehousesWithEmpty as any)
    vi.spyOn(warehouseApi, 'listAllBins').mockImplementation(async (params?: { warehouseId?: string; status?: string }) => {
      if (params?.warehouseId) {
        const wh = warehousesWithEmpty.find((w) => w.id === params.warehouseId)
        return (wh?.locations || []).map((l) => ({
          ...l,
          warehouse: { id: wh!.id, name: wh!.name, branchId: wh!.branchId, branch: wh!.branch },
        })) as any
      }
      return warehousesWithEmpty.flatMap((w) => w.locations) as any
    })

    vi.spyOn(warehouseApi, 'scanBin').mockImplementation(async (code: string) => {
      if (code === 'BIN-WH01-L08' || code === 'LOCKER-08' || code === 'loc-04') return mockBinDetail
      throw Object.assign(new Error('Bin not found'), { status: 404 })
    })

    const mockItem2 = {
      id: 'item-ring-99',
      sku: 'SKU-RNG-99',
      barcode: 'JWL-BC-RNG99',
      itemCode: 'JWL-099',
      name: '18K Diamond Solitaire Ring',
      grossWeight: 5.4,
      netWeight: 5.1,
      purity: '18K',
      status: 'IN_STOCK',
      warehouse: { id: 'wh-main-vault', name: 'Main Vault & Safe Room' },
      location: null,
    }

    vi.spyOn(warehouseApi, 'lookupProduct').mockImplementation(async (code: string) => {
      if (code === 'JWL-BC-BGL') return mockProductLookup
      if (code === 'JWL-BC-RNG99') return mockItem2
      throw Object.assign(new Error('Product not found'), { status: 404 })
    })

    const bulkAssignSpy = vi.spyOn(warehouseApi, 'bulkAssign').mockResolvedValue({
      updatedCount: 2,
      destination: { bin: 'LOCKER-08', warehouseName: 'Main Vault & Safe Room' },
      items: [],
    })

    renderView()

    // 1. Open Bulk Assign Modal -> only warehouse dropdown visible; bin dropdown hidden; scan disabled
    fireEvent.click(screen.getByTestId('bulk-assign-btn'))
    expect(await screen.findByTestId('bulk-assign-modal')).toBeInTheDocument()

    const whSelect = screen.getByTestId('bulk-dest-warehouse-select') as HTMLSelectElement
    expect(whSelect).toBeInTheDocument()
    expect(screen.queryByTestId('bulk-dest-bin-select')).not.toBeInTheDocument()
    expect(screen.getByTestId('bulk-product-scan-input')).toBeDisabled()
    expect(screen.getByTestId('bulk-scan-locked-badge')).toBeInTheDocument()

    // Wait for mocked warehouses (including wh-empty) to finish loading into the dropdown
    await waitFor(() => {
      expect(Array.from(whSelect.options).some((o) => o.value === 'wh-empty')).toBe(true)
    })

    // 2. Select empty warehouse -> shows exact empty active bins notice and leaves scanning disabled
    fireEvent.change(whSelect, { target: { value: 'wh-empty' } })
    expect(await screen.findByTestId('bulk-no-active-bins')).toHaveTextContent(
      /No active bins available in this warehouse/i
    )
    expect(screen.getByTestId('bulk-product-scan-input')).toBeDisabled()

    // 3. Select Main Vault -> fetches only Main Vault active bins (excludes Showroom bin TRAY-01)
    fireEvent.change(whSelect, { target: { value: 'wh-main-vault' } })
    const binSelect = (await screen.findByTestId('bulk-dest-bin-select')) as HTMLSelectElement
    await waitFor(() => {
      const texts = Array.from(binSelect.options).map((o) => o.textContent || '')
      expect(texts.some((t) => t.includes('BIN-101'))).toBe(true)
      expect(texts.some((t) => t.includes('LOCKER-08'))).toBe(true)
      expect(texts.some((t) => t.includes('TRAY-01'))).toBe(false)
    })

    // 4. Select LOCKER-08 -> fetches & displays branch, vault, zone, rack, and bin details, and unlocks scanning
    fireEvent.change(binSelect, { target: { value: 'loc-04' } })
    const destDetails = await screen.findByTestId('bulk-destination-details')
    expect(destDetails).toHaveTextContent(/Main Showroom/i)
    expect(destDetails).toHaveTextContent(/Main Vault & Safe Room/i)
    expect(destDetails).toHaveTextContent(/VAULT-BETA/i)
    expect(destDetails).toHaveTextContent(/RACK-3/i)
    expect(destDetails).toHaveTextContent(/LOCKER-08/i)

    const prodInput = screen.getByTestId('bulk-product-scan-input')
    await waitFor(() => expect(prodInput).not.toBeDisabled())
    expect(screen.getByTestId('bulk-scan-ready-badge')).toBeInTheDocument()

    // 5. Switch warehouse -> clears selected bin, hides details, locks scanning, reloads showroom bins
    fireEvent.change(whSelect, { target: { value: 'wh-showroom-floor' } })
    await waitFor(() => {
      expect(screen.queryByTestId('bulk-destination-details')).not.toBeInTheDocument()
      expect(prodInput).toBeDisabled()
      const showroomBinSelect = screen.getByTestId('bulk-dest-bin-select') as HTMLSelectElement
      const texts = Array.from(showroomBinSelect.options).map((o) => o.textContent || '')
      expect(texts.some((t) => t.includes('TRAY-01'))).toBe(true)
      expect(texts.some((t) => t.includes('LOCKER-08'))).toBe(false)
    })

    // 6. Select Main Vault & LOCKER-08 again -> scan multiple products & test duplicate guard & confirm
    fireEvent.change(whSelect, { target: { value: 'wh-main-vault' } })
    const binSelect2 = (await screen.findByTestId('bulk-dest-bin-select')) as HTMLSelectElement
    await waitFor(() => {
      expect(Array.from(binSelect2.options).some((o) => o.value === 'loc-04')).toBe(true)
    })
    fireEvent.change(binSelect2, { target: { value: 'loc-04' } })
    await waitFor(() => expect(prodInput).not.toBeDisabled())

    fireEvent.change(prodInput, { target: { value: 'JWL-BC-BGL' } })
    fireEvent.click(screen.getByTestId('bulk-product-scan-btn'))

    await waitFor(() => {
      expect(screen.getByTestId('bulk-item-checkbox-item-bgl-01')).toBeChecked()
    })

    // Duplicate scan of same item is prevented
    fireEvent.change(prodInput, { target: { value: 'JWL-BC-BGL' } })
    fireEvent.click(screen.getByTestId('bulk-product-scan-btn'))
    expect(await screen.findByTestId('bulk-assign-error')).toHaveTextContent(/Duplicate scanning/i)

    // Second consecutive product scan
    fireEvent.change(prodInput, { target: { value: 'JWL-BC-RNG99' } })
    fireEvent.click(screen.getByTestId('bulk-product-scan-btn'))

    await waitFor(() => {
      expect(screen.getByTestId('bulk-item-checkbox-item-ring-99')).toBeChecked()
    })
    expect(screen.getByText(/2 of 2 selected/i)).toBeInTheDocument()

    // Confirm assignment -> assigns all selected items to LOCKER-08
    fireEvent.click(screen.getByTestId('confirm-bulk-assign-btn'))

    await waitFor(() => {
      expect(bulkAssignSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          destinationBinBarcode: 'BIN-WH01-L08',
          inventoryItemIds: expect.arrayContaining(['item-bgl-01', 'item-ring-99']),
        })
      )
    })
  })

  it('16. Cascading Warehouse -> Bin filter: Bin filter appears only after selecting warehouse, shows only that warehouse’s bins, and selecting a bin shows only that selected bin', async () => {
    const multiBinWarehouses = [
      {
        ...mockWarehouses[0],
        locations: [
          mockWarehouses[0].locations[0],
          {
            id: 'loc-02',
            warehouseId: 'wh-main-vault',
            zone: 'VAULT-BETA',
            rack: 'RACK-2',
            bin: 'BIN-102',
            barcode: 'BIN-WH01-102',
            description: '22K Bridal Sets',
            status: 'ACTIVE' as const,
            _count: { inventoryItems: 3 },
          },
        ],
      },
      mockWarehouses[1],
      {
        id: 'wh-empty',
        code: 'WH-03',
        name: 'Empty Storage Vault',
        status: 'ACTIVE' as const,
        companyId: 'comp-1',
        branchId: 'branch-1',
        branch: { id: 'branch-1', name: 'Main Showroom' },
        locations: [],
      },
    ]

    const allMockBins = multiBinWarehouses.flatMap((w) =>
      (w.locations || []).map((l) => ({
        ...l,
        warehouse: { id: w.id, name: w.name, branchId: w.branchId, branch: w.branch },
      }))
    )

    vi.spyOn(warehouseApi, 'list').mockResolvedValue(multiBinWarehouses as any)
    vi.spyOn(warehouseApi, 'listAllBins').mockImplementation(async (params?: { warehouseId?: string }) => {
      if (params?.warehouseId) {
        return allMockBins.filter((b) => b.warehouseId === params.warehouseId) as any
      }
      return allMockBins as any
    })

    renderView()

    // Wait for initial data load
    await waitFor(() => {
      expect(screen.getByTestId('bin-row-loc-01')).toBeInTheDocument()
      expect(screen.getByTestId('bin-row-loc-02')).toBeInTheDocument()
      expect(screen.getByTestId('bin-row-loc-05')).toBeInTheDocument()
    })

    // 1. Before warehouse selection, Bin filter is hidden
    expect(screen.queryByTestId('bins-bin-select')).not.toBeInTheDocument()

    // 2. Select Main Vault -> Bin filter appears containing ONLY Main Vault bins
    const warehouseSelect = screen.getByTestId('bins-warehouse-select')
    fireEvent.change(warehouseSelect, { target: { value: 'wh-main-vault' } })

    const binSelect = (await screen.findByTestId('bins-bin-select')) as HTMLSelectElement
    await waitFor(() => {
      const optionTexts = Array.from(binSelect.options).map((o) => o.textContent || '')
      expect(optionTexts.some((t) => t.includes('BIN-101'))).toBe(true)
      expect(optionTexts.some((t) => t.includes('BIN-102'))).toBe(true)
      expect(optionTexts.some((t) => t.includes('TRAY-01'))).toBe(false)
    })

    // Table shows both Main Vault bins and excludes Showroom bin
    expect(screen.getByTestId('bin-row-loc-01')).toBeInTheDocument()
    expect(screen.getByTestId('bin-row-loc-02')).toBeInTheDocument()
    expect(screen.queryByTestId('bin-row-loc-05')).not.toBeInTheDocument()

    // 3. Select BIN-102 -> table shows ONLY that selected bin (loc-02)
    fireEvent.change(binSelect, { target: { value: 'loc-02' } })
    await waitFor(() => {
      expect(screen.queryByTestId('bin-row-loc-01')).not.toBeInTheDocument()
      expect(screen.getByTestId('bin-row-loc-02')).toBeInTheDocument()
    })

    // 4. Switch to Showroom warehouse -> Bin filter resets and shows ONLY Showroom bin (TRAY-01)
    fireEvent.change(warehouseSelect, { target: { value: 'wh-showroom-floor' } })
    await waitFor(() => {
      expect(binSelect.value).toBe('ALL')
      const optionTexts = Array.from(binSelect.options).map((o) => o.textContent || '')
      expect(optionTexts.some((t) => t.includes('TRAY-01'))).toBe(true)
      expect(optionTexts.some((t) => t.includes('BIN-101'))).toBe(false)
      expect(optionTexts.some((t) => t.includes('BIN-102'))).toBe(false)
      expect(screen.getByTestId('bin-row-loc-05')).toBeInTheDocument()
      expect(screen.queryByTestId('bin-row-loc-02')).not.toBeInTheDocument()
    })

    // 5. Switch to Empty warehouse -> Bin filter disables with 0 bins indicator
    fireEvent.change(warehouseSelect, { target: { value: 'wh-empty' } })
    await waitFor(() => {
      expect(binSelect).toBeDisabled()
      expect(binSelect.options[0]?.textContent).toMatch(/No bins in warehouse/i)
    })

    // 6. Click Reset -> hides bin filter and restores all bins
    fireEvent.click(screen.getByTestId('bin-filters-reset-btn'))
    await waitFor(() => {
      expect(screen.queryByTestId('bins-bin-select')).not.toBeInTheDocument()
      expect(screen.getByTestId('bin-row-loc-01')).toBeInTheDocument()
      expect(screen.getByTestId('bin-row-loc-02')).toBeInTheDocument()
      expect(screen.getByTestId('bin-row-loc-05')).toBeInTheDocument()
    })
  })
})

