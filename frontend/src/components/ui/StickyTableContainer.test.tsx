import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { StickyTableContainer } from './StickyTableContainer'

describe('StickyTableContainer', () => {
  it('shows a sticky scrollbar for overflow and synchronizes both directions', async () => {
    const { container } = render(
      <StickyTableContainer maxHeight="none">
        <table>
          <tbody><tr><td>Reconciliation item</td></tr></tbody>
        </table>
      </StickyTableContainer>,
    )
    const source = container.querySelector('.sticky-table-scroll') as HTMLDivElement
    Object.defineProperties(source, {
      scrollWidth: { configurable: true, value: 1200 },
      clientWidth: { configurable: true, value: 600 },
    })
    const page = document.documentElement
    Object.defineProperty(page, 'scrollLeft', { configurable: true, writable: true, value: 0 })
    fireEvent(window, new Event('resize'))

    const track = await screen.findByLabelText('Horizontal scrollbar') as HTMLDivElement
    Object.defineProperties(track, {
      scrollWidth: { configurable: true, value: 1200 },
      clientWidth: { configurable: true, value: 600 },
    })
    expect(track.parentElement).toHaveClass('sticky-table-root')
    expect(track).toHaveStyle({ position: 'sticky', bottom: '0' })
    expect(source.parentElement).toBe(track.parentElement)
    expect(track).toHaveStyle({ width: '100%' })
    expect(track.parentElement).toHaveStyle({ width: '100%', minWidth: '0', maxWidth: '100%' })

    source.scrollLeft = 250
    fireEvent.scroll(source)
    await waitFor(() => expect(track.scrollLeft).toBe(250))
    expect(page.scrollLeft).toBe(0)

    track.scrollLeft = 400
    fireEvent.scroll(track)
    expect(source.scrollLeft).toBe(400)
    expect(page.scrollLeft).toBe(0)
  })

  it('keeps the track aligned with its viewport after resizing', async () => {
    const { container } = render(
      <StickyTableContainer maxHeight="none">
        <table><tbody><tr><td>Wide audited item</td></tr></tbody></table>
      </StickyTableContainer>,
    )
    const source = container.querySelector('.sticky-table-scroll') as HTMLDivElement
    Object.defineProperties(source, {
      scrollWidth: { configurable: true, value: 1200 },
      clientWidth: { configurable: true, value: 400 },
    })
    fireEvent(window, new Event('resize'))
    const track = await screen.findByLabelText('Horizontal scrollbar') as HTMLDivElement

    Object.defineProperties(track, {
      scrollWidth: { configurable: true, value: 1200 },
      clientWidth: { configurable: true, value: 400 },
    })
    fireEvent(window, new Event('resize'))

    source.scrollLeft = 400
    fireEvent.scroll(source)
    await waitFor(() => expect(track.scrollLeft).toBe(400))
    expect(track.parentElement).toHaveStyle({ width: '100%', maxWidth: '100%' })
  })

  it('does not render a scrollbar when its table does not overflow', async () => {
    const { container } = render(
      <StickyTableContainer maxHeight="none">
        <table><tbody><tr><td>Fits viewport</td></tr></tbody></table>
      </StickyTableContainer>,
    )
    const source = container.querySelector('.sticky-table-scroll') as HTMLDivElement
    Object.defineProperties(source, {
      scrollWidth: { configurable: true, value: 600 },
      clientWidth: { configurable: true, value: 600 },
    })
    fireEvent(window, new Event('resize'))

    await waitFor(() => expect(screen.queryByLabelText('Horizontal scrollbar')).not.toBeInTheDocument())
  })

  it('verifies horizontal scrollbar belongs exclusively to table and does not move parent or siblings', async () => {
    const { container } = render(
      <div id="parent-page">
        <aside id="test-sidebar">Sidebar</aside>
        <div id="test-heading">Reconciliation Heading</div>
        <div id="test-summary-card">Discrepancy Card</div>
        <StickyTableContainer maxHeight="none" scrollbarLabel="Audited Items table horizontal scrollbar">
          <table><tbody><tr><td>Audited Row</td></tr></tbody></table>
        </StickyTableContainer>
      </div>,
    )

    const source = container.querySelector('.sticky-table-scroll') as HTMLDivElement
    Object.defineProperties(source, {
      scrollWidth: { configurable: true, value: 1500 },
      clientWidth: { configurable: true, value: 800 },
    })
    fireEvent(window, new Event('resize'))

    const track = await screen.findByLabelText('Audited Items table horizontal scrollbar') as HTMLDivElement
    Object.defineProperties(track, {
      scrollWidth: { configurable: true, value: 1500 },
      clientWidth: { configurable: true, value: 800 },
    })

    const sidebar = container.querySelector('#test-sidebar') as HTMLDivElement
    const heading = container.querySelector('#test-heading') as HTMLDivElement
    const summaryCard = container.querySelector('#test-summary-card') as HTMLDivElement
    const page = container.querySelector('#parent-page') as HTMLDivElement

    track.scrollLeft = 320
    fireEvent.scroll(track)

    expect(source.scrollLeft).toBe(320)
    expect(sidebar.scrollLeft).toBe(0)
    expect(heading.scrollLeft).toBe(0)
    expect(summaryCard.scrollLeft).toBe(0)
    expect(page.scrollLeft).toBe(0)
  })

  it('handles maxHeight="none" without setting overflow-y: auto', () => {
    const { container } = render(
      <StickyTableContainer maxHeight="none">
        <table><tbody><tr><td>Unbounded height</td></tr></tbody></table>
      </StickyTableContainer>,
    )
    const scrollEl = container.querySelector('.sticky-table-scroll') as HTMLDivElement
    expect(scrollEl.style.overflowY).toBe('')
    expect(scrollEl.style.maxHeight).toBe('')
  })

  it('applies bounded vertical scrolling when maxHeight is specified', () => {
    const { container } = render(
      <StickyTableContainer maxHeight="450px">
        <table><tbody><tr><td>Bounded height</td></tr></tbody></table>
      </StickyTableContainer>,
    )
    const scrollEl = container.querySelector('.sticky-table-scroll') as HTMLDivElement
    expect(scrollEl.style.overflowY).toBe('auto')
    expect(scrollEl.style.maxHeight).toBe('450px')
  })

  it('exposes accessible scrollbar semantics with role, orientation, and ARIA ranges', async () => {
    const { container } = render(
      <StickyTableContainer maxHeight="none" scrollbarLabel="Audited Items table horizontal scrollbar">
        <table><tbody><tr><td>A11y Row</td></tr></tbody></table>
      </StickyTableContainer>,
    )
    const source = container.querySelector('.sticky-table-scroll') as HTMLDivElement
    Object.defineProperties(source, {
      scrollWidth: { configurable: true, value: 1200 },
      clientWidth: { configurable: true, value: 600 },
    })
    fireEvent(window, new Event('resize'))

    const track = await screen.findByRole('scrollbar', { name: 'Audited Items table horizontal scrollbar' })
    expect(track).toHaveAttribute('aria-orientation', 'horizontal')
    expect(track).toHaveAttribute('aria-valuemin', '0')
    expect(track).toHaveAttribute('aria-valuemax', '600')
    expect(track).toHaveAttribute('aria-valuenow', '0')
    expect(track).toHaveAttribute('tabIndex', '0')
  })

  it('floats at viewport bottom when table extends below viewport, and docks when bottom is in view', async () => {
    // Set viewport dimensions
    Object.defineProperty(window, 'innerHeight', { configurable: true, writable: true, value: 700 })
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 1200 })

    const { container } = render(
      <StickyTableContainer maxHeight="none" scrollbarLabel="Product Master horizontal scrollbar" hideNativeScrollbar>
        <table><tbody><tr><td>Tall product table</td></tr></tbody></table>
      </StickyTableContainer>,
    )

    const source = container.querySelector('.sticky-table-scroll') as HTMLDivElement
    Object.defineProperties(source, {
      scrollWidth: { configurable: true, value: 1800 },
      clientWidth: { configurable: true, value: 900 },
    })

    // Simulate table extending below viewport (bottom = 1200 > viewportHeight 700)
    source.getBoundingClientRect = () => ({
      top: 100,
      bottom: 1200,
      left: 80,
      right: 980,
      width: 900,
      height: 1100,
      x: 80,
      y: 100,
      toJSON: () => {},
    })

    fireEvent(window, new Event('resize'))

    const track = await screen.findByLabelText('Product Master horizontal scrollbar') as HTMLDivElement
    await waitFor(() => {
      expect(track).toHaveStyle({ position: 'fixed', bottom: '0px' })
    })
    expect(track.style.left).toBe('80px')
    expect(track.style.width).toBe('900px')

    // Now simulate scrolling down so the table's bottom is in view (bottom = 650 <= viewportHeight 700)
    source.getBoundingClientRect = () => ({
      top: -450,
      bottom: 650,
      left: 80,
      right: 980,
      width: 900,
      height: 1100,
      x: 80,
      y: -450,
      toJSON: () => {},
    })

    fireEvent.scroll(window)

    await waitFor(() => {
      expect(track).toHaveStyle({ position: 'sticky', bottom: '0px' })
    })
    expect(track.style.width).toBe('100%')
  })

  it('supports keyboard navigation via arrow keys', async () => {
    const { container } = render(
      <StickyTableContainer maxHeight="none" scrollbarLabel="Keyboard Table">
        <table><tbody><tr><td>Keyboard Row</td></tr></tbody></table>
      </StickyTableContainer>,
    )
    const source = container.querySelector('.sticky-table-scroll') as HTMLDivElement
    Object.defineProperties(source, {
      scrollWidth: { configurable: true, value: 1500 },
      clientWidth: { configurable: true, value: 500 },
      scrollLeft: { configurable: true, writable: true, value: 0 },
    })
    fireEvent(window, new Event('resize'))

    const track = await screen.findByRole('scrollbar', { name: 'Keyboard Table' })
    fireEvent.keyDown(track, { key: 'ArrowRight' })
    expect(source.scrollLeft).toBe(50)

    fireEvent.keyDown(track, { key: 'ArrowLeft' })
    expect(source.scrollLeft).toBe(0)
  })

  it('pins horizontal scrollbar sticky to viewport bottom for short tables when stickyMode="viewport"', async () => {
    Object.defineProperty(window, 'innerHeight', { configurable: true, writable: true, value: 768 })
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 1366 })

    const { container } = render(
      <StickyTableContainer maxHeight="none" stickyMode="viewport" scrollbarLabel="Stock Adjustments horizontal scrollbar" hideNativeScrollbar>
        <table><tbody><tr><td>Short 3-row adjustment table</td></tr></tbody></table>
      </StickyTableContainer>,
    )

    const source = container.querySelector('.sticky-table-scroll') as HTMLDivElement
    Object.defineProperties(source, {
      scrollWidth: { configurable: true, value: 1400 },
      clientWidth: { configurable: true, value: 900 },
    })

    // Simulate a compact 3-row table that fits well above the bottom of the viewport
    source.getBoundingClientRect = () => ({
      top: 260,
      bottom: 460,
      left: 240,
      right: 1140,
      width: 900,
      height: 200,
      x: 240,
      y: 260,
      toJSON: () => {},
    })

    fireEvent(window, new Event('resize'))

    const track = await screen.findByLabelText('Stock Adjustments horizontal scrollbar') as HTMLDivElement
    await waitFor(() => {
      expect(track).toHaveStyle({ position: 'fixed', bottom: '0px' })
    })
    expect(track.style.left).toBe('240px')
    expect(track.style.width).toBe('900px')
    // Compact table should not insert an extra internal bottom spacer when well above viewport bottom
    expect(track.previousElementSibling).toBe(source)

    // Scroll table completely above the viewport -> sticky bar hides until table re-enters view
    source.getBoundingClientRect = () => ({
      top: -300,
      bottom: 0,
      left: 240,
      right: 1140,
      width: 900,
      height: 300,
      x: 240,
      y: -300,
      toJSON: () => {},
    })
    fireEvent.scroll(window)

    await waitFor(() => {
      expect(track).toHaveStyle({ position: 'sticky', bottom: '0px' })
    })
  })

  it('renders visual draggable thumb and updates horizontal scroll affordance attributes', async () => {
    const { container } = render(
      <StickyTableContainer maxHeight="none" scrollbarLabel="Interactive Table Scrollbar">
        <table><tbody><tr><td>Wide Interactive Table</td></tr></tbody></table>
      </StickyTableContainer>,
    )

    const root = container.querySelector('.sticky-table-root') as HTMLDivElement
    const source = container.querySelector('.sticky-table-scroll') as HTMLDivElement
    Object.defineProperties(source, {
      scrollWidth: { configurable: true, value: 1600 },
      clientWidth: { configurable: true, value: 800 },
      scrollLeft: { configurable: true, writable: true, value: 0 },
    })

    fireEvent(window, new Event('resize'))

    const track = await screen.findByRole('scrollbar', { name: 'Interactive Table Scrollbar' })
    const thumb = track.querySelector('.sticky-scrollbar-thumb') as HTMLDivElement
    expect(thumb).toBeInTheDocument()

    await waitFor(() => {
      expect(root).toHaveAttribute('data-can-scroll-left', 'false')
      expect(root).toHaveAttribute('data-can-scroll-right', 'true')
      expect(thumb.style.width).toBe('50%')
      expect(thumb.style.left).toBe('0%')
    })

    // Simulate horizontal scrolling midway
    source.scrollLeft = 400
    fireEvent.scroll(source)

    await waitFor(() => {
      expect(root).toHaveAttribute('data-can-scroll-left', 'true')
      expect(root).toHaveAttribute('data-can-scroll-right', 'true')
      expect(thumb.style.left).toBe('25%')
    })

    // Scroll to far right edge
    source.scrollLeft = 800
    fireEvent.scroll(source)

    await waitFor(() => {
      expect(root).toHaveAttribute('data-can-scroll-left', 'true')
      expect(root).toHaveAttribute('data-can-scroll-right', 'false')
      expect(thumb.style.left).toBe('50%')
    })
  })
})
