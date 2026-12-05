import React, { useState } from 'react'
import {
  Search,
  Plus,
  Edit2,
  Eye,
  Filter,
  X,
  RefreshCw,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Tag,
  ToggleLeft,
  ToggleRight,
  AlertTriangle,
  Layers,
  PackagePlus,
  Coins,
  Wrench,
  Package,
  Sparkles,
} from 'lucide-react'
import {
  type Product,
  type ProductsQueryParams,
  METALS,
  PURITIES,
  useProducts,
  useProductCategories,
  useToggleProductStatus,
} from '@/api/productApi'
import { ReadyMadeProductMasterForm } from '@/components/ReadyMadeProductMasterForm'
import { LooseProductMasterForm } from '@/components/LooseProductMasterForm'
import { ProductDetailsModal } from '@/components/ProductDetailsModal'
import { ReadyMadeJewelleryStockEntryForm } from '@/components/ReadyMadeJewelleryStockEntryForm'
import { QuickGenericItemForm, type GenericMaterialCategory } from '@/components/QuickGenericItemForm'
import { StickyTableContainer } from '@/components/ui/StickyTableContainer'
import {
  formatMetalAndPurity,
  formatPurity,
  normalizeMetalType,
  cleanMetadataSuffix,
} from '@/utils/metalPurity'

const TH: React.CSSProperties = {
  textAlign: 'left',
  padding: '12px 14px',
  fontSize: 11.5,
  fontWeight: 600,
  textTransform: 'uppercase',
  letterSpacing: '0.04em',
  color: 'var(--color-muted-foreground)',
  background: 'hsl(var(--muted))',
  borderBottom: '1px solid var(--color-border)',
  whiteSpace: 'nowrap',
  userSelect: 'none',
  position: 'sticky',
  top: 0,
  zIndex: 10,
}

const TD: React.CSSProperties = {
  padding: '12px 14px',
  fontSize: 13,
  color: 'var(--color-foreground)',
  borderBottom: '1px solid var(--color-border)',
  verticalAlign: 'middle',
  whiteSpace: 'nowrap',
}

const MATERIAL_CATEGORIES: Array<{
  id: 'ALL' | GenericMaterialCategory | 'DIAMOND' | 'GEMSTONE'
  label: string
  icon: string
  color: string
}> = [
  { id: 'ALL', label: 'All Material Masters', icon: '📦', color: '#64748b' },
  { id: 'GOLD_BULLION', label: 'Loose Gold Bullion', icon: '🟡', color: '#eab308' },
  { id: 'SILVER_BULLION', label: 'Loose Silver Bullion', icon: '⚪', color: '#94a3b8' },
  { id: 'PLATINUM_BULLION', label: 'Loose Platinum Bullion', icon: '🔘', color: '#a855f7' },
  { id: 'DIAMOND', label: 'Loose Diamonds', icon: '💎', color: '#38bdf8' },
  { id: 'GEMSTONE', label: 'Loose Gemstones', icon: '💠', color: '#ec4899' },
  { id: 'RAW_MATERIAL', label: 'Workshop Raw Materials', icon: '🔧', color: '#10b981' },
  { id: 'CONSUMABLE', label: 'Consumables & Supplies', icon: '🧪', color: '#6366f1' },
]

