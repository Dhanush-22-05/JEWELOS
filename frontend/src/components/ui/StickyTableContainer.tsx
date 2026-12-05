import React, { useRef, useState, useEffect, useCallback } from 'react'

export interface StickyTableContainerProps {
  children: React.ReactNode
  maxHeight?: string | number
  className?: string
  style?: React.CSSProperties
  stickyScrollbarHeight?: number
  showStickyScrollbar?: boolean
  scrollbarLabel?: string
  hideNativeScrollbar?: boolean
  /**
   * 'auto': floats to viewport bottom when the table extends below the viewport, docks under table otherwise.
   * 'viewport': pins the horizontal scrollbar sticky to the viewport bottom whenever the table is in view.
   */
  stickyMode?: 'auto' | 'viewport'
}

/**
 * StickyTableContainer
 *
 * Wraps data tables to provide:
 * 1. A viewport-constrained scrollable container with custom styled scrollbars.
 * 2. A floating, synchronized lower horizontal scrollbar that remains sticky
 *    to the bottom of the viewport whenever the table is partially or fully on screen.
 * 3. Bidirectional scroll synchronization so dragging the sticky scrollbar
 *    or scrolling the table updates both instantaneously.
 */
function getScrollParent(node: HTMLElement | null): HTMLElement | Window {
  if (!node || typeof window === 'undefined') return window
  let parent = node.parentElement
  while (parent && parent !== document.body && parent !== document.documentElement) {
    const style = window.getComputedStyle(parent)
    if (style.overflowY === 'auto' || style.overflowY === 'scroll') {
      return parent
    }
    parent = parent.parentElement
  }
  return window
}

