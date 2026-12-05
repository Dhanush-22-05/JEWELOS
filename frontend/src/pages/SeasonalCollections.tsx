import { useState, useEffect, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Search,
  Plus,
  Filter,
  Layers,
  Sparkles,
  Calendar,
  Image as ImageIcon,
  X,
  RefreshCw,
  Trash2,
  Edit2,
  ExternalLink,
  Check,
  Tag,
  Upload,
} from 'lucide-react'
import { designApi, type SeasonalCollection, type Design } from '@/api/designApi'
import { LoadingState } from '@/components/ui/states/LoadingState'

const SEASONS = ['All', 'FESTIVE', 'WEDDING', 'SPRING_SUMMER', 'AUTUMN_WINTER', 'ALL_SEASON']
const STATUSES = ['All', 'ACTIVE', 'UPCOMING', 'INACTIVE', 'ARCHIVED']

export function SeasonalCollections() {
  const navigate = useNavigate()

  const [collections, setCollections] = useState<SeasonalCollection[]>([])
  const [allDesigns, setAllDesigns] = useState<Design[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Filters
  const [query, setQuery] = useState('')
  const [seasonFilter, setSeasonFilter] = useState('All')
  const [statusFilter, setStatusFilter] = useState('All')
  const [yearFilter, setYearFilter] = useState<string>('All')
  const [isFilterOpen, setIsFilterOpen] = useState(false)

  // Modals & Drawers
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editingCollection, setEditingCollection] = useState<SeasonalCollection | null>(null)
  const [viewingCollection, setViewingCollection] = useState<SeasonalCollection | null>(null)
  const [isAddDesignsOpen, setIsAddDesignsOpen] = useState(false)
  const [selectedDesignIds, setSelectedDesignIds] = useState<string[]>([])
  const [designSearchQuery, setDesignSearchQuery] = useState('')
  const [addingDesigns, setAddingDesigns] = useState(false)

  const fetchCollections = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const params: Record<string, string> = {}
      if (query.trim()) params.query = query.trim()
      if (seasonFilter !== 'All') params.season = seasonFilter
      if (statusFilter !== 'All') params.status = statusFilter
      if (yearFilter !== 'All') params.year = yearFilter

      const data = await designApi.getCollections(params)
      setCollections(data)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load seasonal collections.')
    } finally {
      setLoading(false)
    }
  }, [query, seasonFilter, statusFilter, yearFilter])

  // Load all designs for addition modal
  useEffect(() => {
    designApi.getDesigns().then(setAllDesigns).catch(() => {})
  }, [])

  useEffect(() => {
    const timeout = setTimeout(() => {
      fetchCollections()
    }, 250)
    return () => clearTimeout(timeout)
  }, [fetchCollections])

  const clearFilters = () => {
    setQuery('')
    setSeasonFilter('All')
    setStatusFilter('All')
    setYearFilter('All')
  }

  const hasActiveFilters = seasonFilter !== 'All' || statusFilter !== 'All' || yearFilter !== 'All' || query.trim() !== ''

  const handleDelete = async (col: SeasonalCollection) => {
    if (window.confirm(`Are you sure you want to delete collection "${col.name}" (${col.code})?`)) {
      try {
        await designApi.deleteCollection(col.id)
        if (viewingCollection?.id === col.id) setViewingCollection(null)
        fetchCollections()
      } catch (err: unknown) {
        alert(err instanceof Error ? err.message : 'Failed to delete collection.')
      }
    }
  }

  const handleOpenAddDesigns = () => {
    if (!viewingCollection) return
    const currentDesignIds = new Set(viewingCollection.designs?.map(d => d.designId) || [])
    // Pre-select nothing or unselected
    setSelectedDesignIds([])
    setDesignSearchQuery('')
    setIsAddDesignsOpen(true)
  }

  const handleSaveAddDesigns = async () => {
    if (!viewingCollection || selectedDesignIds.length === 0) return
    try {
      setAddingDesigns(true)
      const updated = await designApi.addDesignsToCollection(viewingCollection.id, selectedDesignIds)
      setViewingCollection(updated)
      setIsAddDesignsOpen(false)
      fetchCollections()
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Failed to add designs.')
    } finally {
      setAddingDesigns(false)
    }
  }

  const handleRemoveDesign = async (designId: string) => {
    if (!viewingCollection) return
    if (window.confirm('Remove this design from this collection?')) {
      try {
        const updated = await designApi.removeDesignFromCollection(viewingCollection.id, designId)
        setViewingCollection(updated)
        fetchCollections()
      } catch (err: unknown) {
        alert(err instanceof Error ? err.message : 'Failed to remove design.')
      }
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      
      {/* Page Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <h1 style={{ fontSize: 20, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>Seasonal Collections</h1>
            <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 12, background: 'hsl(var(--muted))', color: 'var(--color-muted-foreground)', fontWeight: 600 }}>
              {collections.length} Collections
            </span>
          </div>
          <p style={{ fontSize: 12.5, color: 'var(--color-muted-foreground)', margin: '3px 0 0' }}>
            Seasonal jewelry themes, bridal launches, festival lookbooks, and curated design showcases
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <button
            onClick={() => fetchCollections()}
            className="btn btn-secondary btn-sm"
            style={{ display: 'flex', gap: 6, alignItems: 'center' }}
            title="Refresh collections"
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
          <button
            onClick={() => {
              setEditingCollection(null)
              setIsFormOpen(true)
            }}
            className="btn btn-primary btn-sm"
            style={{ display: 'flex', gap: 6, alignItems: 'center' }}
          >
            <Plus size={14} /> Create Collection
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
              placeholder="Search by collection code, name, theme, or description..."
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
            Showing {collections.length} collection{collections.length !== 1 ? 's' : ''}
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
            {/* Season */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <label style={{ fontSize: 11.5, fontWeight: 500, color: 'var(--color-foreground)' }}>Season:</label>
              <select
                value={seasonFilter}
                onChange={e => setSeasonFilter(e.target.value)}
                style={{
                  padding: '4px 8px', fontSize: 12, borderRadius: 4, border: '1px solid var(--color-border)',
                  background: 'var(--color-card)', color: 'var(--color-foreground)', outline: 'none', fontFamily: 'inherit',
                }}
              >
                {SEASONS.map(s => <option key={s} value={s}>{s === 'All' ? 'All Seasons' : s.replace('_', ' ')}</option>)}
              </select>
            </div>

            {/* Year */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <label style={{ fontSize: 11.5, fontWeight: 500, color: 'var(--color-foreground)' }}>Year:</label>
              <select
                value={yearFilter}
                onChange={e => setYearFilter(e.target.value)}
                style={{
                  padding: '4px 8px', fontSize: 12, borderRadius: 4, border: '1px solid var(--color-border)',
                  background: 'var(--color-card)', color: 'var(--color-foreground)', outline: 'none', fontFamily: 'inherit',
                }}
              >
                <option value="All">All Years</option>
                <option value="2027">2027</option>
                <option value="2026">2026</option>
                <option value="2025">2025</option>
                <option value="2024">2024</option>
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
                {STATUSES.map(s => <option key={s} value={s}>{s === 'All' ? 'All Statuses' : s}</option>)}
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
      {loading && collections.length === 0 && (
        <div style={{ padding: '40px 0' }}>
          <LoadingState />
        </div>
      )}

      {error && (
        <div style={{ padding: '16px 20px', borderRadius: 8, background: 'hsla(0,75%,50%,0.12)', border: '1px solid hsla(0,75%,50%,0.3)', color: 'hsl(0,75%,65%)', fontSize: 13 }}>
          {error}
        </div>
      )}

      {/* Collections Grid */}
      {!loading && collections.length === 0 ? (
        <div style={{ padding: '60px 20px', textAlign: 'center', color: 'var(--color-muted-foreground)', fontSize: 14, background: 'var(--color-card)', borderRadius: 8, border: '1px dashed var(--color-border)' }}>
          <Layers size={36} style={{ margin: '0 auto 12px', opacity: 0.4 }} />
          <div style={{ fontWeight: 600, color: 'var(--color-foreground)', marginBottom: 4 }}>No seasonal collections found</div>
          <div style={{ fontSize: 12.5 }}>
            {hasActiveFilters ? 'Try adjusting your filter criteria.' : 'Create your first seasonal lookbook or festival collection.'}
          </div>
          <button
            onClick={() => {
              setEditingCollection(null)
              setIsFormOpen(true)
            }}
            className="btn btn-primary btn-sm"
            style={{ marginTop: 16 }}
          >
            <Plus size={13} /> Create Collection
          </button>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: 18 }}>
          {collections.map(col => {
            const count = col._count?.designs ?? col.designs?.length ?? 0
            const previewDesigns = col.designs || []

            return (
              <div
                key={col.id}
                style={{
                  background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8,
                  overflow: 'hidden', display: 'flex', flexDirection: 'column',
                  transition: 'box-shadow 0.15s, border-color 0.15s',
                }}
              >
                {/* Banner / Cover */}
                <div style={{ width: '100%', height: 130, position: 'relative', background: 'hsl(var(--muted))', overflow: 'hidden' }}>
                  {col.imageUrl || col.bannerUrl ? (
                    <img src={col.bannerUrl || col.imageUrl || ''} alt={col.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(135deg, hsl(var(--muted)), hsl(220,25%,15%))' }}>
                      <Layers size={40} style={{ opacity: 0.3 }} />
                    </div>
                  )}

                  {/* Overlaid Season & Year Badge */}
                  <div style={{ position: 'absolute', top: 10, left: 10, display: 'flex', gap: 6 }}>
                    <span style={{
                      padding: '3px 8px', borderRadius: 4, fontSize: 10.5, fontWeight: 700,
                      background: 'rgba(0,0,0,0.65)', color: 'white', backdropFilter: 'blur(4px)',
                    }}>
                      {col.season.replace('_', ' ')} {col.year}
                    </span>
                  </div>

                  {/* Status Badge */}
                  <div style={{ position: 'absolute', top: 10, right: 10 }}>
                    <span style={{
                      padding: '3px 8px', borderRadius: 4, fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase',
                      background: col.status === 'ACTIVE' ? 'hsla(142,60%,45%,0.85)' : 'rgba(0,0,0,0.65)',
                      color: 'white', backdropFilter: 'blur(4px)',
                    }}>
                      {col.status}
                    </span>
                  </div>
                </div>

                {/* Content Area */}
                <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10, flex: 1 }}>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                      <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-foreground)' }}>
                        {col.name}
                      </div>
                      <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>
                        {col.code}
                      </span>
                    </div>

                    {col.theme && (
                      <div style={{ fontSize: 11.5, color: 'hsl(var(--primary))', fontWeight: 600, marginTop: 2 }}>
                        Theme: {col.theme}
                      </div>
                    )}
                  </div>

                  {col.description && (
                    <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: 0, lineHeight: 1.4, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                      {col.description}
                    </p>
                  )}

                  {/* Design Thumbnails */}
                  <div style={{ marginTop: 'auto', paddingTop: 8, borderTop: '1px dashed var(--color-border)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, fontSize: 11.5 }}>
                      <span style={{ color: 'var(--color-muted-foreground)' }}>Curated Designs:</span>
                      <strong>{count} Design{count !== 1 ? 's' : ''}</strong>
                    </div>

                    {previewDesigns.length > 0 ? (
                      <div style={{ display: 'flex', gap: 6, overflowX: 'hidden' }}>
                        {previewDesigns.slice(0, 5).map(pd => (
                          <div
                            key={pd.id}
                            style={{
                              width: 44, height: 44, borderRadius: 4, overflow: 'hidden', border: '1px solid var(--color-border)',
                              background: 'hsl(var(--muted))', flexShrink: 0,
                            }}
                            title={pd.design?.name}
                          >
                            {pd.design?.mainImage ? (
                              <img src={pd.design.mainImage} alt={pd.design.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                            ) : (
                              <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                <ImageIcon size={16} opacity={0.4} />
                              </div>
                            )}
                          </div>
                        ))}
                        {count > 5 && (
                          <div style={{ width: 44, height: 44, borderRadius: 4, background: 'hsl(var(--muted))', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', flexShrink: 0 }}>
                            +{count - 5}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', fontStyle: 'italic' }}>
                        No designs attached yet.
                      </div>
                    )}
                  </div>

                  {/* Actions Bar */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--color-border)' }}>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        onClick={() => {
                          setEditingCollection(col)
                          setIsFormOpen(true)
                        }}
                        className="btn btn-secondary btn-sm"
                        style={{ padding: '6px 8px' }}
                        title="Edit collection details"
                      >
                        <Edit2 size={13} />
                      </button>
                      <button
                        onClick={() => handleDelete(col)}
                        className="btn btn-secondary btn-sm"
                        style={{ padding: '6px 8px', color: 'hsl(0, 75%, 65%)' }}
                        title="Delete collection"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>

                    <button
                      onClick={async () => {
                        const full = await designApi.getCollectionById(col.id)
                        setViewingCollection(full)
                      }}
                      className="btn btn-primary btn-sm"
                      style={{ display: 'flex', gap: 5, alignItems: 'center' }}
                    >
                      <Layers size={13} /> Manage Designs
                    </button>
                  </div>
                </div>

              </div>
            )
          })}
        </div>
      )}

      {/* Collection Create/Edit Modal */}
      {isFormOpen && (
        <CollectionFormModal
          initialData={editingCollection}
          onClose={() => setIsFormOpen(false)}
          onSuccess={() => {
            setIsFormOpen(false)
            fetchCollections()
          }}
        />
      )}

      {/* Collection Detail & Manage Designs Drawer/Modal */}
      {viewingCollection && (
        <div
          style={{
            position: 'fixed', inset: 0, zIndex: 600,
            background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(3px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
          onMouseDown={e => e.target === e.currentTarget && setViewingCollection(null)}
        >
          <div style={{
            background: 'var(--color-card)', borderRadius: 8, width: 750, maxWidth: '95vw',
            maxHeight: '90vh', display: 'flex', flexDirection: 'column',
            boxShadow: '0 20px 60px rgba(0,0,0,0.3)', border: '1px solid var(--color-border)',
          }}>
            <div style={{
              padding: '16px 20px', borderBottom: '1px solid var(--color-border)',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0,
            }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
                    {viewingCollection.name}
                  </h2>
                  <span style={{ fontSize: 10.5, fontWeight: 700, padding: '2px 6px', borderRadius: 4, background: 'hsla(340,100%,50%,0.15)', color: 'hsl(340,100%,65%)' }}>
                    {viewingCollection.season} {viewingCollection.year}
                  </span>
                </div>
                <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                  Code: <strong>{viewingCollection.code}</strong> · Curated Designs ({viewingCollection.designs?.length || 0})
                </p>
              </div>
              <button onClick={() => setViewingCollection(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)' }}>
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: '20px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-foreground)' }}>
                  Designs in this Collection
                </span>
                <button onClick={handleOpenAddDesigns} className="btn btn-primary btn-sm" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <Plus size={13} /> Add Designs
                </button>
              </div>

              {(!viewingCollection.designs || viewingCollection.designs.length === 0) ? (
                <div style={{ padding: 40, textAlign: 'center', background: 'hsl(var(--muted))', borderRadius: 8, border: '1px dashed var(--color-border)' }}>
                  <Layers size={32} style={{ margin: '0 auto 8px', opacity: 0.4 }} />
                  <div style={{ fontSize: 13, fontWeight: 600 }}>No designs in this collection</div>
                  <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                    Click "Add Designs" to link catalog entries to this collection.
                  </div>
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 12 }}>
                  {viewingCollection.designs.map(item => (
                    <div
                      key={item.id}
                      style={{
                        padding: 12, background: 'hsl(var(--muted))', borderRadius: 6, border: '1px solid var(--color-border)',
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{ width: 44, height: 44, borderRadius: 4, overflow: 'hidden', background: 'var(--color-card)', flexShrink: 0 }}>
                          {item.design.mainImage ? (
                            <img src={item.design.mainImage} alt={item.design.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          ) : (
                            <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                              <ImageIcon size={20} opacity={0.3} />
                            </div>
                          )}
                        </div>
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-foreground)' }}>
                            {item.design.name}
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                            {item.design.designNumber} · {item.design.category} · {item.design.metal}
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <button
                          onClick={() => navigate(`/designs/${item.design.id}`)}
                          className="btn btn-secondary btn-sm"
                          style={{ padding: '4px 6px' }}
                          title="View Design Details"
                        >
                          <ExternalLink size={12} />
                        </button>
                        <button
                          onClick={() => handleRemoveDesign(item.designId)}
                          className="btn btn-secondary btn-sm"
                          style={{ padding: '4px 6px', color: 'hsl(0, 75%, 65%)' }}
                          title="Remove from Collection"
                        >
                          <X size={12} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={{ padding: '14px 20px', borderTop: '1px solid var(--color-border)', display: 'flex', justifyContent: 'flex-end', background: 'var(--color-card)' }}>
              <button onClick={() => setViewingCollection(null)} className="btn btn-secondary btn-sm">
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Designs Selector Modal */}
      {isAddDesignsOpen && viewingCollection && (
        <div
          style={{
            position: 'fixed', inset: 0, zIndex: 700,
            background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(3px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
          onMouseDown={e => e.target === e.currentTarget && setIsAddDesignsOpen(false)}
        >
          <div style={{
            background: 'var(--color-card)', borderRadius: 8, width: 560, maxWidth: '95vw',
            maxHeight: '85vh', display: 'flex', flexDirection: 'column',
            boxShadow: '0 20px 60px rgba(0,0,0,0.4)', border: '1px solid var(--color-border)',
          }}>
            <div style={{
              padding: '16px 20px', borderBottom: '1px solid var(--color-border)',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0,
            }}>
              <div>
                <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
                  Add Designs to {viewingCollection.name}
                </h3>
                <p style={{ margin: '2px 0 0', fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>
                  Select one or more jewellery designs from the catalog (duplicates are prevented)
                </p>
              </div>
              <button onClick={() => setIsAddDesignsOpen(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)' }}>
                <X size={18} />
              </button>
            </div>

            {/* Search */}
            <div style={{ padding: '12px 20px', borderBottom: '1px solid var(--color-border)' }}>
              <div style={{ position: 'relative' }}>
                <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted-foreground)' }} />
                <input
                  type="text"
                  placeholder="Filter designs by name, code, or metal..."
                  value={designSearchQuery}
                  onChange={e => setDesignSearchQuery(e.target.value)}
                  style={{
                    width: '100%', boxSizing: 'border-box', padding: '6px 10px 6px 32px', fontSize: 13,
                    borderRadius: 4, border: '1px solid var(--color-border)', background: 'var(--color-card)',
                    color: 'var(--color-foreground)', outline: 'none',
                  }}
                />
              </div>
            </div>

            {/* Design List */}
            <div style={{ padding: '12px 20px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
              {(() => {
                const currentIds = new Set(viewingCollection.designs?.map(d => d.designId) || [])
                const q = designSearchQuery.toLowerCase()
                const eligible = allDesigns.filter(d => {
                  const matches = d.name.toLowerCase().includes(q) || d.designNumber.toLowerCase().includes(q) || d.category.toLowerCase().includes(q) || d.metal.toLowerCase().includes(q)
                  return matches
                })

                if (eligible.length === 0) {
                  return (
                    <div style={{ padding: 30, textAlign: 'center', color: 'var(--color-muted-foreground)', fontSize: 12.5 }}>
                      No matching designs found in catalog.
                    </div>
                  )
                }

                return eligible.map(d => {
                  const alreadyAdded = currentIds.has(d.id)
                  const isSelected = selectedDesignIds.includes(d.id)

                  return (
                    <div
                      key={d.id}
                      onClick={() => {
                        if (alreadyAdded) return
                        if (isSelected) {
                          setSelectedDesignIds(prev => prev.filter(id => id !== d.id))
                        } else {
                          setSelectedDesignIds(prev => [...prev, d.id])
                        }
                      }}
                      style={{
                        padding: '10px 12px', borderRadius: 6,
                        border: isSelected ? '1px solid hsl(var(--primary))' : '1px solid var(--color-border)',
                        background: alreadyAdded ? 'hsl(var(--muted))' : isSelected ? 'hsla(var(--primary), 0.12)' : 'var(--color-card)',
                        cursor: alreadyAdded ? 'not-allowed' : 'pointer',
                        opacity: alreadyAdded ? 0.6 : 1,
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{ width: 38, height: 38, borderRadius: 4, overflow: 'hidden', background: 'hsl(var(--muted))', flexShrink: 0 }}>
                          {d.mainImage ? (
                            <img src={d.mainImage} alt={d.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          ) : (
                            <ImageIcon size={18} opacity={0.3} style={{ margin: '10px auto' }} />
                          )}
                        </div>
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-foreground)' }}>{d.name}</div>
                          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                            {d.designNumber} · {d.category} · {d.metal} ({d.purity})
                          </div>
                        </div>
                      </div>

                      {alreadyAdded ? (
                        <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>Already in collection</span>
                      ) : (
                        <div style={{
                          width: 20, height: 20, borderRadius: 4,
                          border: isSelected ? 'none' : '1px solid var(--color-border)',
                          background: isSelected ? 'hsl(var(--primary))' : 'transparent',
                          color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center',
                        }}>
                          {isSelected && <Check size={14} />}
                        </div>
                      )}
                    </div>
                  )
                })
              })()}
            </div>

            <div style={{ padding: '14px 20px', borderTop: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--color-card)' }}>
              <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                {selectedDesignIds.length} design{selectedDesignIds.length !== 1 ? 's' : ''} selected
              </span>

              <div style={{ display: 'flex', gap: 8 }}>
                <button onClick={() => setIsAddDesignsOpen(false)} className="btn btn-secondary btn-sm">
                  Cancel
                </button>
                <button
                  onClick={handleSaveAddDesigns}
                  disabled={selectedDesignIds.length === 0 || addingDesigns}
                  className="btn btn-primary btn-sm"
                >
                  {addingDesigns ? 'Adding...' : `Add Selected (${selectedDesignIds.length})`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  )
}

function CollectionFormModal({
  initialData,
  onClose,
  onSuccess,
}: {
  initialData?: SeasonalCollection | null
  onClose: () => void
  onSuccess: () => void
}) {
  const [code, setCode] = useState(initialData?.code || '')
  const [name, setName] = useState(initialData?.name || '')
  const [description, setDescription] = useState(initialData?.description || '')
  const [season, setSeason] = useState(initialData?.season || 'FESTIVE')
  const [year, setYear] = useState(initialData?.year || new Date().getFullYear())
  const [status, setStatus] = useState(initialData?.status || 'ACTIVE')
  const [theme, setTheme] = useState(initialData?.theme || '')
  const [imageUrl, setImageUrl] = useState(initialData?.imageUrl || initialData?.bannerUrl || '')
  const [submitting, setSubmitting] = useState(false)
  const [uploadingImage, setUploadingImage] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleImageUpload = async (file: File) => {
    try {
      setUploadingImage(true)
      const res = await designApi.uploadCollectionImage(file)
      setImageUrl(res.url)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Image upload failed.')
    } finally {
      setUploadingImage(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      setError('Collection name is required.')
      return
    }

    try {
      setSubmitting(true)
      setError(null)

      const payload = {
        code: code.trim() || undefined,
        name: name.trim(),
        description: description.trim() || null,
        season: season as 'FESTIVE' | 'WEDDING' | 'SPRING_SUMMER' | 'AUTUMN_WINTER' | 'ALL_SEASON',
        year: Number(year),
        status: status as 'ACTIVE' | 'UPCOMING' | 'INACTIVE' | 'ARCHIVED',
        theme: theme.trim() || null,
        imageUrl: imageUrl.trim() || null,
        bannerUrl: imageUrl.trim() || null,
      }

      if (initialData?.id) {
        await designApi.updateCollection(initialData.id, payload)
      } else {
        await designApi.createCollection(payload)
      }

      onSuccess()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save collection.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 600,
        background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(3px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}
      onMouseDown={e => e.target === e.currentTarget && onClose()}
    >
      <div style={{
        background: 'var(--color-card)', borderRadius: 8, width: 560, maxWidth: '95vw',
        maxHeight: '90vh', display: 'flex', flexDirection: 'column',
        boxShadow: '0 20px 60px rgba(0,0,0,0.3)', border: '1px solid var(--color-border)',
      }}>
        <div style={{
          padding: '16px 20px', borderBottom: '1px solid var(--color-border)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0,
        }}>
          <div>
            <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
              {initialData ? 'Edit Seasonal Collection' : 'Create Seasonal Collection'}
            </h2>
            <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--color-muted-foreground)' }}>
              Curate seasonal lookbooks, bridal showcases, and festival lines
            </p>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)' }}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', flex: 1 }}>
          <div style={{ padding: '20px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 16 }}>
            {error && (
              <div style={{ padding: '10px 14px', borderRadius: 6, background: 'hsla(0, 75%, 50%, 0.15)', border: '1px solid hsla(0, 75%, 50%, 0.3)', color: 'hsl(0, 75%, 65%)', fontSize: 12 }}>
                {error}
              </div>
            )}

            {/* Banner Upload */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--color-foreground)' }}>Collection Banner Image</label>
              <div
                onClick={() => fileInputRef.current?.click()}
                style={{
                  height: 100, border: '2px dashed var(--color-border)', borderRadius: 6,
                  display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
                  background: imageUrl ? `url(${imageUrl}) center/cover no-repeat` : 'hsl(var(--muted))',
                  position: 'relative', overflow: 'hidden',
                }}
              >
                {!imageUrl && (
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, color: 'var(--color-muted-foreground)' }}>
                    <Upload size={20} />
                    <span style={{ fontSize: 11.5 }}>{uploadingImage ? 'Uploading...' : 'Click to upload banner image'}</span>
                  </div>
                )}
                {imageUrl && (
                  <div style={{ position: 'absolute', bottom: 6, right: 6, background: 'rgba(0,0,0,0.6)', color: 'white', padding: '2px 8px', borderRadius: 4, fontSize: 11 }}>
                    Change Image
                  </div>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={e => e.target.files?.[0] && handleImageUpload(e.target.files[0])}
                />
              </div>
            </div>

            {/* Name & Code */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 12 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <label style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--color-foreground)' }}>Code</label>
                <input
                  type="text"
                  placeholder="Auto-generated"
                  value={code}
                  onChange={e => setCode(e.target.value)}
                  style={{ padding: '8px 10px', fontSize: 13, border: '1px solid var(--color-border)', borderRadius: 4, background: 'var(--color-card)', color: 'var(--color-foreground)' }}
                />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <label style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--color-foreground)' }}>Collection Name *</label>
                <input
                  type="text"
                  placeholder="e.g. Diwali Royal Heritage 2026"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  style={{ padding: '8px 10px', fontSize: 13, border: '1px solid var(--color-border)', borderRadius: 4, background: 'var(--color-card)', color: 'var(--color-foreground)' }}
                />
              </div>
            </div>

            {/* Season, Year, Status */}
            <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr 1fr', gap: 12 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <label style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--color-foreground)' }}>Season</label>
                <select
                  value={season}
                  onChange={e => setSeason(e.target.value as any)}
                  style={{ padding: '8px 10px', fontSize: 12.5, border: '1px solid var(--color-border)', borderRadius: 4, background: 'var(--color-card)', color: 'var(--color-foreground)' }}
                >
                  {SEASONS.filter(s => s !== 'All').map(s => (
                    <option key={s} value={s}>{s.replace('_', ' ')}</option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <label style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--color-foreground)' }}>Year</label>
                <input
                  type="number"
                  value={year}
                  onChange={e => setYear(Number(e.target.value))}
                  style={{ padding: '8px 10px', fontSize: 13, border: '1px solid var(--color-border)', borderRadius: 4, background: 'var(--color-card)', color: 'var(--color-foreground)' }}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <label style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--color-foreground)' }}>Status</label>
                <select
                  value={status}
                  onChange={e => setStatus(e.target.value as any)}
                  style={{ padding: '8px 10px', fontSize: 12.5, border: '1px solid var(--color-border)', borderRadius: 4, background: 'var(--color-card)', color: 'var(--color-foreground)' }}
                >
                  <option value="ACTIVE">Active</option>
                  <option value="UPCOMING">Upcoming</option>
                  <option value="INACTIVE">Inactive</option>
                  <option value="ARCHIVED">Archived</option>
                </select>
              </div>
            </div>

            {/* Theme */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <label style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--color-foreground)' }}>Theme / Motif Inspiration</label>
              <input
                type="text"
                placeholder="e.g. Mughal Architecture, Peacock & Floral Filigree"
                value={theme}
                onChange={e => setTheme(e.target.value)}
                style={{ padding: '8px 10px', fontSize: 13, border: '1px solid var(--color-border)', borderRadius: 4, background: 'var(--color-card)', color: 'var(--color-foreground)' }}
              />
            </div>

            {/* Description */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <label style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--color-foreground)' }}>Description</label>
              <textarea
                rows={2}
                placeholder="Marketing notes, lookbook summary, target customer profile..."
                value={description}
                onChange={e => setDescription(e.target.value)}
                style={{ padding: '8px 10px', fontSize: 13, border: '1px solid var(--color-border)', borderRadius: 4, background: 'var(--color-card)', color: 'var(--color-foreground)', resize: 'vertical' }}
              />
            </div>

          </div>

          <div style={{
            padding: '14px 20px', borderTop: '1px solid var(--color-border)',
            display: 'flex', justifyContent: 'flex-end', gap: 10, background: 'var(--color-card)', flexShrink: 0,
          }}>
            <button type="button" onClick={onClose} className="btn btn-secondary btn-sm">
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || uploadingImage}
              className="btn btn-primary btn-sm"
            >
              {submitting ? 'Saving Collection...' : initialData ? 'Update Collection' : 'Create Collection'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

