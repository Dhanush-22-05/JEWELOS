import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { CustomerFeedbackPortal } from './CustomerFeedbackPortal'
import * as feedbackApiModule from '@/api/feedbackApi'
import { toast } from 'sonner'

vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  }),
}))

function renderPortal(initialEntry: string) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/feedback/:token" element={<CustomerFeedbackPortal />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  )
}

describe('CustomerFeedbackPortal (Public Customer-Facing Experience)', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('renders unsubmitted feedback portal with customer and invoice verification', async () => {
    vi.spyOn(feedbackApiModule.feedbackApi, 'getPublicFeedback').mockResolvedValueOnce({
      token: 'valid-test-token',
      ticketNumber: 'FB-2026-0042',
      isSubmitted: false,
      submittedAt: null,
      rating: null,
      category: null,
      feedbackComments: null,
      staffResponse: null,
      companyName: 'Tanishq Jewels',
      branchName: 'Main Showroom',
      invoiceNumber: 'INV-2026-0099',
      invoiceDate: '2026-10-18T10:00:00Z',
      customerName: 'Aishwarya Rai',
      customerMobile: '+91 98*** **321',
    })

    renderPortal('/feedback/valid-test-token')

    // Wait for customer portal to load
    await waitFor(() => {
      expect(screen.getByText('Tanishq Jewels')).toBeInTheDocument()
      expect(screen.getByText(/Hello, Aishwarya Rai/i)).toBeInTheDocument()
      expect(screen.getByText(/INV-2026-0099/i)).toBeInTheDocument()
    })

    // Rating section should be present
    expect(screen.getByText(/Rate Your Overall Experience/i)).toBeInTheDocument()
    // Submit button should be present
    expect(screen.getByRole('button', { name: /Submit Genuine Feedback/i })).toBeInTheDocument()
  })

  it('allows customer to submit rating, category, and comments', async () => {
    vi.spyOn(feedbackApiModule.feedbackApi, 'getPublicFeedback').mockResolvedValueOnce({
      token: 'submit-token',
      ticketNumber: 'FB-2026-0088',
      isSubmitted: false,
      submittedAt: null,
      rating: null,
      category: null,
      feedbackComments: null,
      staffResponse: null,
      companyName: 'JewelOS Fine Jewellery',
      branchName: 'Koramangala',
      invoiceNumber: 'INV-2026-0120',
      invoiceDate: '2026-10-18T11:00:00Z',
      customerName: 'Sunita Menon',
      customerMobile: '+91 98*** **456',
    })

    const submitSpy = vi.spyOn(feedbackApiModule.feedbackApi, 'submitPublicFeedback').mockResolvedValueOnce({
      success: true,
      ticketNumber: 'FB-2026-0088',
      rating: 5,
      feedbackType: 'REVIEW',
    } as any)

    renderPortal('/feedback/submit-token')

    await waitFor(() => {
      expect(screen.getByText(/Hello, Sunita Menon/i)).toBeInTheDocument()
    })

    // Click 5th star
    const star5 = screen.getByRole('button', { name: '5 star' })
    fireEvent.click(star5)

    // Select category (Customer Service is default or select Product Quality)
    const categorySelect = screen.getByRole('combobox')
    fireEvent.change(categorySelect, { target: { value: 'PRODUCT_QUALITY' } })

    // Enter comments
    const commentsInput = screen.getByPlaceholderText(/Share your thoughts/i)
    fireEvent.change(commentsInput, { target: { value: 'Exquisite 22K gold necklace and very courteous staff.' } })

    // Submit
    const submitBtn = screen.getByRole('button', { name: /Submit Genuine Feedback/i })
    fireEvent.click(submitBtn)

    await waitFor(() => {
      expect(submitSpy).toHaveBeenCalledWith({
        token: 'submit-token',
        rating: 5,
        category: 'PRODUCT_QUALITY',
        comments: 'Exquisite 22K gold necklace and very courteous staff.',
      })
    })

    expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('Thank you'))
  })

  it('renders already-submitted screen and prevents duplicate submission', async () => {
    vi.spyOn(feedbackApiModule.feedbackApi, 'getPublicFeedback').mockResolvedValueOnce({
      token: 'already-done-token',
      ticketNumber: 'FB-2026-0055',
      isSubmitted: true,
      submittedAt: '2026-10-18T11:30:00Z',
      rating: 5,
      category: 'CUSTOMER_SERVICE',
      feedbackComments: 'Priya was amazing helping us select our wedding bands!',
      staffResponse: 'Thank you Sunita! It was our pleasure to be part of your special day.',
      companyName: 'JewelOS Flagship',
      branchName: 'Indiranagar',
      invoiceNumber: 'INV-2026-0045',
      invoiceDate: '2026-10-18T10:00:00Z',
      customerName: 'Sunita Menon',
      customerMobile: '+91 98*** **456',
    })

    renderPortal('/feedback/already-done-token')

    await waitFor(() => {
      expect(screen.getByText('Thank You for Your Feedback!')).toBeInTheDocument()
      expect(screen.getByText(/Your genuine feedback helps/i)).toBeInTheDocument()
      expect(screen.getByText(/Priya was amazing helping us/i)).toBeInTheDocument()
      expect(screen.getByText(/Official Response from JewelOS Flagship/i)).toBeInTheDocument()
      expect(screen.getByText(/Thank you Sunita! It was our pleasure/i)).toBeInTheDocument()
    })

    // Submit button should not exist
    expect(screen.queryByRole('button', { name: /Submit Genuine Feedback/i })).not.toBeInTheDocument()
  })
})

