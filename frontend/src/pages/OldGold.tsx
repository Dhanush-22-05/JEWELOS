import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import {
  Search,
  UserPlus,
  UploadCloud,
  Camera,
  Save,
  Trash2,
  X,
  Printer,
  CheckCircle2,
  RefreshCw,
  Plus,
  AlertCircle,
  History,
  FileText,
  Sparkles,
  ArrowRight,
  Scale,
  ShieldCheck,
  Coins,
  Percent,
  Banknote,
  Building2,
  CreditCard,
  Receipt,
  AlertTriangle,
  Info,
} from 'lucide-react'
import { customerApi, useCustomers, useCreateCustomer, MOCK_CUSTOMERS, formatCustomerName, type Customer } from '@/api/customerApi'
import { goldRateApi, MOCK_GOLD_RATES, type KaratType } from '@/api/goldRateApi'
import { salesApi, useCreateOldGoldReceipt, useOldGoldReceipts, type OldGoldReceipt } from '@/api/salesApi'
import { useWarehouses } from '@/api/warehouseApi'
import { CustomerForm } from '@/components/CustomerForm'
import { useAuth } from '@/store/AuthContext'
import { toast } from 'sonner'

export type PurityOption = '24K' | '22K' | '20K' | '18K' | '14K' | 'CUSTOM'

interface PurityConfig {
  label: string
  shortLabel: string
  karatKey: KaratType
  defaultFactor: number
  description: string
  hallmarkText: string
}

const PURITY_CONFIGS: Record<PurityOption, PurityConfig> = {
  '24K': {
    label: '24K (99.9% Pure Gold)',
    shortLabel: '24K (99.9%)',
    karatKey: '24K',
    defaultFactor: 0.999,
    description: 'Fine Gold bullion & bars',
    hallmarkText: '999 Pure',
  },
  '22K': {
    label: '22K (91.6% 916 Hallmark)',
    shortLabel: '22K (916 HM)',
    karatKey: '22K',
    defaultFactor: 0.916,
    description: 'Standard Indian hallmark jewellery',
    hallmarkText: 'BIS 916',
  },
  '20K': {
    label: '20K (83.3% 833 Hallmark)',
    shortLabel: '20K (833 HM)',
    karatKey: '20K',
    defaultFactor: 0.833,
    description: 'Traditional hallmark jewellery',
    hallmarkText: 'BIS 833',
  },
  '18K': {
    label: '18K (75.0% 750 Hallmark)',
    shortLabel: '18K (750 HM)',
    karatKey: '18K',
    defaultFactor: 0.750,
    description: 'Diamond studded jewellery gold',
    hallmarkText: 'BIS 750',
  },
  '14K': {
    label: '14K (58.5% 585 Hallmark)',
    shortLabel: '14K (585 HM)',
    karatKey: '14K',
    defaultFactor: 0.585,
    description: 'Lightweight gold jewellery',
    hallmarkText: 'BIS 585',
  },
  'CUSTOM': {
    label: 'Custom Purity (%)',
    shortLabel: 'Custom %',
    karatKey: '22K',
    defaultFactor: 0.916,
    description: 'Assayed or custom verified purity',
    hallmarkText: 'Custom Assay',
  },
}

const ITEM_CATEGORIES = [
  'Gold Jewellery (General)',
  'Gold Chain / Mala',
  'Gold Bangle / Kada',
  'Gold Ring',
  'Gold Necklace / Choker',
  'Gold Earrings / Jhumka',
  'Gold Coins / Bar',
  'Scrap / Broken Gold',
  'Other Gold Item',
]

const QUICK_DEDUCTIONS = [
  { label: '0.0g (None)', value: '0' },
  { label: '0.2g (Small CZ)', value: '0.200' },
  { label: '0.5g (Stones)', value: '0.500' },
  { label: '1.0g (Wax/Lac)', value: '1.000' },
  { label: '2.0g (Kundan/Beads)', value: '2.000' },
]

const QUICK_MELTING_LOSS = [
  { label: '0% (Clean)', value: '0' },
  { label: '1.0% (Light)', value: '1.0' },
  { label: '2.0% (Standard)', value: '2.0' },
  { label: '3.0% (Scrap/Solder)', value: '3.0' },
]

const TESTING_METHODS = [
  'Touchstone & Acid',
  'XRF Spectrometer (Lab)',
  'Electronic Tester',
  'BIS Hallmark Stamp (916/750)',
]

interface PhotoEvidenceItem {
  id: string
  file?: File
  previewUrl: string
  name: string
  size: number
}

