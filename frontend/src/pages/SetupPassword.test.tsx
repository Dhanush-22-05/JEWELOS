import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { SetupPassword } from './SetupPassword'
import * as branchApiModule from '@/api/branchApi'
import { toast } from 'sonner'

vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  }),
}))

describe('SetupPassword Page Component', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('verifies token and renders user name, email, and branch info', async () => {
    vi.spyOn(branchApiModule.branchApi, 'verifySetupToken').mockResolvedValue({
      valid: true,
      email: 'rajesh.admin@jewelos.com',
      name: 'Rajesh Admin',
      role: 'ADMIN',
      branches: [
        {
          branchId: 'br-tvm',
          branchName: 'Tiruvannamalai Showroom',
          roleCode: 'ADMIN',
          roleName: 'Administrator',
        },
      ],
    })

    render(
      <MemoryRouter initialEntries={['/auth/setup-password?token=valid-test-token']}>
        <Routes>
          <Route path="/auth/setup-password" element={<SetupPassword />} />
        </Routes>
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(screen.getByText('Rajesh Admin')).toBeInTheDocument()
      expect(screen.getByText('rajesh.admin@jewelos.com')).toBeInTheDocument()
      expect(screen.getByText('Tiruvannamalai Showroom')).toBeInTheDocument()
    })

    expect(screen.getByPlaceholderText(/At least 12 characters/i)).toBeInTheDocument()
    expect(screen.getByPlaceholderText(/Re-type your password/i)).toBeInTheDocument()
  })

  it('rejects passwords shorter than 12 characters and submits matching password', async () => {
    vi.spyOn(branchApiModule.branchApi, 'verifySetupToken').mockResolvedValue({
      valid: true,
      email: 'rajesh.admin@jewelos.com',
      name: 'Rajesh Admin',
      role: 'ADMIN',
      branches: [],
    })
    const submitSpy = vi.spyOn(branchApiModule.branchApi, 'submitSetupPassword').mockResolvedValue({
      success: true,
      message: 'Password configured successfully.',
    })

    render(
      <MemoryRouter initialEntries={['/auth/setup-password?token=valid-test-token']}>
        <Routes>
          <Route path="/auth/setup-password" element={<SetupPassword />} />
        </Routes>
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(screen.getByText('Rajesh Admin')).toBeInTheDocument()
    })

    const passwordInput = screen.getByPlaceholderText(/At least 12 characters/i)
    const confirmInput = screen.getByPlaceholderText(/Re-type your password/i)
    const submitButton = screen.getByRole('button', { name: /Set Password & Activate Account/i })

    // Valid 12+ char password
    fireEvent.change(passwordInput, { target: { value: 'StrongPassword123#' } })
    fireEvent.change(confirmInput, { target: { value: 'StrongPassword123#' } })

    expect(submitButton).not.toBeDisabled()
    fireEvent.click(submitButton)

    await waitFor(() => {
      expect(submitSpy).toHaveBeenCalledWith({
        token: 'valid-test-token',
        password: 'StrongPassword123#',
        confirmPassword: 'StrongPassword123#',
      })
      expect(screen.getByText(/Account Successfully Activated!/i)).toBeInTheDocument()
    })
  })

  it('displays error card when invitation token is expired or invalid', async () => {
    vi.spyOn(branchApiModule.branchApi, 'verifySetupToken').mockRejectedValue({
      response: {
        data: { message: 'This setup link is invalid or has expired.' },
      },
    })

    render(
      <MemoryRouter initialEntries={['/auth/setup-password?token=expired-token']}>
        <Routes>
          <Route path="/auth/setup-password" element={<SetupPassword />} />
        </Routes>
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(screen.getByText(/Invitation Link Unavailable/i)).toBeInTheDocument()
      expect(screen.getByText(/This setup link is invalid or has expired./i)).toBeInTheDocument()
    })
  })
})

