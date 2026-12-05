import { describe, expect, it, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Sidebar } from './Sidebar'

vi.mock('@/store/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'usr-1', firstName: 'Admin', role: 'ADMIN' },
    isAuthenticated: true,
    logout: vi.fn(),
  }),
  useHasPermission: () => true,
}))

describe('Sidebar - Unified Single Sidebar & Inventory Navigation', () => {
  it('renders Inventory Overview and all 5 child options under the Inventory menu', () => {
    render(
      <MemoryRouter initialEntries={['/inventory']}>
        <Sidebar isOpen={true} onClose={vi.fn()} />
      </MemoryRouter>
    )

    // Verify parent item
    const inventoryParent = screen.getByRole('link', { name: 'Inventory' })
    expect(inventoryParent).toBeInTheDocument()

    // Verify Inventory Overview sub-item is present and links to /inventory
    const inventoryOverview = screen.getByRole('link', { name: 'Inventory Overview' })
    expect(inventoryOverview).toBeInTheDocument()
    expect(inventoryOverview).toHaveAttribute('href', '/inventory')

    // Verify all 5 restored Stock Management child options
    expect(screen.getByRole('link', { name: 'Current Stock Catalogue' })).toHaveAttribute('href', '/inventory/stock')
    expect(screen.getByRole('link', { name: 'Stock Transfers' })).toHaveAttribute('href', '/inventory/transfers')
    expect(screen.getByRole('link', { name: 'Stock Adjustments' })).toHaveAttribute('href', '/inventory/adjustments')
    expect(screen.getByRole('link', { name: 'Physical Audit' })).toHaveAttribute('href', '/inventory/count')
    expect(screen.getByRole('link', { name: 'Reconciliation' })).toHaveAttribute('href', '/inventory/reconciliation')

    // Verify preserved master sub-items
    expect(screen.getByRole('link', { name: 'Product Master' })).toHaveAttribute('href', '/products')
    expect(screen.getByRole('link', { name: 'Tags & HUID' })).toHaveAttribute('href', '/tags')
    expect(screen.queryByRole('link', { name: 'Ready-Made Retail Stock Entry' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Tag Scanner' })).not.toBeInTheDocument()
  })

  it('preserves all 8 Inventory sidebar items and keeps other sections intact', () => {
    render(
      <MemoryRouter initialEntries={['/inventory']}>
        <Sidebar isOpen={true} onClose={vi.fn()} />
      </MemoryRouter>
    )

    // Verify Inventory parent and its complete 8 items
    expect(screen.getByRole('link', { name: 'Inventory' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Inventory Overview' })).toHaveAttribute('href', '/inventory')
    expect(screen.getByRole('link', { name: 'Current Stock Catalogue' })).toHaveAttribute('href', '/inventory/stock')
    expect(screen.getByRole('link', { name: 'Stock Transfers' })).toHaveAttribute('href', '/inventory/transfers')
    expect(screen.getByRole('link', { name: 'Stock Adjustments' })).toHaveAttribute('href', '/inventory/adjustments')
    expect(screen.getByRole('link', { name: 'Physical Audit' })).toHaveAttribute('href', '/inventory/count')
    expect(screen.getByRole('link', { name: 'Reconciliation' })).toHaveAttribute('href', '/inventory/reconciliation')
    expect(screen.getByRole('link', { name: 'Product Master' })).toHaveAttribute('href', '/products')
    expect(screen.getByRole('link', { name: 'Tags & HUID' })).toHaveAttribute('href', '/tags')

    // Verify other key sidebar sections remain present and untouched
    expect(screen.getByRole('link', { name: 'Gold & Precious Metals' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Diamond & Gemstones' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Manufacturing' })).toBeInTheDocument()
  })

  it('toggles dropdown open and closed when clicking the parent menu text or arrow', () => {
    render(
      <MemoryRouter initialEntries={['/inventory']}>
        <Sidebar isOpen={true} onClose={vi.fn()} />
      </MemoryRouter>
    )

    const inventoryParent = screen.getByRole('link', { name: 'Inventory' })
    // Initially expanded on /inventory
    expect(screen.getByRole('link', { name: 'Inventory Overview' })).toBeInTheDocument()

    // Clicking text closes the dropdown
    fireEvent.click(inventoryParent)
    expect(screen.queryByRole('link', { name: 'Inventory Overview' })).not.toBeInTheDocument()

    // Clicking again re-opens the dropdown
    fireEvent.click(inventoryParent)
    expect(screen.getByRole('link', { name: 'Inventory Overview' })).toBeInTheDocument()
  })

  it('automatically expands Inventory section when entering an inventory route', () => {
    render(
      <MemoryRouter initialEntries={['/inventory']}>
        <Sidebar isOpen={true} onClose={vi.fn()} />
      </MemoryRouter>
    )

    expect(screen.getByRole('link', { name: 'Inventory Overview' })).toBeInTheDocument()
  })

  it('highlights the active child route and keeps parent Inventory expanded across sub-routes', () => {
    const routes = [
      { path: '/inventory', expectedActive: 'Inventory Overview' },
      { path: '/inventory/stock', expectedActive: 'Current Stock Catalogue' },
      { path: '/inventory/transfers', expectedActive: 'Stock Transfers' },
      { path: '/inventory/adjustments', expectedActive: 'Stock Adjustments' },
      { path: '/inventory/count', expectedActive: 'Physical Audit' },
      { path: '/inventory/reconciliation', expectedActive: 'Reconciliation' },
      { path: '/products', expectedActive: 'Product Master' },
      { path: '/tags', expectedActive: 'Tags & HUID' },
    ]

    for (const { path, expectedActive } of routes) {
      const { unmount } = render(
        <MemoryRouter initialEntries={[path]}>
          <Sidebar isOpen={true} onClose={vi.fn()} />
        </MemoryRouter>
      )

      const activeItem = screen.getByRole('link', { name: expectedActive })
      expect(activeItem.className).toContain('active')

      // Ensure other inventory subitems are NOT active
      const otherItems = routes.filter(r => r.expectedActive !== expectedActive)
      for (const other of otherItems) {
        const item = screen.getByRole('link', { name: other.expectedActive })
        expect(item.className).not.toContain('active')
      }

      unmount()
    }
  }, 15000)

  it('renders Branch Management as a direct top-level link without sub-items', () => {
    render(
      <MemoryRouter initialEntries={['/branches']}>
        <Sidebar isOpen={true} onClose={vi.fn()} />
      </MemoryRouter>
    )

    // Verify parent Branch Management item links directly to /branches
    const branchLink = screen.getByRole('link', { name: 'Branch Management' })
    expect(branchLink).toBeInTheDocument()
    expect(branchLink).toHaveAttribute('href', '/branches')

    // Verify sub-navigation items are not rendered in the sidebar
    expect(screen.queryByRole('link', { name: 'Showroom Branches' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Branch Counters' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Multi-Location Consolidations' })).not.toBeInTheDocument()
  })

  it('marks Branch Management as active when visiting /branches', () => {
    render(
      <MemoryRouter initialEntries={['/branches']}>
        <Sidebar isOpen={true} onClose={vi.fn()} />
      </MemoryRouter>
    )

    const branchLink = screen.getByRole('link', { name: 'Branch Management' })
    expect(branchLink.className).toContain('active')
  })

  it('renders all 5 Diamond & Gemstones submenus in exact order with correct links', () => {
    render(
      <MemoryRouter initialEntries={['/stones']}>
        <Sidebar isOpen={true} onClose={vi.fn()} />
      </MemoryRouter>
    )

    const parentMenu = screen.getByRole('link', { name: 'Diamond & Gemstones' })
    expect(parentMenu).toBeInTheDocument()

    const diamondInv = screen.getByRole('link', { name: 'Diamond Inventory' })
    expect(diamondInv).toBeInTheDocument()
    expect(diamondInv).toHaveAttribute('href', '/stones?tab=diamonds')
    expect(diamondInv.className).toContain('active')

    const gemstoneInv = screen.getByRole('link', { name: 'Gemstone Inventory' })
    expect(gemstoneInv).toBeInTheDocument()
    expect(gemstoneInv).toHaveAttribute('href', '/stones?tab=gemstones')

    const certs = screen.getByRole('link', { name: '4C Grading & Certification' })
    expect(certs).toBeInTheDocument()
    expect(certs).toHaveAttribute('href', '/stones?tab=certifications')

    const valuation = screen.getByRole('link', { name: 'Stone Valuation' })
    expect(valuation).toBeInTheDocument()
    expect(valuation).toHaveAttribute('href', '/stones?tab=valuation')

    const ledger = screen.getByRole('link', { name: 'Stone Ledger' })
    expect(ledger).toBeInTheDocument()
    expect(ledger).toHaveAttribute('href', '/stones?tab=ledger')
  })

  it('highlights Gemstone Inventory submenu when route is /stones?tab=gemstones', () => {
    render(
      <MemoryRouter initialEntries={['/stones?tab=gemstones']}>
        <Sidebar isOpen={true} onClose={vi.fn()} />
      </MemoryRouter>
    )

    const gemstoneInv = screen.getByRole('link', { name: 'Gemstone Inventory' })
    expect(gemstoneInv.className).toContain('active')

    const diamondInv = screen.getByRole('link', { name: 'Diamond Inventory' })
    expect(diamondInv.className).not.toContain('active')
  })

  it('renders Manufacturing submenu items in the required order with unique direct routes', () => {
    render(
      <MemoryRouter initialEntries={['/manufacturing/job-cards']}>
        <Sidebar isOpen={true} onClose={vi.fn()} />
      </MemoryRouter>
    )

    const expected = [
      ['Manufacturing Dashboard', '/manufacturing/dashboard'],
      ['Production Orders', '/manufacturing/orders'],
      ['Bills of Materials (BOMs)', '/manufacturing/boms'],
      ['Job Cards', '/manufacturing/job-cards'],
      ['Material Issue and Return', '/manufacturing/materials'],
      ['Production Output', '/manufacturing/outputs'],
      ['Wastage Management', '/manufacturing/wastage'],
      ['Production Costing', '/manufacturing/costing'],
    ]
    const links = screen.getAllByRole('link').filter(link => link.classList.contains('nav-subitem'))
    const manufacturingLinks = links.filter(link => expected.some(([label]) => link.textContent?.trim() === label))

    expect(manufacturingLinks.map(link => [link.textContent?.trim(), link.getAttribute('href')])).toEqual(expected)
    expect(screen.getByRole('link', { name: 'Job Cards' }).className).toContain('active')
  })

  it('collapses and expands Manufacturing without navigating away from the active page', () => {
    render(
      <MemoryRouter initialEntries={['/manufacturing/outputs']}>
        <Sidebar isOpen={true} onClose={vi.fn()} />
      </MemoryRouter>
    )

    const manufacturing = screen.getByRole('link', { name: 'Manufacturing' })
    expect(screen.getByRole('link', { name: 'Production Output' }).className).toContain('active')

    fireEvent.click(manufacturing)
    expect(screen.queryByRole('link', { name: 'Production Output' })).not.toBeInTheDocument()

    fireEvent.click(manufacturing)
    expect(screen.getByRole('link', { name: 'Production Output' }).className).toContain('active')
  })

  it('renders Karigar submenu items including Repair Work and highlights active tab route', () => {
    render(
      <MemoryRouter initialEntries={['/karigars?tab=repairs']}>
        <Sidebar isOpen={true} onClose={vi.fn()} />
      </MemoryRouter>
    )

    const expected = [
      ['Karigar Directory', '/karigars'],
      ['Issued Metal & Stone Ledger', '/karigars?tab=ledger'],
      ['Artisan Settlement', '/karigars?tab=settlements'],
      ['Loss & Wastage Limits', '/karigars?tab=wastage'],
      ['Repair Work', '/karigars?tab=repairs'],
    ]
    const links = screen.getAllByRole('link').filter(link => link.classList.contains('nav-subitem'))
    const karigarLinks = links.filter(link => expected.some(([label]) => link.textContent?.trim() === label))

    expect(karigarLinks.map(link => [link.textContent?.trim(), link.getAttribute('href')])).toEqual(expected)
    expect(screen.getByRole('link', { name: 'Repair Work' }).className).toContain('active')
    expect(screen.getByRole('link', { name: 'Karigar Directory' }).className).not.toContain('active')
  })

  it('removes confirmed duplicate cross-module links while keeping canonical entries intact', () => {
    // 1. Sales should not duplicate Customer Receipts (/customer-advance lives in CRM & Customers)
    const salesRender = render(
      <MemoryRouter initialEntries={['/sales']}>
        <Sidebar isOpen={true} onClose={vi.fn()} />
      </MemoryRouter>
    )
    expect(screen.getByRole('link', { name: 'Sales Invoices' })).toHaveAttribute('href', '/sales')
    expect(screen.queryByRole('link', { name: 'Customer Receipts' })).not.toBeInTheDocument()
    salesRender.unmount()

    // 2. Suppliers should not duplicate Supplier Payments (lives in Purchase & Procurement and Accounts)
    const suppliersRender = render(
      <MemoryRouter initialEntries={['/suppliers']}>
        <Sidebar isOpen={true} onClose={vi.fn()} />
      </MemoryRouter>
    )
    expect(screen.getByRole('link', { name: 'Supplier Directory' })).toHaveAttribute('href', '/suppliers')
    expect(screen.queryByRole('link', { name: 'Supplier Payments' })).not.toBeInTheDocument()
    suppliersRender.unmount()

    // 3. Notifications should include Alert Center, System Announcements, and Channels & Preferences
    const notifRender = render(
      <MemoryRouter initialEntries={['/notifications']}>
        <Sidebar isOpen={true} onClose={vi.fn()} />
      </MemoryRouter>
    )
    expect(screen.getByRole('link', { name: 'Alert Center' })).toHaveAttribute('href', '/notifications')
    expect(screen.getByRole('link', { name: 'System Announcements' })).toHaveAttribute('href', '/notifications?tab=system')
    expect(screen.getByRole('link', { name: 'Channels & Preferences' })).toHaveAttribute('href', '/notifications?tab=preferences')
    expect(screen.queryByRole('link', { name: 'Pending Approvals' })).not.toBeInTheDocument()
    notifRender.unmount()

    // 4. Settings should not list duplicate mock Branches, Users, or Gold Rates Config links
    const settingsRender = render(
      <MemoryRouter initialEntries={['/settings?tab=organization']}>
        <Sidebar isOpen={true} onClose={vi.fn()} />
      </MemoryRouter>
    )
    expect(screen.getByRole('link', { name: 'Organization Profile' })).toHaveAttribute('href', '/settings?tab=organization')
    expect(screen.getByRole('link', { name: 'Roles & Permissions' })).toHaveAttribute('href', '/settings?tab=roles')
    expect(screen.queryByRole('link', { name: 'Branches' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Users' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Gold Rates Config' })).not.toBeInTheDocument()
    settingsRender.unmount()

    // 5. Gold & Precious Metals must not duplicate Metal Receipts, Metal Issues, or removed Metal Ledger & Stock links (handled by Inventory)
    const metalsRender = render(
      <MemoryRouter initialEntries={['/metals']}>
        <Sidebar isOpen={true} onClose={vi.fn()} />
      </MemoryRouter>
    )
    expect(screen.getByRole('link', { name: 'Gold & Metal Rates' })).toHaveAttribute('href', '/metals?tab=rates')
    expect(screen.getByRole('link', { name: 'Melting & Recovery' })).toHaveAttribute('href', '/metals?tab=melting')
    expect(screen.getByRole('link', { name: 'Refining Operations' })).toHaveAttribute('href', '/metals?tab=refining')
    expect(screen.queryByRole('link', { name: 'Metal Ledger & Stock' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Transaction History' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Metal Receipts' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Metal Issues' })).not.toBeInTheDocument()
    metalsRender.unmount()

    // 6. Inventory must expose Stock & Metal Ledger as the single source of truth
    const invRender = render(
      <MemoryRouter initialEntries={['/inventory/ledger']}>
        <Sidebar isOpen={true} onClose={vi.fn()} />
      </MemoryRouter>
    )
    expect(screen.getByRole('link', { name: 'Stock & Metal Ledger' })).toHaveAttribute('href', '/inventory/ledger')
    invRender.unmount()
  })
})
