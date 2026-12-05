import { useState, useEffect, useRef, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, X, User, FileText, Tag, ShoppingBag, Wrench, UserCog, Package, ArrowRight, Briefcase, LayoutDashboard } from 'lucide-react'
import { localSearch, type SearchResultItem, type SearchGroup, type SearchEntityType } from '@/api/searchApi'

// ─── Icon per entity type ─────────────────────────────────────────────────────
const TYPE_ICON: Record<SearchEntityType, React.ElementType> = {
  HR:       Briefcase,
  CUSTOMER: User,
  INVOICE:  FileText,
  TAG:      Tag,
  ORDER:    ShoppingBag,
  REPAIR:   Wrench,
  KARIGAR:  UserCog,
  SKU:      Package,
}

// ─── Badge styles ─────────────────────────────────────────────────────────────
const BADGE_CLASS: Record<string, string> = {
  Paid: 'badge badge-active',
  Partial: 'badge badge-pending',
  Pending: 'badge badge-error',
  'In Stock': 'badge badge-active',
  Sold: 'badge badge-sold',
  Reserved: 'badge badge-reserved',
  'Mfg.': 'badge badge-reserved',
  Ready: 'badge badge-delivered',
  Advance: 'badge badge-pending',
  'In Progress': 'badge badge-sold',
}

function BadgeChip({ text }: { text: string }) {
  const cls = BADGE_CLASS[text] ?? 'badge badge-inactive'
  return <span className={cls}>{text}</span>
}

// ─── Highlighted text ─────────────────────────────────────────────────────────
function Highlight({ text, query }: { text: string; query: string }) {
  if (!query) return <>{text}</>
  const idx = text.toLowerCase().indexOf(query.toLowerCase())
  if (idx === -1) return <>{text}</>
  return (
    <>
      {text.slice(0, idx)}
      <mark style={{ background: 'color-mix(in srgb, hsl(var(--primary)) 25%, transparent)', color: 'hsl(var(--primary))', borderRadius: 2, padding: '0 1px' }}>
        {text.slice(idx, idx + query.length)}
      </mark>
      {text.slice(idx + query.length)}
    </>
  )
}

// ─── Recent / shortcut items shown when query is empty ───────────────────────
const QUICK_ACTIONS = [
  { label: 'Dashboard',             href: '/',          icon: LayoutDashboard },
  { label: 'Human Resources',       href: '/hr',        icon: Briefcase       },
  { label: 'Employees Directory',   href: '/hr/employees', icon: User         },
  { label: 'CRM & Customers',       href: '/customers', icon: User            },
  { label: 'Inventory',             href: '/inventory', icon: Package         },
  { label: 'New Sale (POS)',        href: '/pos',       icon: ShoppingBag     },
]

