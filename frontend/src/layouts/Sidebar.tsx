import { useState, useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Gem, ChevronDown, LogOut } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAuth } from '@/store/AuthContext'
import { CANONICAL_NAV_ITEMS, type NavItem } from '@/config/navigation'

export function Sidebar({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const { logout } = useAuth()
  const location = useLocation()
  const isMobile = typeof window !== 'undefined' && window.innerWidth <= 768

  const [expandedMenus, setExpandedMenus] = useState<Record<string, boolean>>({
    '/inventory': location.pathname.startsWith('/inventory') || ['/products', '/tags'].some(p => location.pathname === p || location.pathname.startsWith(p + '/')),
    '/metals': location.pathname.startsWith('/metals') || location.pathname === '/gold-rates',
    '/stones': location.pathname.startsWith('/stones') || ['/diamonds', '/gemstones'].some(p => location.pathname === p || location.pathname.startsWith(p + '/')),
    '/manufacturing': location.pathname.startsWith('/manufacturing'),
    '/designs': location.pathname.startsWith('/designs') || ['/cad-models', '/seasonal-collections'].some(p => location.pathname === p || location.pathname.startsWith(p + '/')),
    '/hr': location.pathname.startsWith('/hr'),
    '/settings': location.pathname.startsWith('/settings'),
    '/admin': location.pathname.startsWith('/admin'),
    '/warehouses': location.pathname.startsWith('/warehouses'),
    '/accounting': location.pathname.startsWith('/accounting'),
  })

  // Automatically expand active parent menu when route changes
  useEffect(() => {
    CANONICAL_NAV_ITEMS.forEach((item) => {
      if (item.subItems && (
        location.pathname === item.href ||
        location.pathname.startsWith(item.href + '/') ||
        // Expand metals section when on /gold-rates
        (item.href === '/metals' && location.pathname === '/gold-rates') ||
        // Expand inventory section when on /products, /tags
        (item.href === '/inventory' && ['/products', '/tags'].some(p => location.pathname === p || location.pathname.startsWith(p + '/'))) ||
        // Expand stones section when on /diamonds, /gemstones
        (item.href === '/stones' && ['/diamonds', '/gemstones'].some(p => location.pathname === p || location.pathname.startsWith(p + '/'))) ||
        // Expand designs section when on /cad-models, /seasonal-collections
        (item.href === '/designs' && ['/cad-models', '/seasonal-collections'].some(p => location.pathname === p || location.pathname.startsWith(p + '/'))) ||
        item.subItems.some(sub => location.pathname === sub.href.split('?')[0])
      )) {
        setExpandedMenus((prev) => ({ ...prev, [item.href]: true }))
      }
    })
  }, [location.pathname])

  const toggleExpand = (href: string, e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault()
      e.stopPropagation()
    }
    setExpandedMenus((prev) => ({ ...prev, [href]: !prev[href] }))
  }

  const navItems: NavItem[] = [...CANONICAL_NAV_ITEMS]

  return (
    <>
      {/* Mobile Backdrop */}
      {isMobile && isOpen && (
        <div
          onClick={onClose}
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 40 }}
        />
      )}
      <div className={`sidebar ${isMobile ? 'mobile-sidebar' : ''} ${isOpen ? 'open' : ''}`}>
        {/* Logo */}
        <div className="sidebar-logo">
          <div className="sidebar-logo-icon">
            <Gem className="text-white" style={{ height: 14, width: 14 }} />
          </div>
          <span className="sidebar-logo-text">JewelOS</span>
        </div>

        {/* Navigation */}
        <nav className="sidebar-nav" style={{ overflowY: 'auto', flex: 1, paddingRight: '4px' }}>
          {navItems.map((item) => {
            const active =
              location.pathname === item.href ||
              (item.href !== '/' && location.pathname.startsWith(item.href + '/')) ||
              (item.subItems && item.subItems.some(sub => location.pathname === sub.href.split('?')[0]))
            const isExpanded = !!expandedMenus[item.href]
            const hasSubItems = !!(item.subItems && item.subItems.length > 0)
            const Icon = item.icon

            return (
              <div key={item.id} style={{ display: 'flex', flexDirection: 'column' }}>
                <Link
                  to={item.href}
                  onClick={(e) => {
                    if (hasSubItems) {
                      e.preventDefault()
                      toggleExpand(item.href, e)
                    } else if (isMobile) {
                      onClose()
                    }
                  }}
                  className={cn('nav-item', active && 'active')}
                  style={{ position: 'relative' }}
                >
                  <Icon size={16} strokeWidth={2} />
                  <span style={{ flex: 1 }}>{item.label}</span>
                  {item.badge && (
                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: 700,
                        padding: '1px 5px',
                        borderRadius: 4,
                        background: 'color-mix(in srgb, hsl(var(--primary)) 20%, transparent)',
                        color: 'hsl(var(--primary))',
                        border: '1px solid color-mix(in srgb, hsl(var(--primary)) 40%, transparent)',
                        marginRight: 4,
                      }}
                    >
                      {item.badge}
                    </span>
                  )}
                  {hasSubItems && (
                    <div
                      style={{ padding: 4, marginRight: -4, display: 'flex', alignItems: 'center' }}
                    >
                      <ChevronDown
                        size={14}
                        style={{
                          transform: isExpanded ? 'rotate(180deg)' : 'none',
                          transition: 'transform 0.2s',
                        }}
                      />
                    </div>
                  )}
                </Link>

                {/* Sub Items */}
                {hasSubItems && isExpanded && (
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      marginTop: 2,
                      marginBottom: 4,
                      marginLeft: 24,
                      paddingLeft: 8,
                      borderLeft: '1px solid hsl(224, 25%, 20%)',
                      gap: 2,
                    }}
                  >
                    {item.subItems!.map((sub) => {
                      const [subPath, subQuery] = sub.href.split('?')
                      const isInventoryOverview =
                        sub.href === '/inventory' &&
                        (location.pathname === '/inventory' || location.pathname === '/inventory/overview')

                      let subActive = false

                      if (isInventoryOverview) {
                        subActive = true
                      } else if (sub.href === '/inventory') {
                        subActive = false
                      } else if (subPath.startsWith('/designs')) {
                        const tab = new URLSearchParams(location.search).get('tab')
                        if (sub.href === '/designs/cad') {
                          subActive = location.pathname === '/designs/cad' || location.pathname === '/cad-models' || (location.pathname === '/designs' && tab === 'cad')
                        } else if (sub.href === '/designs/collections') {
                          subActive = location.pathname === '/designs/collections' || location.pathname === '/seasonal-collections' || (location.pathname === '/designs' && tab === 'collections')
                        } else if (sub.href === '/designs') {
                          subActive = (location.pathname === '/designs' && !tab) || (location.pathname.startsWith('/designs/') && location.pathname !== '/designs/cad' && location.pathname !== '/designs/collections')
                        }
                      } else if (subPath === '/stones') {
                        const tab = new URLSearchParams(location.search).get('tab')
                        if (sub.href === '/stones?tab=entry') {
                          subActive = location.pathname === '/stones' && (tab === 'entry' || tab === 'stock-entry' || tab === 'new')
                        } else if (sub.href === '/stones?tab=diamonds') {
                          subActive =
                            (location.pathname === '/stones' && (!tab || tab === 'diamonds' || tab === 'inventory')) ||
                            location.pathname === '/diamonds'
                        } else if (sub.href === '/stones?tab=gemstones') {
                          subActive =
                            (location.pathname === '/stones' && tab === 'gemstones') ||
                            location.pathname === '/gemstones'
                        } else if (sub.href === '/stones?tab=certifications') {
                          subActive = location.pathname === '/stones' && (tab === 'certifications' || tab === '4c')
                        } else if (sub.href === '/stones?tab=valuation') {
                          subActive = location.pathname === '/stones' && (tab === 'valuation' || tab === 'pricing')
                        } else if (sub.href === '/stones?tab=ledger') {
                          subActive = location.pathname === '/stones' && tab === 'ledger'
                        }
                      } else if (subPath === '/repairs') {
                        const tab = new URLSearchParams(location.search).get('tab')
                        if (sub.href === '/repairs?tab=estimate') {
                          subActive = location.pathname === '/repairs' && (tab === 'estimate' || tab === 'quote' || tab === 'estimates')
                        } else if (sub.href === '/repairs?tab=delivery') {
                          subActive = location.pathname === '/repairs' && (tab === 'delivery' || tab === 'handover' || tab === 'deliveries')
                        } else if (sub.href === '/repairs') {
                          subActive = location.pathname === '/repairs' && (!tab || tab === 'orders' || tab === 'all')
                        }
                      } else if (subQuery) {
                        if (sub.href.includes('?metal=')) {
                          subActive =
                            (location.pathname === subPath || (location.pathname === '/old-gold' && sub.href.includes('metal=GOLD'))) &&
                            (location.search.includes(subQuery) || (sub.href.includes('metal=GOLD') && !location.search.includes('metal=')))
                        } else {
                          subActive = location.pathname === subPath && location.search.includes(subQuery)
                          if (!subActive && sub.href === '/metals?tab=rates' && location.pathname === '/gold-rates') {
                            subActive = true
                          }
                        }
                      } else {
                        if (location.pathname === subPath) {
                          const hasSiblingTabParam = item.subItems?.some((s) => s.href.includes('?tab='))
                          if (hasSiblingTabParam) {
                            const tab = new URLSearchParams(location.search).get('tab')
                            if (subPath === '/metals') {
                              subActive = !tab || tab === 'overview'
                            } else if (subPath === '/purchases') {
                              subActive = !tab || tab === 'invoices'
                            } else if (subPath === '/karigars') {
                              subActive = !tab || tab === 'directory'
                            } else if (subPath === '/warehouses') {
                              subActive = !tab || tab === 'warehouses'
                            } else if (subPath === '/notifications') {
                              subActive = !tab || tab === 'alerts'
                            } else if (location.search.includes('tab=')) {
                              subActive = tab === null || tab === 'branches' || tab === 'showrooms'
                            } else {
                              subActive = true
                            }
                          } else {
                            subActive = true
                          }
                        } else if (
                          (subPath === '/accounting' && location.pathname === '/accounting/chart') ||
                          (subPath === '/accounting/journal' && location.pathname === '/accounting/journal-entries') ||
                          (subPath === '/accounting/reports' && location.pathname === '/accounting/financial-reports') ||
                          (subPath !== item.href && subPath !== '/inventory' && subPath !== '/' && location.pathname.startsWith(subPath + '/'))
                        ) {
                          subActive = true
                        }
                      }

                      const SubIcon = sub.icon

                      return (
                        <Link
                          key={sub.href + sub.label}
                          to={sub.href}
                          onClick={() => isMobile && onClose()}
                          className={cn('nav-subitem', subActive && 'active')}
                          style={{
                            fontSize: 12.5,
                            padding: '6px 12px 6px 14px',
                            color: subActive ? 'hsl(var(--primary))' : 'hsl(215, 20%, 82%)',
                            fontWeight: subActive ? 600 : 500,
                            borderRadius: 4,
                            textDecoration: 'none',
                            background: subActive ? 'color-mix(in srgb, hsl(var(--primary)) 16%, transparent)' : 'transparent',
                            transition: 'all 0.15s',
                            borderLeft: subActive ? '3px solid hsl(var(--primary))' : '3px solid transparent',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                          }}
                          onMouseEnter={(e) => {
                            if (!subActive) {
                              e.currentTarget.style.color = 'hsl(0, 0%, 98%)'
                              e.currentTarget.style.background = 'hsl(224, 25%, 20%)'
                            }
                          }}
                          onMouseLeave={(e) => {
                            if (!subActive) {
                              e.currentTarget.style.color = 'hsl(215, 20%, 82%)'
                              e.currentTarget.style.background = 'transparent'
                            }
                          }}
                        >
                          {SubIcon && <SubIcon size={14} style={{ flexShrink: 0, opacity: subActive ? 1 : 0.7 }} />}
                          <span style={{ flex: 1 }}>{sub.label}</span>
                        </Link>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
        </nav>

        <div className="sidebar-footer" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <button
            onClick={() => logout()}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              padding: '8px 12px',
              width: '100%',
              borderRadius: '6px',
              color: 'hsl(0, 85%, 68%)',
              fontSize: '13px',
              fontWeight: 600,
              transition: 'background 0.15s',
            }}
            onMouseEnter={(e) => (e.currentTarget.style.background = 'hsla(0, 75%, 50%, 0.15)')}
            onMouseLeave={(e) => (e.currentTarget.style.background = 'none')}
          >
            <LogOut size={16} /> Logout
          </button>
          <div style={{ color: 'hsl(215, 15%, 65%)', fontSize: '11px', textAlign: 'center', padding: '4px 0' }}>
            JewelOS v1.0
          </div>
        </div>
      </div>
    </>
  )
}
