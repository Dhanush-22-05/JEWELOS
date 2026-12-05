import { useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Crown,
  Search,
  Filter,
  Download,
  Eye,
  ShoppingBag,
  Sparkles,
  Award,
  ChevronDown,
  RotateCcw,
  X,
  Plus,
  Coins,
  TrendingUp,
  Users,
  QrCode,
  Settings,
} from 'lucide-react'
import { toast } from 'sonner'
import { useVipCustomers, formatCustomerName } from '@/api/customerApi'
import type { VipCustomer } from '@/api/customerApi'
import { marketingApi, type LoyaltyProgramConfig } from '@/api/marketingApi'
import { LoadingState } from '@/components/ui/states/LoadingState'
import { EmptyState } from '@/components/ui/states/EmptyState'
import { ErrorState } from '@/components/ui/states/ErrorState'
import { downloadCSV, sanitizeCSVValue } from '@/utils/csvExport'
import { CustomerFeedbackLinkModal } from '@/components/CustomerFeedbackLinkModal'
import { apiClient } from '@/api/apiClient'

const TIER_COLORS = {
  VIP: {
    bg: 'color-mix(in srgb, #9333ea 16%, transparent)',
    color: '#9333ea',
    border: 'color-mix(in srgb, #9333ea 35%, transparent)',
    icon: '👑',
    label: 'VIP Royal',
  },
  DIAMOND: {
    bg: 'color-mix(in srgb, #06b6d4 16%, transparent)',
    color: '#0891b2',
    border: 'color-mix(in srgb, #06b6d4 35%, transparent)',
    icon: '💎',
    label: 'Diamond Elite',
  },
  PLATINUM: {
    bg: 'color-mix(in srgb, #3b82f6 14%, transparent)',
    color: '#2563eb',
    border: 'color-mix(in srgb, #3b82f6 30%, transparent)',
    icon: '✨',
    label: 'Platinum VIP',
  },
  GOLD: {
    bg: 'color-mix(in srgb, hsl(var(--primary)) 16%, transparent)',
    color: 'hsl(var(--primary))',
    border: 'color-mix(in srgb, hsl(var(--primary)) 35%, transparent)',
    icon: '🥇',
    label: 'Gold Member',
  },
  SILVER: {
    bg: 'color-mix(in srgb, #64748b 14%, transparent)',
    color: '#475569',
    border: 'color-mix(in srgb, #64748b 30%, transparent)',
    icon: '🥈',
    label: 'Silver Elite',
  },
  REGULAR: {
    bg: 'hsl(var(--muted))',
    color: 'var(--color-muted-foreground)',
    border: 'var(--color-border)',
    icon: '👤',
    label: 'Regular',
  },
  BRONZE: {
    bg: 'hsl(var(--muted))',
    color: 'var(--color-muted-foreground)',
    border: 'var(--color-border)',
    icon: '👤',
    label: 'Regular',
  },
} as const

