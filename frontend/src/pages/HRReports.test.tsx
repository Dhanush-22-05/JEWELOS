// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { HR } from './HR'

vi.mock('@/store/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'usr-1', firstName: 'HR Admin', role: 'ADMIN', branchId: 'branch-1' },
    isAuthenticated: true,
  }),
}))

vi.mock('@/api/branchApi', () => ({
  useBranches: () => ({
    data: [
      { id: 'branch-1', name: 'Main Showroom', status: 'ACTIVE' },
    ],
  }),
}))

vi.mock('@/api/hrApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/hrApi')>()
  return {
    ...actual,
    useHrReport: () => ({
      data: {
        records: [
          {
            id: 'att-1',
            date: '2026-11-20',
            status: 'PRESENT',
            checkIn: '2026-11-20T09:30:00Z',
            checkOut: '2026-11-20T18:30:00Z',
            workHours: 8.5,
            overtimeHours: 0.5,
            remarks: 'On time',
            employee: {
              name: 'Rameshwar Soni',
              phone: '9876543210',
              department: { name: 'Manufacturing & Goldsmithing' },
              designation: { name: 'Master Goldsmith & Setter' },
            },
          },
        ],
      },
      isLoading: false,
      refetch: vi.fn(),
    }),
  }
})

describe('HR Reports horizontal scrollbar sticky behavior', () => {
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('renders HR Reports Attendance Summary table with StickyTableContainer and sticky horizontal scrollbar', () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })

    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/hr/reports']}>
          <Routes>
            <Route path="/hr/:tab" element={<HR />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    )

    // Heading and tab
    expect(screen.getByText('HR Reports')).toBeInTheDocument()
    expect(screen.getByText('HR Report: Attendance Summary')).toBeInTheDocument()
    expect(screen.getByText('Rameshwar Soni')).toBeInTheDocument()

    // Table container root
    const stickyRoot = container.querySelector('.sticky-table-root')
    expect(stickyRoot).toBeInTheDocument()

    // Scroller div
    const scroller = container.querySelector('.sticky-table-scroll')
    expect(scroller).toBeInTheDocument()

    // Table inside scroller has max-content width so columns expand and trigger horizontal scrollbar
    const table = scroller?.querySelector('table')
    expect(table).toHaveStyle({ width: 'max-content' })

    // Employee column is sticky left
    const employeeHeader = screen.getByText('EMPLOYEE')
    expect(employeeHeader).toHaveStyle({ position: 'sticky', left: '0px' })
  })
})
