import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { RefObject } from 'react'

interface ScrollTarget {
  id: string
  element: HTMLElement
  label: string
  left: number
  width: number
  scrollWidth: number
}

interface ScrollTargetView {
  id: string
  label: string
  left: number
  width: number
  scrollWidth: number
}

interface GlobalHorizontalScrollbarProps {
  scrollRootRef: RefObject<HTMLElement | null>
  onVisibilityChange: (visible: boolean) => void
}

const targetIds = new WeakMap<HTMLElement, string>()
let nextTargetId = 0

function getTargetId(element: HTMLElement): string {
  let id = targetIds.get(element)
  if (!id) {
    id = `table-${++nextTargetId}`
    targetIds.set(element, id)
  }
  return id
}

function getTableLabel(element: HTMLElement, id: string): string {
  const table = element.querySelector('table')
  const label = element.getAttribute('aria-label')
    || table?.getAttribute('aria-label')
    || table?.querySelector('caption')?.textContent?.trim()
    || table?.querySelector('th')?.textContent?.trim()

  return label ? `Table: ${label}` : `Wide table ${id}`
}

function getScrollTargets(root: HTMLElement): ScrollTarget[] {
  const rootBounds = root.getBoundingClientRect()
  const elements = Array.from(root.querySelectorAll<HTMLElement>('*'))
  const candidates = elements.filter(element => {
    if (!element.querySelector('table')) return false
    if (element.scrollWidth <= element.clientWidth + 1) return false

    const overflowX = getComputedStyle(element).overflowX
    if (overflowX !== 'auto' && overflowX !== 'scroll') return false

    const stickyContainer = element.closest('.sticky-table-root')
    if (stickyContainer) return false

    const bounds = element.getBoundingClientRect()
    return bounds.bottom > rootBounds.top && bounds.top < rootBounds.bottom
  })

  const topLevelCandidates = candidates.filter(candidate =>
    !candidates.some(other => other !== candidate && candidate.contains(other)),
  )

  return topLevelCandidates.flatMap(element => {
    const bounds = element.getBoundingClientRect()
    const rootBounds = root.getBoundingClientRect()
    const viewportWidth = document.documentElement.clientWidth || window.innerWidth || rootBounds.right

    // The native scrollbar remains accessible when the container's lower edge is in view.
    if (bounds.bottom <= rootBounds.bottom) return []

    const left = Math.max(bounds.left + element.clientLeft, rootBounds.left, 0)
    const right = Math.min(bounds.left + element.clientLeft + element.clientWidth, rootBounds.right, viewportWidth)
    const width = Math.max(0, right - left)
    if (width <= 0) return []

    const id = getTargetId(element)
    return [{
      id,
      element,
      label: getTableLabel(element, id),
      left,
      width,
      scrollWidth: element.scrollWidth,
    }]
  })
}

function getScaledScrollLeft(element: HTMLElement, track: HTMLDivElement): number {
  const sourceRange = element.scrollWidth - element.clientWidth
  const trackRange = track.scrollWidth - track.clientWidth
  if (sourceRange <= 0 || trackRange <= 0) return 0
  return element.scrollLeft / sourceRange * trackRange
}

function getScaledSourceScrollLeft(element: HTMLElement, track: HTMLDivElement): number {
  const sourceRange = element.scrollWidth - element.clientWidth
  const trackRange = track.scrollWidth - track.clientWidth
  if (sourceRange <= 0 || trackRange <= 0) return 0
  return track.scrollLeft / trackRange * sourceRange
}

