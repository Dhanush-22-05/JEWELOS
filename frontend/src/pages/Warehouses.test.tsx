import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Warehouses } from './Warehouses'
import * as BranchContextModule from '@/store/BranchContext'
import { warehouseApi } from '@/api/warehouseApi'

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, gcTime: 0 } },
})

const mockActiveBranch = {
  id: 'branch-main',
  name: 'Main Showroom',
  code: 'MB-01',
  status: 'ACTIVE',
}

const mockBranchContextValue: BranchContextModule.BranchContextValue = {
  branches: [mockActiveBranch],
  activeBranchId: mockActiveBranch.id,
  activeBranch: mockActiveBranch,
  isOrgAdmin: false,
  canSwitchBranch: false,
  hasNoBranch: false,
  isLoading: false,
  error: null,
  setActiveBranchId: async () => {},
  refreshBranches: async () => {},
}

const renderWarehouses = (initialEntry = '/warehouses', customBranchContext = mockBranchContextValue) => {
  vi.spyOn(BranchContextModule, 'useBranchContext').mockReturnValue(customBranchContext)

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/warehouses" element={<Warehouses />} />
          <Route path="/inventory/locations" element={<div>Inventory Storage Locations Engine</div>} />
          <Route path="/inventory/reconciliation" element={<div>Inventory Reconciliation Engine</div>} />
          <Route path="/inventory/stock" element={<div>Inventory Stock Catalogue</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  )
}

