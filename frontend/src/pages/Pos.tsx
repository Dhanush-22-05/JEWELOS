import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Search, UserPlus, QrCode, PauseCircle, PlayCircle, Percent, CreditCard, Save, Printer, MessageSquare, Trash2, ArrowLeft, AlertTriangle, Camera } from 'lucide-react'
import { tagApi, useTags, MOCK_TAGS, type TagItem } from '@/api/tagApi'
import { customerApi, useCustomers, useCreateCustomer, MOCK_CUSTOMERS, formatCustomerName, type Customer } from '@/api/customerApi'
import { CustomerForm } from '@/components/CustomerForm'
import { BarcodeScannerModal } from '@/components/BarcodeScannerModal'
import { useAuth } from '@/store/AuthContext'
import { PosPaymentModal } from '@/components/PosPaymentModal'
import { PosConfirmationModal } from '@/components/PosConfirmationModal'
import { InvoiceModal, type TransactionData } from '@/components/InvoiceModal'
import { usePOSShortcuts } from '@/hooks/usePOSShortcuts'
import { toast } from 'sonner'

export function Pos() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { user } = useAuth()
  const { data: dbCustomers = [] } = useCustomers()
  const createCustomer = useCreateCustomer()

  const [customerQuery, setCustomerQuery] = useState('')
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null)
  const [isCustomerFormOpen, setCustomerFormOpen] = useState(false)
  const [isCustomerSuggestionsOpen, setCustomerSuggestionsOpen] = useState(false)
  const { data: tagsResponse } = useTags({ limit: 100, status: 'IN_STOCK' })
  const dbTags = tagsResponse?.items || []
  const [scanQuery, setScanQuery] = useState(searchParams.get('tag') || '')
  const [isCameraScannerOpen, setCameraScannerOpen] = useState(false)
  const [isTagSuggestionsOpen, setTagSuggestionsOpen] = useState(false)
  
  const [cart, setCart] = useState<(TagItem & { qty: number, discountAmount: number })[]>([])
  
  const [isPaymentOpen, setPaymentOpen] = useState(false)
  const [isConfirmOpen, setConfirmOpen] = useState(false)
  const [payments, setPayments] = useState<Record<string, number>>({})
  const [lastTransaction, setLastTransaction] = useState<TransactionData | null>(null)

  const customerInputRef = useRef<HTMLInputElement>(null)
  const barcodeInputRef = useRef<HTMLInputElement>(null)
  const processedUrlTagRef = useRef<string | null>(null)

  // Merge database customers with prototype mock customers
  const allCustomers = useMemo(() => {
    if (Array.isArray(dbCustomers) && dbCustomers.length > 0) {
      const seen = new Set(dbCustomers.map(c => c.id))
      const extra = MOCK_CUSTOMERS.filter(m => !seen.has(m.id))
      return [...dbCustomers, ...extra]
    }
    return MOCK_CUSTOMERS
  }, [dbCustomers])

  // Pre-select customer if customerId query param is present
  useEffect(() => {
    const custId = searchParams.get('customerId')
    if (custId && allCustomers.length > 0 && !selectedCustomer) {
      const found = allCustomers.find(c => c.id === custId)
      if (found) {
        setSelectedCustomer(found)
        setCustomerQuery(formatCustomerName(found))
      }
    }
  }, [searchParams, allCustomers, selectedCustomer])

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1)
    } else {
      navigate('/sales')
    }
  }

  // Filter autocomplete suggestions for customers based on customerQuery
  const matchingCustomers = useMemo(() => {
    const q = customerQuery.trim().toLowerCase()
    if (!q) return []
    return allCustomers.filter(c =>
      c.id.toLowerCase().includes(q) ||
      (c.mobile && c.mobile.includes(q)) ||
      (c.firstName && c.firstName.toLowerCase().includes(q)) ||
      (c.lastName && c.lastName.toLowerCase().includes(q)) ||
      formatCustomerName(c).toLowerCase().includes(q)
    ).slice(0, 5)
  }, [customerQuery, allCustomers])

  // Active inventory tags from live backend + initial catalogue
  const allTags = useMemo(() => {
    const list = Array.isArray(dbTags) ? dbTags.filter(t => t && typeof t.tagNumber === 'string') : []
    const existingTagNumbers = new Set(list.map(t => t.tagNumber.toLowerCase()))
    const fallbacks = MOCK_TAGS.filter(t => !existingTagNumbers.has(t.tagNumber.toLowerCase()))
    return [...list, ...fallbacks]
  }, [dbTags])

  // Filter autocomplete suggestions for tags/barcodes based on scanQuery
  const matchingTags = useMemo(() => {
    const q = scanQuery.trim().toLowerCase()
    if (!q || q.length < 2) return []
    const cleanQ = q.replace(/[^a-z0-9]/g, '')

    return allTags.filter(t => {
      const tagNum = t.tagNumber.toLowerCase()
      const cleanTagNum = tagNum.replace(/[^a-z0-9]/g, '')
      const huid = (t.huid || '').toLowerCase()
      const sku = (t.sku || '').toLowerCase()
      const category = t.category.toLowerCase()
      const metal = t.metal.toLowerCase()

      return (
        tagNum.includes(q) ||
        (cleanQ.length >= 2 && cleanTagNum.includes(cleanQ)) ||
        huid.includes(q) ||
        sku.includes(q) ||
        category.includes(q) ||
        metal.includes(q)
      )
    }).slice(0, 6)
  }, [scanQuery, allTags])

  // Core Tag / Barcode scanning resolution handler
  const handleScan = useCallback(async (codeOrEvent?: React.FormEvent | string) => {
    if (codeOrEvent && typeof codeOrEvent !== 'string') {
      codeOrEvent.preventDefault()
    }

    const queryToUse = typeof codeOrEvent === 'string' ? codeOrEvent : scanQuery
    const raw = queryToUse.trim()
    if (!raw) return

    setTagSuggestionsOpen(false)
    const q = raw.toLowerCase()
    const cleanQ = q.replace(/[^a-z0-9]/g, '')

    // 1. Check in allTags (DB tags + MOCK_TAGS)
    let matchedTag: TagItem | undefined = allTags.find(t => {
      const tagNum = t.tagNumber.toLowerCase()
      const cleanTagNum = tagNum.replace(/[^a-z0-9]/g, '')
      const huid = (t.huid || '').toLowerCase()
      const sku = (t.sku || '').toLowerCase()
      const id = (t.id || '').toLowerCase()

      return (
        tagNum === q ||
        cleanTagNum === cleanQ ||
        (cleanQ.length >= 4 && cleanTagNum.endsWith(cleanQ)) ||
        (cleanQ.length >= 4 && cleanTagNum.includes(cleanQ)) ||
        huid === q ||
        sku === q ||
        id === q
      )
    })

    // 2. If not found locally, attempt server search and live tag resolver
    if (!matchedTag) {
      try {
        const liveResults = await tagApi.getTags({ search: raw })
        const items = Array.isArray(liveResults) ? liveResults : (liveResults as any)?.items || []
        if (items.length > 0) {
          matchedTag = items[0]
        }
      } catch {
        // Fallback continues
      }
    }

    if (!matchedTag) {
      try {
        const resolved = await tagApi.resolveTag(raw)
        if (resolved && (resolved.matchedBy === 'tag' || resolved.matchedBy === 'inventoryItem' || resolved.matchedBy === 'diamond')) {
          if (!resolved.isEligibleForSale) {
            toast.error(resolved.ineligibilityReason || 'This diamond or jewellery item is not available for sale.')
            return
          }
          if (resolved.tag) {
            matchedTag = resolved.tag
          } else if (resolved.inventoryItem) {
            const inv = resolved.inventoryItem
            matchedTag = {
              id: inv.id,
              tagNumber: inv.barcode || inv.itemCode,
              sku: inv.sku,
              huid: null,
              category: inv.category?.name || inv.itemType || 'Jewellery',
              metal: inv.product?.metalType || 'Gold',
              purity: inv.purity || '22K',
              grossWeight: Number(inv.grossWeight) || 0,
              netWeight: Number(inv.netWeight) || 0,
              fineWeight: Number(inv.fineWeight) || 0,
              branch: inv.branch?.name || 'Main Branch',
              price: Number(inv.sellingPrice) || 0,
              status: inv.status || 'IN_STOCK',
              createdAt: inv.createdAt,
              inventoryItem: inv,
            }
          } else if (resolved.diamond) {
            const d = resolved.diamond
            matchedTag = {
              id: d.id,
              tagNumber: d.barcode || d.sku,
              sku: d.sku,
              barcode: d.barcode,
              huid: d.certificateNumber ? `${d.certificateIssuer || 'CERT'}:${d.certificateNumber}` : null,
              category: `Diamond (${d.shape} ${Number(d.carat).toFixed(2)}ct)`,
              metal: 'Diamond',
              purity: `${d.color}/${d.clarity} (${d.cut})`,
              grossWeight: Number(d.carat) * 0.2,
              netWeight: Number(d.carat) * 0.2,
              fineWeight: 0,
              branch: d.branch?.name || 'Main Branch',
              price: Number(d.sellingPrice) || 0,
              status: d.status || 'IN_STOCK',
              createdAt: d.createdAt,
              diamondMaster: d,
            } as any
          }
        }
      } catch {
        // Fallback continues
      }
    }

    if (matchedTag) {
      const isEligible = !matchedTag.status || ['IN_STOCK', 'AVAILABLE'].includes(matchedTag.status)
      if (!isEligible) {
        toast.error(`Item ${matchedTag.tagNumber} is currently in '${matchedTag.status}' status and cannot be sold.`)
        return
      }

      // Check if item is already in cart -> increment quantity or prevent duplicate for individual diamonds
      const existingIndex = cart.findIndex(
        c => c.id === matchedTag!.id || c.tagNumber.toLowerCase() === matchedTag!.tagNumber.toLowerCase()
      )
      if (existingIndex >= 0) {
        if ((matchedTag as any).diamondMaster || matchedTag.metal === 'Diamond') {
          toast.warning(`Diamond "${matchedTag.category || matchedTag.tagNumber}" is an individual tracked stone and is already in your cart.`)
          setScanQuery('')
          setTimeout(() => barcodeInputRef.current?.focus(), 50)
          return
        }

        setCart(currentCart =>
          currentCart.map((item, idx) =>
            idx === existingIndex ? { ...item, qty: item.qty + 1 } : item
          )
        )
        toast.success(`Incremented quantity for ${matchedTag.category} (${matchedTag.tagNumber})`)
      } else {
        setCart(currentCart => [{ ...matchedTag!, qty: 1, discountAmount: 0 }, ...currentCart])
        toast.success(`Scanned ${matchedTag.category} (${matchedTag.tagNumber})`)
      }

      setScanQuery('')
      // Re-focus barcode input for the next item
      setTimeout(() => barcodeInputRef.current?.focus(), 50)
    } else {
      toast.error(`No jewellery tag or barcode found matching "${raw}".`)
    }
  }, [scanQuery, allTags, cart])

  // Global hardware barcode scanner listener (keyboard wedge)
  useEffect(() => {
    let buffer = ''
    let lastKeyTime = Date.now()

    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement as HTMLElement | null
      const isInput = activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA')
      const isBarcodeInput = activeEl === barcodeInputRef.current

      const now = Date.now()
      const timeDiff = now - lastKeyTime
      lastKeyTime = now

      if (e.key === 'Enter') {
        if (buffer.length >= 3 && (timeDiff < 75 || !isInput)) {
          e.preventDefault()
          const code = buffer
          buffer = ''
          handleScan(code)
        } else {
          buffer = ''
        }
        return
      }

      if (e.key.length !== 1 || e.ctrlKey || e.altKey || e.metaKey) {
        return
      }

      // If user is manually typing in customer search or another field slowly, ignore
      if (isInput && !isBarcodeInput && timeDiff > 80) {
        buffer = ''
        return
      }

      if (timeDiff > 120) {
        buffer = e.key
      } else {
        buffer += e.key
      }
    }

    window.addEventListener('keydown', handleGlobalKeyDown)
    return () => window.removeEventListener('keydown', handleGlobalKeyDown)
  }, [handleScan])

  // Automatically process scanQuery if passed via URL
  useEffect(() => {
    const urlTag = searchParams.get('tag')
    if (urlTag && processedUrlTagRef.current !== urlTag) {
      processedUrlTagRef.current = urlTag
      handleScan(urlTag)
    }
  }, [searchParams, handleScan])

  const handleRemove = (id: string) => {
    setCart(cart.filter(c => c.id !== id))
  }

  // --- Financial Math ---
  const subtotal = cart.reduce((sum, item) => sum + (item.pricing?.sellingPrice || item.price), 0)
  const totalDiscount = cart.reduce((sum, item) => sum + item.discountAmount, 0)
  const taxable = subtotal - totalDiscount
  const gst = taxable * 0.03
  const grandTotal = taxable + gst
  const totalPaid = Object.values(payments).reduce((sum, val) => sum + (val || 0), 0)
  const balanceDue = grandTotal - totalPaid

  const TH: React.CSSProperties = {
    textAlign: 'left', padding: '8px',
    fontSize: 11, fontWeight: 600, textTransform: 'uppercase',
    letterSpacing: '0.04em', color: 'var(--color-muted-foreground)',
    background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)',
    whiteSpace: 'nowrap',
  }

  const TD: React.CSSProperties = {
    padding: '8px', fontSize: 12.5,
    color: 'var(--color-foreground)', borderBottom: '1px solid var(--color-border)',
    verticalAlign: 'middle', whiteSpace: 'nowrap',
  }

  const fmtWt = (n: number) => n.toFixed(3)
  const fmt = (n: number) => n.toLocaleString('en-IN')

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', background: 'var(--color-background)' }}>
      
      {/* Top Info Bar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 16px', background: 'var(--color-card)', borderBottom: '1px solid var(--color-border)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <button
            type="button"
            onClick={handleBack}
            title="Go back to previous page"
            aria-label="Go back"
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em', fontWeight: 600 }}>Active Customer</div>
            <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-foreground)' }}>
              {selectedCustomer ? formatCustomerName(selectedCustomer) : 'Walk-in Customer'}
            </div>
          </div>
        </div>
        
        <div style={{ display: 'flex', gap: 32 }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
             <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em', fontWeight: 600 }}>Gold Rate (22K)</div>
             <div style={{ fontSize: 14, fontWeight: 700, color: 'hsl(var(--primary))' }}>₹7,250 / g</div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
             <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em', fontWeight: 600 }}>Salesperson</div>
             <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-foreground)' }}>AD (Admin)</div>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        
        {/* LEFT PANEL */}
        <div style={{ width: 280, background: 'var(--color-card)', borderRight: '1px solid var(--color-border)', display: 'flex', flexDirection: 'column', padding: 16, gap: 20 }}>
          
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>1. Customer</div>
            <div style={{ display: 'flex', gap: 8 }}>
              <div style={{ position: 'relative', flex: 1 }}>
                <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted-foreground)', pointerEvents: 'none' }} />
                <input
                  ref={customerInputRef}
                  type="text"
                  placeholder="Mobile or Name... (F2)"
                  value={customerQuery}
                  onChange={e => {
                    setCustomerQuery(e.target.value)
                    setCustomerSuggestionsOpen(true)
                  }}
                  onKeyDown={async e => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      setCustomerSuggestionsOpen(false)
                      const q = customerQuery.trim().toLowerCase()
                      if (!q) {
                        setSelectedCustomer(null)
                        return
                      }
                      let found = allCustomers.find(c => {
                        const fullName = formatCustomerName(c).toLowerCase()
                        return (
                          c.mobile === customerQuery.trim() ||
                          c.mobile.includes(customerQuery.trim()) ||
                          fullName === q ||
                          fullName.includes(q) ||
                          c.firstName.toLowerCase().includes(q) ||
                          (c.lastName && c.lastName.toLowerCase().includes(q)) ||
                          (c.id && c.id.toLowerCase() === q) ||
                          (c.id && c.id.toLowerCase().includes(q))
                        )
                      })

                      if (!found) {
                        try {
                          const results = await customerApi.getCustomers({ search: customerQuery.trim() })
                          if (results && results.length > 0) {
                            found = results[0]
                          }
                        } catch {
                          // Continue to error
                        }
                      }

                      if (found) {
                        setSelectedCustomer(found)
                        setCustomerQuery(formatCustomerName(found))
                        toast.success(`Selected customer: ${formatCustomerName(found)}`)
                      } else {
                        toast.error('Customer not found')
                      }
                    } else if (e.key === 'Escape') {
                      setCustomerSuggestionsOpen(false)
                    }
                  }}
                  style={{ width: '100%', boxSizing: 'border-box', padding: '8px 10px 8px 32px', fontSize: 13, border: '1px solid var(--color-border)', borderRadius: 4, outline: 'none', background: 'var(--color-card)', color: 'var(--color-foreground)' }}
                  onFocus={e => {
                    e.target.style.borderColor = 'hsl(var(--primary))'
                    setCustomerSuggestionsOpen(true)
                  }}
                  onBlur={e => {
                    e.target.style.borderColor = 'var(--color-border)'
                    setTimeout(() => setCustomerSuggestionsOpen(false), 200)
                  }}
                />

                {/* Autocomplete Suggestions Dropdown */}
                {isCustomerSuggestionsOpen && matchingCustomers.length > 0 && (
                  <div
                    style={{
                      position: 'absolute',
                      top: '100%',
                      left: 0,
                      right: 0,
                      marginTop: 4,
                      background: 'var(--color-card)',
                      border: '1px solid var(--color-border)',
                      borderRadius: 6,
                      boxShadow: '0 8px 24px rgba(0,0,0,0.3)',
                      zIndex: 50,
                      overflow: 'hidden',
                      maxHeight: 220,
                      overflowY: 'auto',
                    }}
                  >
                    {matchingCustomers.map((c) => (
                      <div
                        key={c.id}
                        onMouseDown={(e) => {
                          e.preventDefault()
                          setSelectedCustomer(c)
                          setCustomerQuery(formatCustomerName(c))
                          setCustomerSuggestionsOpen(false)
                          toast.success(`Selected customer: ${formatCustomerName(c)}`)
                        }}
                        style={{
                          padding: '8px 12px',
                          cursor: 'pointer',
                          borderBottom: '1px solid var(--color-border)',
                          fontSize: 12.5,
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                        }}
                        onMouseEnter={(e) => e.currentTarget.style.background = 'hsl(var(--muted))'}
                        onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                      >
                        <div>
                          <span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>
                            {formatCustomerName(c)}
                          </span>
                          <span style={{ color: 'var(--color-muted-foreground)', marginLeft: 8, fontSize: 11.5 }}>
                            {c.mobile}
                          </span>
                        </div>
                        {c.city && (
                          <span style={{ color: 'var(--color-muted-foreground)', fontSize: 11 }}>
                            {c.city}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ padding: '0 10px', height: 35, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                onClick={() => setCustomerFormOpen(true)}
                title="Add New Customer"
                aria-label="Add New Customer"
                data-testid="add-customer-btn"
              >
                <UserPlus size={16} />
              </button>
            </div>

            {selectedCustomer && (
              <div style={{ 
                marginTop: 8, padding: 12, borderRadius: 6, 
                background: selectedCustomer.outstanding > 100000 ? 'hsla(0,75%,50%,0.15)' : 'hsl(var(--muted))',
                border: `1px solid ${selectedCustomer.outstanding > 100000 ? 'hsla(0,75%,50%,0.35)' : 'var(--color-border)'}`,
                display: 'flex', flexDirection: 'column', gap: 10
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-foreground)' }}>
                      {formatCustomerName(selectedCustomer)}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                      {selectedCustomer.mobile} {selectedCustomer.city ? `• ${selectedCustomer.city}` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCustomer(null)
                      setCustomerQuery('')
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: 11,
                      color: 'var(--color-muted-foreground)',
                      padding: '2px 4px',
                      textDecoration: 'underline',
                    }}
                    title="Switch to Walk-in Customer"
                  >
                    Clear (Walk-in)
                  </button>
                </div>
                {selectedCustomer.outstanding > 100000 && (
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'hsl(0,80%,65%)', display: 'flex', alignItems: 'center', gap: 4 }}>
                    <AlertTriangle size={14} /> Outstanding exceeds limit!
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                  <span style={{ color: 'var(--color-muted-foreground)' }}>Loyalty Points</span>
                  <span style={{ fontWeight: 600, color: 'hsl(var(--primary))' }}>{selectedCustomer.loyaltyPoints || 0} pts</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                  <span style={{ color: 'var(--color-muted-foreground)' }}>Outstanding</span>
                  <span style={{ fontWeight: 700, color: selectedCustomer.outstanding > 100000 ? 'hsl(0,80%,65%)' : 'var(--color-foreground)' }}>₹{fmt(selectedCustomer.outstanding)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                  <span style={{ color: 'var(--color-muted-foreground)' }}>Credit Limit</span>
                  <span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>₹1,00,000</span>
                </div>
                <div style={{ height: 1, background: selectedCustomer.outstanding > 100000 ? 'hsla(0,75%,50%,0.3)' : 'var(--color-border)' }} />
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                  <span style={{ color: 'var(--color-muted-foreground)' }}>Last Purchase</span>
                  <span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>{selectedCustomer.lastPurchase ? new Date(selectedCustomer.lastPurchase).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' }) : 'N/A'}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                  <span style={{ color: 'var(--color-muted-foreground)' }}>Created At</span>
                  <span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>
                    {selectedCustomer.createdAt
                      ? new Date(selectedCustomer.createdAt).toLocaleString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : 'N/A'}
                  </span>
                </div>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>2. Scan Item</div>
            <div style={{ display: 'flex', gap: 8 }}>
              <div style={{ position: 'relative', flex: 1 }}>
                <QrCode size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted-foreground)' }} />
                <input
                  ref={barcodeInputRef}
                  type="text"
                  placeholder="Barcode / Tag No (F4)"
                  value={scanQuery}
                  onChange={e => {
                    setScanQuery(e.target.value)
                    setTagSuggestionsOpen(true)
                  }}
                  autoFocus
                  data-testid="barcode-input"
                  style={{ width: '100%', boxSizing: 'border-box', padding: '10px 10px 10px 32px', fontSize: 14, fontWeight: 600, border: '2px solid var(--color-border)', borderRadius: 6, outline: 'none', background: 'var(--color-card)', color: 'var(--color-foreground)' }}
                  onFocus={e => {
                    e.target.style.borderColor = 'hsl(var(--primary))'
                    if (matchingTags.length > 0) setTagSuggestionsOpen(true)
                  }}
                  onBlur={e => {
                    e.target.style.borderColor = 'var(--color-border)'
                    setTimeout(() => setTagSuggestionsOpen(false), 200)
                  }}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      handleScan((e.target as HTMLInputElement).value || scanQuery)
                    } else if (e.key === 'Escape') {
                      setTagSuggestionsOpen(false)
                    }
                  }}
                />

                {isTagSuggestionsOpen && matchingTags.length > 0 && (
                  <div
                    data-testid="tag-suggestions"
                    style={{
                      position: 'absolute',
                      top: '100%',
                      left: 0,
                      right: 0,
                      zIndex: 50,
                      marginTop: 4,
                      background: 'var(--color-card)',
                      border: '1px solid var(--color-border)',
                      borderRadius: 6,
                      boxShadow: '0 8px 24px rgba(0,0,0,0.5)',
                      maxHeight: 220,
                      overflowY: 'auto',
                    }}
                  >
                    {matchingTags.map(tag => (
                      <div
                        key={tag.id || tag.tagNumber}
                        onClick={() => {
                          handleScan(tag.tagNumber)
                          setTagSuggestionsOpen(false)
                        }}
                        style={{
                          padding: '8px 12px',
                          cursor: 'pointer',
                          borderBottom: '1px solid var(--color-border)',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          fontSize: 12,
                        }}
                        onMouseEnter={e => (e.currentTarget.style.background = 'hsl(var(--muted))')}
                        onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                      >
                        <div>
                          <div style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>
                            {tag.tagNumber} • {tag.category}
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                            {tag.metal} {tag.purity} • {tag.grossWeight}g {tag.huid ? `• HUID: ${tag.huid}` : ''}
                          </div>
                        </div>
                        <div style={{ fontWeight: 700, color: 'hsl(var(--primary))' }}>
                          ₹{fmt(tag.price || 0)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ padding: '0 10px', height: 42, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                onClick={() => setCameraScannerOpen(true)}
                title="Scan with Camera / Webcam"
                aria-label="Scan with Camera / Webcam"
                data-testid="camera-scanner-btn"
              >
                <Camera size={16} />
              </button>
            </div>
          </div>

          <div style={{ flex: 1 }} />

          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-secondary btn-sm" style={{ flex: 1, display: 'flex', gap: 6, alignItems: 'center', justifyContent: 'center' }}>
              <PauseCircle size={14} /> Hold Bill
            </button>
            <button className="btn btn-secondary btn-sm" style={{ flex: 1, display: 'flex', gap: 6, alignItems: 'center', justifyContent: 'center' }}>
              <PlayCircle size={14} /> Retrieve
            </button>
          </div>
        </div>

        {/* CENTER PANEL (Cart) */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <div style={{ flex: 1, overflowY: 'auto', background: 'var(--color-card)' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead style={{ position: 'sticky', top: 0, zIndex: 10 }}>
                <tr>
                  <th style={TH}>Tag No</th>
                  <th style={TH}>Product</th>
                  <th style={{ ...TH, textAlign: 'right' }}>Gross</th>
                  <th style={{ ...TH, textAlign: 'right' }}>Stone</th>
                  <th style={{ ...TH, textAlign: 'right' }}>Net</th>
                  <th style={{ ...TH, textAlign: 'right' }}>Fine</th>
                  <th style={{ ...TH, textAlign: 'right' }}>Rate</th>
                  <th style={{ ...TH, textAlign: 'right' }}>VA %</th>
                  <th style={{ ...TH, textAlign: 'right' }}>Labour</th>
                  <th style={{ ...TH, textAlign: 'right' }}>Discount</th>
                  <th style={{ ...TH, textAlign: 'right' }}>Total</th>
                  <th style={{ ...TH, width: 40 }}></th>
                </tr>
              </thead>
              <tbody>
                {cart.map((item, idx) => (
                  <tr key={`${item.id}-${idx}`} style={{ background: idx % 2 === 0 ? 'var(--color-card)' : 'hsl(var(--muted))' }}>
                    <td style={{ ...TD, fontWeight: 700, color: 'hsl(var(--primary))' }}>{item.tagNumber}</td>
                    <td style={{ ...TD, fontWeight: 500 }}>
                      {item.category}
                      <span style={{ fontSize: 10, color: 'var(--color-muted-foreground)', display: 'block' }}>{item.metal} {item.purity}</span>
                      {item.inventoryItem?.design && (
                        <span style={{ fontSize: 9.5, color: '#a855f7', fontWeight: 700, display: 'block' }}>
                          DSG: {item.inventoryItem.design.designNumber}
                        </span>
                      )}
                    </td>
                    <td style={{ ...TD, textAlign: 'right' }}>{fmtWt(item.weights?.grossWeight || item.grossWeight)}</td>
                    <td style={{ ...TD, textAlign: 'right' }}>{fmtWt(item.weights?.stoneWeight || 0)}</td>
                    <td style={{ ...TD, textAlign: 'right', fontWeight: 600 }}>{fmtWt(item.weights?.netWeight || item.netWeight)}</td>
                    <td style={{ ...TD, textAlign: 'right', color: 'var(--color-muted-foreground)' }}>{fmtWt(item.weights?.fineWeight || item.fineWeight)}</td>
                    <td style={{ ...TD, textAlign: 'right' }}>{fmt(item.pricing?.goldValue || 0)}</td>
                    <td style={{ ...TD, textAlign: 'right' }}>{item.pricing?.wastagePercent || 0}%</td>
                    <td style={{ ...TD, textAlign: 'right' }}>{fmt(item.pricing?.labourCharge || 0)}</td>
                    <td style={{ ...TD, textAlign: 'right', padding: '4px 8px' }}>
                      <input 
                        type="text" 
                        value={item.discountAmount || ''} 
                        placeholder="0"
                        onChange={e => {
                          const val = parseFloat(e.target.value) || 0;
                          setCart(cart.map((c, i) => i === idx ? { ...c, discountAmount: val } : c))
                        }}
                        style={{ width: 60, textAlign: 'right', padding: '4px', fontSize: 12, border: '1px solid var(--color-border)', borderRadius: 4, outline: 'none', background: 'var(--color-card)', color: 'var(--color-foreground)' }} 
                        onFocus={e => e.target.style.borderColor = 'hsl(var(--primary))'} onBlur={e => e.target.style.borderColor = 'var(--color-border)'}
                      />
                    </td>
                    <td style={{ ...TD, textAlign: 'right', fontWeight: 700 }}>{fmt((item.pricing?.sellingPrice || item.price) - item.discountAmount)}</td>
                    <td style={{ ...TD, textAlign: 'center' }}>
                      <button onClick={() => handleRemove(item.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'hsl(var(--destructive))' }}>
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
                {cart.length === 0 && (
                  <tr>
                    <td colSpan={12} style={{ padding: '80px 0', textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                      <QrCode size={48} style={{ opacity: 0.2, margin: '0 auto 16px' }} />
                      Scan or search for tags to add them to the cart.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* RIGHT PANEL (Summary) */}
        <div style={{ width: 320, background: 'var(--color-card)', borderLeft: '1px solid var(--color-border)', display: 'flex', flexDirection: 'column' }}>
          
          <div style={{ padding: 20, flex: 1, display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Billing Summary</div>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: 'var(--color-foreground)' }}>
                <span>Subtotal ({cart.length} items)</span>
                <span style={{ fontWeight: 600 }}>₹{fmt(subtotal)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: 'hsl(0,80%,65%)' }}>
                <span>Discount</span>
                <span style={{ fontWeight: 600 }}>- ₹{fmt(totalDiscount)}</span>
              </div>
              <div style={{ height: 1, background: 'var(--color-border)' }} />
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: 'var(--color-foreground)' }}>
                <span>Taxable Amount</span>
                <span style={{ fontWeight: 600 }}>₹{fmt(taxable)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: 'var(--color-muted-foreground)' }}>
                <span>GST (3%)</span>
                <span>₹{fmt(gst)}</span>
              </div>
            </div>

            <div style={{ background: 'hsla(142,60%,45%,0.1)', padding: 16, borderRadius: 8, marginTop: 'auto', border: '1px solid hsla(142,60%,45%,0.3)' }}>
               <div style={{ fontSize: 11, fontWeight: 700, color: 'hsl(142,70%,65%)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}>Grand Total</div>
               <div style={{ fontSize: 32, fontWeight: 800, color: 'hsl(142,70%,65%)' }}>₹{fmt(grandTotal)}</div>
               
               <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 16, fontSize: 13, color: 'hsl(142,70%,65%)' }}>
                 <span>Paid</span>
                 <span style={{ fontWeight: 600 }}>₹{fmt(totalPaid)}</span>
               </div>
               <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4, fontSize: 13, color: balanceDue > 0 ? 'hsl(0,80%,65%)' : 'hsl(142,70%,65%)' }}>
                 <span>Balance Due</span>
                 <span style={{ fontWeight: 600 }}>₹{fmt(balanceDue > 0 ? balanceDue : 0)}</span>
               </div>
            </div>
          </div>

          <div style={{ padding: 16, borderTop: '1px solid var(--color-border)', background: 'var(--color-card)', display: 'flex', flexDirection: 'column', gap: 10 }}>
             <div style={{ display: 'flex', gap: 10 }}>
               <button className="btn btn-secondary" style={{ flex: 1, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 6 }}><Percent size={14} /> Discount</button>
               <button 
                 onClick={() => setPaymentOpen(true)}
                 className="btn btn-secondary" 
                 style={{ flex: 1, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 6, background: 'hsla(142,60%,45%,0.18)', color: 'hsl(142,70%,65%)', borderColor: 'hsla(142,60%,45%,0.35)' }}
               >
                 <CreditCard size={14} /> Payment
               </button>
             </div>
             <button onClick={() => setConfirmOpen(true)} className="btn btn-primary" style={{ padding: '14px 0', fontSize: 15, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 8 }}><Save size={16} /> Save Invoice</button>
             <div style={{ display: 'flex', gap: 10 }}>
               <button className="btn btn-secondary btn-sm" style={{ flex: 1, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 6 }}><Printer size={14} /> Print</button>
               <button className="btn btn-secondary btn-sm" style={{ flex: 1, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 6, color: '#25D366' }}><MessageSquare size={14} /> WhatsApp</button>
             </div>
          </div>

        </div>

      </div>

      {isPaymentOpen && (
        <PosPaymentModal 
          grandTotal={grandTotal}
          onClose={() => setPaymentOpen(false)}
          onComplete={(p) => {
            setPayments(p)
            setPaymentOpen(false)
          }}
        />
      )}

      {isConfirmOpen && (
        <PosConfirmationModal 
          customer={selectedCustomer}
          cart={cart}
          payments={payments}
          subtotal={subtotal}
          totalDiscount={totalDiscount}
          taxable={taxable}
          gst={gst}
          grandTotal={grandTotal}
          totalPaid={totalPaid}
          balanceDue={balanceDue}
          companyId={user?.companyId}
          branchId={user?.branchId}
          onClose={() => setConfirmOpen(false)}
          onSuccess={(createdInvoice) => {
            const invNo = createdInvoice?.invoiceNumber || (createdInvoice as any)?.data?.invoiceNumber || 'INV-RECORDED'
            
            // Set transaction data for invoice modal
            setLastTransaction({
              invoiceNo: invNo,
              date: new Date(),
              customer: selectedCustomer,
              cart: [...cart],
              payments: { ...payments },
              subtotal, totalDiscount, taxable, gst, grandTotal, totalPaid, balanceDue
            })

            // Invalidate queries to refresh tag, inventory, and invoice lists
            queryClient.invalidateQueries({ queryKey: ['tags'] })
            queryClient.invalidateQueries({ queryKey: ['inventory'] })
            queryClient.invalidateQueries({ queryKey: ['sales-invoices'] })

            // Reset POS state
            setCart([])
            setPayments({})
            setSelectedCustomer(null)
            setCustomerQuery('')
            setConfirmOpen(false)
            toast.success(`Sale posted successfully! Invoice ${invNo} generated.`)
          }}
        />
      )}

      {lastTransaction && (
        <InvoiceModal 
          transaction={lastTransaction}
          onClose={() => setLastTransaction(null)}
        />
      )}

      {isCustomerFormOpen && (
        <CustomerForm 
          onClose={() => setCustomerFormOpen(false)}
          onSuccess={async (data) => {
            try {
              const created = await createCustomer.mutateAsync({
                data: {
                  firstName: data.firstName,
                  lastName: data.lastName || undefined,
                  mobile: data.mobile,
                  email: data.email || undefined,
                  panNo: data.panNo || undefined,
                  city: data.city || undefined,
                  state: data.state || undefined,
                  pincode: data.pincode || undefined,
                },
                ...(user?.branchId ? { params: { branchId: user.branchId } } : {}),
              })
              toast.success('Customer created successfully.')
              setSelectedCustomer(created)
              setCustomerQuery(formatCustomerName(created))
              setCustomerFormOpen(false)
            } catch (error) {
              const msg = error instanceof Error ? error.message : 'Unable to create customer.'
              toast.error(msg)
            }
          }}
        />
      )}

      {isCameraScannerOpen && (
        <BarcodeScannerModal
          onClose={() => setCameraScannerOpen(false)}
          onScan={(code) => {
            handleScan(code)
            setCameraScannerOpen(false)
          }}
          availableTags={allTags}
        />
      )}

    </div>
  )
}
