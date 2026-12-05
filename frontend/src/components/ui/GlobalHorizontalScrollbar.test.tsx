import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createRef } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { GlobalHorizontalScrollbar } from './GlobalHorizontalScrollbar'

function setDimensions(
  element: HTMLElement,
  { scrollWidth, clientWidth, top, bottom, left = 100 }: {
    scrollWidth: number
    clientWidth: number
    top: number
    bottom: number
    left?: number
  },
) {
  Object.defineProperties(element, {
    scrollWidth: { configurable: true, value: scrollWidth },
    clientWidth: { configurable: true, value: clientWidth },
    clientLeft: { configurable: true, value: 0 },
  })
  element.getBoundingClientRect = () => ({
    x: left,
    y: top,
    top,
    bottom,
    left,
    right: left + clientWidth,
    width: clientWidth,
    height: bottom - top,
    toJSON: () => ({}),
  })
}

function TableWrapper({ heading }: { heading: string }) {
  return (
    <div style={{ overflowX: 'auto' }}>
      <table>
        <thead><tr><th>{heading}</th></tr></thead>
        <tbody><tr><td>Item</td></tr></tbody>
      </table>
    </div>
  )
}

describe('GlobalHorizontalScrollbar', () => {
  it('synchronizes scrolling in both directions and keeps its own source geometry', async () => {
    const rootRef = createRef<HTMLElement>()
    const onVisibilityChange = vi.fn()
    render(
      <>
        <main ref={rootRef}>
          <TableWrapper heading="Inventory SKU" />
        </main>
        <GlobalHorizontalScrollbar
          scrollRootRef={rootRef}
          onVisibilityChange={onVisibilityChange}
        />
      </>,
    )

    const root = rootRef.current!
    const wrapper = root.querySelector('div')!
    setDimensions(root, { scrollWidth: 600, clientWidth: 600, top: 0, bottom: 500, left: 0 })
    setDimensions(wrapper, { scrollWidth: 1200, clientWidth: 600, top: 100, bottom: 800 })
    fireEvent(window, new Event('resize'))

    await waitFor(() => expect(screen.getByLabelText('Horizontal scrollbar for Table: Inventory SKU')).toBeInTheDocument())
    const track = screen.getByLabelText('Horizontal scrollbar for Table: Inventory SKU') as HTMLDivElement
    setDimensions(track, { scrollWidth: 1200, clientWidth: 600, top: 0, bottom: 15, left: 100 })
    expect(document.querySelector('.global-horizontal-scrollbar')?.parentElement).toBe(document.body)

    act(() => {
      wrapper.scrollLeft = 300
      fireEvent.scroll(wrapper)
    })
    await waitFor(() => expect(track.scrollLeft).toBe(300))

    act(() => {
      track.scrollLeft = 450
      fireEvent.scroll(track)
    })
    await waitFor(() => expect(wrapper.scrollLeft).toBe(450))

    expect(document.querySelector('.global-horizontal-scrollbar')).toHaveStyle({ left: '100px', width: '500px' })
    expect(onVisibilityChange).toHaveBeenCalledWith(true)
  })

  it('keeps multiple wide tables independently selectable and updates after table changes', async () => {
    const rootRef = createRef<HTMLElement>()
    const { rerender } = render(
      <>
        <main ref={rootRef}>
          <TableWrapper heading="Sales Orders" />
          <TableWrapper heading="CRM Customers" />
        </main>
        <GlobalHorizontalScrollbar scrollRootRef={rootRef} onVisibilityChange={vi.fn()} />
      </>,
    )

    const root = rootRef.current!
    const [salesTable, crmTable] = Array.from(root.children) as HTMLElement[]
    setDimensions(root, { scrollWidth: 600, clientWidth: 600, top: 0, bottom: 500, left: 0 })
    setDimensions(salesTable!, { scrollWidth: 1200, clientWidth: 600, top: 100, bottom: 800 })
    setDimensions(crmTable!, { scrollWidth: 1400, clientWidth: 600, top: 300, bottom: 900, left: 100 })
    fireEvent(window, new Event('resize'))

    const selector = await screen.findByRole('combobox', { name: 'Choose table for horizontal scrolling' })
    const options = selector.querySelectorAll('option')
    expect(options).toHaveLength(2)
    expect(screen.getByLabelText('Horizontal scrollbar for Table: Sales Orders')).toBeInTheDocument()

    fireEvent.change(selector, { target: { value: options[1]?.value } })
    expect(screen.getByLabelText('Horizontal scrollbar for Table: CRM Customers')).toBeInTheDocument()

    rerender(
      <>
        <main ref={rootRef}>
          <TableWrapper heading="Reports" />
        </main>
        <GlobalHorizontalScrollbar scrollRootRef={rootRef} onVisibilityChange={vi.fn()} />
      </>,
    )

    await waitFor(() => expect(screen.getByLabelText('Horizontal scrollbar for Table: Reports')).toBeInTheDocument())
    expect(screen.queryByRole('combobox', { name: 'Choose table for horizontal scrolling' })).not.toBeInTheDocument()
  })

  it('hides when there is no overflow or the native scrollbar is visible in the viewport', async () => {
    const rootRef = createRef<HTMLElement>()
    render(
      <>
        <main ref={rootRef}>
          <TableWrapper heading="Visible table" />
        </main>
        <GlobalHorizontalScrollbar scrollRootRef={rootRef} onVisibilityChange={vi.fn()} />
      </>,
    )

    const root = rootRef.current!
    const wrapper = root.querySelector('div')!
    setDimensions(root, { scrollWidth: 600, clientWidth: 600, top: 0, bottom: 500, left: 0 })
    setDimensions(wrapper, { scrollWidth: 800, clientWidth: 600, top: 100, bottom: 400 })
    fireEvent(window, new Event('resize'))

    await act(async () => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    })
    expect(document.querySelector('.global-horizontal-scrollbar')).not.toBeInTheDocument()
  })
})
