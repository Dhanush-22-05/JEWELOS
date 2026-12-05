import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AssignHuidModal } from './AssignHuidModal'
import type { TagItem } from '@/api/tagApi'

const mockTag: TagItem = {
  id: 'tag-101',
  tagNumber: 'TAG-100001',
  huid: null,
  category: 'Necklace',
  metal: 'Gold',
  purity: '22K',
  grossWeight: 24.5,
  netWeight: 24.0,
  fineWeight: 22.0,
  branch: 'Main Branch',
  price: 185000,
  status: 'IN_STOCK',
  createdAt: '2026-11-20',
}

const mockMutateAsync = vi.fn()

vi.mock('@/api/tagApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/tagApi')>()
  return {
    ...actual,
    useAssignHuid: () => ({
      mutateAsync: mockMutateAsync,
      isPending: false,
    }),
  }
})

describe('AssignHuidModal Component Suite', () => {
  let queryClient: QueryClient

  beforeEach(() => {
    vi.clearAllMocks()
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    })
  })

  afterEach(() => {
    cleanup()
  })

  const renderModal = (isOpen = true, tag: TagItem | null = mockTag, onClose = vi.fn(), onSuccess = vi.fn()) => {
    return render(
      <QueryClientProvider client={queryClient}>
        <AssignHuidModal isOpen={isOpen} tag={tag} onClose={onClose} onSuccess={onSuccess} />
      </QueryClientProvider>
    )
  }

  it('renders modal with official BIS HUID input and no internal draft generator options', () => {
    renderModal()

    expect(screen.getByText('Assign BIS Hallmark HUID')).toBeInTheDocument()
    expect(screen.getByText(/BIS Hallmark Unique ID \(6 Characters\)/i)).toBeInTheDocument()
    expect(screen.getByTestId('assign-official-huid-input')).toBeInTheDocument()

    // Confirms "Internal Draft HUID" is removed from the UI
    expect(screen.queryByText(/Internal Draft HUID/i)).toBeNull()
    expect(screen.queryByText(/6-Character Internal Alphanumeric Generator/i)).toBeNull()
    expect(screen.queryByText(/Generate Internal HUID/i)).toBeNull()
  })

  it('automatically converts lowercase HUID input to uppercase', () => {
    renderModal()

    const input = screen.getByTestId('assign-official-huid-input') as HTMLInputElement
    fireEvent.change(input, { target: { value: 'ab12cd' } })

    expect(input.value).toBe('AB12CD')
  })

  it('displays validation error if input does not match 6 alphanumeric characters', () => {
    renderModal()

    const input = screen.getByTestId('assign-official-huid-input')
    // 5 characters
    fireEvent.change(input, { target: { value: 'AB12C' } })
    expect(screen.getByText(/HUID must be exactly 6 alphanumeric characters/i)).toBeInTheDocument()

    // special characters
    fireEvent.change(input, { target: { value: 'AB@123' } })
    expect(screen.getByText(/HUID must be exactly 6 alphanumeric characters/i)).toBeInTheDocument()

    // valid 6 chars clears error
    fireEvent.change(input, { target: { value: 'XY9876' } })
    expect(screen.queryByText(/HUID must be exactly 6 alphanumeric characters/i)).toBeNull()
  })

  it('submits valid official BIS HUID and calls onSuccess and onClose', async () => {
    const onClose = vi.fn()
    const onSuccess = vi.fn()
    mockMutateAsync.mockResolvedValueOnce({
      ...mockTag,
      huid: 'XY9876',
    })

    renderModal(true, mockTag, onClose, onSuccess)

    const input = screen.getByTestId('assign-official-huid-input')
    fireEvent.change(input, { target: { value: 'XY9876' } })

    const submitBtn = screen.getByTestId('assign-huid-submit-btn')
    fireEvent.click(submitBtn)

    await waitFor(() => {
      expect(mockMutateAsync).toHaveBeenCalledWith({
        id: 'tag-101',
        payload: {
          mode: 'ASSIGN_OFFICIAL',
          huid: 'XY9876',
        },
      })
      expect(onSuccess).toHaveBeenCalled()
      expect(onClose).toHaveBeenCalled()
    })
  })
})