export function StickyTableContainer({
  children,
  maxHeight = 'calc(100vh - 240px)',
  className,
  style,
  stickyScrollbarHeight = 18,
  showStickyScrollbar = true,
  scrollbarLabel = 'Horizontal scrollbar',
  hideNativeScrollbar = true,
  stickyMode = 'auto',
}: StickyTableContainerProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const stickyBarRef = useRef<HTMLDivElement>(null)
  const trackInnerRef = useRef<HTMLDivElement>(null)
  const railRef = useRef<HTMLDivElement>(null)
  const slotRef = useRef<HTMLDivElement>(null)
  const thumbRef = useRef<HTMLDivElement>(null)
  const [scrollWidth, setScrollWidth] = useState(0)
  const [hasOverflow, setHasOverflow] = useState(false)
  const [isDraggingThumb, setIsDraggingThumb] = useState(false)
  const [floatingState, setFloatingState] = useState<{
    isFloating: boolean
    left: number
    width: number | string
    reserveSpacer: boolean
  }>({
    isFloating: false,
    left: 0,
    width: '100%',
    reserveSpacer: false,
  })
  const isSyncing = useRef(false)

  const isMaxHeightSet = Boolean(maxHeight && maxHeight !== 'none')

  const syncVisualIndicators = useCallback(() => {
    const el = containerRef.current
    if (!el) return
    const sw = el.scrollWidth
    const cw = el.clientWidth
    const sl = el.scrollLeft
    const overflow = sw > cw + 1
    const maxScroll = Math.max(0, sw - cw)

    if (rootRef.current) {
      rootRef.current.setAttribute('data-can-scroll-left', String(overflow && sl > 2))
      rootRef.current.setAttribute('data-can-scroll-right', String(overflow && sl < maxScroll - 2))
    }

    if (railRef.current) {
      railRef.current.style.width = cw > 0 ? `${cw}px` : '100%'
    }

    if (thumbRef.current) {
      if (overflow && sw > 0 && cw > 0) {
        const thumbWidthPct = Math.max(10, Math.min(92, (cw / sw) * 100))
        const progress = maxScroll > 0 ? Math.min(1, Math.max(0, sl / maxScroll)) : 0
        const thumbLeftPct = progress * (100 - thumbWidthPct)
        thumbRef.current.style.width = `${thumbWidthPct.toFixed(2)}%`
        thumbRef.current.style.left = `${thumbLeftPct.toFixed(2)}%`
      } else {
        thumbRef.current.style.width = '100%'
        thumbRef.current.style.left = '0%'
      }
    }
  }, [])

  const updateGeometry = useCallback(() => {
    const el = containerRef.current
    if (!el) return
    const sw = el.scrollWidth
    const cw = el.clientWidth
    const overflow = sw > cw + 1
    setScrollWidth(sw)
    setHasOverflow(overflow)
    if (trackInnerRef.current) {
      trackInnerRef.current.style.width = `${sw}px`
    }
    syncVisualIndicators()

    if (!overflow || !showStickyScrollbar) {
      setFloatingState(prev =>
        prev.isFloating || prev.reserveSpacer
          ? { isFloating: false, left: 0, width: '100%', reserveSpacer: false }
          : prev,
      )
      return
    }

    const rect = el.getBoundingClientRect()
    const viewportHeight = window.innerHeight || document.documentElement.clientHeight || 0
    const viewportWidth = window.innerWidth || document.documentElement.clientWidth || 0

    // In test or non-browser environments where geometry is zero, default to docked/sticky
    if (viewportHeight <= 0 || rect.width <= 0) {
      setFloatingState(prev =>
        prev.isFloating || prev.reserveSpacer
          ? { isFloating: false, left: 0, width: '100%', reserveSpacer: false }
          : prev,
      )
      return
    }

    const scrollParent = getScrollParent(el)
    const parentRect = scrollParent instanceof HTMLElement ? scrollParent.getBoundingClientRect() : null
    const hasMeasurableParent = Boolean(parentRect && parentRect.width > 0 && parentRect.height > 0)
    const visibleTop = hasMeasurableParent ? Math.max(0, parentRect!.top) : 0
    const visibleBottom = hasMeasurableParent ? Math.min(viewportHeight, parentRect!.bottom) : viewportHeight
    const visibleLeft = hasMeasurableParent ? Math.max(0, parentRect!.left) : 0
    const visibleRight = hasMeasurableParent ? Math.min(viewportWidth, parentRect!.right) : viewportWidth

    // Partially visible vertically when table top is above visible bottom, and bottom is below visible top
    const isPartiallyVisible = rect.top < visibleBottom - 30 && rect.bottom > visibleTop + 30
    // Table bottom extends below visible bottom, or stickyMode pins it to the viewport bottom
    const extendsBelowViewport = rect.bottom > visibleBottom
    const shouldFloat = isPartiallyVisible && (stickyMode === 'viewport' || extendsBelowViewport)
    const reserveSpacer = shouldFloat && rect.bottom > visibleBottom - stickyScrollbarHeight

    const left = Math.max(visibleLeft, rect.left)
    const right = Math.min(visibleRight, rect.right)
    const width = Math.max(0, right - left)

    setFloatingState(prev => {
      if (
        prev.isFloating === shouldFloat &&
        prev.reserveSpacer === reserveSpacer &&
        Math.abs(prev.left - left) < 0.5 &&
        (typeof prev.width === 'number' ? Math.abs(prev.width - width) < 0.5 : !shouldFloat)
      ) {
        return prev
      }
      return {
        isFloating: shouldFloat,
        left,
        width: shouldFloat ? width : '100%',
        reserveSpacer,
      }
    })
  }, [showStickyScrollbar, stickyMode, stickyScrollbarHeight])

  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    let rafId: number | null = null
    const scheduleUpdate = () => {
      if (rafId !== null) return
      rafId = window.requestAnimationFrame(() => {
        rafId = null
        updateGeometry()
      })
    }

    updateGeometry()

    const ro = typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(scheduleUpdate)
    ro?.observe(el)
    if (el.firstElementChild) {
      ro?.observe(el.firstElementChild)
    }

    const scrollParent = getScrollParent(el)
    if (scrollParent instanceof HTMLElement) {
      ro?.observe(scrollParent)
    }
    scrollParent.addEventListener('scroll', scheduleUpdate, { passive: true })
    if (scrollParent !== window) {
      window.addEventListener('scroll', scheduleUpdate, { passive: true })
    }
    window.addEventListener('resize', scheduleUpdate)

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId)
      ro?.disconnect()
      scrollParent.removeEventListener('scroll', scheduleUpdate)
      if (scrollParent !== window) {
        window.removeEventListener('scroll', scheduleUpdate)
      }
      window.removeEventListener('resize', scheduleUpdate)
    }
  }, [updateGeometry])

  useEffect(() => {
    if (stickyBarRef.current && containerRef.current) {
      stickyBarRef.current.scrollLeft = containerRef.current.scrollLeft
    }
    syncVisualIndicators()
  }, [hasOverflow, scrollWidth, floatingState.isFloating, syncVisualIndicators])

  // Keep the local scrollbar aligned with this table's horizontal scroll range.
  const handleContainerScroll = useCallback(() => {
    syncVisualIndicators()
    if (isSyncing.current) return
    isSyncing.current = true
    if (stickyBarRef.current && containerRef.current) {
      const source = containerRef.current
      const track = stickyBarRef.current
      if (Math.abs(track.scrollLeft - source.scrollLeft) > 0.5) {
        track.scrollLeft = source.scrollLeft
      }
      track.setAttribute('aria-valuenow', String(Math.round(source.scrollLeft)))
    }
    isSyncing.current = false
  }, [syncVisualIndicators])

  // A drag on this track updates only the table viewport it belongs to.
  const handleStickyBarScroll = useCallback(() => {
    if (isSyncing.current) return
    isSyncing.current = true
    if (containerRef.current && stickyBarRef.current) {
      const source = containerRef.current
      const track = stickyBarRef.current
      if (Math.abs(source.scrollLeft - track.scrollLeft) > 0.5) {
        source.scrollLeft = track.scrollLeft
      }
      track.setAttribute('aria-valuenow', String(Math.round(track.scrollLeft)))
    }
    syncVisualIndicators()
    isSyncing.current = false
  }, [syncVisualIndicators])

  const applyScrollPosition = useCallback((nextScrollLeft: number) => {
    const el = containerRef.current
    if (!el) return
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth)
    const clamped = Math.min(maxScroll, Math.max(0, nextScrollLeft))
    isSyncing.current = true
    el.scrollLeft = clamped
    if (stickyBarRef.current) {
      if (Math.abs(stickyBarRef.current.scrollLeft - clamped) > 0.5) {
        stickyBarRef.current.scrollLeft = clamped
      }
      stickyBarRef.current.setAttribute('aria-valuenow', String(Math.round(clamped)))
    }
    syncVisualIndicators()
    isSyncing.current = false
  }, [syncVisualIndicators])

  const handleThumbPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    const el = containerRef.current
    const slot = slotRef.current
    const thumb = thumbRef.current
    if (!el || !slot || !thumb) return

    const startX = e.clientX
    const startScrollLeft = el.scrollLeft
    const slotWidth = slot.getBoundingClientRect().width
    const thumbWidth = thumb.getBoundingClientRect().width
    const maxTravel = Math.max(1, slotWidth - thumbWidth)
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth)

    setIsDraggingThumb(true)
    stickyBarRef.current?.focus({ preventScroll: true })

    const onMove = (moveEvent: PointerEvent) => {
      const dx = moveEvent.clientX - startX
      applyScrollPosition(startScrollLeft + (dx / maxTravel) * maxScroll)
    }

    const onUp = () => {
      setIsDraggingThumb(false)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }, [applyScrollPosition])

  const handleRailPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.target === thumbRef.current) return
    e.preventDefault()
    const el = containerRef.current
    const slot = slotRef.current
    if (!el || !slot) return

    const rect = slot.getBoundingClientRect()
    if (rect.width <= 0) return
    const thumbWidth = thumbRef.current?.getBoundingClientRect().width ?? 0
    const maxTravel = Math.max(1, rect.width - thumbWidth)
    const clickOffset = e.clientX - rect.left - thumbWidth / 2
    const ratio = Math.min(1, Math.max(0, clickOffset / maxTravel))
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth)

    applyScrollPosition(ratio * maxScroll)
    stickyBarRef.current?.focus({ preventScroll: true })
  }, [applyScrollPosition])

  const handleWheel = useCallback((e: React.WheelEvent<HTMLDivElement>) => {
    const el = containerRef.current
    if (!el) return
    if (e.shiftKey && e.deltaY !== 0) {
      el.scrollLeft += e.deltaY
      e.preventDefault()
    } else if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && e.deltaX !== 0) {
      el.scrollLeft += e.deltaX
    }
  }, [])

  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
    const el = containerRef.current
    if (!el) return
    if (e.key === 'ArrowLeft') {
      applyScrollPosition(el.scrollLeft - 50)
      e.preventDefault()
    } else if (e.key === 'ArrowRight') {
      applyScrollPosition(el.scrollLeft + 50)
      e.preventDefault()
    } else if (e.key === 'PageDown' || e.key === 'PageUp') {
      const step = Math.max(120, Math.round(el.clientWidth * 0.8))
      applyScrollPosition(el.scrollLeft + (e.key === 'PageDown' ? step : -step))
      e.preventDefault()
    } else if (e.key === 'Home') {
      applyScrollPosition(0)
      e.preventDefault()
    } else if (e.key === 'End') {
      applyScrollPosition(el.scrollWidth - el.clientWidth)
      e.preventDefault()
    }
  }, [applyScrollPosition])

  const shouldHideNative = hideNativeScrollbar && showStickyScrollbar

  return (
    <div
      ref={rootRef}
      className="sticky-table-root"
      style={{
        position: 'relative',
        width: '100%',
        minWidth: 0,
        maxWidth: '100%',
        boxSizing: 'border-box',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <div
        ref={containerRef}
        onScroll={handleContainerScroll}
        onWheel={handleWheel}
        className={`sticky-table-scroll${shouldHideNative ? ' sticky-table-scroll--hide-native-scrollbar' : ''} ${className || ''}`}
        style={{
          background: 'var(--color-card)',
          border: '1px solid var(--color-border)',
          borderRadius: 6,
          overflowX: 'auto',
          overflowY: isMaxHeightSet ? 'auto' : undefined,
          maxHeight: isMaxHeightSet ? maxHeight : undefined,
          position: 'relative',
          width: '100%',
          minWidth: 0,
          maxWidth: '100%',
          boxSizing: 'border-box',
          scrollbarWidth: shouldHideNative ? 'none' : undefined,
          msOverflowStyle: shouldHideNative ? 'none' : undefined,
          ...style,
        }}
      >
        {children}
      </div>

      {showStickyScrollbar && hasOverflow && (
        <>
          {floatingState.reserveSpacer && (
            <div
              style={{
                height: stickyScrollbarHeight,
                width: '100%',
                flexShrink: 0,
              }}
              aria-hidden="true"
            />
          )}
          <div
            ref={stickyBarRef}
            onScroll={handleStickyBarScroll}
            onKeyDown={handleKeyDown}
            className="sticky-horizontal-scrollbar-track"
            data-floating={floatingState.isFloating ? 'true' : undefined}
            style={{
              position: floatingState.isFloating ? 'fixed' : 'sticky',
              bottom: 0,
              left: floatingState.isFloating ? floatingState.left : 0,
              right: floatingState.isFloating ? undefined : 0,
              zIndex: 35,
              width: floatingState.isFloating ? floatingState.width : '100%',
              minWidth: 0,
              maxWidth: '100%',
              boxSizing: 'border-box',
              overflowX: 'auto',
              overflowY: 'hidden',
              height: stickyScrollbarHeight,
              background: 'var(--color-card)',
              borderTop: '1px solid var(--color-border)',
              borderLeft: floatingState.isFloating ? '1px solid var(--color-border)' : 'none',
              borderRight: floatingState.isFloating ? '1px solid var(--color-border)' : 'none',
              borderBottom: 'none',
              borderRadius: floatingState.isFloating ? '6px 6px 0 0' : '0 0 7px 7px',
              boxShadow: floatingState.isFloating ? '0 -3px 12px rgba(0, 0, 0, 0.25)' : undefined,
            }}
            tabIndex={0}
            role="scrollbar"
            aria-orientation="horizontal"
            aria-valuemin={0}
            aria-valuemax={Math.max(0, scrollWidth - (containerRef.current?.clientWidth || 0))}
            aria-valuenow={containerRef.current?.scrollLeft || 0}
            title="Drag thumb, click rail, or use Left/Right arrows to scroll horizontally"
            aria-label={scrollbarLabel}
          >
            <div ref={trackInnerRef} style={{ width: scrollWidth, height: '100%', position: 'relative' }}>
              <div
                ref={railRef}
                className="sticky-scrollbar-rail"
                onPointerDown={handleRailPointerDown}
                style={{
                  width: containerRef.current?.clientWidth ? `${containerRef.current.clientWidth}px` : '100%',
                }}
              >
                <div ref={slotRef} className="sticky-scrollbar-slot">
                  <div
                    ref={thumbRef}
                    className="sticky-scrollbar-thumb"
                    data-dragging={isDraggingThumb ? 'true' : undefined}
                    onPointerDown={handleThumbPointerDown}
                  />
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