export function GlobalHorizontalScrollbar({
  scrollRootRef,
  onVisibilityChange,
}: GlobalHorizontalScrollbarProps) {
  const trackRef = useRef<HTMLDivElement>(null)
  const targetsRef = useRef(new Map<string, HTMLElement>())
  const targetViewsRef = useRef<ScrollTargetView[]>([])
  const selectedIdRef = useRef<string | null>(null)
  const frameRef = useRef<number | null>(null)
  const collectFrameRef = useRef<number | null>(null)
  const [targets, setTargets] = useState<ScrollTargetView[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const measure = useCallback(() => {
    const root = scrollRootRef.current
    if (!root) return

    const nextTargets = getScrollTargets(root)
    const nextMap = new Map(nextTargets.map(target => [target.id, target.element]))
    targetsRef.current = nextMap

    const nextSelectedId = selectedIdRef.current && nextMap.has(selectedIdRef.current)
      ? selectedIdRef.current
      : nextTargets[0]?.id || null
    selectedIdRef.current = nextSelectedId
    setSelectedId(current => current === nextSelectedId ? current : nextSelectedId)
    const nextViews = nextTargets.map(({ id, label, left, width, scrollWidth }) => ({
      id,
      label,
      left,
      width,
      scrollWidth,
    }))
    const previousViews = targetViewsRef.current
    if (
      previousViews.length !== nextViews.length
      || nextViews.some((target, index) => {
        const previous = previousViews[index]
        return !previous
          || previous.id !== target.id
          || previous.label !== target.label
          || previous.left !== target.left
          || previous.width !== target.width
          || previous.scrollWidth !== target.scrollWidth
      })
    ) {
      targetViewsRef.current = nextViews
      setTargets(nextViews)
    }
    onVisibilityChange(nextTargets.length > 0)
  }, [onVisibilityChange, scrollRootRef])

  const scheduleMeasure = useCallback(() => {
    if (frameRef.current !== null) return
    frameRef.current = window.requestAnimationFrame(() => {
      frameRef.current = null
      measure()
    })
  }, [measure])

  useEffect(() => {
    const root = scrollRootRef.current
    if (!root) return

    const scrollListeners = new Map<HTMLElement, () => void>()
    const resizeObservedElements = new Set<HTMLElement>()
    let resizeObserver: ResizeObserver | null = null

    const collectTargets = () => {
      const nextTargets = getScrollTargets(root)
      const nextElements = new Set(nextTargets.map(target => target.element))
      const nextResizeObservedElements = new Set<HTMLElement>([
        ...nextElements,
        ...root.querySelectorAll<HTMLElement>('table'),
      ])

      for (const [element, listener] of scrollListeners) {
        if (!nextElements.has(element)) {
          element.removeEventListener('scroll', listener)
          scrollListeners.delete(element)
        }
      }

      for (const element of resizeObservedElements) {
        if (!nextResizeObservedElements.has(element)) {
          resizeObserver?.unobserve(element)
          resizeObservedElements.delete(element)
        }
      }
      for (const element of nextResizeObservedElements) {
        if (!resizeObservedElements.has(element)) {
          resizeObserver?.observe(element)
          resizeObservedElements.add(element)
        }
      }

      for (const target of nextTargets) {
        if (scrollListeners.has(target.element)) continue
        const listener = () => {
          if (selectedIdRef.current === target.id && trackRef.current) {
            const nextScrollLeft = getScaledScrollLeft(target.element, trackRef.current)
            if (Math.abs(trackRef.current.scrollLeft - nextScrollLeft) > 0.5) {
              trackRef.current.scrollLeft = nextScrollLeft
            }
          }
        }
        scrollListeners.set(target.element, listener)
        target.element.addEventListener('scroll', listener, { passive: true })
      }

      scheduleMeasure()
    }

    const scheduleCollectTargets = () => {
      if (collectFrameRef.current !== null) return
      collectFrameRef.current = window.requestAnimationFrame(() => {
        collectFrameRef.current = null
        collectTargets()
      })
    }

    resizeObserver = typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(scheduleCollectTargets)

    collectTargets()
    resizeObserver?.observe(root)
    root.addEventListener('scroll', scheduleCollectTargets, { passive: true })
    window.addEventListener('resize', scheduleCollectTargets)

    const mutationObserver = new MutationObserver(collectTargets)
    mutationObserver.observe(root, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class'],
      characterData: true,
    })

    return () => {
      root.removeEventListener('scroll', scheduleCollectTargets)
      window.removeEventListener('resize', scheduleCollectTargets)
      mutationObserver.disconnect()
      resizeObserver?.disconnect()
      for (const [element, listener] of scrollListeners) {
        element.removeEventListener('scroll', listener)
      }
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current)
      if (collectFrameRef.current !== null) cancelAnimationFrame(collectFrameRef.current)
      onVisibilityChange(false)
    }
  }, [onVisibilityChange, scheduleMeasure, scrollRootRef])

  const activeTarget = targets.find(target => target.id === selectedId)
  const activeElement = activeTarget ? targetsRef.current.get(activeTarget.id) : undefined

  useEffect(() => {
    if (activeTarget && activeElement && trackRef.current) {
      trackRef.current.scrollLeft = getScaledScrollLeft(activeElement, trackRef.current)
    }
  }, [activeElement, activeTarget])

  const handleTrackScroll = () => {
    const track = trackRef.current
    if (!track || !activeElement) return
    const nextScrollLeft = getScaledSourceScrollLeft(activeElement, track)
    if (Math.abs(activeElement.scrollLeft - nextScrollLeft) > 0.5) {
      activeElement.scrollLeft = nextScrollLeft
    }
  }

  const handleTargetChange = (id: string) => {
    selectedIdRef.current = id
    setSelectedId(id)
    const element = targetsRef.current.get(id)
    if (element && trackRef.current) {
      trackRef.current.scrollLeft = getScaledScrollLeft(element, trackRef.current)
    }
  }

  if (!activeTarget) return null

  return createPortal(
    <div
      className="global-horizontal-scrollbar"
      style={{
        left: activeTarget.left,
        width: activeTarget.width,
      }}
    >
      {targets.length > 1 && (
        <label className="global-horizontal-scrollbar-label">
          <span>Horizontal scroll for</span>
          <select
            aria-label="Choose table for horizontal scrolling"
            value={selectedId || ''}
            onChange={event => handleTargetChange(event.target.value)}
          >
            {targets.map(target => (
              <option key={target.id} value={target.id}>{target.label}</option>
            ))}
          </select>
        </label>
      )}
      <div
        ref={trackRef}
        className="global-horizontal-scrollbar-track"
        onScroll={handleTrackScroll}
        tabIndex={0}
        role="scrollbar"
        aria-orientation="horizontal"
        aria-valuemin={0}
        aria-valuemax={Math.max(0, activeTarget.scrollWidth - (activeElement?.clientWidth || 0))}
        aria-valuenow={activeElement?.scrollLeft || 0}
        aria-label={`Horizontal scrollbar for ${activeTarget.label}`}
        title={`Scroll ${activeTarget.label} horizontally`}
      >
        <div style={{ width: activeTarget.scrollWidth, height: 1 }} />
      </div>
    </div>,
    document.body,
  )
}
