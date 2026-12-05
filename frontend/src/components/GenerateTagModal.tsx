import React, { useState, useMemo } from 'react'
import { X, Tag, Sparkles, Check, Search, Layers, AlertCircle, ArrowRight, Filter } from 'lucide-react'
import { useGenerateTagsBatch, useGenerateTag, type TagItem } from '@/api/tagApi'
import { useInventoryItems } from '@/api/inventoryApi'
import { toast } from 'sonner'

export type MaterialCategory = 'ALL' | 'GOLD' | 'SILVER' | 'PLATINUM' | 'DIAMOND'

/**
 * Identifies raw materials, bullion bars, scrap, and consumables
 * that must NEVER be tagged as ready-made retail jewellery.
 */
export function isRawMaterialOrBullion(item: any): boolean {
  const itemType = String(item.itemType || item.product?.productType || '').toUpperCase().trim()
  const code = String(item.itemCode || item.sku || '').toUpperCase().trim()
  const name = String(item.name || '').toUpperCase().trim()

  const rawItemTypes = [
    'RAW_MATERIAL',
    'CONSUMABLE',
    'SCRAP',
    'BULLION',
    'GOLD_BULLION',
    'SILVER_BULLION',
    'PLATINUM_BULLION',
    'RAW_METAL',
    'MOLTEN_BAR',
  ]
  if (rawItemTypes.includes(itemType)) return true

  if (
    code.startsWith('BAR-CODE-MELT-') ||
    code.startsWith('M-CODE-MRCP-') ||
    code.startsWith('SCRAP-') ||
    code.startsWith('REF-CODE-REFINE-') ||
    code.startsWith('RAW-')
  ) {
    return true
  }

  if (
    name.includes('BULLION BAR') ||
    name.startsWith('MOLTEN GOLD') ||
    name.startsWith('MOLTEN SILVER') ||
    name.startsWith('SCRAP GOLD') ||
    name.startsWith('SCRAP SILVER')
  ) {
    return true
  }

  return false
}

/**
 * Accurately determines the metal/material category of an inventory item.
 * Explicit name, SKU, itemCode, and itemType take priority over a mismatched or default product metalType.
 */
export function detectItemMaterial(item: any): 'GOLD' | 'SILVER' | 'PLATINUM' | 'DIAMOND' {
  const directMetal = String(item.product?.metalType || item.metalType || '').toUpperCase().trim()
  const itemType = String(item.itemType || item.product?.productType || '').toUpperCase().trim()
  const catName = String(item.category?.name || item.product?.category?.name || '').toUpperCase().trim()
  const text = `${item.name || ''} ${item.sku || ''} ${item.itemCode || ''} ${item.description || ''}`.toUpperCase()
  const purity = String(item.purity || item.product?.purity || '').toUpperCase().trim()

  // 1. Explicit bullion type or diamond/gemstone itemType takes top precedence
  if (itemType.includes('SILVER') || itemType === 'SILVER_BULLION') {
    return 'SILVER'
  }
  if (itemType.includes('PLATINUM') || itemType === 'PLATINUM_BULLION') {
    return 'PLATINUM'
  }
  if (itemType.includes('DIAMOND') || itemType === 'LOOSE_DIAMOND' || itemType === 'GEMSTONE') {
    return 'DIAMOND'
  }
  if (itemType.includes('GOLD') || itemType === 'GOLD_BULLION') {
    return 'GOLD'
  }

  // 2. Explicit bullion bar name in text
  if (text.includes('SILVER BULLION') || text.startsWith('SILVER BAR')) {
    return 'SILVER'
  }
  if (text.includes('GOLD BULLION') || text.startsWith('MOLTEN GOLD')) {
    return 'GOLD'
  }

  // 3. Purity-based unambiguous detection
  if (purity === '925' || purity === '900' || purity === '800' || text.includes('STERLING')) {
    return 'SILVER'
  }
  if (purity.includes('PT') || purity === '950') {
    return 'PLATINUM'
  }
  if (
    purity.includes('K') ||
    purity === '916' ||
    purity === '750' ||
    purity === '585' ||
    purity === '375' ||
    text.includes('KDM') ||
    text.includes('HALLMARK')
  ) {
    return 'GOLD'
  }
  if (purity === '999') {
    return text.includes('SILVER') ? 'SILVER' : 'GOLD'
  }

  // 4. Diamond keywords in text or category
  if (
    text.includes('DIAMOND') ||
    text.includes('SOLITAIRE') ||
    text.includes('LAB-GROWN') ||
    text.includes('CVD') ||
    catName.includes('DIAMOND') ||
    catName.includes('SOLITAIRE') ||
    catName.includes('GEMSTONE')
  ) {
    return 'DIAMOND'
  }

  // 5. Direct metalType from product or item if not overridden
  if (directMetal === 'SILVER') return 'SILVER'
  if (directMetal === 'PLATINUM') return 'PLATINUM'
  if (directMetal === 'DIAMOND') return 'DIAMOND'
  if (directMetal === 'GOLD') return 'GOLD'

  // 6. Generic text or category fallback
  if (catName.includes('SILVER') || text.includes('SILVER')) return 'SILVER'
  if (catName.includes('PLATINUM') || text.includes('PLATINUM')) return 'PLATINUM'
  if (catName.includes('GOLD') || text.includes('GOLD')) return 'GOLD'

  return 'GOLD'
}

