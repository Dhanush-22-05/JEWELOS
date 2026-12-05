import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { DataTable } from './DataTable'

interface Row {
  name: string
  amount: number
}

const columns = [
  { accessorKey: 'name', header: 'Name' },
  { accessorKey: 'amount', header: 'Amount' },
]

const rows: Row[] = [
  { name: 'Bangle', amount: 20 },
  { name: 'Ring', amount: 10 },
]

describe('DataTable', () => {
  it('filters rows using the search field', () => {
    render(<DataTable<Row, unknown> columns={columns} data={rows} />)

    fireEvent.change(screen.getByPlaceholderText('Search...'), { target: { value: 'ring' } })

    expect(screen.getByText('Ring')).toBeTruthy()
    expect(screen.queryByText('Bangle')).toBeNull()
  })

  it('exports the currently filtered rows', () => {
    const onExport = vi.fn()
    render(<DataTable<Row, unknown> columns={columns} data={rows} onExport={onExport} />)
    fireEvent.change(screen.getByPlaceholderText('Search...'), { target: { value: 'ring' } })
    fireEvent.click(screen.getByRole('button', { name: /export/i }))

    expect(onExport).toHaveBeenCalledWith([rows[1]])
  })

  it('sorts rows when a sortable column header is selected', () => {
    render(<DataTable<Row, unknown> columns={columns} data={rows} />)

    const table = screen.getByRole('table')
    const amountHeader = within(table).getByText('Amount')
    fireEvent.click(amountHeader)
    fireEvent.click(amountHeader)

    const bodyRows = within(table).getAllByRole('row').slice(1)
    expect(within(bodyRows[0]).getByText('10')).toBeTruthy()
  })

  it('disables export button and shows loading text when isExporting is true', () => {
    const onExport = vi.fn()
    render(<DataTable<Row, unknown> columns={columns} data={rows} onExport={onExport} isExporting={true} />)

    const exportBtn = screen.getByRole('button', { name: /exporting/i })
    expect(exportBtn).toBeTruthy()
    expect(exportBtn.hasAttribute('disabled')).toBe(true)

    fireEvent.click(exportBtn)
    expect(onExport).not.toHaveBeenCalled()
  })
})
