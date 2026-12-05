import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { CRMFeedback } from './CRMFeedback'
import { toast } from 'sonner'
import * as feedbackApiModule from '@/api/feedbackApi'

vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  }),
}))

function renderWithClient(ui: React.ReactElement, initialEntries = ['/crm-feedback']) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={initialEntries}>
        {ui}
      </MemoryRouter>
    </QueryClientProvider>
  )
}

describe('CRMFeedback Page Suite (Dedicated Feedback & Complaints)', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    localStorage.clear()
  })

  it('renders dedicated Customer Feedback & Complaints page with KPIs and feedback tickets', async () => {
    renderWithClient(<CRMFeedback />)

    expect(screen.getByRole('heading', { name: 'Feedback & Complaints' })).toBeInTheDocument()
    expect(screen.getByText('Customer Experience')).toBeInTheDocument()
    expect(screen.getByText('Total Feedbacks')).toBeInTheDocument()
    expect(screen.getByText('Average Rating')).toBeInTheDocument()
    expect(screen.getByText('Open Issues / Complaints')).toBeInTheDocument()
    expect(screen.getByText('Resolution Rate')).toBeInTheDocument()

    // Sample feedback ticket
    expect(await screen.findByText('FB-2026-081')).toBeInTheDocument()
    expect(screen.getByText('Meenakshi Sundaram')).toBeInTheDocument()
  })

  it('filters feedbacks by search query and category', async () => {
    renderWithClient(<CRMFeedback />)

    expect(await screen.findByText('FB-2026-081')).toBeInTheDocument()

    const searchInput = screen.getByPlaceholderText(/search feedback by customer, mobile, ticket/i)
    fireEvent.change(searchInput, { target: { value: 'Rajesh' } })

    expect(screen.getByText('Rajesh Sharma')).toBeInTheDocument()
    expect(screen.queryByText('Meenakshi Sundaram')).not.toBeInTheDocument()
  })

  it('opens generate link modal and submits customer feedback invitation', async () => {
    const generateSpy = vi.spyOn(feedbackApiModule.feedbackApi, 'generateFeedbackLink').mockResolvedValueOnce({
      id: 'fb-new-1',
      ticketNumber: 'FB-2026-101',
      feedbackToken: 'secure-token-101',
      customerName: 'Ananya Panday',
      customerMobile: '9876543210',
    } as any)

    renderWithClient(<CRMFeedback />)

    const genBtn = screen.getByRole('button', { name: /generate feedback link & qr/i })
    fireEvent.click(genBtn)

    expect(screen.getByText('Customer Feedback Link & QR')).toBeInTheDocument()
    expect(screen.getByText(/Customer Authenticity Guarantee/i)).toBeInTheDocument()

    const nameInput = screen.getByPlaceholderText('e.g. Meenakshi Sundaram')
    fireEvent.change(nameInput, { target: { value: 'Ananya Panday' } })

    const mobileInput = screen.getByPlaceholderText('+91 98451 23456')
    fireEvent.change(mobileInput, { target: { value: '9876543210' } })

    const submitBtn = screen.getByRole('button', { name: /generate link & qr/i })
    fireEvent.click(submitBtn)

    await waitFor(() => {
      expect(generateSpy).toHaveBeenCalledWith(expect.objectContaining({
        customerName: 'Ananya Panday',
        customerMobile: '9876543210',
      }))
    })

    await waitFor(() => {
      expect(screen.getByText(/Feedback Link & Ticket Created!/i)).toBeInTheDocument()
      expect(screen.getByText(/FB-2026-101/i)).toBeInTheDocument()
    })
  })

  it('opens ticket management modal and updates ticket status and staff response', async () => {
    const manageSpy = vi.spyOn(feedbackApiModule.feedbackApi, 'manageTicket').mockResolvedValueOnce({
      id: 'fb-1',
      status: 'RESOLVED',
      priority: 'HIGH',
    } as any)

    renderWithClient(<CRMFeedback />)

    const manageBtns = await screen.findAllByRole('button', { name: /manage ticket/i })
    expect(manageBtns.length).toBeGreaterThan(0)
    fireEvent.click(manageBtns[0])

    expect(screen.getByText(/manage ticket fb-2026-081/i)).toBeInTheDocument()
    expect(screen.getAllByText(/Excellent service by Rahul/i).length).toBeGreaterThan(0)

    const responseInput = screen.getByPlaceholderText(/response sent to customer on portal/i)
    fireEvent.change(responseInput, { target: { value: 'Delighted to have served you!' } })

    const saveBtn = screen.getByRole('button', { name: /save ticket changes/i })
    fireEvent.click(saveBtn)

    await waitFor(() => {
      expect(manageSpy).toHaveBeenCalledWith('fb-1', expect.objectContaining({
        status: 'RESOLVED',
        staffResponse: 'Delighted to have served you!',
      }))
    })

    expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('updated successfully'))
  })
})