// ─── Main Search Modal ────────────────────────────────────────────────────────
export function GlobalSearch({ onClose }: { onClose: () => void }) {
  const [query, setQuery]         = useState('')
  const [results, setResults]     = useState<SearchGroup[]>([])
  const [total, setTotal]         = useState(0)
  const [activeIdx, setActiveIdx] = useState(-1)
  const inputRef = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()

  // Flat list of all result items for keyboard nav
  const flatItems: SearchResultItem[] = results.flatMap(g => g.items)

  // Debounced search
  useEffect(() => {
    const id = setTimeout(() => {
      if (query.trim().length < 1) { setResults([]); setTotal(0); return }
      const res = localSearch(query)
      setResults(res.groups)
      setTotal(res.total)
      setActiveIdx(-1)
    }, 140)
    return () => clearTimeout(id)
  }, [query])

  // Focus input on mount
  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  // Keyboard navigation
  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { onClose(); return }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIdx(i => Math.min(i + 1, flatItems.length - 1))
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIdx(i => Math.max(i - 1, 0))
    }
    if (e.key === 'Enter' && activeIdx >= 0 && flatItems[activeIdx]) {
      navigate(flatItems[activeIdx].href)
      onClose()
    }
  }, [flatItems, activeIdx, navigate, onClose])

  const handleSelect = (href: string) => {
    navigate(href)
    onClose()
  }

  // Global flat index for keyboard highlighting
  let globalIdx = 0

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 300,
      background: 'rgba(0,0,0,0.30)',
      display: 'flex', alignItems: 'flex-start', justifyContent: 'center',
      paddingTop: 80,
    }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div style={{
        width: '100%', maxWidth: 580,
        background: 'var(--color-card)', borderRadius: 6,
        border: '1px solid var(--color-border)',
        boxShadow: '0 8px 40px rgba(0,0,0,0.16)',
        overflow: 'hidden',
        display: 'flex', flexDirection: 'column',
        maxHeight: 'calc(100vh - 120px)',
      }}
        onKeyDown={handleKeyDown}
      >
        {/* Search input row */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 14px', borderBottom: '1px solid var(--color-border)', flexShrink: 0 }}>
          <Search size={15} style={{ color: 'var(--color-muted-foreground)', flexShrink: 0 }} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search customers, invoices, tags, orders…"
            style={{
              flex: 1, border: 'none', outline: 'none',
              fontSize: 14, fontFamily: 'inherit',
              color: 'var(--color-foreground)',
              background: 'transparent',
            }}
          />
          {query && (
            <button onClick={() => setQuery('')}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)', display: 'flex', padding: 2 }}>
              <X size={13} />
            </button>
          )}
          <kbd style={{
            border: '1px solid var(--color-border)', borderRadius: 3,
            padding: '2px 5px', fontSize: 10, fontFamily: 'ui-monospace, monospace',
            color: 'var(--color-muted-foreground)', background: 'hsl(220,9%,96%)',
          }}>Esc</kbd>
        </div>

        {/* Results area */}
        <div style={{ overflow: 'auto', flex: 1 }}>

          {/* Empty query → Quick actions */}
          {!query && (
            <div>
              <div style={{ padding: '8px 14px 4px', fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--color-muted-foreground)' }}>
                Quick Actions
              </div>
              {QUICK_ACTIONS.map(a => {
                const Icon = a.icon
                return (
                  <div key={a.href}
                    onClick={() => handleSelect(a.href)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 10,
                      padding: '8px 14px', cursor: 'pointer',
                    }}
                    onMouseEnter={e => (e.currentTarget.style.background = 'hsl(var(--muted))')}
                    onMouseLeave={e => (e.currentTarget.style.background = '')}
                  >
                    <div style={{
                      width: 28, height: 28, borderRadius: 5,
                      background: 'color-mix(in srgb, hsl(var(--primary)) 16%, transparent)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                    }}>
                      <Icon size={13} style={{ color: 'hsl(var(--primary))' }} />
                    </div>
                    <span style={{ fontSize: 13, color: 'var(--color-foreground)' }}>{a.label}</span>
                    <ArrowRight size={12} style={{ marginLeft: 'auto', color: 'var(--color-muted-foreground)' }} />
                  </div>
                )
              })}
              <div style={{ padding: '10px 14px 8px', fontSize: 11, color: 'var(--color-muted-foreground)', borderTop: '1px solid var(--color-border)', marginTop: 4 }}>
                Search by: customer name, mobile, invoice no, tag ID, HUID, SKU, order no, karigar name
              </div>
            </div>
          )}

          {/* Active query, no results */}
          {query && results.length === 0 && (
            <div style={{ padding: '28px 0', textAlign: 'center' }}>
              <div style={{ fontSize: 20, marginBottom: 8 }}>🔍</div>
              <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--color-foreground)' }}>No results for "{query}"</div>
              <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 4 }}>Try a different name, number, or tag ID</div>
            </div>
          )}

          {/* Grouped results */}
          {results.map(group => {
            const GroupIcon = TYPE_ICON[group.type]
            return (
              <div key={group.type}>
                {/* Group header */}
                <div style={{
                  padding: '8px 14px 3px',
                  fontSize: 10.5, fontWeight: 700,
                  textTransform: 'uppercase', letterSpacing: '0.06em',
                  color: 'var(--color-muted-foreground)',
                  display: 'flex', alignItems: 'center', gap: 6,
                  borderTop: '1px solid var(--color-border)',
                }}>
                  <GroupIcon size={11} />
                  {group.label}
                  <span style={{ fontWeight: 400, opacity: 0.7 }}>({group.items.length})</span>
                </div>

                {/* Items */}
                {group.items.map(item => {
                  const isActive = globalIdx === activeIdx
                  const currentIdx = globalIdx++
                  return (
                    <div
                      key={item.id}
                      onClick={() => handleSelect(item.href)}
                      onMouseEnter={() => setActiveIdx(currentIdx)}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 10,
                        padding: '7px 14px', cursor: 'pointer',
                        background: isActive ? 'color-mix(in srgb, hsl(var(--primary)) 12%, hsl(var(--card)))' : 'transparent',
                        borderLeft: isActive ? '2px solid hsl(var(--primary))' : '2px solid transparent',
                      }}
                    >
                      {/* Icon */}
                      <div style={{
                        width: 26, height: 26, borderRadius: 4,
                        background: isActive ? 'hsl(var(--primary))' : 'hsl(var(--muted))',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        flexShrink: 0, transition: 'background 0.1s'
                      }}>
                        <GroupIcon size={12} style={{ color: isActive ? 'hsl(var(--primary-foreground))' : 'var(--color-muted-foreground)' }} />
                      </div>

                      {/* Text */}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-foreground)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          <Highlight text={item.title} query={query} />
                        </div>
                        {item.subtitle && (
                          <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginTop: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            <Highlight text={item.subtitle} query={query} />
                          </div>
                        )}
                      </div>

                      {/* Right: meta + badge */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                        {item.meta && (
                          <span style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', fontWeight: 500 }}>{item.meta}</span>
                        )}
                        {item.badge && <BadgeChip text={item.badge} />}
                        {isActive && <ArrowRight size={12} style={{ color: 'hsl(var(--primary))' }} />}
                      </div>
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>

        {/* Footer */}
        {results.length > 0 && (
          <div style={{
            padding: '7px 14px', borderTop: '1px solid var(--color-border)',
            display: 'flex', alignItems: 'center', gap: 12,
            fontSize: 11, color: 'var(--color-muted-foreground)', flexShrink: 0,
            background: 'color-mix(in srgb, hsl(var(--muted)) 60%, hsl(var(--card)))',
          }}>
            <span>{total} result{total !== 1 ? 's' : ''}</span>
            <span style={{ marginLeft: 'auto', display: 'flex', gap: 10 }}>
              <span><kbd style={kbdStyle}>↑</kbd><kbd style={kbdStyle}>↓</kbd> navigate</span>
              <span><kbd style={kbdStyle}>Enter</kbd> open</span>
              <span><kbd style={kbdStyle}>Esc</kbd> close</span>
            </span>
          </div>
        )}
      </div>
    </div>
  )
}

const kbdStyle: React.CSSProperties = {
  border: '1px solid var(--color-border)', borderRadius: 3,
  padding: '1px 4px', fontSize: 10, fontFamily: 'ui-monospace, monospace',
  background: 'var(--color-card)', color: 'var(--color-muted-foreground)', marginRight: 2,
}

// ─── Hook: Ctrl+K listener ────────────────────────────────────────────────────
export function useGlobalSearch() {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault()
        setOpen(prev => !prev)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  return { open, setOpen }
}