export function OldGold() {
  const { user } = useAuth()
  const { data: dbCustomers = [] } = useCustomers()
  const createCustomer = useCreateCustomer()
  const createOldGoldMutation = useCreateOldGoldReceipt()
  const {
    data: recentReceipts = [],
    refetch: refetchReceipts,
    isLoading: isReceiptsLoading,
    isError: isReceiptsError,
    error: receiptsError,
  } = useOldGoldReceipts()

  // Warehouses for physical stock ingestion
  const { data: rawWarehouses = [] } = useWarehouses()
  const activeWarehouses = useMemo(() => {
    if (Array.isArray(rawWarehouses)) {
      return rawWarehouses.filter(w => !w.status || w.status === 'ACTIVE')
    }
    return []
  }, [rawWarehouses])

  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string>('')

  useEffect(() => {
    if (!selectedWarehouseId && activeWarehouses.length > 0) {
      setSelectedWarehouseId(activeWarehouses[0].id)
    }
  }, [activeWarehouses, selectedWarehouseId])

  const selectedWarehouse = useMemo(() => {
    return activeWarehouses.find(w => w.id === selectedWarehouseId) || activeWarehouses[0] || null
  }, [activeWarehouses, selectedWarehouseId])

  // Tabs
  const [activeTab, setActiveTab] = useState<'NEW_RECEIPT' | 'HISTORY'>('NEW_RECEIPT')
  const [historySearchQuery, setHistorySearchQuery] = useState('')

  // Customer Selection & Autocomplete State
  const [customerQuery, setCustomerQuery] = useState('')
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null)
  const [isCustomerSuggestionsOpen, setCustomerSuggestionsOpen] = useState(false)
  const [activeSuggestionIndex, setActiveSuggestionIndex] = useState(-1)
  const [isCustomerFormOpen, setCustomerFormOpen] = useState(false)
  const customerInputRef = useRef<HTMLInputElement>(null)
  const suggestionsListRef = useRef<HTMLDivElement>(null)

  // Merge database customers with prototype mock customers
  const allCustomers = useMemo(() => {
    if (Array.isArray(dbCustomers) && dbCustomers.length > 0) {
      const seenIds = new Set(dbCustomers.map(c => c.id.toLowerCase()))
      const seenMobiles = new Set(dbCustomers.map(c => (c.mobile || '').replace(/\D/g, '')))
      const seenNames = new Set(dbCustomers.map(c => `${(c.firstName || '').toLowerCase()} ${(c.lastName || '').toLowerCase()}`.trim()))

      const extra = MOCK_CUSTOMERS.filter(m => {
        const mMobile = (m.mobile || '').replace(/\D/g, '')
        const mName = `${(m.firstName || '').toLowerCase()} ${(m.lastName || '').toLowerCase()}`.trim()
        return !seenIds.has(m.id.toLowerCase()) && !seenMobiles.has(mMobile) && !seenNames.has(mName)
      })
      return [...dbCustomers, ...extra]
    }
    return MOCK_CUSTOMERS
  }, [dbCustomers])

  // Filter customer suggestions with normalized name and phone lookup
  const matchingCustomers = useMemo(() => {
    const raw = customerQuery.trim()
    if (!raw) return []
    const q = raw.toLowerCase()
    const cleanDigits = raw.replace(/\D/g, '')

    return allCustomers.filter(c => {
      const fullName = formatCustomerName(c).toLowerCase()
      const first = (c.firstName || '').toLowerCase()
      const last = (c.lastName || '').toLowerCase()
      const mobileClean = (c.mobile || '').replace(/\D/g, '')
      const idLower = (c.id || '').toLowerCase()

      return (
        fullName.includes(q) ||
        first.includes(q) ||
        last.includes(q) ||
        idLower.includes(q) ||
        (cleanDigits.length >= 2 && mobileClean.includes(cleanDigits)) ||
        c.mobile.includes(raw)
      )
    }).slice(0, 8)
  }, [customerQuery, allCustomers])

  // Live Gold Rates state
  const [goldRates, setGoldRates] = useState<Record<KaratType, number>>(() => {
    const map: Record<KaratType, number> = {
      '24K': 7870,
      '22K': 7250,
      '20K': 6600,
      '18K': 5900,
      '14K': 4620,
      'SILVER': 95,
    }
    return map
  })
  const [isLiveRatesLoading, setIsLiveRatesLoading] = useState(false)

  // Fetch live market rates
  const fetchLiveRates = useCallback(() => {
    setIsLiveRatesLoading(true)
    goldRateApi.getCurrentRates()
      .then((rates) => {
        if (!Array.isArray(rates) || rates.length === 0) return
        setGoldRates(prev => {
          const map = { ...prev }
          rates.forEach(r => {
            if (r.karat && typeof r.ratePerGram === 'number') {
              map[r.karat] = r.ratePerGram
            }
          })
          return map
        })
      })
      .catch(() => {
        // Fallback to initial mock rates silently
      })
      .finally(() => {
        setIsLiveRatesLoading(false)
      })
  }, [])

  useEffect(() => {
    fetchLiveRates()
  }, [fetchLiveRates])

  // Gold Assessment Form State
  const [category, setCategory] = useState(ITEM_CATEGORIES[0])
  const [customItemDescription, setCustomItemDescription] = useState('')
  const [purity, setPurity] = useState<PurityOption>('22K')
  const [customPurityPercent, setCustomPurityPercent] = useState('91.6')
  const [grossWt, setGrossWt] = useState('')
  const [deduction, setDeduction] = useState('')
  const [rate, setRate] = useState('7250')
  const [meltingDeductionPercent, setMeltingDeductionPercent] = useState('0')
  const [paymentMode, setPaymentMode] = useState<'EXCHANGE' | 'CASH' | 'BANK_TRANSFER' | 'CREDIT_NOTE'>('EXCHANGE')
  const [notes, setNotes] = useState('')
  const [testingMethod, setTestingMethod] = useState(TESTING_METHODS[0])

  // Automatically update gold rate when purity changes, unless manually customized
  const handlePurityChange = (newPurity: PurityOption) => {
    setPurity(newPurity)
    const cfg = PURITY_CONFIGS[newPurity]
    if (newPurity !== 'CUSTOM') {
      const applicableRate = goldRates[cfg.karatKey] || 7250
      setRate(String(applicableRate))
    } else {
      const pureRate = goldRates['24K'] || 7870
      const pct = parseFloat(customPurityPercent) || 91.6
      const calculated = Math.round((pureRate * pct) / 100)
      setRate(String(calculated))
    }
  }

  // Handle resetting rate to current market rate
  const resetToMarketRate = () => {
    const cfg = PURITY_CONFIGS[purity]
    if (purity !== 'CUSTOM') {
      const applicableRate = goldRates[cfg.karatKey] || 7250
      setRate(String(applicableRate))
      toast.info(`Rate reset to live market rate (₹${applicableRate.toLocaleString('en-IN')}/g)`)
    } else {
      const pureRate = goldRates['24K'] || 7870
      const pct = parseFloat(customPurityPercent) || 91.6
      const calculated = Math.round((pureRate * pct) / 100)
      setRate(String(calculated))
      toast.info(`Rate reset based on 24K market rate (₹${calculated.toLocaleString('en-IN')}/g)`)
    }
  }

  // Live Math calculations with strict safeguards against NaN, Infinity, negative values
  const numGross = Math.max(0, parseFloat(grossWt) || 0)
  const numDeduct = Math.max(0, parseFloat(deduction) || 0)
  const netWt = Math.max(0, numGross - numDeduct)

  const purityFactor = useMemo(() => {
    if (purity === 'CUSTOM') {
      const pct = parseFloat(customPurityPercent) || 0
      return Math.max(0, Math.min(1, pct / 100))
    }
    return PURITY_CONFIGS[purity]?.defaultFactor || 0.916
  }, [purity, customPurityPercent])

  const fineWt = netWt * purityFactor
  const numRate = Math.max(0, parseFloat(rate) || 0)
  const assessedValue = Math.round(netWt * numRate)
  const numMeltPct = Math.max(0, Math.min(100, parseFloat(meltingDeductionPercent) || 0))
  const meltingDeductionAmount = Math.round((assessedValue * numMeltPct) / 100)
  const finalPayableValue = Math.max(0, assessedValue - meltingDeductionAmount)

  const fmtWt = (n: number | string | null | undefined): string => {
    if (n === null || n === undefined || n === '') return '0.000'
    const num = typeof n === 'number' ? n : parseFloat(String(n))
    return isNaN(num) ? '0.000' : num.toFixed(3)
  }
  const fmt = (n: number | string | null | undefined): string => {
    if (n === null || n === undefined || n === '') return '0'
    const num = typeof n === 'number' ? n : parseFloat(String(n))
    return isNaN(num) ? '0' : Math.round(num).toLocaleString('en-IN')
  }

  // Filter receipt history by query
  const filteredReceipts = useMemo(() => {
    const q = historySearchQuery.trim().toLowerCase()
    if (!q) return recentReceipts
    const cleanDigits = q.replace(/\D/g, '')
    return recentReceipts.filter(r => {
      const num = (r.buybackNumber || '').toLowerCase()
      const desc = (r.itemDescription || '').toLowerCase()
      const purity = (r.purity || '').toLowerCase()
      const custName = formatCustomerName(r.customer).toLowerCase()
      const mobile = (r.customer?.mobile || '').replace(/\D/g, '')
      return (
        num.includes(q) ||
        desc.includes(q) ||
        purity.includes(q) ||
        custName.includes(q) ||
        (cleanDigits.length >= 2 && mobile.includes(cleanDigits))
      )
    })
  }, [recentReceipts, historySearchQuery])

  // Photos State & File Pickers
  const [photos, setPhotos] = useState<PhotoEvidenceItem[]>([])
  const [photoUploadError, setPhotoUploadError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const cameraInputRef = useRef<HTMLInputElement>(null)

  const handlePhotoFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return
    setPhotoUploadError(null)

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg']
    const maxSizeBytes = 5 * 1024 * 1024 // 5MB

    const newItems: PhotoEvidenceItem[] = []

    for (let i = 0; i < files.length; i++) {
      const file = files[i]
      if (!allowedTypes.includes(file.type.toLowerCase())) {
        toast.error(`Invalid format for ${file.name}. Only JPEG, PNG, and WebP are supported.`)
        continue
      }
      if (file.size > maxSizeBytes) {
        toast.error(`File ${file.name} exceeds the 5MB size limit.`)
        continue
      }

      const previewUrl = URL.createObjectURL(file)
      newItems.push({
        id: `photo-${Date.now()}-${i}-${Math.random().toString(36).substring(2, 6)}`,
        file,
        previewUrl,
        name: file.name,
        size: file.size,
      })
    }

    if (newItems.length > 0) {
      setPhotos(prev => [...prev, ...newItems])
      toast.success(`Attached ${newItems.length} photo${newItems.length > 1 ? 's' : ''}.`)
    }
  }

  const handleRemovePhoto = (id: string) => {
    setPhotos(prev => {
      const item = prev.find(p => p.id === id)
      if (item && item.previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(item.previewUrl)
      }
      return prev.filter(p => p.id !== id)
    })
  }

  // Save / Confirmation State
  const [isSaving, setIsSaving] = useState(false)
  const [savedReceipt, setSavedReceipt] = useState<OldGoldReceipt | null>(null)
  const [selectedHistoryReceipt, setSelectedHistoryReceipt] = useState<OldGoldReceipt | null>(null)

  // Keyboard navigation for customer autocomplete
  const handleCustomerKeyDown = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (!isCustomerSuggestionsOpen) {
        setCustomerSuggestionsOpen(true)
      } else {
        setActiveSuggestionIndex(prev => (prev < matchingCustomers.length - 1 ? prev + 1 : 0))
      }
      return
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveSuggestionIndex(prev => (prev > 0 ? prev - 1 : matchingCustomers.length - 1))
      return
    }

    if (e.key === 'Escape') {
      setCustomerSuggestionsOpen(false)
      setActiveSuggestionIndex(-1)
      return
    }

    if (e.key === 'Enter') {
      e.preventDefault()
      if (isCustomerSuggestionsOpen && activeSuggestionIndex >= 0 && matchingCustomers[activeSuggestionIndex]) {
        const chosen = matchingCustomers[activeSuggestionIndex]
        selectCustomer(chosen)
        return
      }

      // Enter pressed without keyboard navigation
      const q = customerQuery.trim()
      if (!q) {
        setSelectedCustomer(null)
        setCustomerSuggestionsOpen(false)
        return
      }

      setCustomerSuggestionsOpen(false)

      // 1. Check matching local
      if (matchingCustomers.length > 0) {
        selectCustomer(matchingCustomers[0])
        return
      }

      // 2. Fallback to API lookup
      try {
        const serverResults = await customerApi.getCustomers({ search: q })
        if (serverResults && serverResults.length > 0) {
          selectCustomer(serverResults[0])
          return
        }
      } catch {
        // Fallback to error below
      }

      toast.error(`No customer found matching "${q}". Click "+ New Customer" to register.`)
    }
  }

  const selectCustomer = (c: Customer) => {
    setSelectedCustomer(c)
    setCustomerQuery(formatCustomerName(c))
    setCustomerSuggestionsOpen(false)
    setActiveSuggestionIndex(-1)
    toast.success(`Selected customer: ${formatCustomerName(c)}`)
  }

  const clearSelectedCustomer = () => {
    setSelectedCustomer(null)
    setCustomerQuery('')
    setCustomerSuggestionsOpen(false)
    setActiveSuggestionIndex(-1)
    setTimeout(() => customerInputRef.current?.focus(), 50)
  }

  // Handle Form Submission
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!selectedCustomer) {
      toast.error('Please select or add a customer.')
      customerInputRef.current?.focus()
      return
    }

    if (numGross <= 0) {
      toast.error('Please enter a valid gross weight greater than 0.')
      return
    }

    if (netWt <= 0) {
      toast.error('Net weight must be greater than 0. Check your deductions.')
      return
    }

    if (numRate <= 0) {
      toast.error('Please enter a valid gold rate per gram.')
      return
    }

    setIsSaving(true)

    try {
      // 1. Upload photos if any
      const uploadedUrls: string[] = []
      for (const p of photos) {
        if (p.file) {
          try {
            const uploadRes = await salesApi.uploadOldGoldPhoto(p.file)
            if (uploadRes?.url) {
              uploadedUrls.push(uploadRes.url)
            }
          } catch {
            uploadedUrls.push(p.previewUrl)
          }
        } else if (p.previewUrl) {
          uploadedUrls.push(p.previewUrl)
        }
      }

      // 2. Prepare receipt payload
      const itemDesc = customItemDescription.trim()
        ? `${category} - ${customItemDescription.trim()} [Assay: ${testingMethod}]`
        : `${category} [Assay: ${testingMethod}]`

      const payload = {
        companyId: user?.companyId || '',
        branchId: user?.branchId || undefined,
        warehouseId: selectedWarehouseId || selectedWarehouse?.id || undefined,
        customerId: selectedCustomer.id,
        metalType: 'GOLD',
        itemDescription: itemDesc,
        grossWeight: numGross,
        stoneWeight: numDeduct,
        netWeight: netWt,
        purity: purity === 'CUSTOM' ? `Custom (${customPurityPercent}%)` : purity,
        fineWeight: Number(fineWt.toFixed(4)),
        ratePerGram: numRate,
        meltingDeductionPercent: numMeltPct,
        paymentStatus: paymentMode,
        notes: notes.trim() || undefined,
        photos: uploadedUrls,
      }

      const receipt = await createOldGoldMutation.mutateAsync(payload)

      setSavedReceipt(receipt)
      toast.success(`Receipt ${receipt.buybackNumber} saved successfully!`)
      refetchReceipts()

      // Scroll smoothly to top to show confirmation voucher
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save old gold receipt.'
      toast.error(msg)
    } finally {
      setIsSaving(false)
    }
  }

  // Reset form for creating another receipt
  const handleResetForm = () => {
    setSelectedCustomer(null)
    setCustomerQuery('')
    setGrossWt('')
    setDeduction('')
    setMeltingDeductionPercent('0')
    setCustomItemDescription('')
    setNotes('')
    setPhotos([])
    setSavedReceipt(null)
    setSelectedWarehouseId(activeWarehouses[0]?.id || '')
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 1240, margin: '0 auto', padding: '8px 16px 60px' }}>

      {/* Header and Live Status Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <h1 style={{ fontSize: 21, fontWeight: 700, margin: 0, color: 'var(--color-foreground)', letterSpacing: '-0.01em' }}>
              Old Gold Receipt
            </h1>
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: 4,
              fontSize: 10.5, fontWeight: 600, padding: '2px 7px', borderRadius: 999,
              background: 'color-mix(in srgb, hsl(var(--primary)) 16%, transparent)',
              color: 'hsl(var(--primary))', border: '1px solid color-mix(in srgb, hsl(var(--primary)) 30%, transparent)'
            }}>
              <Sparkles size={11} /> Gold Valuation Engine
            </span>
          </div>
          <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: '2px 0 0' }}>
            Record customer old gold purchases, valuations, refining deductions, and exchange credits.
          </p>
        </div>

        {/* Tab switchers */}
        <div style={{ display: 'flex', background: 'hsl(var(--muted))', padding: 2.5, borderRadius: 6, border: '1px solid var(--color-border)' }}>
          <button
            type="button"
            onClick={() => setActiveTab('NEW_RECEIPT')}
            style={{
              padding: '5px 12px', borderRadius: 4, fontSize: 12, fontWeight: 600, border: 'none', cursor: 'pointer',
              background: activeTab === 'NEW_RECEIPT' ? 'var(--color-card)' : 'transparent',
              color: activeTab === 'NEW_RECEIPT' ? 'var(--color-foreground)' : 'var(--color-muted-foreground)',
              boxShadow: activeTab === 'NEW_RECEIPT' ? '0 1px 2px rgba(0,0,0,0.1)' : 'none',
              display: 'flex', alignItems: 'center', gap: 5,
            }}
          >
            <FileText size={13} /> New Receipt
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('HISTORY')}
            style={{
              padding: '5px 12px', borderRadius: 4, fontSize: 12, fontWeight: 600, border: 'none', cursor: 'pointer',
              background: activeTab === 'HISTORY' ? 'var(--color-card)' : 'transparent',
              color: activeTab === 'HISTORY' ? 'var(--color-foreground)' : 'var(--color-muted-foreground)',
              boxShadow: activeTab === 'HISTORY' ? '0 1px 2px rgba(0,0,0,0.1)' : 'none',
              display: 'flex', alignItems: 'center', gap: 5,
            }}
          >
            <History size={13} /> Receipt History ({recentReceipts.length})
          </button>
        </div>
      </div>

      {/* Live Market Rates Strip (Compact, informative, professional) */}
      <div style={{
        background: 'linear-gradient(90deg, rgba(212,175,55,0.08) 0%, rgba(212,175,55,0.02) 100%), var(--color-card)',
        border: '1px solid color-mix(in srgb, hsl(var(--primary)) 25%, var(--color-border))',
        borderRadius: 8,
        padding: '7px 12px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 8,
        fontSize: 11.5,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: 4,
            fontWeight: 700, color: 'hsl(var(--primary))', textTransform: 'uppercase', letterSpacing: '0.04em'
          }}>
            <Coins size={13} /> Live Counter Rates:
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ color: 'var(--color-foreground)' }}>
              24K: <strong style={{ color: 'hsl(var(--primary))' }}>₹{fmt(goldRates['24K'] || 7870)}/g</strong>
            </span>
            <span style={{ color: 'var(--color-border)' }}>|</span>
            <span style={{ color: 'var(--color-foreground)' }}>
              22K (916): <strong style={{ color: 'hsl(var(--primary))' }}>₹{fmt(goldRates['22K'] || 7250)}/g</strong>
            </span>
            <span style={{ color: 'var(--color-border)' }}>|</span>
            <span style={{ color: 'var(--color-foreground)' }}>
              18K (750): <strong>₹{fmt(goldRates['18K'] || 5900)}/g</strong>
            </span>
            <span style={{ color: 'var(--color-border)' }}>|</span>
            <span style={{ color: 'var(--color-foreground)' }}>
              14K (585): <strong>₹{fmt(goldRates['14K'] || 4620)}/g</strong>
            </span>
            <span style={{ color: 'var(--color-border)' }}>|</span>
            <span style={{ color: 'var(--color-foreground)' }}>
              Silver: <strong>₹{fmt(goldRates['SILVER'] || 95)}/g</strong>
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={fetchLiveRates}
          disabled={isLiveRatesLoading}
          style={{
            background: 'none',
            border: 'none',
            padding: '2px 6px',
            fontSize: 11,
            color: 'hsl(var(--primary))',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 4,
          }}
          title="Refresh market gold rates"
        >
          <RefreshCw size={11} className={isLiveRatesLoading ? 'animate-spin' : ''} />
          {isLiveRatesLoading ? 'Syncing...' : 'Sync Rates'}
        </button>
      </div>

      {/* Confirmation Card after successful save */}
      {savedReceipt && (
        <div
          data-testid="receipt-confirmation-card"
          className="old-gold-voucher-print"
          style={{
            background: 'var(--color-card)',
            border: '1.5px solid hsl(var(--success))',
            borderRadius: 8,
            padding: 16,
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
            boxShadow: '0 4px 16px rgba(0,0,0,0.06)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{
                width: 36, height: 36, borderRadius: '50%',
                background: 'color-mix(in srgb, hsl(var(--success)) 15%, transparent)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'hsl(var(--success))'
              }}>
                <CheckCircle2 size={20} />
              </div>
              <div>
                <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--color-foreground)' }}>
                  Receipt Generated: {savedReceipt.buybackNumber}
                </div>
                <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                  Customer: {formatCustomerName(savedReceipt.customer || selectedCustomer)} • {savedReceipt.customer?.mobile || selectedCustomer?.mobile}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <a
                href="/inventory"
                className="btn btn-secondary btn-sm old-gold-no-print"
                style={{ display: 'flex', alignItems: 'center', gap: 5, height: 32, fontSize: 12, textDecoration: 'none' }}
              >
                <ArrowRight size={13} /> View in Inventory
              </a>
              <button
                type="button"
                onClick={() => window.print()}
                className="btn btn-secondary btn-sm"
                style={{ display: 'flex', alignItems: 'center', gap: 5, height: 32, fontSize: 12 }}
              >
                <Printer size={13} /> Print Receipt
              </button>
              <button
                type="button"
                onClick={handleResetForm}
                className="btn btn-primary btn-sm"
                style={{ display: 'flex', alignItems: 'center', gap: 5, height: 32, fontSize: 12 }}
              >
                <Plus size={13} /> New Old Gold Receipt
              </button>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10, background: 'hsl(var(--muted))', padding: 10, borderRadius: 6, border: '1px solid var(--color-border)' }}>
            <div>
              <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', fontWeight: 600 }}>Item Description</div>
              <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--color-foreground)', marginTop: 1 }}>{savedReceipt.itemDescription}</div>
            </div>
            <div>
              <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', fontWeight: 600 }}>Purity & Rate</div>
              <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--color-foreground)', marginTop: 1 }}>{savedReceipt.purity} @ ₹{fmt(savedReceipt.ratePerGram)}/g</div>
            </div>
            <div>
              <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', fontWeight: 600 }}>Weights (Gross / Net)</div>
              <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--color-foreground)', marginTop: 1 }}>{fmtWt(savedReceipt.grossWeight)}g / {fmtWt(savedReceipt.netWeight)}g</div>
            </div>
            <div>
              <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', fontWeight: 600 }}>Fine Gold Equiv.</div>
              <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--color-foreground)', marginTop: 1 }}>{fmtWt(savedReceipt.fineWeight)}g pure</div>
            </div>
            <div>
              <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', fontWeight: 600 }}>Destination Vault & Stock</div>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: 'hsl(var(--primary))', marginTop: 1, display: 'flex', alignItems: 'center', gap: 4 }}>
                <Building2 size={12} /> {savedReceipt.warehouseName || selectedWarehouse?.name || 'Main Vault'}
                <span style={{ fontSize: 9.5, padding: '1px 5px', borderRadius: 3, background: 'color-mix(in srgb, hsl(var(--success)) 15%, transparent)', color: 'hsl(var(--success))', fontWeight: 700 }}>
                  IN_STOCK
                </span>
              </div>
              {savedReceipt.scrapSku && (
                <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                  SKU: {savedReceipt.scrapSku}
                </div>
              )}
            </div>
            <div>
              <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', fontWeight: 600 }}>Settlement Mode</div>
              <div style={{ fontSize: 12.5, fontWeight: 600, color: 'hsl(var(--primary))', marginTop: 1 }}>{(savedReceipt.paymentStatus || 'SETTLED_IN_EXCHANGE').replace(/_/g, ' ')}</div>
            </div>
            <div>
              <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', fontWeight: 600 }}>Final Payable Amount</div>
              <div style={{ fontSize: 15, fontWeight: 800, color: 'hsl(var(--success))', marginTop: 1 }}>₹{fmt(savedReceipt.finalPayableValue)}</div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW: RECEIPT HISTORY TAB */}
      {activeTab === 'HISTORY' && (
        <div className="card" style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
            <div>
              <h2 style={{ fontSize: 14, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
                Recent Old Gold Receipts
              </h2>
              <p style={{ margin: '2px 0 0', fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>
                Showing {filteredReceipts.length} of {recentReceipts.length} receipts recorded
              </p>
            </div>

            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <div style={{ position: 'relative', width: 250 }}>
                <Search size={13} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted-foreground)' }} />
                <input
                  type="text"
                  placeholder="Search receipt, customer, phone..."
                  value={historySearchQuery}
                  onChange={e => setHistorySearchQuery(e.target.value)}
                  className="form-input"
                  style={{ paddingLeft: 28, paddingRight: 22, fontSize: 11.5, height: 30, borderRadius: 5 }}
                />
                {historySearchQuery && (
                  <button
                    type="button"
                    onClick={() => setHistorySearchQuery('')}
                    style={{ position: 'absolute', right: 7, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)', padding: 0 }}
                    title="Clear search"
                  >
                    <X size={11} />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => refetchReceipts()}
                className="btn btn-secondary btn-sm"
                style={{ display: 'flex', alignItems: 'center', gap: 5, height: 30, fontSize: 11.5 }}
                disabled={isReceiptsLoading}
              >
                <RefreshCw size={12} className={isReceiptsLoading ? 'animate-spin' : ''} /> Refresh
              </button>
            </div>
          </div>

          {isReceiptsLoading ? (
            <div style={{ padding: '40px 16px', textAlign: 'center', color: 'var(--color-muted-foreground)', fontSize: 12, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
              <RefreshCw className="animate-spin" size={20} style={{ color: 'hsl(var(--primary))' }} />
              <div>Loading old gold receipts...</div>
            </div>
          ) : isReceiptsError ? (
            <div style={{ padding: '24px 16px', textAlign: 'center', color: 'hsl(var(--destructive))', fontSize: 12 }}>
              <AlertCircle size={20} style={{ margin: '0 auto 6px', display: 'block' }} />
              <div style={{ fontWeight: 600 }}>Failed to load receipt history.</div>
              <div style={{ fontSize: 11, marginTop: 3, color: 'var(--color-muted-foreground)' }}>
                {receiptsError instanceof Error ? receiptsError.message : 'Please check your connection and permissions.'}
              </div>
              <button
                type="button"
                onClick={() => refetchReceipts()}
                className="btn btn-secondary btn-sm"
                style={{ marginTop: 10, fontSize: 11 }}
              >
                Retry
              </button>
            </div>
          ) : recentReceipts.length === 0 ? (
            <div style={{ padding: '40px 16px', textAlign: 'center', color: 'var(--color-muted-foreground)', fontSize: 12 }}>
              No old gold receipts found yet. Create your first receipt using the "New Receipt" tab.
            </div>
          ) : filteredReceipts.length === 0 ? (
            <div style={{ padding: '30px 16px', textAlign: 'center', color: 'var(--color-muted-foreground)', fontSize: 12 }}>
              No receipts matched "{historySearchQuery}".{' '}
              <button
                type="button"
                onClick={() => setHistorySearchQuery('')}
                style={{ background: 'none', border: 'none', color: 'hsl(var(--primary))', textDecoration: 'underline', cursor: 'pointer', padding: 0 }}
              >
                Clear filter
              </button>
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)', textAlign: 'left' }}>
                    <th style={{ padding: '8px 10px', fontWeight: 600, color: 'var(--color-muted-foreground)' }}>Receipt No</th>
                    <th style={{ padding: '8px 10px', fontWeight: 600, color: 'var(--color-muted-foreground)' }}>Customer</th>
                    <th style={{ padding: '8px 10px', fontWeight: 600, color: 'var(--color-muted-foreground)' }}>Item & Purity</th>
                    <th style={{ padding: '8px 10px', fontWeight: 600, color: 'var(--color-muted-foreground)', textAlign: 'right' }}>Gross Wt</th>
                    <th style={{ padding: '8px 10px', fontWeight: 600, color: 'var(--color-muted-foreground)', textAlign: 'right' }}>Net Wt</th>
                    <th style={{ padding: '8px 10px', fontWeight: 600, color: 'var(--color-muted-foreground)', textAlign: 'right' }}>Payable (₹)</th>
                    <th style={{ padding: '8px 10px', fontWeight: 600, color: 'var(--color-muted-foreground)' }}>Vault / Stock</th>
                    <th style={{ padding: '8px 10px', fontWeight: 600, color: 'var(--color-muted-foreground)' }}>Settlement</th>
                    <th style={{ padding: '8px 10px', fontWeight: 600, color: 'var(--color-muted-foreground)' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredReceipts.map((r, idx) => (
                    <tr
                      key={r.id}
                      style={{
                        borderBottom: '1px solid var(--color-border)',
                        background: idx % 2 === 0 ? 'var(--color-card)' : 'hsl(var(--muted))',
                      }}
                    >
                      <td style={{ padding: '8px 10px', fontWeight: 700, color: 'hsl(var(--primary))' }}>
                        {r.buybackNumber}
                      </td>
                      <td style={{ padding: '8px 10px', fontWeight: 500, color: 'var(--color-foreground)' }}>
                        {formatCustomerName(r.customer)}
                        {r.customer?.mobile && (
                          <span style={{ display: 'block', fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>
                            {r.customer.mobile}
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '8px 10px', color: 'var(--color-foreground)' }}>
                        {r.itemDescription}
                        <span style={{ display: 'block', fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>
                          {r.purity}
                        </span>
                      </td>
                      <td style={{ padding: '8px 10px', textAlign: 'right' }}>{fmtWt(r.grossWeight)}g</td>
                      <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 600 }}>{fmtWt(r.netWeight)}g</td>
                      <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 700, color: 'hsl(var(--success))' }}>
                        ₹{fmt(r.finalPayableValue)}
                      </td>
                      <td style={{ padding: '8px 10px' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                          <span style={{ fontWeight: 600, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 4, fontSize: 11.5 }}>
                            <Building2 size={11} style={{ color: 'hsl(var(--primary))' }} /> {r.warehouseName || 'Main Vault'}
                          </span>
                          <span style={{
                            fontSize: 9.5, fontWeight: 700, padding: '1px 5px', borderRadius: 3, width: 'fit-content',
                            background: 'color-mix(in srgb, hsl(var(--success)) 15%, transparent)',
                            color: 'hsl(var(--success))'
                          }}>
                            ● {r.processingStatus || 'IN_STOCK'}
                          </span>
                        </div>
                      </td>
                      <td style={{ padding: '8px 10px' }}>
                        <span style={{
                          fontSize: 10, fontWeight: 600, padding: '2px 6px', borderRadius: 4,
                          background: 'color-mix(in srgb, hsl(var(--primary)) 12%, transparent)',
                          color: 'hsl(var(--primary))'
                        }}>
                          {(r.paymentStatus || 'SETTLED_IN_EXCHANGE').replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td style={{ padding: '8px 10px' }}>
                        <div style={{ display: 'flex', gap: 5 }}>
                          <button
                            type="button"
                            onClick={() => setSelectedHistoryReceipt(r)}
                            className="btn btn-secondary btn-sm"
                            style={{ padding: '3px 7px', fontSize: 11 }}
                          >
                            View
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedHistoryReceipt(r)
                              setTimeout(() => {
                                if (typeof window.print === 'function') window.print()
                              }, 300)
                            }}
                            className="btn btn-secondary btn-sm"
                            style={{ padding: '3px 7px', fontSize: 11, display: 'flex', alignItems: 'center', gap: 3 }}
                            title="Print Receipt"
                          >
                            <Printer size={11} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* VIEW: MAIN RECEIPT FORM (2-COLUMN SPLIT DESK LAYOUT) */}
      {activeTab === 'NEW_RECEIPT' && (
        <form onSubmit={handleSubmit} style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1.62fr) minmax(320px, 1fr)',
          gap: 16,
          alignItems: 'start',
        }}>

          {/* LEFT COLUMN: COMPACT ENTRY STEPS */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>

            {/* 1. CUSTOMER SELECTION SECTION */}
            <div className="card" style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h2 style={{ fontSize: 12.5, fontWeight: 700, margin: 0, color: 'var(--color-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  1. Customer Details
                </h2>
                <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                  Shared JewelOS customer records
                </span>
              </div>

              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <div style={{ position: 'relative', flex: 1 }}>
                  <Search
                    size={14}
                    style={{
                      position: 'absolute',
                      left: 10,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: 'var(--color-muted-foreground)',
                      pointerEvents: 'none',
                    }}
                  />
                  <input
                    ref={customerInputRef}
                    type="text"
                    placeholder="Search customer by full/partial name or mobile number..."
                    value={customerQuery}
                    onChange={e => {
                      setCustomerQuery(e.target.value)
                      setCustomerSuggestionsOpen(true)
                      setActiveSuggestionIndex(-1)
                    }}
                    onFocus={() => {
                      setCustomerSuggestionsOpen(true)
                    }}
                    onBlur={() => {
                      setTimeout(() => setCustomerSuggestionsOpen(false), 220)
                    }}
                    onKeyDown={handleCustomerKeyDown}
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      padding: '8px 10px 8px 30px',
                      fontSize: 12.5,
                      border: '1px solid var(--color-border)',
                      borderRadius: 5,
                      outline: 'none',
                      background: 'var(--color-card)',
                      color: 'var(--color-foreground)',
                      height: 34,
                    }}
                  />

                  {/* Clear query button */}
                  {customerQuery && !selectedCustomer && (
                    <button
                      type="button"
                      onClick={() => {
                        setCustomerQuery('')
                        setCustomerSuggestionsOpen(false)
                      }}
                      style={{
                        position: 'absolute',
                        right: 8,
                        top: '50%',
                        transform: 'translateY(-50%)',
                        background: 'none',
                        border: 'none',
                        color: 'var(--color-muted-foreground)',
                        cursor: 'pointer',
                        padding: 2,
                      }}
                      title="Clear"
                    >
                      <X size={12} />
                    </button>
                  )}

                  {/* Autocomplete Dropdown List */}
                  {isCustomerSuggestionsOpen && customerQuery.trim().length > 0 && !selectedCustomer && (
                    <div
                      ref={suggestionsListRef}
                      role="listbox"
                      aria-label="Customer suggestions"
                      data-testid="customer-suggestions-dropdown"
                      style={{
                        position: 'absolute',
                        top: '100%',
                        left: 0,
                        right: 0,
                        marginTop: 4,
                        background: 'var(--color-card)',
                        border: '1px solid var(--color-border)',
                        borderRadius: 6,
                        boxShadow: '0 8px 24px rgba(0,0,0,0.22)',
                        zIndex: 50,
                        maxHeight: 220,
                        overflowY: 'auto',
                      }}
                    >
                      {matchingCustomers.length > 0 ? (
                        matchingCustomers.map((c, idx) => (
                          <div
                            key={c.id}
                            role="option"
                            aria-selected={activeSuggestionIndex === idx}
                            onMouseDown={e => {
                              e.preventDefault()
                              selectCustomer(c)
                            }}
                            style={{
                              padding: '8px 12px',
                              cursor: 'pointer',
                              borderBottom: '1px solid var(--color-border)',
                              fontSize: 12,
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              background: activeSuggestionIndex === idx ? 'hsl(var(--muted))' : 'transparent',
                            }}
                            onMouseEnter={() => setActiveSuggestionIndex(idx)}
                          >
                            <div>
                              <span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>
                                {formatCustomerName(c)}
                              </span>
                              <span style={{ color: 'var(--color-muted-foreground)', marginLeft: 6, fontSize: 11.5 }}>
                                {c.mobile}
                              </span>
                            </div>
                            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                              {c.city && (
                                <span style={{ color: 'var(--color-muted-foreground)', fontSize: 11 }}>
                                  {c.city}
                                </span>
                              )}
                              {c.outstanding > 0 && (
                                <span style={{
                                  fontSize: 10, fontWeight: 600, padding: '2px 5px', borderRadius: 3,
                                  background: 'hsla(0,75%,50%,0.12)', color: 'hsl(var(--destructive))'
                                }}>
                                  Due: ₹{fmt(c.outstanding)}
                                </span>
                              )}
                            </div>
                          </div>
                        ))
                      ) : (
                        <div style={{ padding: '10px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span data-testid="no-customer-found" style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                            No customer found matching "{customerQuery}".
                          </span>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onMouseDown={e => {
                              e.preventDefault()
                              setCustomerFormOpen(true)
                            }}
                            style={{ fontSize: 11, padding: '3px 8px', display: 'flex', alignItems: 'center', gap: 3 }}
                          >
                            <UserPlus size={12} /> Add Customer
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Add New Customer Button */}
                <button
                  type="button"
                  className="btn btn-secondary"
                  data-testid="add-customer-btn"
                  aria-label="Add New Customer"
                  onClick={() => setCustomerFormOpen(true)}
                  style={{ display: 'flex', alignItems: 'center', gap: 6, height: 34, padding: '0 12px', fontSize: 12, whiteSpace: 'nowrap' }}
                >
                  <UserPlus size={14} /> New Customer
                </button>
              </div>

              {/* Selected Customer Active Banner (Compact) */}
              {selectedCustomer && (
                <div
                  data-testid="selected-customer-banner"
                  style={{
                    background: selectedCustomer.outstanding > 100000 ? 'hsla(0,75%,50%,0.08)' : 'hsl(var(--muted))',
                    border: `1px solid ${selectedCustomer.outstanding > 100000 ? 'hsla(0,75%,50%,0.30)' : 'var(--color-border)'}`,
                    borderRadius: 6,
                    padding: '8px 12px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-foreground)' }}>
                        {formatCustomerName(selectedCustomer)}
                      </span>
                      <span style={{ fontSize: 10, background: 'color-mix(in srgb, hsl(var(--primary)) 18%, transparent)', color: 'hsl(var(--primary))', padding: '1px 6px', borderRadius: 4, fontWeight: 600 }}>
                        ID: {selectedCustomer.id}
                      </span>
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                      📱 {selectedCustomer.mobile} {selectedCustomer.city ? `• 📍 ${selectedCustomer.city}` : ''}
                      {selectedCustomer.email ? ` • ✉️ ${selectedCustomer.email}` : ''}
                    </div>
                    {selectedCustomer.outstanding > 0 && (
                      <div style={{ fontSize: 11, fontWeight: 600, color: 'hsl(var(--destructive))', marginTop: 2 }}>
                        ⚠️ Existing Balance Due: ₹{fmt(selectedCustomer.outstanding)}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    data-testid="remove-customer-btn"
                    onClick={clearSelectedCustomer}
                    style={{
                      background: 'none',
                      border: '1px solid var(--color-border)',
                      borderRadius: 4,
                      padding: '4px 8px',
                      color: 'hsl(var(--destructive))',
                      cursor: 'pointer',
                      fontSize: 11,
                      fontWeight: 600,
                    }}
                  >
                    Change Customer
                  </button>
                </div>
              )}
            </div>

            {/* 2. GOLD-SPECIFIC ITEM ASSESSMENT SECTION */}
            <div className="card" style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h2 style={{ fontSize: 12.5, fontWeight: 700, margin: 0, color: 'var(--color-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  2. Gold Assessment & Valuation
                </h2>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                  <span>Metal: <strong style={{ color: 'hsl(var(--primary))' }}>GOLD</strong></span>
                  <span>•</span>
                  <span>Market 24K: ₹{fmt(goldRates['24K'] || 7870)}/g</span>
                  <span>•</span>
                  <span>Market 22K: ₹{fmt(goldRates['22K'] || 7250)}/g</span>
                </div>
              </div>

              {/* Row 1: Item Category & Purity Selection */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                
                {/* Category Dropdown */}
                <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-foreground)' }}>Item Category</label>
                  <select
                    data-testid="item-category-select"
                    value={category}
                    onChange={e => setCategory(e.target.value)}
                    style={{
                      padding: '7px 9px',
                      borderRadius: 5,
                      border: '1px solid var(--color-border)',
                      background: 'var(--color-card)',
                      color: 'var(--color-foreground)',
                      fontSize: 12,
                      outline: 'none',
                      height: 33,
                    }}
                  >
                    {ITEM_CATEGORIES.map(cat => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>

                {/* Specific Description Notes */}
                <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-foreground)' }}>
                    Item Notes / Hallmarking / Condition
                  </label>
                  <input
                    type="text"
                    value={customItemDescription}
                    onChange={e => setCustomItemDescription(e.target.value)}
                    placeholder="e.g. 2 Bangles with screw lock, engraved '916 HM', slight dent on rim"
                    style={{
                      padding: '7px 9px',
                      borderRadius: 5,
                      border: '1px solid var(--color-border)',
                      background: 'var(--color-card)',
                      color: 'var(--color-foreground)',
                      fontSize: 12,
                      outline: 'none',
                      height: 33,
                    }}
                  />
                </div>
              </div>

              {/* Row 2: Karat Quick Pills + Dropdown + Rate */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, background: 'hsl(var(--muted))', padding: '10px 12px', borderRadius: 6, border: '1px solid var(--color-border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-foreground)', textTransform: 'uppercase' }}>
                    Gold Purity & Karatage
                  </label>
                  <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                    Factor: <strong>{(purityFactor * 100).toFixed(1)}%</strong>
                  </span>
                </div>

                {/* 1-Click Purity Pills */}
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {(Object.keys(PURITY_CONFIGS) as PurityOption[]).map(pKey => {
                    const cfg = PURITY_CONFIGS[pKey]
                    const isSelected = purity === pKey
                    const pRate = pKey !== 'CUSTOM' ? (goldRates[cfg.karatKey] || 7250) : null
                    return (
                      <button
                        key={pKey}
                        type="button"
                        onClick={() => handlePurityChange(pKey)}
                        style={{
                          padding: '4px 9px',
                          borderRadius: 4,
                          fontSize: 11,
                          fontWeight: isSelected ? 700 : 500,
                          cursor: 'pointer',
                          border: isSelected ? '1px solid hsl(var(--primary))' : '1px solid var(--color-border)',
                          background: isSelected ? 'color-mix(in srgb, hsl(var(--primary)) 18%, var(--color-card))' : 'var(--color-card)',
                          color: isSelected ? 'hsl(var(--primary))' : 'var(--color-foreground)',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        <span>{cfg.shortLabel}</span>
                        {pRate && (
                          <span style={{ fontSize: 9.5, opacity: 0.8, color: isSelected ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)' }}>
                            ₹{fmt(pRate)}
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>

                {/* Purity Select (Fully synchronized with pills to maintain 100% test compatibility) */}
                <div style={{ display: 'grid', gridTemplateColumns: purity === 'CUSTOM' ? '1fr 1fr 1fr' : '1.5fr 1fr', gap: 10, marginTop: 4 }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <select
                      data-testid="purity-select"
                      value={purity}
                      onChange={e => handlePurityChange(e.target.value as PurityOption)}
                      style={{
                        padding: '6px 8px',
                        borderRadius: 5,
                        border: '1px solid var(--color-border)',
                        background: 'var(--color-card)',
                        color: 'var(--color-foreground)',
                        fontSize: 12,
                        outline: 'none',
                        fontWeight: 600,
                        height: 32,
                      }}
                    >
                      {(Object.keys(PURITY_CONFIGS) as PurityOption[]).map(p => (
                        <option key={p} value={p}>
                          {PURITY_CONFIGS[p].label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Custom Purity Percentage Input (visible if CUSTOM chosen) */}
                  {purity === 'CUSTOM' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                      <input
                        type="number"
                        step="0.1"
                        min="1"
                        max="100"
                        data-testid="custom-purity-input"
                        value={customPurityPercent}
                        onChange={e => setCustomPurityPercent(e.target.value)}
                        placeholder="e.g. 85.0"
                        className="form-input"
                        style={{
                          padding: '6px 8px',
                          borderRadius: 5,
                          border: '1px solid var(--color-border)',
                          background: 'var(--color-card)',
                          color: 'var(--color-foreground)',
                          fontSize: 12,
                          outline: 'none',
                          height: 32,
                          boxSizing: 'border-box',
                          width: '100%',
                        }}
                      />
                    </div>
                  )}

                  {/* Rate per Gram */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <div style={{ position: 'relative' }}>
                      <input
                        type="number"
                        step="1"
                        min="1"
                        data-testid="gold-rate-input"
                        value={rate}
                        onChange={e => setRate(e.target.value)}
                        placeholder="Rate (₹/g)"
                        className="form-input"
                        style={{
                          padding: '6px 65px 6px 8px',
                          borderRadius: 5,
                          border: '1px solid var(--color-border)',
                          background: 'var(--color-card)',
                          color: 'var(--color-foreground)',
                          fontSize: 12,
                          outline: 'none',
                          fontWeight: 700,
                          height: 32,
                          boxSizing: 'border-box',
                          width: '100%',
                        }}
                      />
                      <button
                        type="button"
                        onClick={resetToMarketRate}
                        style={{
                          position: 'absolute',
                          right: 6,
                          top: '50%',
                          transform: 'translateY(-50%)',
                          background: 'none',
                          border: 'none',
                          padding: 0,
                          fontSize: 10,
                          color: 'hsl(var(--primary))',
                          cursor: 'pointer',
                          textDecoration: 'underline',
                          fontWeight: 600,
                        }}
                      >
                        Reset Live
                      </button>
                    </div>
                  </div>
                </div>

                {/* Assay / Testing Verification Method */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>Assay Method:</span>
                  {TESTING_METHODS.map(m => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setTestingMethod(m)}
                      style={{
                        padding: '2px 7px',
                        borderRadius: 3,
                        fontSize: 10,
                        cursor: 'pointer',
                        border: testingMethod === m ? '1px solid hsl(var(--primary))' : '1px solid var(--color-border)',
                        background: testingMethod === m ? 'color-mix(in srgb, hsl(var(--primary)) 15%, var(--color-card))' : 'var(--color-card)',
                        color: testingMethod === m ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
                        fontWeight: testingMethod === m ? 600 : 400,
                      }}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              {/* Row 3: Weights & Deductions (Compact 3-column Grid) */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
                
                {/* Gross Weight */}
                <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-foreground)' }}>
                      Gross Weight (g) <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
                    </label>
                    <span style={{ fontSize: 9.5, color: 'var(--color-muted-foreground)' }}>Scale</span>
                  </div>
                  <input
                    type="number"
                    step="0.001"
                    min="0"
                    data-testid="gross-weight-input"
                    value={grossWt}
                    onChange={e => setGrossWt(e.target.value)}
                    placeholder="0.000"
                    className="form-input"
                    style={{
                      padding: '7px 9px',
                      borderRadius: 5,
                      border: '1px solid var(--color-border)',
                      background: 'var(--color-card)',
                      color: 'var(--color-foreground)',
                      fontSize: 13,
                      outline: 'none',
                      fontWeight: 700,
                      height: 34,
                      boxSizing: 'border-box',
                      width: '100%',
                    }}
                  />
                  <span style={{ fontSize: 10, color: 'var(--color-muted-foreground)' }}>Total physical scale weight</span>
                </div>

                {/* Stone / Enamel / Dust Deduction */}
                <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-foreground)' }}>
                      Deduction (g)
                    </label>
                    <span style={{ fontSize: 9.5, color: 'var(--color-muted-foreground)' }}>Non-gold</span>
                  </div>
                  <input
                    type="number"
                    step="0.001"
                    min="0"
                    data-testid="deduction-weight-input"
                    value={deduction}
                    onChange={e => setDeduction(e.target.value)}
                    placeholder="0.000"
                    className="form-input"
                    style={{
                      padding: '7px 9px',
                      borderRadius: 5,
                      border: '1px solid var(--color-border)',
                      background: 'var(--color-card)',
                      color: 'var(--color-foreground)',
                      fontSize: 13,
                      outline: 'none',
                      fontWeight: 600,
                      height: 34,
                      boxSizing: 'border-box',
                      width: '100%',
                    }}
                  />
                  {/* Quick Deduction Presets */}
                  <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                    {QUICK_DEDUCTIONS.slice(0, 3).map(qd => (
                      <button
                        key={qd.label}
                        type="button"
                        onClick={() => setDeduction(qd.value)}
                        style={{
                          padding: '1px 5px',
                          fontSize: 9.5,
                          borderRadius: 3,
                          background: deduction === qd.value ? 'color-mix(in srgb, hsl(var(--primary)) 20%, transparent)' : 'hsl(var(--muted))',
                          border: '1px solid var(--color-border)',
                          color: deduction === qd.value ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
                          cursor: 'pointer',
                        }}
                      >
                        {qd.label.split(' ')[0]}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Melting / Refining Loss % */}
                <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-foreground)' }}>
                      Melting Loss (%)
                    </label>
                    <span style={{ fontSize: 9.5, color: 'var(--color-muted-foreground)' }}>Wastage</span>
                  </div>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    data-testid="melting-loss-input"
                    value={meltingDeductionPercent}
                    onChange={e => setMeltingDeductionPercent(e.target.value)}
                    placeholder="0.0"
                    className="form-input"
                    style={{
                      padding: '7px 9px',
                      borderRadius: 5,
                      border: '1px solid var(--color-border)',
                      background: 'var(--color-card)',
                      color: 'var(--color-foreground)',
                      fontSize: 13,
                      outline: 'none',
                      fontWeight: 600,
                      height: 34,
                      boxSizing: 'border-box',
                      width: '100%',
                    }}
                  />
                  {/* Quick Melting Loss Presets */}
                  <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                    {QUICK_MELTING_LOSS.map(qml => (
                      <button
                        key={qml.label}
                        type="button"
                        onClick={() => setMeltingDeductionPercent(qml.value)}
                        style={{
                          padding: '1px 5px',
                          fontSize: 9.5,
                          borderRadius: 3,
                          background: meltingDeductionPercent === qml.value ? 'color-mix(in srgb, hsl(var(--primary)) 20%, transparent)' : 'hsl(var(--muted))',
                          border: '1px solid var(--color-border)',
                          color: meltingDeductionPercent === qml.value ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
                          cursor: 'pointer',
                        }}
                      >
                        {qml.value}%
                      </button>
                    ))}
                  </div>
                </div>

              </div>

              {/* Net Weight Display Banner */}
              <div style={{
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                background: 'hsl(var(--muted))', padding: '9px 12px', borderRadius: 6, border: '1px solid var(--color-border)'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Scale size={16} style={{ color: 'hsl(var(--primary))' }} />
                  <div>
                    <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', display: 'block' }}>
                      Calculated Net Weight
                    </span>
                    <span data-testid="calculated-net-weight" style={{ fontSize: 16, fontWeight: 800, color: 'var(--color-foreground)' }}>
                      {fmtWt(netWt)} g
                    </span>
                  </div>
                </div>

                <div style={{ textAlign: 'right' }}>
                  <span style={{ fontSize: 10, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', display: 'block' }}>
                    Fine Gold Equivalent ({((purityFactor || 0) * 100).toFixed(1)}%)
                  </span>
                  <span style={{ fontSize: 13, fontWeight: 700, color: 'hsl(var(--primary))' }}>
                    {fmtWt(fineWt)} g pure
                  </span>
                </div>
              </div>

            </div>

            {/* 3. DESTINATION WAREHOUSE & INVENTORY STOCKING */}
            <div className="card" style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h2 style={{ fontSize: 12.5, fontWeight: 700, margin: 0, color: 'var(--color-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Building2 size={15} style={{ color: 'hsl(var(--primary))' }} />
                  3. Destination Warehouse & Inventory Stock
                </h2>
                <span style={{
                  display: 'inline-flex', alignItems: 'center', gap: 4,
                  fontSize: 10.5, fontWeight: 600, padding: '2px 7px', borderRadius: 999,
                  background: 'color-mix(in srgb, hsl(var(--success)) 15%, transparent)',
                  color: 'hsl(var(--success))', border: '1px solid color-mix(in srgb, hsl(var(--success)) 30%, transparent)'
                }}>
                  ● Live Inventory Ingestion
                </span>
              </div>

              <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label htmlFor="old-gold-warehouse-select" style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-foreground)' }}>
                    Destination Vault / Warehouse <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
                  </label>
                  <span style={{ fontSize: 10, color: 'var(--color-muted-foreground)' }}>
                    Physical Vault Storage
                  </span>
                </div>
                <select
                  id="old-gold-warehouse-select"
                  data-testid="warehouse-select"
                  aria-label="Destination Warehouse / Vault"
                  value={selectedWarehouseId}
                  onChange={e => setSelectedWarehouseId(e.target.value)}
                  style={{
                    padding: '7px 9px',
                    borderRadius: 5,
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-card)',
                    color: 'var(--color-foreground)',
                    fontSize: 12.5,
                    fontWeight: 600,
                    outline: 'none',
                    height: 36,
                    width: '100%',
                    boxSizing: 'border-box',
                  }}
                >
                  {activeWarehouses.length === 0 ? (
                    <option value="">Default Store Vault (Auto-assigned)</option>
                  ) : (
                    activeWarehouses.map(w => (
                      <option key={w.id} value={w.id}>
                        {w.name} {w.code ? `(${w.code})` : ''} {w.branch?.name ? `• ${w.branch.name}` : ''}
                      </option>
                    ))
                  )}
                </select>

                <div style={{
                  fontSize: 11,
                  color: 'var(--color-muted-foreground)',
                  background: 'hsl(var(--muted))',
                  padding: '7px 10px',
                  borderRadius: 5,
                  border: '1px solid var(--color-border)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}>
                  <Info size={13} style={{ flexShrink: 0, color: 'hsl(var(--primary))' }} />
                  <span>
                    Old gold collected from the customer will be immediately stocked in <strong>{selectedWarehouse?.name || 'Main Vault'}</strong> as scrap bullion (Status: <strong>IN_STOCK</strong>).
                  </span>
                </div>
              </div>
            </div>

            {/* 4. SETTLEMENT & PHOTO EVIDENCE (Compact combined card) */}
            <div className="card" style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h2 style={{ fontSize: 12.5, fontWeight: 700, margin: 0, color: 'var(--color-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  4. Settlement & Evidence
                </h2>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    className="btn btn-secondary btn-sm"
                    style={{ display: 'flex', alignItems: 'center', gap: 4, height: 26, fontSize: 11, padding: '0 8px' }}
                  >
                    <Camera size={12} /> Camera
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="btn btn-secondary btn-sm"
                    style={{ display: 'flex', alignItems: 'center', gap: 4, height: 26, fontSize: 11, padding: '0 8px' }}
                  >
                    <UploadCloud size={12} /> Upload
                  </button>
                </div>
              </div>

              {/* Settlement Mode Selector (Compact 4-Pill Segmented bar) */}
              <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-foreground)' }}>
                  Settlement Method
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
                  {[
                    { key: 'EXCHANGE', label: 'Exchange Credit', desc: 'New Purchase' },
                    { key: 'CASH', label: 'Cash Payout', desc: 'Direct Cash' },
                    { key: 'BANK_TRANSFER', label: 'Bank Transfer', desc: 'NEFT / RTGS' },
                    { key: 'CREDIT_NOTE', label: 'Ledger Credit', desc: 'Post Account' },
                  ].map(m => {
                    const isSelected = paymentMode === m.key
                    return (
                      <button
                        key={m.key}
                        type="button"
                        onClick={() => setPaymentMode(m.key as any)}
                        style={{
                          padding: '7px 8px',
                          borderRadius: 5,
                          textAlign: 'left',
                          border: isSelected ? '1px solid hsl(var(--primary))' : '1px solid var(--color-border)',
                          background: isSelected
                            ? 'color-mix(in srgb, hsl(var(--primary)) 14%, var(--color-card))'
                            : 'var(--color-card)',
                          cursor: 'pointer',
                        }}
                      >
                        <div style={{ fontSize: 11.5, fontWeight: 700, color: isSelected ? 'hsl(var(--primary))' : 'var(--color-foreground)' }}>
                          {m.label}
                        </div>
                        <div style={{ fontSize: 9.5, color: 'var(--color-muted-foreground)', marginTop: 1 }}>
                          {m.desc}
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Remarks Textarea (Compact) */}
              <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-foreground)' }}>
                  Remarks & Internal Notes
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  placeholder="Enter customer verification remarks, melting observations, or agreement details..."
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '7px 9px',
                    fontSize: 12,
                    border: '1px solid var(--color-border)',
                    borderRadius: 5,
                    outline: 'none',
                    resize: 'vertical',
                    background: 'var(--color-card)',
                    color: 'var(--color-foreground)',
                  }}
                />
              </div>

              {/* Hidden file pickers */}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/jpg"
                multiple
                onChange={e => handlePhotoFiles(e.target.files)}
                style={{ display: 'none' }}
              />
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/jpg"
                capture="environment"
                onChange={e => handlePhotoFiles(e.target.files)}
                style={{ display: 'none' }}
              />

              {/* Attached Photos Previews (Compact) */}
              {photos.length > 0 && (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 2 }}>
                  {photos.map(p => (
                    <div
                      key={p.id}
                      style={{
                        position: 'relative',
                        width: 70,
                        height: 70,
                        borderRadius: 6,
                        overflow: 'hidden',
                        border: '1px solid var(--color-border)',
                        background: 'hsl(var(--muted))',
                      }}
                    >
                      <img
                        src={p.previewUrl}
                        alt={p.name}
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                      <button
                        type="button"
                        onClick={() => handleRemovePhoto(p.id)}
                        style={{
                          position: 'absolute',
                          top: 3,
                          right: 3,
                          background: 'rgba(0,0,0,0.7)',
                          color: '#fff',
                          border: 'none',
                          borderRadius: '50%',
                          width: 18,
                          height: 18,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                        }}
                        title="Remove photo"
                      >
                        <X size={11} />
                      </button>
                      <div style={{
                        position: 'absolute',
                        bottom: 0,
                        left: 0,
                        right: 0,
                        background: 'rgba(0,0,0,0.65)',
                        color: '#fff',
                        fontSize: 8.5,
                        padding: '1px 3px',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}>
                        {p.name}
                      </div>
                    </div>
                  ))}
                </div>
              )}

            </div>

          </div>

          {/* RIGHT COLUMN: STICKY LIVE VALUATION & FAST ACTIONS PANE */}
          <div style={{
            position: 'sticky',
            top: 16,
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}>

            {/* Valuation Summary Card */}
            <div
              style={{
                background: 'linear-gradient(180deg, rgba(212,175,55,0.06) 0%, transparent 60%), var(--color-card)',
                border: '1.5px solid color-mix(in srgb, hsl(var(--primary)) 35%, var(--color-border))',
                borderRadius: 8,
                padding: 16,
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
                boxShadow: '0 4px 20px rgba(0,0,0,0.08)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: 'hsl(var(--primary))', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Valuation Breakdown
                </span>
                <span style={{ fontSize: 10, color: 'var(--color-muted-foreground)' }}>
                  Rate: ₹{fmt(numRate)}/g
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--color-foreground)' }}>
                <span style={{ color: 'var(--color-muted-foreground)' }}>Gross Weight</span>
                <span style={{ fontWeight: 600 }}>{fmtWt(numGross)} g</span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--color-foreground)' }}>
                <span style={{ color: 'var(--color-muted-foreground)' }}>Deductions</span>
                <span style={{ fontWeight: 600, color: numDeduct > 0 ? 'hsl(var(--destructive))' : 'inherit' }}>
                  - {fmtWt(numDeduct)} g
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--color-foreground)' }}>
                <span style={{ color: 'var(--color-muted-foreground)' }}>Net Gold Weight</span>
                <span style={{ fontWeight: 700 }}>{fmtWt(netWt)} g</span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--color-foreground)' }}>
                <span style={{ color: 'var(--color-muted-foreground)' }}>Fine Equivalent ({((purityFactor || 0) * 100).toFixed(1)}%)</span>
                <span style={{ fontWeight: 600 }}>{fmtWt(fineWt)} g</span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--color-foreground)' }}>
                <span style={{ color: 'var(--color-muted-foreground)' }}>Applied Rate</span>
                <span style={{ fontWeight: 600 }}>₹{fmt(numRate)} /g</span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--color-foreground)' }}>
                <span style={{ color: 'var(--color-muted-foreground)' }}>Assessed Value</span>
                <span style={{ fontWeight: 600 }}>₹{fmt(assessedValue)}</span>
              </div>

              {numMeltPct > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--color-foreground)' }}>
                  <span style={{ color: 'var(--color-muted-foreground)' }}>Melting Loss ({numMeltPct}%)</span>
                  <span style={{ fontWeight: 600, color: 'hsl(var(--destructive))' }}>- ₹{fmt(meltingDeductionAmount)}</span>
                </div>
              )}

              <div style={{ height: 1, background: 'var(--color-border)', margin: '2px 0' }} />

              {/* Final Payable Value (Big, vibrant highlight) */}
              <div style={{
                background: 'color-mix(in srgb, hsl(var(--success)) 12%, transparent)',
                border: '1px solid color-mix(in srgb, hsl(var(--success)) 30%, transparent)',
                borderRadius: 6,
                padding: '10px 12px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}>
                <div>
                  <div style={{ fontSize: 10, fontWeight: 700, color: 'hsl(var(--success))', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Final Payable Value
                  </div>
                  <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)' }}>
                    Mode: {paymentMode.replace(/_/g, ' ')}
                  </div>
                </div>
                <span
                  data-testid="final-payable-value"
                  style={{ fontSize: 22, fontWeight: 800, color: 'hsl(var(--success))' }}
                >
                  ₹{fmt(finalPayableValue)}
                </span>
              </div>

              {/* Destination Vault Ingestion Indicator */}
              <div style={{
                background: 'color-mix(in srgb, hsl(var(--primary)) 8%, var(--color-card))',
                border: '1px solid color-mix(in srgb, hsl(var(--primary)) 22%, var(--color-border))',
                borderRadius: 6,
                padding: '9px 11px',
                display: 'flex',
                flexDirection: 'column',
                gap: 3,
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Building2 size={13} style={{ color: 'hsl(var(--primary))' }} /> Stock Destination
                  </span>
                  <span style={{
                    fontSize: 9.5, fontWeight: 700, padding: '1px 5px', borderRadius: 3,
                    background: 'color-mix(in srgb, hsl(var(--success)) 15%, transparent)',
                    color: 'hsl(var(--success))'
                  }}>
                    ● Ready for Stocking
                  </span>
                </div>
                <div data-testid="breakdown-destination-vault" style={{ fontSize: 12, fontWeight: 700, color: 'hsl(var(--primary))' }}>
                  {selectedWarehouse?.name || 'Main Vault'}
                </div>
                <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)' }}>
                  Scrap gold bullion is automatically created in this vault upon saving.
                </div>
              </div>

              {/* Statutory Notice: Cash limit section 269ST notice */}
              {paymentMode === 'CASH' && finalPayableValue >= 200000 && (
                <div style={{
                  background: 'hsla(38, 92%, 50%, 0.12)',
                  border: '1px solid hsla(38, 92%, 50%, 0.35)',
                  borderRadius: 5,
                  padding: '8px 10px',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 6,
                  fontSize: 10.5,
                  color: 'hsl(38, 92%, 40%)',
                }}>
                  <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                  <div>
                    <strong>IT Act Section 269ST Warning:</strong> Cash transactions exceeding ₹2,00,000 are subject to compliance scrutiny. Use Bank Transfer or Exchange Credit.
                  </div>
                </div>
              )}

              {/* Actions Area */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 6 }}>
                {savedReceipt ? (
                  <>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, color: 'hsl(var(--success))', fontSize: 12, fontWeight: 600 }}>
                      <CheckCircle2 size={15} /> Receipt {savedReceipt.buybackNumber} successfully saved!
                    </div>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="btn btn-primary"
                      data-testid="print-receipt-btn"
                      style={{ height: 38, fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
                    >
                      <Printer size={15} /> Print Receipt
                    </button>
                    <button
                      type="button"
                      onClick={handleResetForm}
                      className="btn btn-secondary"
                      style={{ height: 34, fontSize: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}
                    >
                      <Plus size={14} /> New Receipt
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="submit"
                      disabled={isSaving}
                      className="btn btn-primary"
                      data-testid="save-receipt-btn"
                      style={{
                        height: 40,
                        fontSize: 13,
                        fontWeight: 700,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 7,
                        boxShadow: '0 2px 8px rgba(212,175,55,0.25)',
                      }}
                    >
                      <Save size={16} /> {isSaving ? 'Saving Receipt...' : 'Save Receipt'}
                    </button>
                    <button
                      type="button"
                      onClick={handleResetForm}
                      className="btn btn-secondary"
                      style={{ height: 32, fontSize: 11.5 }}
                    >
                      Reset Form
                    </button>
                  </>
                )}
              </div>

            </div>

            {/* Quick Helper / Guideline Card (Simple, clean, small) */}
            <div style={{
              background: 'hsl(var(--muted))',
              border: '1px solid var(--color-border)',
              borderRadius: 6,
              padding: '10px 12px',
              fontSize: 11,
              color: 'var(--color-muted-foreground)',
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontWeight: 600, color: 'var(--color-foreground)' }}>
                <ShieldCheck size={13} style={{ color: 'hsl(var(--primary))' }} />
                <span>Verification & Compliance Checklist</span>
              </div>
              <ul style={{ margin: '4px 0 0 16px', padding: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                <li>Confirm scale zero calibration before placing old gold.</li>
                <li>Deduct stones, enamel, wax, lac, or spring locks.</li>
                <li>Verify hallmark logo and 6-digit HUID if present.</li>
                <li>Collect customer photo ID for transactions above ₹50,000.</li>
              </ul>
            </div>

          </div>

        </form>
      )}

      {/* Customer Registration Modal Integration */}
      {isCustomerFormOpen && (
        <CustomerForm
          onClose={() => setCustomerFormOpen(false)}
          onSuccess={async data => {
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

      {/* Details Modal for Receipt in History */}
      {selectedHistoryReceipt && (
        <div
          data-testid="history-receipt-modal"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.5)',
            backdropFilter: 'blur(3px)',
            zIndex: 100,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
          onClick={() => setSelectedHistoryReceipt(null)}
        >
          <div
            className="old-gold-voucher-print"
            style={{
              background: 'var(--color-card)',
              border: '1px solid var(--color-border)',
              borderRadius: 8,
              width: '100%',
              maxWidth: 560,
              padding: 20,
              boxShadow: '0 20px 40px rgba(0,0,0,0.3)',
            }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
                  Old Gold Receipt {selectedHistoryReceipt.buybackNumber}
                </h3>
                <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                  Created on {selectedHistoryReceipt.createdAt ? new Date(selectedHistoryReceipt.createdAt).toLocaleDateString('en-IN', { dateStyle: 'long' }) : 'N/A'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedHistoryReceipt(null)}
                className="old-gold-no-print"
                style={{ background: 'none', border: 'none', color: 'var(--color-muted-foreground)', cursor: 'pointer', padding: 4 }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--color-border)', paddingBottom: 6 }}>
                <span style={{ color: 'var(--color-muted-foreground)' }}>Customer:</span>
                <span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>
                  {formatCustomerName(selectedHistoryReceipt.customer)} ({selectedHistoryReceipt.customer?.mobile || 'No Mobile'})
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--color-border)', paddingBottom: 6 }}>
                <span style={{ color: 'var(--color-muted-foreground)' }}>Item Description:</span>
                <span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>{selectedHistoryReceipt.itemDescription}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--color-border)', paddingBottom: 6 }}>
                <span style={{ color: 'var(--color-muted-foreground)' }}>Purity:</span>
                <span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>{selectedHistoryReceipt.purity}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--color-border)', paddingBottom: 6 }}>
                <span style={{ color: 'var(--color-muted-foreground)' }}>Gross Weight:</span>
                <span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>{fmtWt(selectedHistoryReceipt.grossWeight)} g</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--color-border)', paddingBottom: 6 }}>
                <span style={{ color: 'var(--color-muted-foreground)' }}>Stone / Dust Deduction:</span>
                <span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>{fmtWt(selectedHistoryReceipt.stoneWeight)} g</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--color-border)', paddingBottom: 6 }}>
                <span style={{ color: 'var(--color-muted-foreground)' }}>Net Weight:</span>
                <span style={{ fontWeight: 700, color: 'var(--color-foreground)' }}>{fmtWt(selectedHistoryReceipt.netWeight)} g</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--color-border)', paddingBottom: 6 }}>
                <span style={{ color: 'var(--color-muted-foreground)' }}>Fine Gold Weight:</span>
                <span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>{fmtWt(selectedHistoryReceipt.fineWeight)} g</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--color-border)', paddingBottom: 6 }}>
                <span style={{ color: 'var(--color-muted-foreground)' }}>Applied Rate:</span>
                <span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>₹{fmt(selectedHistoryReceipt.ratePerGram)} /g</span>
              </div>
              {Number(selectedHistoryReceipt.meltingDeductionAmount) > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--color-border)', paddingBottom: 6 }}>
                  <span style={{ color: 'var(--color-muted-foreground)' }}>Melting Deduction:</span>
                  <span style={{ fontWeight: 600, color: 'hsl(var(--destructive))' }}>
                    -₹{fmt(selectedHistoryReceipt.meltingDeductionAmount)} ({selectedHistoryReceipt.meltingDeductionPercent}%)
                  </span>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--color-border)', paddingBottom: 6 }}>
                <span style={{ color: 'var(--color-muted-foreground)' }}>Destination Vault:</span>
                <span style={{ fontWeight: 600, color: 'hsl(var(--primary))', display: 'flex', alignItems: 'center', gap: 4 }}>
                  <Building2 size={12} /> {selectedHistoryReceipt.warehouseName || 'Main Vault'}
                  <span style={{ fontSize: 9.5, padding: '1px 5px', borderRadius: 3, background: 'color-mix(in srgb, hsl(var(--success)) 15%, transparent)', color: 'hsl(var(--success))' }}>
                    {selectedHistoryReceipt.processingStatus || 'IN_STOCK'}
                  </span>
                </span>
              </div>
              {selectedHistoryReceipt.scrapSku && (
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--color-border)', paddingBottom: 6 }}>
                  <span style={{ color: 'var(--color-muted-foreground)' }}>Scrap Bullion SKU:</span>
                  <span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>{selectedHistoryReceipt.scrapSku}</span>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--color-border)', paddingBottom: 6 }}>
                <span style={{ color: 'var(--color-muted-foreground)' }}>Settlement Mode:</span>
                <span style={{ fontWeight: 600, color: 'hsl(var(--primary))' }}>{(selectedHistoryReceipt.paymentStatus || 'SETTLED_IN_EXCHANGE').replace(/_/g, ' ')}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 6, fontSize: 14 }}>
                <span style={{ fontWeight: 700, color: 'var(--color-foreground)' }}>Payable Value:</span>
                <span style={{ fontWeight: 800, color: 'hsl(var(--success))' }}>₹{fmt(selectedHistoryReceipt.finalPayableValue)}</span>
              </div>
            </div>

            <div className="old-gold-no-print" style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18 }}>
              <button
                type="button"
                onClick={() => window.print()}
                className="btn btn-secondary btn-sm"
                style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11.5 }}
              >
                <Printer size={13} /> Print
              </button>
              <button
                type="button"
                onClick={() => setSelectedHistoryReceipt(null)}
                className="btn btn-primary btn-sm"
                style={{ fontSize: 11.5 }}
              >
                Close
              </button>
            </div>

            <style>{`
              @media print {
                body * { visibility: hidden !important; }
                .old-gold-voucher-print, .old-gold-voucher-print * { visibility: visible !important; }
                .old-gold-voucher-print {
                  position: absolute !important;
                  left: 0 !important;
                  top: 0 !important;
                  width: 100% !important;
                  margin: 0 !important;
                  box-shadow: none !important;
                  border: 1px solid #ccc !important;
                }
                .old-gold-no-print { display: none !important; }
              }
            `}</style>
          </div>
        </div>
      )}

    </div>
  )
}
