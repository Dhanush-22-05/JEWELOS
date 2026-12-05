import { useState, useEffect, useCallback } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Search, Plus, Filter, Image as ImageIcon, X, RefreshCw, Box, Layers, Tag } from 'lucide-react'
import { designApi, type Design } from '@/api/designApi'
import { CATEGORIES, METALS } from '@/api/productApi'
import { DesignForm } from '@/components/DesignForm'
import { LoadingState } from '@/components/ui/states/LoadingState'

const STYLES = [
  'Solitaire',
  'Temple / Antique',
  'Bridal Heritage',
  'Modern Minimalist',
  'Halo',
  'Vintage Filigree',
  'Floral',
  'Cocktail',
  'Daily Wear',
]

export function Designs() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  // Tab redirection if someone navigated via query parameter (e.g. legacy bookmark)
  useEffect(() => {
    const tab = searchParams.get('tab')
    if (tab === 'cad' || tab === 'cad-models') {
      navigate('/designs/cad', { replace: true })
    } else if (tab === 'collections' || tab === 'seasonal') {
      navigate('/designs/collections', { replace: true })
    }
  }, [searchParams, navigate])

  const [designs, setDesigns] = useState<Design[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [query, setQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('All')
  const [metalFilter, setMetalFilter] = useState('All')
  const [styleFilter, setStyleFilter] = useState('All')
  const [statusFilter, setStatusFilter] = useState('All')
  const [isFilterOpen, setIsFilterOpen] = useState(false)
  const [isFormOpen, setFormOpen] = useState(false)

  const fetchDesigns = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const params: Record<string, string> = {}
      if (query.trim()) params.query = query.trim()
      if (categoryFilter !== 'All') params.category = categoryFilter
      if (metalFilter !== 'All') params.metal = metalFilter
      if (styleFilter !== 'All') params.style = styleFilter
      if (statusFilter !== 'All') params.status = statusFilter

      const data = await designApi.getDesigns(params)
      setDesigns(data)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load designs.')
    } finally {
      setLoading(false)
    }
  }, [query, categoryFilter, metalFilter, styleFilter, statusFilter])

  useEffect(() => {
    const timeout = setTimeout(() => {
      fetchDesigns()
    }, 250)
    return () => clearTimeout(timeout)
  }, [fetchDesigns])

  const clearFilters = () => {
    setQuery('')
    setCategoryFilter('All')
    setMetalFilter('All')
    setStyleFilter('All')
    setStatusFilter('All')
  }

  const hasActiveFilters = categoryFilter !== 'All' || metalFilter !== 'All' || styleFilter !== 'All' || statusFilter !== 'All' || query.trim() !== ''

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      
      {/* Page Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <h1 style={{ fontSize: 20, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>Design Catalog</h1>
            <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 12, background: 'hsl(var(--muted))', color: 'var(--color-muted-foreground)', fontWeight: 600 }}>
              {designs.length} Designs
            </span>
          </div>
          <p style={{ fontSize: 12.5, color: 'var(--color-muted-foreground)', margin: '3px 0 0' }}>
            Master visual catalog of jewellery designs, CAD linkage, weight specs, and collections
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <button
            onClick={() => fetchDesigns()}
            className="btn btn-secondary btn-sm"
            style={{ display: 'flex', gap: 6, alignItems: 'center' }}
            title="Refresh designs"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
          <button 
            onClick={() => setIsFilterOpen(!isFilterOpen)} 
            className={`btn btn-${isFilterOpen || hasActiveFilters ? 'primary' : 'secondary'} btn-sm`} 
            style={{ display: 'flex', gap: 6, alignItems: 'center' }}
          >
            <Filter size={13} /> Filter {hasActiveFilters && '•'}
          </button>
          <button onClick={() => setFormOpen(true)} className="btn btn-primary btn-sm" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <Plus size={14} /> New Design
          </button>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          background: 'var(--color-card)', border: '1px solid var(--color-border)',
          borderRadius: isFilterOpen ? '6px 6px 0 0' : 6, padding: '10px 14px',
          borderBottom: isFilterOpen ? 'none' : '1px solid var(--color-border)',
          gap: 12, flexWrap: 'wrap',
        }}>
          <div style={{ position: 'relative', flex: '1 1 300px', maxWidth: 420 }}>
            <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted-foreground)' }} />
            <input
              type="text"
              placeholder="Search by code, design name, category, or metal..."
              value={query}
              onChange={e => setQuery(e.target.value)}
              style={{
                width: '100%', boxSizing: 'border-box',
                padding: '6px 10px 6px 32px', fontSize: 13,
                border: '1px solid var(--color-border)', borderRadius: 4,
                outline: 'none', fontFamily: 'inherit', color: 'var(--color-foreground)',
                background: 'var(--color-card)',
              }}
              onFocus={e => (e.target.style.borderColor = 'hsl(var(--primary))')}
              onBlur={e => (e.target.style.borderColor = 'var(--color-border)')}
            />
          </div>
          <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
            Showing {designs.length} design{designs.length !== 1 ? 's' : ''}
          </div>
        </div>

        {/* Filter Drawer */}
        {isFilterOpen && (
          <div style={{
            display: 'flex', gap: 14, padding: '12px 14px', flexWrap: 'wrap',
            background: 'var(--color-card)', border: '1px solid var(--color-border)', 
            borderTop: '1px solid var(--color-border)', borderRadius: '0 0 6px 6px',
            alignItems: 'center',
          }}>
            {/* Category */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <label style={{ fontSize: 11.5, fontWeight: 500, color: 'var(--color-foreground)' }}>Category:</label>
              <select 
                value={categoryFilter} 
                onChange={e => setCategoryFilter(e.target.value)}
                style={{
                  padding: '4px 8px', fontSize: 12, borderRadius: 4, border: '1px solid var(--color-border)',
                  background: 'var(--color-card)', color: 'var(--color-foreground)', outline: 'none', fontFamily: 'inherit',
                }}
              >
                <option value="All">All Categories</option>
                {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>

            {/* Metal */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <label style={{ fontSize: 11.5, fontWeight: 500, color: 'var(--color-foreground)' }}>Metal:</label>
              <select 
                value={metalFilter} 
                onChange={e => setMetalFilter(e.target.value)}
                style={{
                  padding: '4px 8px', fontSize: 12, borderRadius: 4, border: '1px solid var(--color-border)',
                  background: 'var(--color-card)', color: 'var(--color-foreground)', outline: 'none', fontFamily: 'inherit',
                }}
              >
                <option value="All">All Metals</option>
                {METALS.map(m => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>

            {/* Style */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <label style={{ fontSize: 11.5, fontWeight: 500, color: 'var(--color-foreground)' }}>Style:</label>
              <select 
                value={styleFilter} 
                onChange={e => setStyleFilter(e.target.value)}
                style={{
                  padding: '4px 8px', fontSize: 12, borderRadius: 4, border: '1px solid var(--color-border)',
                  background: 'var(--color-card)', color: 'var(--color-foreground)', outline: 'none', fontFamily: 'inherit',
                }}
              >
                <option value="All">All Styles</option>
                {STYLES.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>

            {/* Status */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <label style={{ fontSize: 11.5, fontWeight: 500, color: 'var(--color-foreground)' }}>Status:</label>
              <select 
                value={statusFilter} 
                onChange={e => setStatusFilter(e.target.value)}
                style={{
                  padding: '4px 8px', fontSize: 12, borderRadius: 4, border: '1px solid var(--color-border)',
                  background: 'var(--color-card)', color: 'var(--color-foreground)', outline: 'none', fontFamily: 'inherit',
                }}
              >
                <option value="All">All Statuses</option>
                <option value="ACTIVE">Active</option>
                <option value="DEVELOPMENT">Development</option>
                <option value="ARCHIVED">Archived</option>
                <option value="INACTIVE">Inactive</option>
              </select>
            </div>

            {hasActiveFilters && (
              <button 
                onClick={clearFilters}
                style={{ 
                  marginLeft: 'auto', fontSize: 12, color: 'var(--color-muted-foreground)', 
                  background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4,
                }}
              >
                <X size={12} /> Clear Filters
              </button>
            )}
          </div>
        )}
      </div>

      {/* Loading & Error States */}
      {loading && designs.length === 0 && (
        <div style={{ padding: '40px 0' }}>
          <LoadingState />
        </div>
      )}

      {error && (
        <div style={{ padding: '16px 20px', borderRadius: 8, background: 'hsla(0,75%,50%,0.12)', border: '1px solid hsla(0,75%,50%,0.3)', color: 'hsl(0,75%,65%)', fontSize: 13 }}>
          {error}
        </div>
      )}

      {/* Visual Grid */}
      {!loading && designs.length === 0 ? (
        <div style={{ padding: '60px 20px', textAlign: 'center', color: 'var(--color-muted-foreground)', fontSize: 14, background: 'var(--color-card)', borderRadius: 8, border: '1px dashed var(--color-border)' }}>
          <Layers size={36} style={{ margin: '0 auto 12px', opacity: 0.4 }} />
          <div style={{ fontWeight: 600, color: 'var(--color-foreground)', marginBottom: 4 }}>No jewellery designs found</div>
          <div style={{ fontSize: 12.5 }}>
            {hasActiveFilters ? 'Try adjusting your search query or filter criteria.' : 'Create your first design to populate the catalog.'}
          </div>
          <button onClick={() => setFormOpen(true)} className="btn btn-primary btn-sm" style={{ marginTop: 16 }}>
            <Plus size={13} /> Create Design
          </button>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 16 }}>
          {designs.map(d => {
            const cadCount = d._count?.cadModels ?? d.cadModels?.length ?? 0
            const colCount = d._count?.collectionDesigns ?? d.collectionDesigns?.length ?? 0

            return (
              <div 
                key={d.id}
                className="design-card"
                onClick={() => navigate(`/designs/${d.id}`)}
                style={{ 
                  background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, overflow: 'hidden',
                  cursor: 'pointer', display: 'flex', flexDirection: 'column', transition: 'transform 0.15s, border-color 0.15s, box-shadow 0.15s',
                }}
                onMouseEnter={e => {
                  e.currentTarget.style.transform = 'translateY(-2px)'
                  e.currentTarget.style.borderColor = 'hsl(var(--primary))'
                  e.currentTarget.style.boxShadow = '0 6px 20px rgba(0,0,0,0.1)'
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.transform = 'none'
                  e.currentTarget.style.borderColor = 'var(--color-border)'
                  e.currentTarget.style.boxShadow = 'none'
                }}
              >
                {/* Image Container */}
                <div style={{ width: '100%', aspectRatio: '1/1', position: 'relative', background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)', overflow: 'hidden' }}>
                  {d.mainImage ? (
                    <img src={d.mainImage} alt={d.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--color-muted-foreground)' }}>
                      <ImageIcon size={48} opacity={0.35} />
                    </div>
                  )}

                  {/* Status Badge Overlaid */}
                  <div style={{ position: 'absolute', top: 8, right: 8 }}>
                    <span style={{
                      padding: '3px 8px', borderRadius: 4, fontSize: 10, fontWeight: 700,
                      background: d.status === 'ACTIVE' ? 'hsla(142,60%,45%,0.25)' : d.status === 'DEVELOPMENT' ? 'hsla(262,60%,50%,0.25)' : 'hsla(220,14%,25%,0.6)',
                      color: d.status === 'ACTIVE' ? 'hsl(142,70%,65%)' : d.status === 'DEVELOPMENT' ? 'hsl(262,75%,75%)' : 'hsl(215,15%,75%)',
                      border: `1px solid ${d.status === 'ACTIVE' ? 'hsla(142,60%,45%,0.4)' : d.status === 'DEVELOPMENT' ? 'hsla(262,60%,50%,0.4)' : 'hsla(220,14%,30%,0.6)'}`,
                      backdropFilter: 'blur(4px)',
                    }}>
                      {d.status}
                    </span>
                  </div>

                  {/* Code Badge Overlaid Bottom */}
                  <div style={{ position: 'absolute', bottom: 8, left: 8 }}>
                    <span style={{
                      padding: '2px 7px', borderRadius: 4, fontSize: 10.5, fontWeight: 700,
                      background: 'rgba(0,0,0,0.65)', color: 'white', letterSpacing: '0.02em',
                      backdropFilter: 'blur(4px)',
                    }}>
                      {d.designNumber}
                    </span>
                  </div>
                </div>

                {/* Details Container */}
                <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 6, flex: 1 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--color-foreground)', lineHeight: 1.3 }}>
                    {d.name}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                    <span style={{ background: 'hsl(var(--muted))', padding: '1px 6px', borderRadius: 3 }}>{d.category}</span>
                    <span>•</span>
                    <span style={{ fontWeight: 600 }}>{d.metal} ({d.purity})</span>
                    {d.style && (
                      <>
                        <span>•</span>
                        <span>{d.style}</span>
                      </>
                    )}
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5, marginTop: 4, paddingTop: 6, borderTop: '1px dashed var(--color-border)', color: 'var(--color-foreground)' }}>
                    <div>
                      <span style={{ color: 'var(--color-muted-foreground)' }}>Gross Wt: </span>
                      <strong>{Number(d.expectedGrossWeight || 0).toFixed(2)}g</strong>
                    </div>
                    <div>
                      <span style={{ color: 'var(--color-muted-foreground)' }}>Making: </span>
                      <strong>₹{Number(d.laborChargePerGram || 0).toFixed(0)}/{d.makingChargeType === 'PER_GRAM' ? 'g' : 'pc'}</strong>
                    </div>
                  </div>

                  {/* Linkage Badges */}
                  <div style={{ display: 'flex', gap: 8, marginTop: 4, fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>
                    {cadCount > 0 && (
                      <span style={{ display: 'flex', alignItems: 'center', gap: 3, background: 'hsla(210,100%,50%,0.1)', color: 'hsl(210,100%,65%)', padding: '1px 5px', borderRadius: 3 }}>
                        <Box size={11} /> {cadCount} CAD
                      </span>
                    )}
                    {colCount > 0 && (
                      <span style={{ display: 'flex', alignItems: 'center', gap: 3, background: 'hsla(340,100%,50%,0.1)', color: 'hsl(340,100%,65%)', padding: '1px 5px', borderRadius: 3 }}>
                        <Tag size={11} /> {colCount} Collection{colCount > 1 ? 's' : ''}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {isFormOpen && (
        <DesignForm 
          onClose={() => setFormOpen(false)}
          onSuccess={(saved) => {
            setFormOpen(false)
            fetchDesigns()
          }}
        />
      )}

    </div>
  )
}
