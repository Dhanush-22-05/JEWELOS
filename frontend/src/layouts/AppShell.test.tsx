import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AppShell } from './AppShell'

vi.mock('./Sidebar', () => ({ Sidebar: () => null }))
vi.mock('./Topbar', () => ({ Topbar: () => null }))
vi.mock('@/components/Breadcrumbs', () => ({ Breadcrumbs: () => null }))
vi.mock('@/components/ui/GlobalHorizontalScrollbar', () => ({
  GlobalHorizontalScrollbar: () => <div data-testid="global-horizontal-scrollbar" />,
}))

function renderShell(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="*" element={<div>Route content</div>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

describe('AppShell horizontal scrollbar scope', () => {
  it('uses the audited-items scrollbar instead of the page-wide dock on reconciliation', () => {
    renderShell('/inventory/reconciliation')

    expect(screen.getByText('Route content')).toBeInTheDocument()
    expect(screen.queryByTestId('global-horizontal-scrollbar')).not.toBeInTheDocument()
  })

  it('excludes the global scrollbar dock on trailing slash or uppercase reconciliation routes', () => {
    const { unmount: unmount1 } = renderShell('/inventory/reconciliation/')
    expect(screen.queryByTestId('global-horizontal-scrollbar')).not.toBeInTheDocument()
    unmount1()

    const { unmount: unmount2 } = renderShell('/inventory/RECONCILIATION')
    expect(screen.queryByTestId('global-horizontal-scrollbar')).not.toBeInTheDocument()
    unmount2()
  })

  it('excludes the global scrollbar dock on count and root inventory routes where audited items are rendered', () => {
    const { unmount: unmount1 } = renderShell('/inventory/count')
    expect(screen.queryByTestId('global-horizontal-scrollbar')).not.toBeInTheDocument()
    unmount1()

    const { unmount: unmount2 } = renderShell('/inventory')
    expect(screen.queryByTestId('global-horizontal-scrollbar')).not.toBeInTheDocument()
    unmount2()
  })

  it('keeps the shared global dock on other inventory tabs', () => {
    const { unmount: unmount1 } = renderShell('/inventory/stock')
    expect(screen.getByTestId('global-horizontal-scrollbar')).toBeInTheDocument()
    unmount1()

    const { unmount: unmount2 } = renderShell('/inventory/transfers')
    expect(screen.getByTestId('global-horizontal-scrollbar')).toBeInTheDocument()
    unmount2()
  })

  it('keeps the shared global dock on other modules', () => {
    const { unmount: unmount1 } = renderShell('/purchases')
    expect(screen.getByTestId('global-horizontal-scrollbar')).toBeInTheDocument()
    unmount1()

    const { unmount: unmount2 } = renderShell('/pos')
    expect(screen.getByTestId('global-horizontal-scrollbar')).toBeInTheDocument()
    unmount2()
  })
})
