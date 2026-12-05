import { useCallback, useRef, useState } from "react"
import { Outlet, useLocation } from "react-router-dom"
import { Sidebar } from "./Sidebar"
import { Topbar } from "./Topbar"
import { Breadcrumbs } from "@/components/Breadcrumbs"
import { GlobalHorizontalScrollbar } from "@/components/ui/GlobalHorizontalScrollbar"
import { motion, AnimatePresence } from "framer-motion"

export function AppShell() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [hasHorizontalOverflow, setHasHorizontalOverflow] = useState(false)
  const mainRef = useRef<HTMLElement>(null)
  const location = useLocation()
  const path = location.pathname.toLowerCase()
  const usesAuditedItemsScrollbar =
    path.startsWith('/inventory/reconciliation') ||
    path.startsWith('/reconciliation') ||
    path.startsWith('/inventory/count') ||
    path === '/inventory' ||
    path === '/inventory/' ||
    path === '/products' ||
    path === '/products/' ||
    path.startsWith('/metals') ||
    path.startsWith('/gold-rates') ||
    path.startsWith('/stones') ||
    path.startsWith('/diamonds') ||
    path.startsWith('/tags')
  const handleScrollbarVisibilityChange = useCallback((visible: boolean) => {
    setHasHorizontalOverflow(visible)
  }, [])

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', background: 'var(--color-background)' }}>
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', minWidth: 0 }}>
        <Topbar onMenuClick={() => setSidebarOpen(true)} />
        <main
          ref={mainRef}
          style={{
            flex: 1,
            overflowY: 'auto',
            overflowX: 'hidden',
            minWidth: 0,
            maxWidth: '100%',
            padding: hasHorizontalOverflow ? '16px 20px 72px' : '16px 20px',
            position: 'relative',
          }}
        >
          <Breadcrumbs />
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transitionEnd: { transform: 'none' } }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              style={{ minHeight: '100%' }}
            >
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>
        {!usesAuditedItemsScrollbar && (
          <GlobalHorizontalScrollbar
            scrollRootRef={mainRef}
            onVisibilityChange={handleScrollbarVisibilityChange}
          />
        )}
      </div>
    </div>
  )
}