describe('Stores & Warehouses Module — Creation & Branch Integration Suite', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    queryClient.clear()
  })

  it('1. Renders Stores & Warehouses header and canonical Warehouse Master view without duplicate tabs', async () => {
    renderWarehouses()

    expect(screen.getByRole('heading', { name: /Stores & Warehouses/i })).toBeInTheDocument()
    expect(screen.getByText(/Manage central stores, showroom vaults, and branch warehouse masters/i)).toBeInTheDocument()

    // Canonical action button present
    expect(screen.getByTestId('add-warehouse-btn')).toBeInTheDocument()
    // Duplicate bin creation button cleanly moved to Inventory module
    expect(screen.queryByTestId('add-bin-btn')).not.toBeInTheDocument()

    // Duplicate tabs are eliminated - page is strictly focused on Warehouse Master
    expect(screen.queryByTestId('tab-warehouse-master')).not.toBeInTheDocument()
    expect(screen.queryByTestId('tab-locations-bins')).not.toBeInTheDocument()
    expect(screen.queryByTestId('tab-stock-reconciliation')).not.toBeInTheDocument()

    // Warehouses render in table
    expect(screen.getByText(/Main Vault & Safe Room/i)).toBeInTheDocument()
    expect(screen.getByText(/Showroom Floor & Display Counters/i)).toBeInTheDocument()
  })

  it('2. Filters warehouses via search and status filter without stacking toolbar', async () => {
    renderWarehouses()

    const searchInput = screen.getByTestId('warehouse-search-input')
    fireEvent.change(searchInput, { target: { value: 'Karigar' } })

    expect(screen.getByText(/Karigar Workshop & Artisan Holding/i)).toBeInTheDocument()
    expect(screen.queryByText(/Main Vault & Safe Room/i)).not.toBeInTheDocument()

    // Reset clears filter
    const resetBtn = screen.getByText('Reset')
    fireEvent.click(resetBtn)
    expect(screen.getByText(/Main Vault & Safe Room/i)).toBeInTheDocument()
  })

  it('3. Branch inherited correctly and redundant Branch, Status, City, and State inputs are completely absent', async () => {
    renderWarehouses()

    const addBtn = screen.getByTestId('add-warehouse-btn')
    fireEvent.click(addBtn)

    expect(screen.getByRole('heading', { name: /New Store \/ Warehouse/i })).toBeInTheDocument()

    // Branch is inherited automatically and shown in read-only indicator
    expect(screen.getByTestId('modal-inherited-branch')).toBeInTheDocument()
    expect(screen.getByTestId('modal-branch-name')).toHaveTextContent('Main Showroom')
    expect(screen.getByText('Inherited')).toBeInTheDocument()

    // Redundant manual inputs are completely absent from modal
    expect(screen.queryByTestId('modal-warehouse-branch')).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/Branch \/ Showroom/i)).not.toBeInTheDocument()
    expect(screen.queryByTestId('modal-warehouse-status')).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/^Status$/i)).not.toBeInTheDocument()
    expect(screen.queryByPlaceholderText(/e\.g\. Mumbai, Surat/i)).not.toBeInTheDocument()
    expect(screen.queryByPlaceholderText(/e\.g\. Maharashtra, Gujarat/i)).not.toBeInTheDocument()

    // Only clean inputs are present: Name, Address, Description
    expect(screen.getByTestId('modal-warehouse-name')).toBeInTheDocument()
    expect(screen.getByTestId('modal-warehouse-address')).toBeInTheDocument()
    expect(screen.getByTestId('modal-warehouse-description')).toBeInTheDocument()
  })

  it('4. Validates required warehouse name on empty submission', async () => {
    renderWarehouses()

    const addBtn = screen.getByTestId('add-warehouse-btn')
    fireEvent.click(addBtn)

    const form = screen.getByRole('dialog').querySelector('form')!
    fireEvent.submit(form)

    expect(screen.getByTestId('modal-warehouse-error')).toHaveTextContent(/Warehouse name is required/i)
    expect(screen.getByRole('heading', { name: /New Store \/ Warehouse/i })).toBeInTheDocument()
  })

  it('5. Missing branch validation: rejects submission when no branch is active', async () => {
    const unselectedBranchContext: BranchContextModule.BranchContextValue = {
      ...mockBranchContextValue,
      activeBranchId: null,
      activeBranch: null,
    }

    renderWarehouses('/warehouses', unselectedBranchContext)

    const addBtn = screen.getByTestId('add-warehouse-btn')
    fireEvent.click(addBtn)

    expect(screen.getByTestId('modal-branch-name')).toHaveTextContent(/No branch selected/i)

    const nameInput = screen.getByTestId('modal-warehouse-name')
    fireEvent.change(nameInput, { target: { value: 'Orphan Warehouse' } })

    const saveBtn = screen.getByTestId('modal-save-warehouse-btn')
    fireEvent.click(saveBtn)

    expect(screen.getByTestId('modal-warehouse-error')).toHaveTextContent(
      /A branch must be selected to create a warehouse/i
    )
  })

  it('6. Successful warehouse creation: sends inherited branchId, defaults to ACTIVE status, and closes modal', async () => {
    const createSpy = vi.spyOn(warehouseApi, 'create').mockResolvedValueOnce({
      id: 'wh-new-01',
      code: 'WH-05',
      name: 'High Security Solitaire Vault',
      address: 'Mezzanine Floor, Safe 04',
      description: 'Diamond solitaires only',
      status: 'ACTIVE',
      companyId: 'comp-1',
      branchId: 'branch-main',
    })

    renderWarehouses()

    const addBtn = screen.getByTestId('add-warehouse-btn')
    fireEvent.click(addBtn)

    fireEvent.change(screen.getByTestId('modal-warehouse-name'), {
      target: { value: 'High Security Solitaire Vault' },
    })
    fireEvent.change(screen.getByTestId('modal-warehouse-address'), {
      target: { value: 'Mezzanine Floor, Safe 04' },
    })
    fireEvent.change(screen.getByTestId('modal-warehouse-description'), {
      target: { value: 'Diamond solitaires only' },
    })

    const saveBtn = screen.getByTestId('modal-save-warehouse-btn')
    fireEvent.click(saveBtn)

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith({
        name: 'High Security Solitaire Vault',
        branchId: 'branch-main',
        address: 'Mezzanine Floor, Safe 04',
        description: 'Diamond solitaires only',
        status: 'ACTIVE',
      })
    })

    // Modal closes upon successful creation
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: /New Store \/ Warehouse/i })).not.toBeInTheDocument()
    })
  })

  it('7. Error handling: preserves entered data and keeps modal open when API fails', async () => {
    vi.spyOn(warehouseApi, 'create').mockRejectedValueOnce(
      new Error('Duplicate warehouse name already exists in this branch.')
    )

    renderWarehouses()

    const addBtn = screen.getByTestId('add-warehouse-btn')
    fireEvent.click(addBtn)

    const nameInput = screen.getByTestId('modal-warehouse-name')
    const addressInput = screen.getByTestId('modal-warehouse-address')
    fireEvent.change(nameInput, { target: { value: 'Duplicate Vault' } })
    fireEvent.change(addressInput, { target: { value: 'Ground Floor' } })

    const saveBtn = screen.getByTestId('modal-save-warehouse-btn')
    fireEvent.click(saveBtn)

    await waitFor(() => {
      expect(screen.getByTestId('modal-warehouse-error')).toHaveTextContent(
        /Duplicate warehouse name already exists/i
      )
    })

    // Form inputs and modal are preserved
    expect(screen.getByRole('heading', { name: /New Store \/ Warehouse/i })).toBeInTheDocument()
    expect(nameInput).toHaveValue('Duplicate Vault')
    expect(addressInput).toHaveValue('Ground Floor')
  })

  it('8. Duplicate submission prevention: disables save button during submission', async () => {
    let resolveCreate: (val: any) => void = () => {}
    const deferredPromise = new Promise((resolve) => {
      resolveCreate = resolve
    })
    vi.spyOn(warehouseApi, 'create').mockReturnValueOnce(deferredPromise as any)

    renderWarehouses()

    const addBtn = screen.getByTestId('add-warehouse-btn')
    fireEvent.click(addBtn)

    fireEvent.change(screen.getByTestId('modal-warehouse-name'), {
      target: { value: 'Pending Vault' },
    })

    const form = screen.getByRole('dialog').querySelector('form')!
    fireEvent.submit(form)

    const saveBtn = screen.getByTestId('modal-save-warehouse-btn')
    await waitFor(() => {
      expect(saveBtn).toBeDisabled()
      expect(saveBtn).toHaveTextContent(/Saving\.\.\./i)
    })

    // Resolve promise
    resolveCreate({ id: 'wh-p', name: 'Pending Vault', status: 'ACTIVE' })
  })

  it('9. Edit existing warehouse: opens edit modal with existing values and updates correctly', async () => {
    const updateSpy = vi.spyOn(warehouseApi, 'update').mockResolvedValueOnce({
      id: 'wh-main-vault',
      code: 'WH-01',
      name: 'Main Vault & Safe Room - Expanded',
      status: 'ACTIVE',
      companyId: 'comp-1',
    })

    renderWarehouses()

    // Find and click the edit button in the table row
    const editButtons = screen.getAllByTitle(/Edit Warehouse/i)
    fireEvent.click(editButtons[0])

    expect(screen.getByRole('heading', { name: /Edit Store \/ Warehouse/i })).toBeInTheDocument()
    const nameInput = screen.getByTestId('modal-warehouse-name')
    expect(nameInput).toHaveValue('Main Vault & Safe Room')

    fireEvent.change(nameInput, { target: { value: 'Main Vault & Safe Room - Expanded' } })

    const saveBtn = screen.getByTestId('modal-save-warehouse-btn')
    expect(saveBtn).toHaveTextContent(/Update Warehouse/i)
    fireEvent.click(saveBtn)

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        'wh-main-vault',
        expect.objectContaining({
          name: 'Main Vault & Safe Room - Expanded',
        })
      )
    })
  })

  it('10. Redirects legacy query parameters safely to canonical modules', async () => {
    renderWarehouses('/warehouses?tab=bins')
    await waitFor(() => {
      expect(screen.getByText('Inventory Storage Locations Engine')).toBeInTheDocument()
    })

    renderWarehouses('/warehouses?tab=audit')
    await waitFor(() => {
      expect(screen.getByText('Inventory Reconciliation Engine')).toBeInTheDocument()
    })
  })
})
