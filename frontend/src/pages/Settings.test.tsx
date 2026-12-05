import { describe, expect, it } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { Settings } from './Settings'

const renderSettings = (initialEntry = '/settings?tab=organization') => {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/settings" element={<Settings />} />
        <Route path="/branches" element={<div data-testid="branches-page">Canonical Branches Page</div>} />
        <Route path="/hr/employees" element={<div data-testid="hr-employees-page">Canonical HR Employees Page</div>} />
        <Route path="/metals" element={<div data-testid="metals-page">Canonical Metals & Rates Page</div>} />
      </Routes>
    </MemoryRouter>
  )
}

describe('Settings Page - Core Configuration & Canonical Redirects', () => {
  it('renders Organization profile settings and allows saving changes', () => {
    renderSettings('/settings?tab=organization')
    expect(screen.getByText('System Settings')).toBeInTheDocument()
    expect(screen.getByText('Company Information')).toBeInTheDocument()
    const saveBtn = screen.getByRole('button', { name: /Save Changes/i })
    fireEvent.click(saveBtn)
    expect(screen.getByText(/Organization details saved successfully/i)).toBeInTheDocument()
  })

  it('validates required organization name and shows error message', () => {
    renderSettings('/settings?tab=organization')
    const nameInput = screen.getByTestId('org-field-name')
    fireEvent.change(nameInput, { target: { value: ' ' } })
    expect(screen.getByText(/Organization name is required/i)).toBeInTheDocument()

    const saveBtn = screen.getByRole('button', { name: /Save Changes/i })
    fireEvent.click(saveBtn)
    // Should NOT show success message when invalid
    expect(screen.queryByText(/Organization details saved successfully/i)).not.toBeInTheDocument()
  })

  it('validates email format and Indian PIN code and shows field errors', () => {
    renderSettings('/settings?tab=organization')
    const emailInput = screen.getByTestId('org-field-email')
    fireEvent.change(emailInput, { target: { value: 'invalid-email-address' } })
    expect(screen.getByText(/Invalid email address format/i)).toBeInTheDocument()

    const pincodeInput = screen.getByTestId('org-field-pincode')
    fireEvent.change(pincodeInput, { target: { value: '123' } })
    expect(screen.getByText(/Indian PIN code must be exactly 6 digits/i)).toBeInTheDocument()
  })

  it('shows unsaved changes indicator and restores initial state on discard', () => {
    renderSettings('/settings?tab=organization')
    const legalNameInput = screen.getByTestId('org-field-legalName')
    fireEvent.change(legalNameInput, { target: { value: 'Modified Legal Name XYZ' } })

    expect(screen.getByText(/Unsaved changes/i)).toBeInTheDocument()
    const discardBtn = screen.getByRole('button', { name: /Discard Changes/i })
    fireEvent.click(discardBtn)

    expect(screen.queryByText(/Unsaved changes/i)).not.toBeInTheDocument()
  })

  it('redirects legacy /settings?tab=branches via canonical card to /branches', () => {
    renderSettings('/settings?tab=branches')
    expect(screen.getByText(/Consolidated into/i)).toBeInTheDocument()
    const btn = screen.getByRole('button', { name: /Open Branch Management/i })
    fireEvent.click(btn)
    expect(screen.getByTestId('branches-page')).toBeInTheDocument()
  })

  it('redirects legacy /settings?tab=users via canonical card to /hr/employees', () => {
    renderSettings('/settings?tab=users')
    const btn = screen.getByRole('button', { name: /Open Human Resources > Employees/i })
    fireEvent.click(btn)
    expect(screen.getByTestId('hr-employees-page')).toBeInTheDocument()
  })

  it('redirects legacy /settings?tab=gold-rates via canonical card to /metals?tab=rates', () => {
    renderSettings('/settings?tab=gold-rates')
    const btn = screen.getByRole('button', { name: /Open Gold & Precious Metals > Live Gold Rates/i })
    fireEvent.click(btn)
    expect(screen.getByTestId('metals-page')).toBeInTheDocument()
  })

  it('preserves active configuration panes such as Roles & Permissions and Document Numbering', () => {
    const rolesRender = renderSettings('/settings?tab=roles')
    expect(screen.getByText('Role Definitions')).toBeInTheDocument()
    expect(screen.getByText('Permission Matrix')).toBeInTheDocument()
    rolesRender.unmount()

    const numberingRender = renderSettings('/settings?tab=numbering')
    expect(screen.getByRole('heading', { name: /Numbering/i })).toBeInTheDocument()
    numberingRender.unmount()
  })
})