export function formatMaterialPurity(item: any): string {
  const mat = detectItemMaterial(item)
  const purity = item.purity || item.product?.purity || ''
  const matLabel =
    mat === 'GOLD'
      ? 'Gold'
      : mat === 'SILVER'
      ? 'Silver'
      : mat === 'PLATINUM'
      ? 'Platinum'
      : 'Diamond'

  if (purity) {
    return `${matLabel} ${purity}`
  }
  return matLabel
}

interface GenerateTagModalProps {
  preselectedItemId?: string
  preselectedItemIds?: string[]
  onClose: () => void
  onSuccess: (tags: TagItem[]) => void
}

export function GenerateTagModal({ preselectedItemId, preselectedItemIds, onClose, onSuccess }: GenerateTagModalProps) {
  const { data: inventoryData, isLoading: isInvLoading } = useInventoryItems({ limit: '100' })
  const inventoryItems = Array.isArray(inventoryData?.items)
    ? inventoryData.items
    : Array.isArray(inventoryData)
    ? inventoryData
    : []

  // Filter items that do not have a tag yet and are eligible (IN_STOCK, non-raw)
  const untaggedItems = useMemo(() => {
    if (!Array.isArray(inventoryItems)) return []
    return inventoryItems.filter(item => {
      const isAlreadyTagged = Boolean((item as any).tag)
      const isEligibleType = !['RAW_MATERIAL', 'CONSUMABLE'].includes(item.itemType)
      const isInStock = item.status === 'IN_STOCK'
      return !isAlreadyTagged && isEligibleType && isInStock
    })
  }, [inventoryItems])

  const [selectedItemIds, setSelectedItemIds] = useState<string[]>(
    preselectedItemIds?.length
      ? preselectedItemIds
      : preselectedItemId
      ? [preselectedItemId]
      : []
  )
  const [selectedMaterial, setSelectedMaterial] = useState<MaterialCategory>('ALL')
  const [searchQuery, setSearchQuery] = useState('')
  const [prefix, setPrefix] = useState('TAG')
  const [singleHuid, setSingleHuid] = useState('')
  const [customTagNumber, setCustomTagNumber] = useState('')
  const [huidError, setHuidError] = useState('')

  const generateSingleMutation = useGenerateTag()
  const generateBatchMutation = useGenerateTagsBatch()
  const isGenerating = generateSingleMutation.isPending || generateBatchMutation.isPending

  // Material item counts for badges and quick navigation
  const materialCounts = useMemo(() => {
    const counts = {
      ALL: untaggedItems.length,
      GOLD: 0,
      SILVER: 0,
      PLATINUM: 0,
      DIAMOND: 0,
    }
    for (const item of untaggedItems) {
      const mat = detectItemMaterial(item)
      counts[mat]++
    }
    return counts
  }, [untaggedItems])

  const filteredItems = useMemo(() => {
    return untaggedItems.filter(item => {
      // 1. Filter by selected material
      if (selectedMaterial !== 'ALL') {
        const itemMat = detectItemMaterial(item)
        if (itemMat !== selectedMaterial) return false
      }

      // 2. Filter by search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim()
        const match =
          item.itemCode.toLowerCase().includes(q) ||
          item.name.toLowerCase().includes(q) ||
          (item.sku || '').toLowerCase().includes(q) ||
          (item.barcode || '').toLowerCase().includes(q) ||
          (item.purity || '').toLowerCase().includes(q) ||
          (item.category?.name || '').toLowerCase().includes(q)
        if (!match) return false
      }

      return true
    })
  }, [untaggedItems, selectedMaterial, searchQuery])

  const handleToggleItem = (id: string) => {
    setSelectedItemIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    )
  }

  const handleSelectAll = () => {
    const currentFilterIds = filteredItems.map(i => i.id)
    const allCurrentSelected = currentFilterIds.length > 0 && currentFilterIds.every(id => selectedItemIds.includes(id))

    if (allCurrentSelected) {
      setSelectedItemIds(prev => prev.filter(id => !currentFilterIds.includes(id)))
    } else {
      setSelectedItemIds(prev => Array.from(new Set([...prev, ...currentFilterIds])))
    }
  }

  const handleHuidChange = (val: string) => {
    const cleaned = val.trim().toUpperCase()
    setSingleHuid(cleaned)
    if (cleaned && !/^[A-Z0-9]{6}$/.test(cleaned)) {
      setHuidError('HUID must be exactly 6 alphanumeric characters (e.g. AB1234)')
    } else {
      setHuidError('')
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (selectedItemIds.length === 0) {
      return toast.error('Please select at least one inventory item to generate tags.')
    }

    if (selectedItemIds.length === 1 && singleHuid && !/^[A-Z0-9]{6}$/.test(singleHuid)) {
      return toast.error('HUID must be exactly 6 alphanumeric characters.')
    }

    try {
      if (selectedItemIds.length === 1) {
        const singleTag = await generateSingleMutation.mutateAsync({
          inventoryItemId: selectedItemIds[0]!,
          huid: singleHuid || undefined,
          tagNumber: customTagNumber.trim() || undefined,
          prefix: prefix.trim() || 'TAG',
        })
        toast.success(`Tag generated: ${singleTag.tagNumber}`)
        onSuccess([singleTag])
      } else {
        const batchPayload = {
          prefix: prefix.trim() || 'TAG',
          items: selectedItemIds.map(id => ({
            inventoryItemId: id,
          })),
        }
        const createdTags = await generateBatchMutation.mutateAsync(batchPayload)
        toast.success(`Successfully generated ${createdTags.length} tags.`)
        onSuccess(createdTags)
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to generate tags. Please try again.')
    }
  }

  const fmt = (n?: number | string) => (n !== undefined ? '₹' + Number(n).toLocaleString('en-IN') : '—')
  const fmtWt = (n?: number | string) => (n !== undefined ? Number(n).toFixed(3) + 'g' : '—')

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(0, 0, 0, 0.6)',
        backdropFilter: 'blur(3px)',
      }}
      onClick={e => e.target === e.currentTarget && onClose()}
    >
      <div
        style={{
          background: 'var(--color-card, #ffffff)',
          color: 'var(--color-foreground, #0f172a)',
          border: '1px solid var(--color-border, #e2e8f0)',
          borderRadius: 12,
          width: 720,
          maxWidth: '96vw',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 20px 50px rgba(0,0,0,0.3)',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid var(--color-border, #e2e8f0)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 8,
                background: 'color-mix(in srgb, hsl(var(--primary)) 16%, transparent)',
                color: 'hsl(var(--primary))',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Tag size={18} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Generate Jewellery Tag</h3>
              <p style={{ margin: 0, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                Select eligible untagged inventory items to allocate sequential tags
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              color: 'var(--color-muted-foreground)',
              padding: 4,
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Content Body */}
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
          <div style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 14, overflowY: 'auto', flex: 1 }}>
            
            {/* Tag Prefix & Settings Row */}
            <div style={{ display: 'grid', gridTemplateColumns: selectedItemIds.length === 1 ? '1fr 1fr 1fr' : '1fr 2fr', gap: 12 }}>
              <div>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 4 }}>
                  Tag Prefix
                </label>
                <input
                  type="text"
                  value={prefix}
                  maxLength={6}
                  onChange={e => setPrefix(e.target.value.toUpperCase())}
                  placeholder="TAG"
                  style={{
                    width: '100%',
                    padding: '7px 10px',
                    fontSize: 13,
                    borderRadius: 6,
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-card)',
                    color: 'var(--color-foreground)',
                    fontWeight: 700,
                  }}
                />
              </div>

              {selectedItemIds.length <= 1 ? (
                <>
                  <div>
                    <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 4 }}>
                      BIS Hallmark Unique ID (6 Characters)
                    </label>
                    <input
                      type="text"
                      value={singleHuid}
                      maxLength={6}
                      onChange={e => handleHuidChange(e.target.value)}
                      placeholder="e.g. AB12CD (Optional)"
                      style={{
                        width: '100%',
                        padding: '7px 10px',
                        fontSize: 13,
                        borderRadius: 6,
                        border: huidError ? '1px solid #ef4444' : '1px solid var(--color-border)',
                        background: 'var(--color-card)',
                        color: 'var(--color-foreground)',
                        fontFamily: 'monospace',
                        fontWeight: 600,
                        letterSpacing: '0.5px',
                      }}
                    />
                    {huidError && <span style={{ fontSize: 10, color: '#ef4444' }}>{huidError}</span>}
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 4 }}>
                      Custom Tag # (Optional)
                    </label>
                    <input
                      type="text"
                      value={customTagNumber}
                      onChange={e => setCustomTagNumber(e.target.value)}
                      placeholder="Leave blank for auto"
                      style={{
                        width: '100%',
                        padding: '7px 10px',
                        fontSize: 13,
                        borderRadius: 6,
                        border: '1px solid var(--color-border)',
                        background: 'var(--color-card)',
                        color: 'var(--color-foreground)',
                      }}
                    />
                  </div>
                </>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>
                    BIS Hallmark HUID & Tag Number
                  </label>
                  <span style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>
                    Batch generation uses sequential numbering. HUIDs can be assigned individually after creation.
                  </span>
                </div>
              )}

              {selectedItemIds.length > 1 && (
                <div style={{ display: 'flex', alignItems: 'center', background: 'hsl(var(--muted))', borderRadius: 6, padding: '0 12px', fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                  <Layers size={14} style={{ marginRight: 6, color: 'hsl(var(--primary))' }} />
                  Sequential tag numbers will be allocated automatically for all {selectedItemIds.length} items.
                </div>
              )}
            </div>

            {/* Inventory Item Picker Section */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--color-foreground)' }}>
                    Eligible Untagged Items ({filteredItems.length})
                  </span>
                  {selectedMaterial !== 'ALL' && (
                    <span
                      style={{
                        fontSize: 11,
                        padding: '1px 8px',
                        borderRadius: 12,
                        background: 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)',
                        color: 'hsl(var(--primary))',
                        fontWeight: 600,
                      }}
                    >
                      {selectedMaterial === 'GOLD' ? 'Gold Only' : selectedMaterial === 'SILVER' ? 'Silver Only' : selectedMaterial === 'PLATINUM' ? 'Platinum Only' : 'Diamond Only'}
                    </span>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  {/* Metal/Material Filter Dropdown */}
                  <select
                    aria-label="Filter by metal"
                    data-testid="material-filter-dropdown"
                    value={selectedMaterial}
                    onChange={e => setSelectedMaterial(e.target.value as MaterialCategory)}
                    style={{
                      padding: '5px 8px',
                      fontSize: 12,
                      borderRadius: 4,
                      border: '1px solid var(--color-border)',
                      background: 'var(--color-card)',
                      color: 'var(--color-foreground)',
                      cursor: 'pointer',
                      outline: 'none',
                    }}
                  >
                    <option value="ALL">All Materials ({materialCounts.ALL})</option>
                    <option value="GOLD">🥇 Gold ({materialCounts.GOLD})</option>
                    <option value="SILVER">🥈 Silver ({materialCounts.SILVER})</option>
                    <option value="PLATINUM">⚪ Platinum ({materialCounts.PLATINUM})</option>
                    <option value="DIAMOND">💎 Diamond ({materialCounts.DIAMOND})</option>
                  </select>

                  <div style={{ position: 'relative', width: 190 }}>
                    <Search size={13} style={{ position: 'absolute', left: 8, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted-foreground)' }} />
                    <input
                      type="text"
                      placeholder="Filter by code or name..."
                      value={searchQuery}
                      onChange={e => setSearchQuery(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '5px 8px 5px 26px',
                        fontSize: 12,
                        borderRadius: 4,
                        border: '1px solid var(--color-border)',
                        background: 'var(--color-card)',
                        color: 'var(--color-foreground)',
                      }}
                    />
                  </div>

                  {filteredItems.length > 0 && (
                    <button
                      type="button"
                      onClick={handleSelectAll}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'hsl(var(--primary))',
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: 'pointer',
                        padding: '4px 6px',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {filteredItems.every(i => selectedItemIds.includes(i.id)) ? 'Deselect All' : 'Select All'}
                    </button>
                  )}
                </div>
              </div>

              {/* Quick Material Filter Pills */}
              <div
                data-testid="material-filter-pills"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  flexWrap: 'wrap',
                }}
              >
                <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', display: 'inline-flex', alignItems: 'center', gap: 4, marginRight: 2 }}>
                  <Filter size={11} /> Filter:
                </span>
                {[
                  { id: 'ALL' as const, label: 'All Items', icon: '✨', count: materialCounts.ALL },
                  { id: 'GOLD' as const, label: 'Gold', icon: '🥇', count: materialCounts.GOLD },
                  { id: 'SILVER' as const, label: 'Silver', icon: '🥈', count: materialCounts.SILVER },
                  { id: 'PLATINUM' as const, label: 'Platinum', icon: '⚪', count: materialCounts.PLATINUM },
                  { id: 'DIAMOND' as const, label: 'Diamond', icon: '💎', count: materialCounts.DIAMOND },
                ].map(tab => {
                  const isSelected = selectedMaterial === tab.id
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      data-testid={`material-tab-${tab.id.toLowerCase()}`}
                      onClick={() => setSelectedMaterial(tab.id)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        padding: '3px 10px',
                        fontSize: 11.5,
                        fontWeight: isSelected ? 700 : 500,
                        borderRadius: 16,
                        border: isSelected
                          ? '1px solid hsl(var(--primary))'
                          : '1px solid var(--color-border)',
                        background: isSelected
                          ? 'color-mix(in srgb, hsl(var(--primary)) 16%, transparent)'
                          : 'var(--color-card)',
                        color: isSelected ? 'hsl(var(--primary))' : 'var(--color-foreground)',
                        cursor: 'pointer',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      <span>{tab.icon}</span>
                      <span>{tab.label}</span>
                      <span
                        style={{
                          fontSize: 10,
                          padding: '1px 5px',
                          borderRadius: 10,
                          background: isSelected
                            ? 'hsl(var(--primary))'
                            : 'color-mix(in srgb, var(--color-foreground) 8%, transparent)',
                          color: isSelected ? '#ffffff' : 'var(--color-muted-foreground)',
                          fontWeight: 600,
                        }}
                      >
                        {tab.count}
                      </span>
                    </button>
                  )
                })}
              </div>

              {/* Items List Table */}
              <div
                style={{
                  border: '1px solid var(--color-border)',
                  borderRadius: 6,
                  maxHeight: 260,
                  overflowY: 'auto',
                  background: 'var(--color-card)',
                }}
              >
                {isInvLoading ? (
                  <div style={{ padding: 30, textAlign: 'center', fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                    Loading inventory items...
                  </div>
                ) : filteredItems.length === 0 ? (
                  <div style={{ padding: 30, textAlign: 'center', fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                    {untaggedItems.length === 0 ? (
                      'All eligible physical inventory items already have active tags assigned.'
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                        <span>
                          No {selectedMaterial !== 'ALL' ? selectedMaterial.toLowerCase() : ''} items match your{' '}
                          {searchQuery ? 'search and ' : ''}filter.
                        </span>
                        {(selectedMaterial !== 'ALL' || searchQuery) && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedMaterial('ALL')
                              setSearchQuery('')
                            }}
                            style={{
                              background: 'none',
                              border: '1px solid var(--color-border)',
                              borderRadius: 4,
                              color: 'hsl(var(--primary))',
                              fontSize: 11,
                              fontWeight: 600,
                              padding: '3px 8px',
                              cursor: 'pointer',
                            }}
                          >
                            Clear Filters
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                    <thead>
                      <tr style={{ background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)', textAlign: 'left' }}>
                        <th style={{ padding: '8px 10px', width: 30 }}></th>
                        <th style={{ padding: '8px 10px' }}>Item Code</th>
                        <th style={{ padding: '8px 10px' }}>Product / Description</th>
                        <th style={{ padding: '8px 10px' }}>Metal / Purity</th>
                        <th style={{ padding: '8px 10px', textAlign: 'right' }}>Gross Wt</th>
                        <th style={{ padding: '8px 10px', textAlign: 'right' }}>Price</th>
                        <th style={{ padding: '8px 10px' }}>Branch</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredItems.map(item => {
                        const isSelected = selectedItemIds.includes(item.id)
                        return (
                          <tr
                            key={item.id}
                            onClick={() => handleToggleItem(item.id)}
                            style={{
                              borderBottom: '1px solid var(--color-border)',
                              cursor: 'pointer',
                              background: isSelected ? 'color-mix(in srgb, hsl(var(--primary)) 12%, transparent)' : 'transparent',
                            }}
                          >
                            <td style={{ padding: '8px 10px', textAlign: 'center' }} onClick={e => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => handleToggleItem(item.id)}
                                style={{ cursor: 'pointer' }}
                              />
                            </td>
                            <td style={{ padding: '8px 10px', fontWeight: 700, color: 'hsl(var(--primary))' }}>
                              {item.itemCode}
                            </td>
                            <td style={{ padding: '8px 10px' }}>
                              <div style={{ fontWeight: 600 }}>{item.name}</div>
                              <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>
                                {item.sku} {item.category?.name ? `· ${item.category.name}` : ''}
                              </div>
                            </td>
                            <td style={{ padding: '8px 10px' }}>
                              <span style={{ fontWeight: 600 }}>{formatMaterialPurity(item)}</span>
                            </td>
                            <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 600 }}>
                              {fmtWt(item.grossWeight)}
                            </td>
                            <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 700 }}>
                              {fmt(item.sellingPrice)}
                            </td>
                            <td style={{ padding: '8px 10px', color: 'var(--color-muted-foreground)' }}>
                              {item.branch?.name || 'Main Branch'}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>

          </div>

          {/* Footer Actions */}
          <div
            style={{
              padding: '12px 20px',
              borderTop: '1px solid var(--color-border, #e2e8f0)',
              background: 'hsl(var(--muted))',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)' }}>
              {selectedItemIds.length > 0 ? (
                <span>
                  <strong style={{ color: 'hsl(var(--primary))' }}>{selectedItemIds.length}</strong> item{selectedItemIds.length === 1 ? '' : 's'} selected
                </span>
              ) : (
                <span style={{ color: 'var(--color-muted-foreground)' }}>Select items above to generate tags</span>
              )}
            </div>

            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                onClick={onClose}
                className="btn btn-secondary btn-sm"
                style={{ padding: '6px 14px' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={selectedItemIds.length === 0 || isGenerating}
                className="btn btn-primary btn-sm"
                style={{
                  padding: '6px 18px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  opacity: selectedItemIds.length === 0 || isGenerating ? 0.6 : 1,
                  cursor: selectedItemIds.length === 0 || isGenerating ? 'not-allowed' : 'pointer',
                }}
              >
                <Sparkles size={14} />
                {isGenerating
                  ? 'Generating...'
                  : selectedItemIds.length <= 1
                  ? 'Generate Tag'
                  : `Generate ${selectedItemIds.length} Tags`}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
