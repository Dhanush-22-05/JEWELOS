import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { NotificationsDropdown } from './NotificationsDropdown'
import { NotificationProvider } from '@/store/NotificationContext'
import { Topbar } from '@/layouts/Topbar'
import { AuthProvider } from '@/store/AuthContext'
import { ThemeProvider } from '@/store/ThemeContext'

describe('Notifications UI Suite', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('renders dropdown with title, count badge, and notification list', () => {
    const handleClose = vi.fn()

    render(
      <MemoryRouter>
        <NotificationProvider>
          <NotificationsDropdown onClose={handleClose} />
        </NotificationProvider>
      </MemoryRouter>
    )

    expect(screen.getByRole('heading', { name: 'Notifications' })).toBeTruthy()
    expect(screen.getByText('3 New')).toBeTruthy()
    expect(screen.getByText('Discount Exception Request')).toBeTruthy()
    expect(screen.getByText('Custom Order ORD-2091 Ready')).toBeTruthy()
    expect(screen.getByText('Low Stock Threshold Alert')).toBeTruthy()
  })

  it('filters notifications by Unread and Alerts tabs', () => {
    const handleClose = vi.fn()

    render(
      <MemoryRouter>
        <NotificationProvider>
          <NotificationsDropdown onClose={handleClose} />
        </NotificationProvider>
      </MemoryRouter>
    )

    // Switch to Unread tab
    fireEvent.click(screen.getByRole('button', { name: /Unread/i }))
    expect(screen.getByText('Discount Exception Request')).toBeTruthy()
    expect(screen.getByText('Custom Order ORD-2091 Ready')).toBeTruthy()
    // Read notification should not be in unread tab
    expect(screen.queryByText('Gold Board Rate Updated')).toBeNull()

    // Switch to Alerts tab
    fireEvent.click(screen.getByRole('button', { name: /Alerts/i }))
    expect(screen.getByText('Discount Exception Request')).toBeTruthy()
    expect(screen.getByText('Low Stock Threshold Alert')).toBeTruthy()
  })

  it('marks single notification as read and updates count', () => {
    const handleClose = vi.fn()

    render(
      <MemoryRouter>
        <NotificationProvider>
          <NotificationsDropdown onClose={handleClose} />
        </NotificationProvider>
      </MemoryRouter>
    )

    expect(screen.getByText('3 New')).toBeTruthy()

    // Find first "Mark read" button and click it
    const markReadButtons = screen.getAllByRole('button', { name: /Mark read/i })
    expect(markReadButtons.length).toBeGreaterThan(0)
    fireEvent.click(markReadButtons[0])

    // Should now be 2 New
    expect(screen.getByText('2 New')).toBeTruthy()
  })

  it('marks all as read and updates header state', () => {
    const handleClose = vi.fn()

    render(
      <MemoryRouter>
        <NotificationProvider>
          <NotificationsDropdown onClose={handleClose} />
        </NotificationProvider>
      </MemoryRouter>
    )

    const markAllBtn = screen.getByRole('button', { name: /Mark all read/i })
    fireEvent.click(markAllBtn)

    expect(screen.queryByText(/New/i)).toBeNull()
    expect(screen.queryByRole('button', { name: /Mark all read/i })).toBeNull()
  })

  it('dismisses a notification when X icon button is clicked', () => {
    const handleClose = vi.fn()

    render(
      <MemoryRouter>
        <NotificationProvider>
          <NotificationsDropdown onClose={handleClose} />
        </NotificationProvider>
      </MemoryRouter>
    )

    expect(screen.getByText('Discount Exception Request')).toBeTruthy()

    const dismissButtons = screen.getAllByTitle('Dismiss')
    fireEvent.click(dismissButtons[0])

    expect(screen.queryByText('Discount Exception Request')).toBeNull()
  })

  it('calls onClose when backdrop is clicked or Escape key is pressed', () => {
    const handleClose = vi.fn()

    render(
      <MemoryRouter>
        <NotificationProvider>
          <NotificationsDropdown onClose={handleClose} />
        </NotificationProvider>
      </MemoryRouter>
    )

    // Backdrop click
    const backdrop = screen.getByTestId('notifications-backdrop')
    fireEvent.click(backdrop)
    expect(handleClose).toHaveBeenCalledTimes(1)

    // Escape key
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(handleClose).toHaveBeenCalledTimes(2)
  })

  it('opens notification dropdown from Topbar when notification bell button is clicked', () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ThemeProvider>
            <AuthProvider>
              <NotificationProvider>
                <Topbar />
              </NotificationProvider>
            </AuthProvider>
          </ThemeProvider>
        </MemoryRouter>
      </QueryClientProvider>
    )

    const bellBtn = screen.getByTitle(/Notifications/i)
    expect(bellBtn).toBeTruthy()

    // Click to open
    fireEvent.click(bellBtn)
    expect(screen.getByRole('dialog', { name: 'Notifications' })).toBeTruthy()

    // Click outside backdrop to close
    const backdrop = screen.getByTestId('notifications-backdrop')
    fireEvent.click(backdrop)
    expect(screen.queryByRole('dialog', { name: 'Notifications' })).toBeNull()
  })
})

