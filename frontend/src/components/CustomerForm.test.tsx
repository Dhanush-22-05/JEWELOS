import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { CustomerForm } from './CustomerForm'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('CustomerForm', () => {
  it('renders simplified form with required First Name & Mobile, optional Last Name without asterisk, and no DOB or Anniversary', () => {
    const handleClose = vi.fn()
    const handleSuccess = vi.fn()

    render(<CustomerForm onClose={handleClose} onSuccess={handleSuccess} />)

    expect(screen.getByRole('heading', { name: 'Add New Customer' })).toBeTruthy()

    // Required fields have asterisk
    expect(screen.getByText('First Name *')).toBeTruthy()
    expect(screen.getByText('Mobile *')).toBeTruthy()

    // Last Name is optional without asterisk
    expect(screen.getByText('Last Name')).toBeTruthy()
    expect(screen.queryByText('Last Name *')).toBeNull()

    // Date of Birth and Anniversary are completely removed
    expect(screen.queryByText(/Date of Birth/i)).toBeNull()
    expect(screen.queryByText(/Anniversary/i)).toBeNull()

    // Optional fields present
    expect(screen.getByPlaceholderText('ABCDE1234F')).toBeTruthy()
    expect(screen.getByPlaceholderText('6-digit PIN')).toBeTruthy()
    expect(screen.getByPlaceholderText('customer@email.com')).toBeTruthy()
    expect(screen.getByTestId('customer-form-submit-btn')).toBeTruthy()
    expect(screen.getByTestId('customer-form-cancel-btn')).toBeTruthy()
  })

  it('validates required fields (First Name and Mobile) on empty submit and accepts empty last name', async () => {
    const handleClose = vi.fn()
    const handleSuccess = vi.fn()

    render(<CustomerForm onClose={handleClose} onSuccess={handleSuccess} />)

    fireEvent.click(screen.getByTestId('customer-form-submit-btn'))

    expect(await screen.findByText('First Name is required')).toBeTruthy()
    expect(await screen.findByText('Must be 10 digits')).toBeTruthy()

    // Last Name does NOT produce a validation error
    expect(screen.queryByText('Last Name is required')).toBeNull()
    expect(handleSuccess).not.toHaveBeenCalled()
  })

  it('validates invalid optional values (email, PAN, pincode) and rejects them when provided', async () => {
    const handleClose = vi.fn()
    const handleSuccess = vi.fn()

    render(<CustomerForm onClose={handleClose} onSuccess={handleSuccess} />)

    fireEvent.change(screen.getByPlaceholderText('e.g. Arun'), { target: { value: 'Arun' } })
    fireEvent.change(screen.getByPlaceholderText('10-digit number'), { target: { value: '98765' } })
    fireEvent.change(screen.getByPlaceholderText('customer@email.com'), { target: { value: 'invalid-email' } })
    fireEvent.change(screen.getByPlaceholderText('ABCDE1234F'), { target: { value: '12345' } })
    fireEvent.change(screen.getByPlaceholderText('6-digit PIN'), { target: { value: '400' } })

    fireEvent.click(screen.getByTestId('customer-form-submit-btn'))

    expect(await screen.findByText('Must be 10 digits')).toBeTruthy()
    expect(await screen.findByText('Invalid email')).toBeTruthy()
    expect(await screen.findByText('Invalid PAN')).toBeTruthy()
    expect(await screen.findByText('Must be 6 digits')).toBeTruthy()
    expect(handleSuccess).not.toHaveBeenCalled()
  })

  it('submits successfully with only First Name and Mobile, leaving Last Name, Email, PAN, and Address empty', async () => {
    const handleClose = vi.fn()
    const handleSuccess = vi.fn().mockResolvedValue(undefined)

    render(<CustomerForm onClose={handleClose} onSuccess={handleSuccess} />)

    fireEvent.change(screen.getByPlaceholderText('e.g. Arun'), { target: { value: 'Rajesh' } })
    fireEvent.change(screen.getByPlaceholderText('10-digit number'), { target: { value: '9876543210' } })

    // Leave Last Name, Email, PAN, City, State, Pincode completely blank
    fireEvent.click(screen.getByTestId('customer-form-submit-btn'))

    await waitFor(() => {
      expect(handleSuccess).toHaveBeenCalledWith(
        expect.objectContaining({
          firstName: 'Rajesh',
          lastName: '',
          mobile: '9876543210',
          email: '',
          panNo: '',
          city: '',
          state: '',
          pincode: '',
        })
      )
    })
  })

  it('calls onClose when Cancel button or Escape key is pressed', () => {
    const handleClose = vi.fn()
    const handleSuccess = vi.fn()

    const { unmount } = render(<CustomerForm onClose={handleClose} onSuccess={handleSuccess} />)

    fireEvent.click(screen.getByTestId('customer-form-cancel-btn'))
    expect(handleClose).toHaveBeenCalledTimes(1)

    // Press Escape
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(handleClose).toHaveBeenCalledTimes(2)

    unmount()
  })

  it('automatically populates State and Pincode when City is entered', async () => {
    const handleClose = vi.fn()
    const handleSuccess = vi.fn()

    render(<CustomerForm onClose={handleClose} onSuccess={handleSuccess} />)

    const cityInput = screen.getByPlaceholderText('e.g. Madurai')
    const stateInput = screen.getByPlaceholderText('e.g. Tamil Nadu') as HTMLInputElement
    const pincodeInput = screen.getByPlaceholderText('6-digit PIN') as HTMLInputElement

    fireEvent.change(cityInput, { target: { value: 'Madurai' } })

    await waitFor(() => {
      expect(stateInput.value).toBe('Tamil Nadu')
      expect(pincodeInput.value).toBe('625001')
    })
  })

  it('automatically populates City and State when a 6-digit Pincode is entered', async () => {
    const handleClose = vi.fn()
    const handleSuccess = vi.fn()

    render(<CustomerForm onClose={handleClose} onSuccess={handleSuccess} />)

    const cityInput = screen.getByPlaceholderText('e.g. Madurai') as HTMLInputElement
    const stateInput = screen.getByPlaceholderText('e.g. Tamil Nadu') as HTMLInputElement
    const pincodeInput = screen.getByPlaceholderText('6-digit PIN')

    fireEvent.change(pincodeInput, { target: { value: '600045' } })

    await waitFor(() => {
      expect(cityInput.value).toBe('Tambaram')
      expect(stateInput.value).toBe('Tamil Nadu')
    })
  })

  it('populates City and State via online India Post API fallback when pincode is not in offline database', async () => {
    const fetch = vi.fn(async () => {
      return new Response(JSON.stringify([
        {
          Status: 'Success',
          PostOffice: [
            {
              Name: 'Kallidaikurichi',
              District: 'Tirunelveli',
              State: 'Tamil Nadu',
            }
          ]
        }
      ]), { status: 200, headers: { 'content-type': 'application/json' } })
    })
    vi.stubGlobal('fetch', fetch)

    const handleClose = vi.fn()
    const handleSuccess = vi.fn()

    render(<CustomerForm onClose={handleClose} onSuccess={handleSuccess} />)

    const cityInput = screen.getByPlaceholderText('e.g. Madurai') as HTMLInputElement
    const stateInput = screen.getByPlaceholderText('e.g. Tamil Nadu') as HTMLInputElement
    const pincodeInput = screen.getByPlaceholderText('6-digit PIN')

    fireEvent.change(pincodeInput, { target: { value: '627416' } })

    await waitFor(() => {
      expect(cityInput.value).toBe('Tirunelveli')
      expect(stateInput.value).toBe('Tamil Nadu')
    })
  })
})