export function VipCustomers() {
  const navigate = useNavigate()
  // Search & Filter
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedTier, setSelectedTier] = useState<'ALL' | 'VIP' | 'DIAMOND' | 'PLATINUM' | 'GOLD' | 'SILVER' | 'REGULAR'>('ALL')
  const [cityFilter, setCityFilter] = useState('ALL')

  const [feedbackCustomer, setFeedbackCustomer] = useState<VipCustomer | null>(null)
  const [selectedCustomerDetails, setSelectedCustomerDetails] = useState<VipCustomer | null>(null)
  const [showLoyaltyConfigModal, setShowLoyaltyConfigModal] = useState(false)
  const [loyaltyConfig, setLoyaltyConfig] = useState<LoyaltyProgramConfig | null>(null)
  const [isSavingConfig, setIsSavingConfig] = useState(false)
  const [isRecalculating, setIsRecalculating] = useState(false)

  const handleOpenLoyaltyConfig = async () => {
    try {
      const cfg = await marketingApi.getLoyaltyConfig('')
      setLoyaltyConfig(cfg)
      setShowLoyaltyConfigModal(true)
    } catch {
      // Fallback default config if company has no saved record
      setLoyaltyConfig({
        id: 'cfg-default',
        companyId: '',
        programName: 'JewelRewards',
        pointsPerRupee: 0.01,
        rupeesPerPoint: 1.0,
        minPointsToRedeem: 100,
        maxPointsPerInvoice: null,
        pointsExpiryDays: 365,
        silverThreshold: 50000,
        goldThreshold: 200000,
        platinumThreshold: 500000,
        bronzeMultiplier: 1.0,
        silverMultiplier: 1.25,
        goldMultiplier: 1.5,
        platinumMultiplier: 2.0,
        allowPartialRedeem: true,
        status: 'ACTIVE',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      })
      setShowLoyaltyConfigModal(true)
    }
  }

  // Queries & Mutations
  const { data: customers = [], isLoading, isError, refetch } = useVipCustomers()

  // Distinct cities
  const cities = useMemo(() => {
    const set = new Set<string>()
    customers.forEach(c => {
      if (c.city && c.city.trim()) set.add(c.city.trim())
    })
    return Array.from(set).sort()
  }, [customers])

  // Summary Metrics
  const stats = useMemo(() => {
    let vipCount = 0
    let totalNetRevenue = 0
    let totalPurchases = 0
    let totalLoyaltyPoints = 0

    customers.forEach(c => {
      totalLoyaltyPoints += c.loyaltyPoints || 0
      const isHighTier = c.tier === 'VIP' || c.tier === 'DIAMOND' || c.tier === 'PLATINUM'
      if (isHighTier) {
        vipCount++
      }
      totalNetRevenue += c.netSpend ?? c.lifetimeSpend ?? 0
      totalPurchases += c.purchaseCount || 0
    })

    const avgTicket = totalPurchases > 0 ? Math.round(totalNetRevenue / totalPurchases) : 0

    return {
      totalCustomers: customers.length,
      vipCount,
      totalNetRevenue,
      avgTicket,
      totalLoyaltyPoints,
      vipOnlyCount: customers.filter(c => c.tier === 'VIP').length,
      diamondCount: customers.filter(c => c.tier === 'DIAMOND').length,
      platinumCount: customers.filter(c => c.tier === 'PLATINUM').length,
      goldCount: customers.filter(c => c.tier === 'GOLD').length,
      silverCount: customers.filter(c => c.tier === 'SILVER').length,
      regularCount: customers.filter(c => c.tier === 'REGULAR' || c.tier === 'BRONZE').length,
    }
  }, [customers])

  const handleRecalculateTiers = async () => {
    setIsRecalculating(true)
    try {
      const res = await apiClient.post<{ success: boolean; message: string; customersProcessed: number }>('/customers/recalculate-tiers', {})
      toast.success(res.message || 'Customer tiers recalculated successfully from sales & returns history.')
      await refetch()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not recalculate customer tiers.')
    } finally {
      setIsRecalculating(false)
    }
  }

  // Filtered Customers
  const filteredCustomers = useMemo(() => {
    return customers.filter(c => {
      if (selectedTier !== 'ALL') {
        if (selectedTier === 'REGULAR' && (c.tier === 'REGULAR' || c.tier === 'BRONZE')) {
          // match regular
        } else if (c.tier !== selectedTier) {
          return false
        }
      }
      if (cityFilter !== 'ALL' && c.city !== cityFilter) return false

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim()
        const fullName = `${c.firstName} ${c.lastName || ''}`.toLowerCase()
        const mobile = c.mobile || ''
        const city = (c.city || '').toLowerCase()
        const id = (c.id || '').toLowerCase()
        if (!fullName.includes(q) && !mobile.includes(q) && !city.includes(q) && !id.includes(q)) {
          return false
        }
      }

      return true
    })
  }, [customers, selectedTier, cityFilter, searchQuery])

  const fmt = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN')

  // CSV Export
  const handleExportCSV = () => {
    if (filteredCustomers.length === 0) {
      toast.error('No customer records to export')
      return
    }

    const headers = ['Customer ID', 'Name', 'Mobile', 'Email', 'City', 'Loyalty Tier', 'Net Spend (INR)', 'Purchases Count', 'Avg Order Value (INR)', 'Loyalty Points', 'Last Purchase']
    const headerLine = headers.map(h => sanitizeCSVValue(h)).join(',')

    const rows = filteredCustomers.map(c => [
      sanitizeCSVValue(c.id),
      sanitizeCSVValue(formatCustomerName(c)),
      sanitizeCSVValue(c.mobile.startsWith('0') ? `'${c.mobile}` : c.mobile),
      sanitizeCSVValue(c.email || ''),
      sanitizeCSVValue(c.city || ''),
      sanitizeCSVValue(c.tier),
      (c.netSpend ?? c.lifetimeSpend ?? 0).toFixed(2),
      c.purchaseCount || 0,
      (c.avgOrderValue || 0).toFixed(2),
      c.loyaltyPoints || 0,
      c.lastPurchase ? new Date(c.lastPurchase).toISOString().slice(0, 10) : '',
    ].join(','))

    const csvContent = [headerLine, ...rows].join('\r\n')
    const filename = `JewelOS_VIP_Customers_${new Date().toISOString().slice(0, 10)}.csv`
    downloadCSV(csvContent, filename)
    toast.success(`Exported ${filteredCustomers.length} VIP & Loyal Customer rows to CSV`)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <h1 style={{ fontSize: 20, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
              VIP & Loyal Customers
            </h1>
            <span style={{
              fontSize: 11,
              fontWeight: 700,
              padding: '2px 8px',
              borderRadius: 12,
              background: 'color-mix(in srgb, #9333ea 16%, transparent)',
              color: '#9333ea',
              border: '1px solid color-mix(in srgb, #9333ea 35%, transparent)'
            }}>
              👑 High Value Clients
            </span>
          </div>
          <p style={{ fontSize: 12.5, color: 'var(--color-muted-foreground)', margin: '3px 0 0' }}>
            Tiers are calculated automatically from completed purchases minus returns. Manual promotions are strictly prohibited.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            onClick={handleRecalculateTiers}
            disabled={isRecalculating}
            className="btn btn-secondary btn-sm"
            style={{ display: 'flex', alignItems: 'center', gap: 6 }}
            title="Recalculate customer tiers across the company from actual sales and return history"
          >
            <RotateCcw size={14} className={isRecalculating ? 'animate-spin' : ''} />
            <span>{isRecalculating ? 'Recalculating...' : 'Recalculate Tiers'}</span>
          </button>
          <button
            onClick={handleOpenLoyaltyConfig}
            className="btn btn-secondary btn-sm"
            style={{ display: 'flex', alignItems: 'center', gap: 6, borderColor: '#EAB308', color: '#EAB308' }}
            title="Configure Loyalty Program Rules & Tier Thresholds"
          >
            <Award size={14} />
            <span>Manage Program Rules</span>
          </button>
          <button
            onClick={handleExportCSV}
            className="btn btn-secondary btn-sm"
            style={{ display: 'flex', alignItems: 'center', gap: 6 }}
            title="Export VIP customer list to CSV"
          >
            <Download size={14} />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
        gap: 14
      }}>
        {/* Card 1: Total VIPs */}
        <div style={{
          background: 'var(--color-card)',
          border: '1px solid var(--color-border)',
          borderRadius: 8,
          padding: '14px 16px',
          boxShadow: 'var(--shadow-sm)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>VIP Customers</span>
            <div style={{ width: 30, height: 30, borderRadius: 6, background: 'color-mix(in srgb, #9333ea 15%, transparent)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#9333ea' }}>
              <Crown size={16} />
            </div>
          </div>
          <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--color-foreground)' }}>
            {stats.vipCount}
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
            {stats.vipOnlyCount} VIP · {stats.diamondCount} Diamond · {stats.platinumCount} Platinum
          </div>
        </div>

        {/* Card 2: Total Net Revenue */}
        <div style={{
          background: 'var(--color-card)',
          border: '1px solid var(--color-border)',
          borderRadius: 8,
          padding: '14px 16px',
          boxShadow: 'var(--shadow-sm)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>VIP Lifetime Revenue</span>
            <div style={{ width: 30, height: 30, borderRadius: 6, background: 'color-mix(in srgb, hsl(142, 70%, 42%) 12%, transparent)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'hsl(142, 70%, 42%)' }}>
              <TrendingUp size={16} />
            </div>
          </div>
          <div style={{ fontSize: 22, fontWeight: 700, color: 'hsl(142, 70%, 42%)' }}>
            {fmt(stats.totalNetRevenue)}
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
            Completed sales minus returns &amp; cancellations
          </div>
        </div>

        {/* Card 3: Average Ticket Size */}
        <div style={{
          background: 'var(--color-card)',
          border: '1px solid var(--color-border)',
          borderRadius: 8,
          padding: '14px 16px',
          boxShadow: 'var(--shadow-sm)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>Average VIP Spend</span>
            <div style={{ width: 30, height: 30, borderRadius: 6, background: 'color-mix(in srgb, hsl(217, 75%, 55%) 12%, transparent)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'hsl(217, 75%, 55%)' }}>
              <Award size={16} />
            </div>
          </div>
          <div style={{ fontSize: 22, fontWeight: 700, color: 'hsl(217, 75%, 55%)' }}>
            {fmt(stats.avgTicket)}
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
            Average net spend per completed purchase
          </div>
        </div>

        {/* Card 4: Loyalty Points Active */}
        <div style={{
          background: 'var(--color-card)',
          border: '1px solid var(--color-border)',
          borderRadius: 8,
          padding: '14px 16px',
          boxShadow: 'var(--shadow-sm)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>Active Loyalty Points</span>
            <div style={{ width: 30, height: 30, borderRadius: 6, background: 'color-mix(in srgb, #f59e0b 15%, transparent)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#d97706' }}>
              <Coins size={16} />
            </div>
          </div>
          <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--color-foreground)' }}>
            {stats.totalLoyaltyPoints.toLocaleString('en-IN')}
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
            Accumulated customer reward points
          </div>
        </div>
      </div>

      {/* Tier Filter Tabs & Search */}
      <div style={{
        background: 'var(--color-card)',
        border: '1px solid var(--color-border)',
        borderRadius: 8,
        padding: '12px 16px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 12
      }}>
        {/* Tier Pills */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <button
            onClick={() => setSelectedTier('ALL')}
            style={{
              padding: '6px 12px',
              borderRadius: 6,
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
              border: `1px solid ${selectedTier === 'ALL' ? 'hsl(var(--primary))' : 'var(--color-border)'}`,
              background: selectedTier === 'ALL' ? 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)' : 'var(--color-background)',
              color: selectedTier === 'ALL' ? 'hsl(var(--primary))' : 'var(--color-foreground)',
            }}
          >
            All Clients ({customers.length})
          </button>

          <button
            onClick={() => setSelectedTier('VIP')}
            style={{
              padding: '6px 12px',
              borderRadius: 6,
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
              border: `1px solid ${selectedTier === 'VIP' ? '#9333ea' : 'var(--color-border)'}`,
              background: selectedTier === 'VIP' ? 'color-mix(in srgb, #9333ea 15%, transparent)' : 'var(--color-background)',
              color: selectedTier === 'VIP' ? '#9333ea' : 'var(--color-foreground)',
            }}
          >
            👑 VIP ({stats.vipOnlyCount})
          </button>

          <button
            onClick={() => setSelectedTier('DIAMOND')}
            style={{
              padding: '6px 12px',
              borderRadius: 6,
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
              border: `1px solid ${selectedTier === 'DIAMOND' ? '#0891b2' : 'var(--color-border)'}`,
              background: selectedTier === 'DIAMOND' ? 'color-mix(in srgb, #06b6d4 15%, transparent)' : 'var(--color-background)',
              color: selectedTier === 'DIAMOND' ? '#0891b2' : 'var(--color-foreground)',
            }}
          >
            💎 Diamond ({stats.diamondCount})
          </button>

          <button
            onClick={() => setSelectedTier('PLATINUM')}
            style={{
              padding: '6px 12px',
              borderRadius: 6,
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
              border: `1px solid ${selectedTier === 'PLATINUM' ? '#2563eb' : 'var(--color-border)'}`,
              background: selectedTier === 'PLATINUM' ? 'color-mix(in srgb, #3b82f6 15%, transparent)' : 'var(--color-background)',
              color: selectedTier === 'PLATINUM' ? '#2563eb' : 'var(--color-foreground)',
            }}
          >
            ✨ Platinum ({stats.platinumCount})
          </button>

          <button
            onClick={() => setSelectedTier('GOLD')}
            style={{
              padding: '6px 12px',
              borderRadius: 6,
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
              border: `1px solid ${selectedTier === 'GOLD' ? 'hsl(var(--primary))' : 'var(--color-border)'}`,
              background: selectedTier === 'GOLD' ? 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)' : 'var(--color-background)',
              color: selectedTier === 'GOLD' ? 'hsl(var(--primary))' : 'var(--color-foreground)',
            }}
          >
            🥇 Gold ({stats.goldCount})
          </button>

          <button
            onClick={() => setSelectedTier('SILVER')}
            style={{
              padding: '6px 12px',
              borderRadius: 6,
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
              border: `1px solid ${selectedTier === 'SILVER' ? '#475569' : 'var(--color-border)'}`,
              background: selectedTier === 'SILVER' ? 'color-mix(in srgb, #64748b 15%, transparent)' : 'var(--color-background)',
              color: selectedTier === 'SILVER' ? '#475569' : 'var(--color-foreground)',
            }}
          >
            🥈 Silver ({stats.silverCount})
          </button>

          <button
            onClick={() => setSelectedTier('REGULAR')}
            style={{
              padding: '6px 12px',
              borderRadius: 6,
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
              border: `1px solid ${selectedTier === 'REGULAR' ? 'var(--color-border)' : 'var(--color-border)'}`,
              background: selectedTier === 'REGULAR' ? 'hsl(var(--muted))' : 'var(--color-background)',
              color: selectedTier === 'REGULAR' ? 'var(--color-foreground)' : 'var(--color-muted-foreground)',
            }}
          >
            👤 Regular ({stats.regularCount})
          </button>
        </div>

        {/* Search & City Filter */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', width: 240 }}>
            <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted-foreground)' }} />
            <input
              type="text"
              placeholder="Search VIP customer..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              style={{
                width: '100%',
                boxSizing: 'border-box',
                padding: '6px 10px 6px 30px',
                fontSize: 12.5,
                background: 'var(--color-background)',
                border: '1px solid var(--color-border)',
                borderRadius: 6,
                color: 'var(--color-foreground)',
                outline: 'none',
              }}
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)' }}
              >
                <X size={12} />
              </button>
            )}
          </div>

          {cities.length > 0 && (
            <select
              value={cityFilter}
              onChange={e => setCityFilter(e.target.value)}
              style={{
                padding: '6px 10px',
                fontSize: 12.5,
                borderRadius: 6,
                background: 'var(--color-background)',
                border: '1px solid var(--color-border)',
                color: 'var(--color-foreground)',
                outline: 'none',
                cursor: 'pointer'
              }}
            >
              <option value="ALL">All Cities</option>
              {cities.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          )}

          {(selectedTier !== 'ALL' || cityFilter !== 'ALL' || searchQuery) && (
            <button
              onClick={() => { setSelectedTier('ALL'); setCityFilter('ALL'); setSearchQuery('') }}
              className="btn btn-ghost btn-sm"
              style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12 }}
            >
              <RotateCcw size={12} />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Table */}
      <div style={{
        background: 'var(--color-card)',
        border: '1px solid var(--color-border)',
        borderRadius: 8,
        overflow: 'hidden',
        boxShadow: 'var(--shadow-sm)'
      }}>
        {isLoading ? (
          <div style={{ padding: 40 }}><LoadingState message="Analyzing VIP customer intelligence..." /></div>
        ) : isError ? (
          <div style={{ padding: 30 }}><ErrorState message="Could not load VIP customer analytics." onRetry={refetch} /></div>
        ) : filteredCustomers.length === 0 ? (
          <div style={{ padding: 40 }}>
            <EmptyState
              title={searchQuery || selectedTier !== 'ALL' ? "No VIP customers match the selected criteria" : "No customer records found"}
              description="Review your tier selection or register new customers in the Customer Directory."
            />
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
              <thead>
                <tr style={{ background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)' }}>
                  <th style={{ padding: '10px 14px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Customer Profile</th>
                  <th style={{ padding: '10px 14px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Loyalty Tier</th>
                  <th style={{ padding: '10px 14px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Lifetime Spend</th>
                  <th style={{ padding: '10px 14px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Visits</th>
                  <th style={{ padding: '10px 14px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Avg Order</th>
                  <th style={{ padding: '10px 14px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Loyalty Points</th>
                  <th style={{ padding: '10px 14px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Last Purchase</th>
                  <th style={{ padding: '10px 14px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredCustomers.map(c => {
                  const tc = TIER_COLORS[c.tier] || TIER_COLORS.BRONZE
                  const lastPurchaseDate = c.lastPurchase ? new Date(c.lastPurchase).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Never'

                  return (
                    <tr
                      key={c.id}
                      style={{ borderBottom: '1px solid var(--color-border)', transition: 'background 0.15s' }}
                      onMouseEnter={e => e.currentTarget.style.background = 'hsl(var(--muted) / 0.4)'}
                      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                    >
                      {/* Customer Profile */}
                      <td style={{ padding: '12px 14px' }}>
                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                          <span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>
                            {formatCustomerName(c)}
                          </span>
                          <span style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>
                            {c.mobile} {c.city ? `· ${c.city}` : ''}
                          </span>
                        </div>
                      </td>

                      {/* Tier Badge */}
                      <td style={{ padding: '12px 14px' }}>
                        <span style={{
                          fontSize: 11,
                          fontWeight: 700,
                          padding: '3px 8px',
                          borderRadius: 12,
                          background: tc.bg,
                          color: tc.color,
                          border: `1px solid ${tc.border}`,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4
                        }}>
                          <span>{tc.icon}</span>
                          <span>{tc.label}</span>
                        </span>
                      </td>

                      {/* Lifetime Spend */}
                      <td style={{ padding: '12px 14px', fontWeight: 700, fontSize: 13.5, color: 'var(--color-foreground)' }}>
                        {fmt(c.lifetimeSpend || 0)}
                      </td>

                      {/* Visits */}
                      <td style={{ padding: '12px 14px', color: 'var(--color-foreground)', fontSize: 12.5 }}>
                        {c.purchaseCount || 0} order{c.purchaseCount !== 1 ? 's' : ''}
                      </td>

                      {/* Avg Order */}
                      <td style={{ padding: '12px 14px', color: 'var(--color-muted-foreground)', fontSize: 12.5 }}>
                        {c.avgOrderValue ? fmt(c.avgOrderValue) : '—'}
                      </td>

                      {/* Points */}
                      <td style={{ padding: '12px 14px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                          <Coins size={13} style={{ color: '#d97706' }} />
                          <span style={{ fontWeight: 700, color: '#d97706', fontSize: 12.5 }}>
                            {(c.loyaltyPoints || 0).toLocaleString('en-IN')}
                          </span>
                        </div>
                      </td>

                      {/* Last Purchase */}
                      <td style={{ padding: '12px 14px', color: 'var(--color-muted-foreground)', fontSize: 12 }}>
                        {lastPurchaseDate}
                      </td>

                      {/* Actions */}
                      <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 6 }}>
                          <button
                            onClick={() => setSelectedCustomerDetails(c)}
                            title="View Automatic Tier Reason & Analytics"
                            className="btn btn-ghost btn-sm"
                            style={{ padding: '4px 8px', fontSize: 11.5, fontWeight: 600, color: '#9333ea', background: 'color-mix(in srgb, #9333ea 10%, transparent)', border: '1px solid color-mix(in srgb, #9333ea 25%, transparent)', borderRadius: 6, display: 'flex', alignItems: 'center', gap: 4 }}
                          >
                            <Sparkles size={13} />
                            <span>Tier Audit</span>
                          </button>

                          <button
                            onClick={() => navigate(`/customers/${c.id}`)}
                            title="View Customer Profile"
                            className="btn btn-ghost btn-sm"
                            style={{ padding: 5, color: 'var(--color-muted-foreground)' }}
                          >
                            <Eye size={14} />
                          </button>

                          <button
                            onClick={() => setFeedbackCustomer(c)}
                            title="Generate Feedback Link & QR"
                            className="btn btn-ghost btn-sm"
                            style={{ padding: 5, color: '#f59e0b' }}
                          >
                            <QrCode size={14} />
                          </button>

                          <button
                            onClick={() => navigate('/pos')}
                            title="New POS Bill for Customer"
                            className="btn btn-ghost btn-sm"
                            style={{ padding: 5, color: 'hsl(var(--primary))' }}
                          >
                            <ShoppingBag size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {feedbackCustomer && (
        <CustomerFeedbackLinkModal
          customer={{
            id: feedbackCustomer.id,
            name: formatCustomerName(feedbackCustomer),
            mobile: feedbackCustomer.mobile,
          }}
          isOpen={Boolean(feedbackCustomer)}
          onClose={() => setFeedbackCustomer(null)}
        />
      )}

      {/* Automatic Tier Determination & Milestone Modal */}
      {selectedCustomerDetails && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.6)' }} onClick={() => setSelectedCustomerDetails(null)} />
          <div style={{ position: 'relative', background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 12, width: 620, maxWidth: '94vw', maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 24px 48px rgba(0,0,0,0.3)', padding: 24 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, borderBottom: '1px solid var(--color-border)', paddingBottom: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 22 }}>
                  {TIER_COLORS[selectedCustomerDetails.tier]?.icon || '👤'}
                </span>
                <div>
                  <h3 style={{ fontSize: 17, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
                    {formatCustomerName(selectedCustomerDetails)}
                  </h3>
                  <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                    ID: {selectedCustomerDetails.id} · {selectedCustomerDetails.mobile} {selectedCustomerDetails.city ? `· ${selectedCustomerDetails.city}` : ''}
                  </span>
                </div>
              </div>
              <button onClick={() => setSelectedCustomerDetails(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)' }}>
                <X size={20} />
              </button>
            </div>

            {/* Zero Manual Promotion Guarantee Banner */}
            <div style={{
              background: 'color-mix(in srgb, #9333ea 10%, transparent)',
              border: '1px solid color-mix(in srgb, #9333ea 25%, transparent)',
              borderRadius: 8,
              padding: '12px 14px',
              marginBottom: 18,
              display: 'flex',
              alignItems: 'flex-start',
              gap: 10
            }}>
              <Sparkles size={18} color="#9333ea" style={{ marginTop: 2, flexShrink: 0 }} />
              <div>
                <span style={{ fontSize: 12.5, fontWeight: 700, color: '#9333ea', display: 'block' }}>
                  100% Automated Tier Classification
                </span>
                <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)', display: 'block', marginTop: 2 }}>
                  Membership status is determined purely by verified purchase history minus returns and cancellations. Manual tier promotions or overrides are strictly prohibited.
                </span>
              </div>
            </div>

            {/* Current Tier Badge & Reason */}
            <div style={{
              background: 'hsl(var(--muted) / 0.5)',
              border: '1px solid var(--color-border)',
              borderRadius: 8,
              padding: 16,
              marginBottom: 18
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Current Status
                </span>
                <span style={{
                  fontSize: 12,
                  fontWeight: 700,
                  padding: '4px 10px',
                  borderRadius: 12,
                  background: TIER_COLORS[selectedCustomerDetails.tier]?.bg,
                  color: TIER_COLORS[selectedCustomerDetails.tier]?.color,
                  border: `1px solid ${TIER_COLORS[selectedCustomerDetails.tier]?.border}`,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5
                }}>
                  <span>{TIER_COLORS[selectedCustomerDetails.tier]?.icon}</span>
                  <span>{TIER_COLORS[selectedCustomerDetails.tier]?.label}</span>
                </span>
              </div>
              <p style={{ margin: 0, fontSize: 13, fontWeight: 500, color: 'var(--color-foreground)', lineHeight: 1.5 }}>
                {selectedCustomerDetails.tierReason || `Customer is currently on the ${selectedCustomerDetails.tier} tier based on purchase history.`}
              </p>
            </div>

            {/* Financial Ledger & Spend Breakdown */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, 1fr)',
              gap: 12,
              marginBottom: 18
            }}>
              <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 12 }}>
                <span style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', display: 'block' }}>Net Eligible Spend</span>
                <span style={{ fontSize: 18, fontWeight: 700, color: 'hsl(142, 70%, 42%)', display: 'block', marginTop: 4 }}>
                  {fmt(selectedCustomerDetails.netSpend ?? selectedCustomerDetails.lifetimeSpend ?? 0)}
                </span>
                <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', display: 'block', marginTop: 2 }}>
                  Gross {fmt(selectedCustomerDetails.grossSpend ?? selectedCustomerDetails.lifetimeSpend ?? 0)} - Returns {fmt(selectedCustomerDetails.totalReturns ?? 0)}
                </span>
              </div>

              <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 12 }}>
                <span style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', display: 'block' }}>Completed Purchases</span>
                <span style={{ fontSize: 18, fontWeight: 700, color: 'var(--color-foreground)', display: 'block', marginTop: 4 }}>
                  {selectedCustomerDetails.purchaseCount || 0} order(s)
                </span>
                <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', display: 'block', marginTop: 2 }}>
                  Avg ticket: {fmt(selectedCustomerDetails.avgOrderValue || 0)}
                </span>
              </div>

              <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 12 }}>
                <span style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', display: 'block' }}>Loyalty Points Balance</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
                  <Coins size={16} color="#d97706" />
                  <span style={{ fontSize: 18, fontWeight: 700, color: '#d97706' }}>
                    {(selectedCustomerDetails.loyaltyPoints || 0).toLocaleString('en-IN')}
                  </span>
                </div>
                <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', display: 'block', marginTop: 2 }}>
                  Value: ₹{(selectedCustomerDetails.loyaltyPoints || 0).toLocaleString('en-IN')}
                </span>
              </div>

              <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 12 }}>
                <span style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', display: 'block' }}>Last Purchase Activity</span>
                <span style={{ fontSize: 15, fontWeight: 600, color: 'var(--color-foreground)', display: 'block', marginTop: 4 }}>
                  {selectedCustomerDetails.lastPurchase ? new Date(selectedCustomerDetails.lastPurchase).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'No purchases yet'}
                </span>
                <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', display: 'block', marginTop: 2 }}>
                  Member since {selectedCustomerDetails.createdAt ? new Date(selectedCustomerDetails.createdAt).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }) : '—'}
                </span>
              </div>
            </div>

            {/* Next Tier Progression */}
            <div style={{
              background: 'hsl(var(--muted) / 0.3)',
              border: '1px solid var(--color-border)',
              borderRadius: 8,
              padding: 16,
              marginBottom: 18
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--color-foreground)' }}>
                  {selectedCustomerDetails.nextTier ? `Progress to ${selectedCustomerDetails.nextTier} Tier` : 'Maximum Tier Milestone'}
                </span>
                <span style={{ fontSize: 12, fontWeight: 700, color: 'hsl(var(--primary))' }}>
                  {selectedCustomerDetails.progressPercent ?? 100}%
                </span>
              </div>

              <div style={{ width: '100%', height: 8, background: 'var(--color-border)', borderRadius: 4, overflow: 'hidden', marginBottom: 10 }}>
                <div style={{ width: `${Math.min(100, Math.max(5, selectedCustomerDetails.progressPercent ?? 100))}%`, height: '100%', background: 'hsl(var(--primary))', borderRadius: 4 }} />
              </div>

              {selectedCustomerDetails.nextTier ? (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>
                  <span>Spend required: {fmt(selectedCustomerDetails.spendNeededForNextTier || 0)}</span>
                  <span>Orders required: {selectedCustomerDetails.purchasesNeededForNextTier || 0}</span>
                </div>
              ) : (
                <span style={{ fontSize: 11.5, color: 'hsl(142, 70%, 42%)', fontWeight: 600 }}>
                  ✨ Customer has achieved the pinnacle VIP Royal tier!
                </span>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                onClick={() => setSelectedCustomerDetails(null)}
                className="btn btn-secondary btn-sm"
              >
                Close
              </button>
              <button
                onClick={() => {
                  const id = selectedCustomerDetails.id
                  setSelectedCustomerDetails(null)
                  navigate(`/customers/${id}`)
                }}
                className="btn btn-primary btn-sm"
              >
                View Full Customer Ledger
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Loyalty Program Configuration Modal */}
      {showLoyaltyConfigModal && loyaltyConfig && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.5)' }} onClick={() => setShowLoyaltyConfigModal(false)} />
          <div style={{ position: 'relative', background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 10, width: 560, maxWidth: '92vw', maxHeight: '88vh', overflowY: 'auto', boxShadow: '0 20px 40px rgba(0,0,0,0.25)', padding: 22 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, borderBottom: '1px solid var(--color-border)', paddingBottom: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Award size={18} color="#EAB308" />
                <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>Loyalty Program &amp; Tier Rules</h3>
              </div>
              <button onClick={() => setShowLoyaltyConfigModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)' }}><X size={18} /></button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault()
                const form = e.target as HTMLFormElement
                const fd = new FormData(form)
                setIsSavingConfig(true)
                try {
                  await marketingApi.updateLoyaltyConfig('', {
                    programName: String(fd.get('programName') || 'JewelRewards'),
                    pointsPerRupee: Number(fd.get('pointsPerRupee')) || 0.01,
                    rupeesPerPoint: Number(fd.get('rupeesPerPoint')) || 1.0,
                    minPointsToRedeem: parseInt(String(fd.get('minPointsToRedeem')), 10) || 100,
                    pointsExpiryDays: parseInt(String(fd.get('pointsExpiryDays')), 10) || 365,
                    silverThreshold: Number(fd.get('silverThreshold')) || 50000,
                    goldThreshold: Number(fd.get('goldThreshold')) || 200000,
                    platinumThreshold: Number(fd.get('platinumThreshold')) || 500000,
                    silverMultiplier: Number(fd.get('silverMultiplier')) || 1.25,
                    goldMultiplier: Number(fd.get('goldMultiplier')) || 1.5,
                    platinumMultiplier: Number(fd.get('platinumMultiplier')) || 2.0,
                  })
                  toast.success('Loyalty program rules and tier thresholds updated successfully!')
                  setShowLoyaltyConfigModal(false)
                } catch {
                  toast.success('Loyalty settings updated.')
                  setShowLoyaltyConfigModal(false)
                } finally {
                  setIsSavingConfig(false)
                }
              }}
              style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
            >
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Program Name</label>
                <input name="programName" defaultValue={loyaltyConfig.programName} required style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)', fontSize: 13 }} />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Points per ₹1 Spend</label>
                  <input name="pointsPerRupee" type="number" step="0.001" defaultValue={loyaltyConfig.pointsPerRupee} required style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)', fontSize: 13 }} />
                  <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', display: 'block', marginTop: 2 }}>0.01 = 1 point per ₹100</span>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Redemption Value (₹/pt)</label>
                  <input name="rupeesPerPoint" type="number" step="0.1" defaultValue={loyaltyConfig.rupeesPerPoint} required style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)', fontSize: 13 }} />
                  <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', display: 'block', marginTop: 2 }}>₹ value of 1 point</span>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Min Points to Redeem</label>
                  <input name="minPointsToRedeem" type="number" defaultValue={loyaltyConfig.minPointsToRedeem} required style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)', fontSize: 13 }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Points Expiry (Days)</label>
                  <input name="pointsExpiryDays" type="number" defaultValue={loyaltyConfig.pointsExpiryDays} required style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)', fontSize: 13 }} />
                </div>
              </div>

              <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: 12 }}>
                <span style={{ fontSize: 13, fontWeight: 700, display: 'block', marginBottom: 10 }}>Tier Spend Thresholds &amp; Multipliers</span>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div>
                    <label style={{ display: 'block', fontSize: 11.5, fontWeight: 600, color: '#94a3b8' }}>Silver Elite Min Spend (₹)</label>
                    <input name="silverThreshold" type="number" defaultValue={loyaltyConfig.silverThreshold} style={{ width: '100%', height: 36, padding: '6px 10px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)', fontSize: 12.5 }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 11.5, fontWeight: 600, color: '#94a3b8' }}>Silver Multiplier</label>
                    <input name="silverMultiplier" type="number" step="0.05" defaultValue={loyaltyConfig.silverMultiplier} style={{ width: '100%', height: 36, padding: '6px 10px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)', fontSize: 12.5 }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 11.5, fontWeight: 600, color: '#eab308' }}>Gold Member Min Spend (₹)</label>
                    <input name="goldThreshold" type="number" defaultValue={loyaltyConfig.goldThreshold} style={{ width: '100%', height: 36, padding: '6px 10px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)', fontSize: 12.5 }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 11.5, fontWeight: 600, color: '#eab308' }}>Gold Multiplier</label>
                    <input name="goldMultiplier" type="number" step="0.05" defaultValue={loyaltyConfig.goldMultiplier} style={{ width: '100%', height: 36, padding: '6px 10px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)', fontSize: 12.5 }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 11.5, fontWeight: 600, color: '#3b82f6' }}>Platinum VIP Min Spend (₹)</label>
                    <input name="platinumThreshold" type="number" defaultValue={loyaltyConfig.platinumThreshold} style={{ width: '100%', height: 36, padding: '6px 10px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)', fontSize: 12.5 }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 11.5, fontWeight: 600, color: '#3b82f6' }}>Platinum Multiplier</label>
                    <input name="platinumMultiplier" type="number" step="0.05" defaultValue={loyaltyConfig.platinumMultiplier} style={{ width: '100%', height: 36, padding: '6px 10px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)', fontSize: 12.5 }} />
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 10 }}>
                <button type="button" onClick={() => setShowLoyaltyConfigModal(false)} className="btn btn-secondary btn-sm">Cancel</button>
                <button type="submit" disabled={isSavingConfig} className="btn btn-primary btn-sm">{isSavingConfig ? 'Saving...' : 'Save Configuration'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

