// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { Notifications } from './Notifications'
import { NotificationProvider } from '@/store/NotificationContext'

const renderNotificationsPage = (initialEntry = '/notifications') => {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <NotificationProvider>
        <Routes>
          <Route path="/notifications" element={<Notifications />} />
        </Routes>
      </NotificationProvider>
    </MemoryRouter>
  )
}

describe('Notification Centre Suite', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('1. Renders Notification Centre header, summary KPIs, and all 3 tabs', () => {
    renderNotificationsPage()

    expect(screen.getByRole('heading', { name: 'Notification Centre' })).toBeTruthy()
    expect(screen.getByText('Total Alerts')).toBeTruthy()
    expect(screen.getByText('Unread Alerts')).toBeTruthy()
    expect(screen.getByText('Action Required')).toBeTruthy()
    expect(screen.getByText('Critical & High')).toBeTruthy()

    // 3 Tabs
    expect(screen.getByRole('button', { name: /Alert Center/i })).toBeTruthy()
    expect(screen.getByRole('button', { name: /System Announcements/i })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Channels & Preferences/i })).toBeTruthy()
  })

  it('2. Filters alerts by keyword search', async () => {
    renderNotificationsPage()

    const searchInput = screen.getByPlaceholderText(/Search alerts/i)
    expect(searchInput).toBeTruthy()

    // Search for "Diamond"
    fireEvent.change(searchInput, { target: { value: 'Diamond' } })

    expect(screen.getByText(/Low Stock Threshold Alert/i)).toBeTruthy()
    // Other items should be filtered out
    expect(screen.queryByText(/Discount Exception Request/i)).toBeNull()
  })

  it('3. Filters alerts by category dropdown', () => {
    renderNotificationsPage()

    const categorySelect = screen.getByLabelText(/Filter by Category/i)
    fireEvent.change(categorySelect, { target: { value: 'STOCK_ALERT' } })

    expect(screen.getByText(/Low Stock Threshold Alert/i)).toBeTruthy()
    expect(screen.queryByText(/Gold Board Rate Updated/i)).toBeNull()
  })

  it('4. Multi-select and bulk marks alerts as read', () => {
    renderNotificationsPage()

    // Select all visible alerts
    const selectAllCheckbox = screen.getByLabelText(/Select all visible alerts/i)
    fireEvent.click(selectAllCheckbox)

    // Check bulk action buttons appear
    const markReadBtn = screen.getByRole('button', { name: /Bulk Mark Read/i })
    expect(markReadBtn).toBeTruthy()

    fireEvent.click(markReadBtn)

    // Unread count should now be 0
    expect(screen.queryByText('3 New')).toBeNull()
  })

  it('5. Switches to System Announcements tab and displays official directives', () => {
    renderNotificationsPage('/notifications?tab=system')

    expect(screen.getByRole('heading', { name: /Official Company Announcements/i })).toBeTruthy()
    expect(screen.getByText(/Mandatory BIS 6-Digit HUID Verification Directive/i)).toBeTruthy()
    expect(screen.getByText(/GSTR-1 & GSTR-3B Monthly Return Reconciliation Due Nov 20/i)).toBeTruthy()
  })

  it('6. Switches to Channels & Preferences tab and toggles settings', () => {
    renderNotificationsPage('/notifications?tab=preferences')

    expect(screen.getByRole('heading', { name: /Delivery Channels & Notification Triggers/i })).toBeTruthy()
    expect(screen.getByText(/WhatsApp Business Notifications/i)).toBeTruthy()
    expect(screen.getByText(/Low Stock Reorder Alert Trigger/i)).toBeTruthy()

    // Click Save Preferences
    const saveBtn = screen.getByRole('button', { name: /Save Preferences/i })
    fireEvent.click(saveBtn)

    expect(screen.getByText(/Notification channels and threshold settings saved successfully!/i)).toBeTruthy()
  })
})