export function Products() {
  // Master Management Section State: Product Masters (Finished Jewellery) vs Material Masters (Bullion & Workshop Raw Materials)
  const [activeSection, setActiveSection] = useState<'PRODUCT_MASTERS' | 'MATERIAL_MASTERS'>('PRODUCT_MASTERS')
  const [materialCategoryFilter, setMaterialCategoryFilter] = useState<'ALL' | GenericMaterialCategory | 'DIAMOND' | 'GEMSTONE'>('ALL')

  // Query parameters state
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(25)
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('All')
  const [metalFilter, setMetalFilter] = useState('All')
  const [purityFilter, setPurityFilter] = useState('All')
  const [statusFilter, setStatusFilter] = useState('All')
  const [sortBy, setSortBy] = useState<'createdAt' | 'sku' | 'name' | 'sellingPrice' | 'grossWeight'>('createdAt')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')

  // UI modal state
  const [isFilterOpen, setIsFilterOpen] = useState(false)
  const [isReadyMadeModalOpen, setReadyMadeModalOpen] = useState(false)
  const [isLooseModalOpen, setLooseModalOpen] = useState(false)
  const [isInwardModalOpen, setInwardModalOpen] = useState(false)
  const [inwardProduct, setInwardProduct] = useState<Product | null>(null)
  const [isMaterialInwardModalOpen, setMaterialInwardModalOpen] = useState(false)
  const [inwardMaterial, setInwardMaterial] = useState<Product | null>(null)
  const [inwardMaterialCategory, setInwardMaterialCategory] = useState<GenericMaterialCategory>('GOLD_BULLION')
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null)
  const [viewingProduct, setViewingProduct] = useState<Product | null>(null)
  const [toastMessage, setToastMessage] = useState<string | null>(null)

  // Fetch live products scoped by section
  const queryParams: ProductsQueryParams = {
    page,
    limit,
    search: search.trim() || undefined,
    masterType: activeSection === 'PRODUCT_MASTERS' ? 'PRODUCT' : 'MATERIAL',
    productType:
      activeSection === 'MATERIAL_MASTERS' && materialCategoryFilter !== 'ALL'
        ? materialCategoryFilter
        : undefined,
    categoryId: categoryFilter !== 'All' ? categoryFilter : undefined,
    metalType: metalFilter !== 'All' ? metalFilter : undefined,
    purity: purityFilter !== 'All' ? purityFilter : undefined,
    status: statusFilter !== 'All' ? statusFilter : undefined,
    sortBy,
    sortOrder,
  }

  const { data, isLoading, isError, error, refetch, isFetching } = useProducts(queryParams)
  const { data: categories = [] } = useProductCategories()
  const toggleStatusMutation = useToggleProductStatus()

  const products = data?.items || []
  const meta = data?.meta || { page: 1, limit: 25, total: 0, totalPages: 1 }

  // Handlers
  const handleSwitchSection = (section: 'PRODUCT_MASTERS' | 'MATERIAL_MASTERS') => {
    setActiveSection(section)
    setPage(1)
    setSearch('')
    setCategoryFilter('All')
    setMetalFilter('All')
    setPurityFilter('All')
    setStatusFilter('All')
  }

  const handleSort = (field: typeof sortBy) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')
    } else {
      setSortBy(field)
      setSortOrder('asc')
    }
    setPage(1)
  }

  const handleAddNewReadyMade = () => {
    setSelectedProduct(null)
    setReadyMadeModalOpen(true)
  }

  const handleAddNewLoose = () => {
    setSelectedProduct(null)
    setLooseModalOpen(true)
  }

  const handleEdit = (product: Product) => {
    setSelectedProduct(product)
    const isLoose = [
      'GOLD_BULLION',
      'SILVER_BULLION',
      'PLATINUM_BULLION',
      'DIAMOND',
      'GEMSTONE',
      'RAW_MATERIAL',
      'CONSUMABLE',
    ].includes(product.productType || '')
    if (isLoose) {
      setLooseModalOpen(true)
    } else {
      setReadyMadeModalOpen(true)
    }
  }

  const handleToggleStatus = async (product: Product) => {
    try {
      const updated = await toggleStatusMutation.mutateAsync(product.id)
      showToast(`Master ${updated.sku} marked as ${updated.status}.`)
    } catch (err: any) {
      showToast(err.message || 'Failed to toggle master status.')
    }
  }

  const handleClearFilters = () => {
    setSearch('')
    setCategoryFilter('All')
    setMetalFilter('All')
    setPurityFilter('All')
    setStatusFilter('All')
    setMaterialCategoryFilter('ALL')
    setPage(1)
  }

  const showToast = (msg: string) => {
    setToastMessage(msg)
    setTimeout(() => setToastMessage(null), 4000)
  }

  const renderSortIndicator = (field: typeof sortBy) => {
    if (sortBy !== field) {
      return <ArrowUpDown size={12} style={{ opacity: 0.35, marginLeft: 4 }} />
    }
    return sortOrder === 'asc' ? (
      <ArrowUp size={12} style={{ color: 'hsl(var(--primary))', marginLeft: 4 }} />
    ) : (
      <ArrowDown size={12} style={{ color: 'hsl(var(--primary))', marginLeft: 4 }} />
    )
  }

  const formatMaterialCategoryName = (pt?: string | null) => {
    if (!pt) return 'General Raw Material'
    switch (pt) {
      case 'GOLD_BULLION':
        return 'Loose Gold Bullion'
      case 'SILVER_BULLION':
        return 'Loose Silver Bullion'
      case 'PLATINUM_BULLION':
        return 'Loose Platinum Bullion'
      case 'DIAMOND':
        return 'Loose Diamond'
      case 'GEMSTONE':
        return 'Loose Gemstone'
      case 'RAW_MATERIAL':
        return 'Workshop Raw Material'
      case 'CONSUMABLE':
        return 'Consumable & Supply'
      default:
        return pt
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Toast Alert */}
      {toastMessage && (
        <div
          style={{
            position: 'fixed',
            top: 20,
            right: 20,
            zIndex: 1000,
            background: 'var(--color-card, #ffffff)',
            color: 'var(--color-foreground, #111827)',
            padding: '12px 20px',
            borderRadius: 8,
            boxShadow: '0 8px 30px rgba(0,0,0,0.15)',
            border: '1px solid var(--color-border)',
            borderLeft: '4px solid hsl(var(--primary))',
            fontSize: 13.5,
            fontWeight: 500,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <span>{toastMessage}</span>
          <button
            onClick={() => setToastMessage(null)}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)' }}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Page Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 14 }}>
        <div>
          <h1 style={{ fontSize: 20, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
            {activeSection === 'PRODUCT_MASTERS' ? 'Product Masters' : 'Material Masters'}
          </h1>
          <p style={{ fontSize: 12.5, color: 'var(--color-muted-foreground)', margin: '2px 0 0' }}>
            {activeSection === 'PRODUCT_MASTERS'
              ? 'Central jewellery catalogue, design definitions, weight matrices, making charges, and retail prices'
              : 'Master catalogue for bullion bars, raw metals, casting grains, alloy elements, and workshop consumables'}
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            onClick={() => refetch()}
            className="btn btn-secondary btn-sm"
            style={{ display: 'flex', gap: 6, alignItems: 'center' }}
            title="Refresh Catalogue"
          >
            <RefreshCw size={14} className={isFetching ? 'spin' : ''} />
          </button>

          <button
            type="button"
            onClick={() => setIsFilterOpen(!isFilterOpen)}
            className={`btn btn-${isFilterOpen ? 'primary' : 'secondary'} btn-sm`}
            style={{ display: 'flex', gap: 6, alignItems: 'center' }}
          >
            <Filter size={14} /> Filters
          </button>

          <button
            type="button"
            onClick={handleAddNewReadyMade}
            className="btn btn-primary btn-sm"
            style={{
              display: 'flex',
              gap: 6,
              alignItems: 'center',
              background: '#eab308',
              borderColor: '#eab308',
              color: '#000',
              fontWeight: 700,
            }}
          >
            <Plus size={14} /> + Add Ready-Made Product Master
          </button>

          <button
            type="button"
            onClick={handleAddNewLoose}
            className="btn btn-secondary btn-sm"
            style={{
              display: 'flex',
              gap: 6,
              alignItems: 'center',
              borderColor: '#38bdf8',
              color: '#38bdf8',
              fontWeight: 600,
            }}
          >
            <Plus size={14} /> + Add Loose Product Master
          </button>

          <button
            type="button"
            onClick={() => {
              setInwardProduct(null)
              setInwardModalOpen(true)
            }}
            className="btn btn-secondary btn-sm"
            style={{
              display: 'flex',
              gap: 6,
              alignItems: 'center',
              fontWeight: 600,
            }}
          >
            <PackagePlus size={14} /> Inward Finished Stock
          </button>

          {activeSection === 'MATERIAL_MASTERS' && (
            <button
              type="button"
              onClick={() => {
                setInwardMaterialCategory(
                  materialCategoryFilter !== 'ALL' && materialCategoryFilter !== 'DIAMOND' && materialCategoryFilter !== 'GEMSTONE'
                    ? (materialCategoryFilter as any)
                    : 'GOLD_BULLION'
                )
                setMaterialInwardModalOpen(true)
              }}
              className="btn btn-primary btn-sm"
              style={{
                display: 'flex',
                gap: 6,
                alignItems: 'center',
                background: '#3b82f6',
                borderColor: '#3b82f6',
                color: '#fff',
                fontWeight: 600,
              }}
            >
              <PackagePlus size={14} /> Inward Material Stock
            </button>
          )}
        </div>
      </div>

      {/* Top Section Nav Tabs */}
      <div
        style={{
          display: 'flex',
          gap: 8,
          background: 'var(--color-card)',
          padding: '6px 8px',
          borderRadius: 8,
          border: '1px solid var(--color-border)',
          width: 'fit-content',
        }}
      >
        <button
          type="button"
          onClick={() => handleSwitchSection('PRODUCT_MASTERS')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '7px 16px',
            borderRadius: 6,
            fontSize: 13,
            fontWeight: activeSection === 'PRODUCT_MASTERS' ? 700 : 500,
            cursor: 'pointer',
            border: activeSection === 'PRODUCT_MASTERS' ? '1.5px solid hsl(var(--primary))' : '1px solid transparent',
            background:
              activeSection === 'PRODUCT_MASTERS'
                ? 'hsl(var(--primary) / 0.15)'
                : 'transparent',
            color:
              activeSection === 'PRODUCT_MASTERS'
                ? 'hsl(var(--primary))'
                : 'var(--color-muted-foreground)',
            transition: 'all 0.15s ease',
          }}
        >
          <Sparkles size={15} />
          <span>Product Masters (Finished Jewellery)</span>
        </button>

        <button
          type="button"
          onClick={() => handleSwitchSection('MATERIAL_MASTERS')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '7px 16px',
            borderRadius: 6,
            fontSize: 13,
            fontWeight: activeSection === 'MATERIAL_MASTERS' ? 700 : 500,
            cursor: 'pointer',
            border: activeSection === 'MATERIAL_MASTERS' ? '1.5px solid #3b82f6' : '1px solid transparent',
            background:
              activeSection === 'MATERIAL_MASTERS'
                ? 'rgba(59, 130, 246, 0.15)'
                : 'transparent',
            color:
              activeSection === 'MATERIAL_MASTERS'
                ? '#3b82f6'
                : 'var(--color-muted-foreground)',
            transition: 'all 0.15s ease',
          }}
        >
          <Coins size={15} />
          <span>Material Masters (Bullion & Workshop Supplies)</span>
        </button>
      </div>

      {/* Material Master Category Chips (When on Material Masters section) */}
      {activeSection === 'MATERIAL_MASTERS' && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          {MATERIAL_CATEGORIES.map((cat) => {
            const isSelected = materialCategoryFilter === cat.id
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setMaterialCategoryFilter(cat.id)
                  setPage(1)
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '5px 12px',
                  borderRadius: 20,
                  fontSize: 12,
                  fontWeight: isSelected ? 700 : 500,
                  cursor: 'pointer',
                  border: isSelected ? `1.5px solid ${cat.color}` : '1px solid var(--color-border)',
                  background: isSelected ? `color-mix(in srgb, ${cat.color} 15%, transparent)` : 'var(--color-card)',
                  color: isSelected ? cat.color : 'var(--color-foreground)',
                  transition: 'all 0.15s ease',
                }}
              >
                <span>{cat.icon}</span>
                <span>{cat.label}</span>
              </button>
            )
          })}
        </div>
      )}

      {/* Main Container */}
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        {/* Search & Meta Toolbar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'var(--color-card)',
            border: '1px solid var(--color-border)',
            borderRadius: '6px 6px 0 0',
            padding: '12px 16px',
            borderBottom: 'none',
          }}
        >
          <div style={{ position: 'relative', width: 340 }}>
            <Search
              size={15}
              style={{
                position: 'absolute',
                left: 10,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--color-muted-foreground)',
              }}
            />
            <input
              type="text"
              placeholder={
                activeSection === 'PRODUCT_MASTERS'
                  ? 'Search by SKU, name, collection, brand...'
                  : 'Search by material code, name, grade, purity...'
              }
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              style={{
                width: '100%',
                boxSizing: 'border-box',
                padding: '7px 10px 7px 32px',
                fontSize: 13,
                border: '1px solid var(--color-border)',
                borderRadius: 5,
                outline: 'none',
                fontFamily: 'inherit',
                color: 'var(--color-foreground)',
                background: 'var(--color-input, #ffffff)',
              }}
            />
            {search && (
              <button
                onClick={() => setSearch('')}
                style={{
                  position: 'absolute',
                  right: 8,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  color: 'var(--color-muted-foreground)',
                }}
              >
                <X size={13} />
              </button>
            )}
          </div>

          <div style={{ fontSize: 12.5, color: 'var(--color-muted-foreground)', display: 'flex', gap: 16 }}>
            <span>
              Total {activeSection === 'PRODUCT_MASTERS' ? 'Products' : 'Materials'}:{' '}
              <strong style={{ color: 'var(--color-foreground)' }}>{meta.total}</strong>
            </span>
            <span>
              Page <strong style={{ color: 'var(--color-foreground)' }}>{meta.page}</strong> of{' '}
              <strong style={{ color: 'var(--color-foreground)' }}>{meta.totalPages}</strong>
            </span>
          </div>
        </div>

        {/* Collapsible Filter Bar */}
        {isFilterOpen && (
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 12,
              alignItems: 'center',
              padding: '12px 16px',
              background: 'hsl(var(--muted) / 0.5)',
              border: '1px solid var(--color-border)',
              borderBottom: 'none',
            }}
          >
            {activeSection === 'PRODUCT_MASTERS' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)' }}>Category:</label>
                <select
                  value={categoryFilter}
                  onChange={(e) => {
                    setCategoryFilter(e.target.value)
                    setPage(1)
                  }}
                  style={{
                    padding: '5px 8px',
                    fontSize: 12,
                    borderRadius: 4,
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-card)',
                    color: 'var(--color-foreground)',
                    outline: 'none',
                  }}
                >
                  <option value="All">All Categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)' }}>Metal:</label>
              <select
                value={metalFilter}
                onChange={(e) => {
                  setMetalFilter(e.target.value)
                  setPage(1)
                }}
                style={{
                  padding: '5px 8px',
                  fontSize: 12,
                  borderRadius: 4,
                  border: '1px solid var(--color-border)',
                  background: 'var(--color-card)',
                  color: 'var(--color-foreground)',
                  outline: 'none',
                }}
              >
                <option value="All">All Metals</option>
                {METALS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)' }}>Purity:</label>
              <select
                value={purityFilter}
                onChange={(e) => {
                  setPurityFilter(e.target.value)
                  setPage(1)
                }}
                style={{
                  padding: '5px 8px',
                  fontSize: 12,
                  borderRadius: 4,
                  border: '1px solid var(--color-border)',
                  background: 'var(--color-card)',
                  color: 'var(--color-foreground)',
                  outline: 'none',
                }}
              >
                <option value="All">All Purities</option>
                {PURITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)' }}>Status:</label>
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value)
                  setPage(1)
                }}
                style={{
                  padding: '5px 8px',
                  fontSize: 12,
                  borderRadius: 4,
                  border: '1px solid var(--color-border)',
                  background: 'var(--color-card)',
                  color: 'var(--color-foreground)',
                  outline: 'none',
                }}
              >
                <option value="All">All Statuses</option>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
                <option value="DISCONTINUED">Discontinued</option>
              </select>
            </div>

            <button
              onClick={handleClearFilters}
              style={{
                marginLeft: 'auto',
                fontSize: 12,
                color: 'var(--color-muted-foreground)',
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 4,
              }}
            >
              <X size={13} /> Reset Filters
            </button>
          </div>
        )}

        {/* Table Container with Sticky Horizontal Scrollbar */}
        <div
          data-testid="products-table-region"
          style={{
            background: 'var(--color-card)',
            border: '1px solid var(--color-border)',
            borderTop: isFilterOpen ? 'none' : '1px solid var(--color-border)',
            borderRadius: meta.totalPages > 1 ? 0 : '0 0 6px 6px',
            overflow: 'hidden',
            position: 'relative',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <StickyTableContainer
            maxHeight="none"
            scrollbarLabel={activeSection === 'PRODUCT_MASTERS' ? 'Product Master horizontal scrollbar' : 'Material Master horizontal scrollbar'}
            hideNativeScrollbar
            style={{ border: 'none', borderRadius: 0, background: 'transparent' }}
          >
            <table style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'collapse' }}>
              <thead>
                {activeSection === 'PRODUCT_MASTERS' ? (
                  <tr>
                    <th
                      style={{ ...TH, cursor: 'pointer' }}
                      onClick={() => handleSort('sku')}
                      title="Sort by SKU"
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                        SKU {renderSortIndicator('sku')}
                      </span>
                    </th>
                    <th
                      style={{ ...TH, cursor: 'pointer' }}
                      onClick={() => handleSort('name')}
                      title="Sort by Name"
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                        Product Name {renderSortIndicator('name')}
                      </span>
                    </th>
                    <th style={TH}>Article Type</th>
                    <th style={TH}>Metal Type</th>
                    <th style={TH}>Purity</th>
                    <th
                      style={{ ...TH, cursor: 'pointer' }}
                      onClick={() => handleSort('grossWeight')}
                      title="Sort by Gross Weight"
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                        Gross Weight {renderSortIndicator('grossWeight')}
                      </span>
                    </th>
                    <th style={TH}>Net Weight</th>
                    <th style={TH}>Stone Weight</th>
                    <th style={TH}>Making Charges</th>
                    <th
                      style={{ ...TH, cursor: 'pointer' }}
                      onClick={() => handleSort('sellingPrice')}
                      title="Sort by Retail Price"
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                        Retail Price {renderSortIndicator('sellingPrice')}
                      </span>
                    </th>
                    <th style={TH}>Status</th>
                    <th style={{ ...TH, textAlign: 'right' }}>Actions</th>
                  </tr>
                ) : (
                  <tr>
                    <th
                      style={{ ...TH, cursor: 'pointer' }}
                      onClick={() => handleSort('sku')}
                      title="Sort by SKU"
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                        SKU {renderSortIndicator('sku')}
                      </span>
                    </th>
                    <th
                      style={{ ...TH, cursor: 'pointer' }}
                      onClick={() => handleSort('name')}
                      title="Sort by Name"
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                        Product Name {renderSortIndicator('name')}
                      </span>
                    </th>
                    <th style={TH}>Material Type</th>
                    <th style={TH}>Metal / Stone Type</th>
                    <th style={TH}>Purity or Grade</th>
                    <th style={TH}>Shape</th>
                    <th style={TH}>Unit of Measurement</th>
                    <th
                      style={{ ...TH, cursor: 'pointer' }}
                      onClick={() => handleSort('costPrice')}
                      title="Sort by Standard Purchase Price"
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                        Standard Purchase Price {renderSortIndicator('costPrice')}
                      </span>
                    </th>
                    <th
                      style={{ ...TH, cursor: 'pointer' }}
                      onClick={() => handleSort('sellingPrice')}
                      title="Sort by Suggested Selling Price"
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                        Suggested Selling Price {renderSortIndicator('sellingPrice')}
                      </span>
                    </th>
                    <th style={TH}>Status</th>
                    <th style={{ ...TH, textAlign: 'right' }}>Actions</th>
                  </tr>
                )}
              </thead>
              <tbody>
                {isLoading ? (
                  <tr>
                    <td colSpan={activeSection === 'PRODUCT_MASTERS' ? 12 : 11} style={{ padding: '48px 0', textAlign: 'center' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, color: 'var(--color-muted-foreground)' }}>
                        <RefreshCw size={24} className="spin" />
                        <span style={{ fontSize: 13 }}>Loading master records...</span>
                      </div>
                    </td>
                  </tr>
                ) : isError ? (
                  <tr>
                    <td colSpan={activeSection === 'PRODUCT_MASTERS' ? 12 : 11} style={{ padding: '36px 0', textAlign: 'center' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, color: '#dc2626' }}>
                        <AlertTriangle size={24} />
                        <span style={{ fontSize: 13.5, fontWeight: 500 }}>
                          {(error as any)?.message || 'Failed to load master catalogue from database.'}
                        </span>
                        <button
                          onClick={() => refetch()}
                          className="btn btn-secondary btn-sm"
                          style={{ marginTop: 6 }}
                        >
                          Retry
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : products.length === 0 ? (
                  <tr>
                    <td colSpan={activeSection === 'PRODUCT_MASTERS' ? 12 : 11} style={{ padding: '48px 0', textAlign: 'center' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, color: 'var(--color-muted-foreground)' }}>
                        <Tag size={28} style={{ opacity: 0.4 }} />
                        <span style={{ fontSize: 14, fontWeight: 500 }}>
                          No {activeSection === 'PRODUCT_MASTERS' ? 'product' : 'material'} masters found
                        </span>
                        <span style={{ fontSize: 12.5 }}>
                          {search || categoryFilter !== 'All' || statusFilter !== 'All'
                            ? 'Try adjusting your search query or clearing active filters.'
                            : activeSection === 'PRODUCT_MASTERS'
                            ? 'Your finished jewellery catalogue is empty. Click "+ Add Ready-Made Product Master" above to create your first design.'
                            : 'Your material master catalogue is empty. Click "+ Add Loose Product Master" or inward raw materials.'}
                        </span>
                        {(search || categoryFilter !== 'All' || statusFilter !== 'All') && (
                          <button
                            onClick={handleClearFilters}
                            className="btn btn-secondary btn-sm"
                            style={{ marginTop: 6 }}
                          >
                            Clear Filters
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  products.map((p) => {
                    const gross = Number(p.grossWeight || 0).toFixed(3)
                    const net = Number(p.netWeight || 0).toFixed(3)
                    const price = Number(p.sellingPrice || 0)
                    const cost = Number(p.costPrice || 0)

                    return (
                      <tr
                        key={p.id}
                        onClick={() => setViewingProduct(p)}
                        style={{ cursor: 'pointer', transition: 'background 0.15s' }}
                        onMouseEnter={(e) =>
                          (e.currentTarget.style.background = 'color-mix(in srgb, hsl(var(--primary)) 6%, transparent)')
                        }
                        onMouseLeave={(e) => (e.currentTarget.style.background = '')}
                      >
                        <td style={{ ...TD, fontWeight: 600, color: 'hsl(var(--primary))' }}>
                          {p.sku}
                        </td>
                        <td style={{ ...TD }}>
                          <div style={{ fontWeight: 500 }}>{p.name}</div>
                          {p.collection && (
                            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                              {p.collection}
                            </div>
                          )}
                          {p.description && !p.collection && (
                            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {cleanMetadataSuffix(p.description)}
                            </div>
                          )}
                        </td>

                        {activeSection === 'PRODUCT_MASTERS' ? (
                          <>
                            <td style={{ ...TD, color: 'var(--color-muted-foreground)' }}>
                              {(p.metadata as any)?.articleType || p.category?.name || 'Finished Jewellery'}
                            </td>
                            <td style={TD}>
                              <span style={{ fontWeight: 500 }} title={formatMetalAndPurity(p.metalType, p.purity)}>
                                {normalizeMetalType(p.metalType, p.purity)}
                              </span>
                            </td>
                            <td style={TD}>
                              <span style={{ fontWeight: 500 }} title={formatMetalAndPurity(p.metalType, p.purity)}>
                                {formatPurity(p.purity, p.metalType) || '—'}
                              </span>
                            </td>
                            <td style={TD}>
                              <span>{gross}g</span>
                            </td>
                            <td style={TD}>
                              <span>{net}g</span>
                            </td>
                            <td style={TD}>
                              {Number(p.stoneWeight || 0) > 0
                                ? `${Number(p.stoneWeight).toFixed(3)}g`
                                : p.diamondCarat
                                ? `${p.diamondCarat} ct`
                                : '0.000g'}
                            </td>
                            <td style={TD}>
                              {Number(p.makingCharge || 0) > 0
                                ? `₹${Number(p.makingCharge)} / ${p.makingChargeType === 'FIXED' ? 'pc' : 'g'}`
                                : '—'}
                            </td>
                            <td style={{ ...TD, fontWeight: 600, color: '#eab308' }}>
                              {price > 0 ? `₹${price.toLocaleString('en-IN')}` : '—'}
                            </td>
                          </>
                        ) : (
                          <>
                            <td style={{ ...TD, color: 'var(--color-muted-foreground)' }}>
                              {formatMaterialCategoryName(p.productType)}
                            </td>
                            <td style={TD}>
                              <span style={{ fontWeight: 500 }}>
                                {p.productType === 'DIAMOND'
                                  ? 'Diamond'
                                  : p.productType === 'GEMSTONE'
                                  ? cleanMetadataSuffix(p.gemstoneType) || 'Gemstone'
                                  : normalizeMetalType(p.metalType, p.purity) || 'Metal'}
                              </span>
                            </td>
                            <td style={TD}>
                              <span style={{ fontWeight: 500 }}>
                                {p.productType === 'DIAMOND'
                                  ? cleanMetadataSuffix(p.diamondClarity) || cleanMetadataSuffix(p.purity) || '—'
                                  : formatPurity(p.purity, p.metalType) || '—'}
                              </span>
                            </td>
                            <td style={{ ...TD, color: 'var(--color-muted-foreground)' }}>
                              {p.diamondShape || (p.metadata as any)?.shape || '—'}
                            </td>
                            <td style={{ ...TD, color: 'var(--color-muted-foreground)', fontSize: 12 }}>
                              {p.unit || (p.productType === 'DIAMOND' ? 'Carat' : 'Gram')}
                            </td>
                            <td style={{ ...TD, fontWeight: 500 }}>
                              {cost > 0 ? `₹${cost.toLocaleString('en-IN')}` : '—'}
                            </td>
                            <td style={{ ...TD, fontWeight: 600, color: '#38bdf8' }}>
                              {price > 0 ? `₹${price.toLocaleString('en-IN')}` : '—'}
                            </td>
                          </>
                        )}

                        <td style={TD}>
                          <span
                            className={`badge ${
                              p.status === 'ACTIVE'
                                ? 'badge-active'
                                : p.status === 'DISCONTINUED'
                                ? 'badge-danger'
                                : 'badge-inactive'
                            }`}
                          >
                            {p.status}
                          </span>
                        </td>

                        <td style={{ ...TD, textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            {activeSection === 'PRODUCT_MASTERS' ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  setInwardProduct(p)
                                  setInwardModalOpen(true)
                                }}
                                title="Inward Finished Stock for this Design"
                                style={{
                                  background: 'none',
                                  border: 'none',
                                  cursor: 'pointer',
                                  color: '#eab308',
                                  padding: 4,
                                  display: 'inline-flex',
                                }}
                              >
                                <PackagePlus size={15} />
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  setInwardMaterial(p)
                                  setInwardMaterialCategory((p.productType as any) || 'GOLD_BULLION')
                                  setMaterialInwardModalOpen(true)
                                }}
                                title="Inward Stock for this Material"
                                style={{
                                  background: 'none',
                                  border: 'none',
                                  cursor: 'pointer',
                                  color: '#3b82f6',
                                  padding: 4,
                                  display: 'inline-flex',
                                }}
                              >
                                <PackagePlus size={15} />
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                setViewingProduct(p)
                              }}
                              title="View Master Details"
                              style={{
                                background: 'none',
                                border: 'none',
                                cursor: 'pointer',
                                color: 'var(--color-muted-foreground)',
                                padding: 4,
                                display: 'inline-flex',
                              }}
                            >
                              <Eye size={15} />
                            </button>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleToggleStatus(p)
                              }}
                              title={`Toggle Status (Currently ${p.status})`}
                              style={{
                                background: 'none',
                                border: 'none',
                                cursor: 'pointer',
                                color: p.status === 'ACTIVE' ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
                                padding: 4,
                                display: 'inline-flex',
                              }}
                            >
                              {p.status === 'ACTIVE' ? <ToggleRight size={18} /> : <ToggleLeft size={18} />}
                            </button>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleEdit(p)
                              }}
                              title="Edit Master"
                              style={{
                                background: 'none',
                                border: 'none',
                                cursor: 'pointer',
                                color: 'var(--color-muted-foreground)',
                                padding: 4,
                                display: 'inline-flex',
                              }}
                            >
                              <Edit2 size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </StickyTableContainer>
        </div>

        {/* Pagination Footer */}
        {meta.totalPages > 1 && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '12px 16px',
              background: 'var(--color-card)',
              border: '1px solid var(--color-border)',
              borderTop: 'none',
              borderRadius: '0 0 6px 6px',
              fontSize: 12.5,
              color: 'var(--color-muted-foreground)',
            }}
          >
            <div>
              Showing items {(meta.page - 1) * meta.limit + 1} to{' '}
              {Math.min(meta.page * meta.limit, meta.total)} of {meta.total}
            </div>

            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <button
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
                className="btn btn-secondary btn-sm"
                style={{ padding: '4px 10px', fontSize: 12 }}
              >
                Previous
              </button>
              <span>
                Page {page} of {meta.totalPages}
              </span>
              <button
                disabled={page >= meta.totalPages}
                onClick={() => setPage(page + 1)}
                className="btn btn-secondary btn-sm"
                style={{ padding: '4px 10px', fontSize: 12 }}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Product Details Modal */}
      {viewingProduct && (
        <ProductDetailsModal
          product={viewingProduct}
          onClose={() => setViewingProduct(null)}
          onEdit={(prod) => {
            setViewingProduct(null)
            handleEdit(prod)
          }}
          onInwardStock={(prod) => {
            setViewingProduct(null)
            if (
              ['GOLD_BULLION', 'SILVER_BULLION', 'PLATINUM_BULLION', 'RAW_MATERIAL', 'CONSUMABLE'].includes(
                prod.productType || ''
              )
            ) {
              setInwardMaterial(prod)
              setInwardMaterialCategory((prod.productType as any) || 'GOLD_BULLION')
              setMaterialInwardModalOpen(true)
            } else {
              setInwardProduct(prod)
              setInwardModalOpen(true)
            }
          }}
          onDeleteSuccess={() => {
            setViewingProduct(null)
            refetch()
            showToast('Master status updated successfully.')
          }}
        />
      )}

      {/* Ready-Made Product Master Modal */}
      {isReadyMadeModalOpen && (
        <ReadyMadeProductMasterForm
          initialProduct={selectedProduct}
          onClose={() => {
            setReadyMadeModalOpen(false)
            setSelectedProduct(null)
          }}
          onSuccess={(product) => {
            setReadyMadeModalOpen(false)
            setSelectedProduct(null)
            refetch()
            showToast(`Ready-Made Master '${product.name}' saved successfully.`)
          }}
        />
      )}

      {/* Loose Product Master Modal */}
      {isLooseModalOpen && (
        <LooseProductMasterForm
          initialProduct={selectedProduct}
          onClose={() => {
            setLooseModalOpen(false)
            setSelectedProduct(null)
          }}
          onSuccess={(product) => {
            setLooseModalOpen(false)
            setSelectedProduct(null)
            refetch()
            showToast(`Loose Master '${product.name}' saved successfully.`)
          }}
        />
      )}

      {/* Inward Finished Stock Modal (Ready-Made Jewellery) */}
      {isInwardModalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 600,
            background: 'rgba(0,0,0,0.65)',
            backdropFilter: 'blur(3px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
          onMouseDown={(e) => e.target === e.currentTarget && setInwardModalOpen(false)}
        >
          <div
            style={{
              background: 'var(--color-card, #0f172a)',
              borderRadius: 10,
              width: 1020,
              maxWidth: '96vw',
              maxHeight: '92vh',
              overflowY: 'auto',
              padding: 24,
              boxShadow: '0 25px 60px rgba(0,0,0,0.4)',
              border: '1px solid var(--color-border)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
                {inwardProduct ? `Inward Finished Stock: ${inwardProduct.name} (${inwardProduct.sku})` : 'Receive Finished Jewellery Stock'}
              </h3>
              <button
                type="button"
                onClick={() => setInwardModalOpen(false)}
                className="btn btn-secondary btn-sm"
                style={{ padding: '4px 8px' }}
              >
                <X size={15} />
              </button>
            </div>
            <ReadyMadeJewelleryStockEntryForm
              initialMetal={inwardProduct?.metalType ? (inwardProduct.metalType.toUpperCase() as any) : undefined}
              initialProductId={inwardProduct?.id}
              allowedMetals={['GOLD', 'SILVER', 'PLATINUM']}
              onSuccess={() => {
                refetch()
              }}
              onCancel={() => setInwardModalOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Inward Material Stock Modal (Quick Generic Item Form) */}
      {isMaterialInwardModalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 600,
            background: 'rgba(0,0,0,0.65)',
            backdropFilter: 'blur(3px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
          onMouseDown={(e) => e.target === e.currentTarget && setMaterialInwardModalOpen(false)}
        >
          <div
            style={{
              background: 'var(--color-card, #0f172a)',
              borderRadius: 10,
              width: 980,
              maxWidth: '96vw',
              maxHeight: '92vh',
              overflowY: 'auto',
              padding: 24,
              boxShadow: '0 25px 60px rgba(0,0,0,0.4)',
              border: '1px solid var(--color-border)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
                {inwardMaterial
                  ? `Inward Material Stock: ${inwardMaterial.name} (${inwardMaterial.sku})`
                  : 'Quick Generic Material Stock Inward'}
              </h3>
              <button
                type="button"
                onClick={() => setMaterialInwardModalOpen(false)}
                className="btn btn-secondary btn-sm"
                style={{ padding: '4px 8px' }}
              >
                <X size={15} />
              </button>
            </div>
            <QuickGenericItemForm
              initialCategory={inwardMaterialCategory}
              onSuccess={() => {
                refetch()
              }}
              onCancel={() => setMaterialInwardModalOpen(false)}
            />
          </div>
        </div>
      )}
    </div>
  )
}
