import React, { useState, useEffect, useMemo } from 'react'
import {
  X,
  Save,
  AlertCircle,
  Sparkles,
  Layers,
  Tag,
  Scale,
  DollarSign,
  Gem,
  Plus,
  Trash2,
  CheckCircle2,
  ShieldCheck,
  Percent,
  RefreshCw,
  Info,
} from 'lucide-react'
import {
  type Product,
  type CreateProductInput,
  useProductCategories,
  useCreateProduct,
  useUpdateProduct,
  METALS,
  PURITIES,
  METAL_PURITY_MAP,
  getPuritiesForMetal,
} from '@/api/productApi'
import { toast } from 'sonner'

export interface ReadyMadeProductMasterFormProps {
  onClose: () => void
  onSuccess: (product: Product) => void
  initialProduct?: Product | null
}

export interface StoneSpecificationItem {
  id: string
  stoneType: string
  isLabGrown: boolean
  shape: string
  cut: string
  color: string
  clarity: string
  stoneCount: number
  totalCarats: number
  certificateRequirement: string
}

const ARTICLE_TYPES = [
  'Ring',
  'Necklace',
  'Earrings',
  'Bracelet',
  'Pendant',
  'Bangles',
  'Chain',
  'Mangalsutra',
  'Nose Pin',
  'Other',
]

const METAL_COLORS = ['Yellow', 'White', 'Rose', 'Two-Tone', 'Tri-Color']

const STONE_TYPES = [
  'Natural Diamond',
  'Lab-Grown Diamond',
  'Ruby',
  'Emerald',
  'Blue Sapphire',
  'Yellow Sapphire',
  'Tanzanite',
  'Pearl',
  'Polki / Uncut Diamond',
  'Cubic Zirconia (CZ)',
  'Other Precious Gemstone',
]

const STONE_SHAPES = [
  'Round',
  'Princess',
  'Cushion',
  'Oval',
  'Emerald Cut',
  'Pear',
  'Marquise',
  'Radiant',
  'Heart',
  'Asscher',
  'Baguette',
  'Trilliant',
]

const STONE_CUTS = ['Ideal / Excellent', 'Very Good', 'Good', 'Fair', 'Poor']

const STONE_COLORS = ['D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'Fancy Color', 'Vivid', 'Deep']

const STONE_CLARITIES = ['FL', 'IF', 'VVS1', 'VVS2', 'VS1', 'VS2', 'SI1', 'SI2', 'I1', 'I2', 'I3']

const CERT_ISSUERS = ['GIA', 'IGI', 'HRD', 'SGL', 'In-house Certificate', 'None']

const PURITY_FACTORS: Record<string, number> = {
  '24K': 0.999,
  '999': 0.999,
  '22K': 0.916,
  '916': 0.916,
  '20K': 0.833,
  '18K': 0.75,
  '750': 0.75,
  '14K': 0.585,
  '585': 0.585,
  '10K': 0.417,
  '9K': 0.375,
  '925': 0.925,
  '950': 0.95,
}

const cardStyle: React.CSSProperties = {
  background: 'var(--color-card, #1e293b)',
  border: '1px solid var(--color-border, #334155)',
  borderRadius: 8,
  padding: 18,
  marginBottom: 16,
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  height: 36,
  fontSize: 13,
  padding: '0 10px',
  borderRadius: 6,
  border: '1px solid var(--color-border, #334155)',
  background: 'var(--color-input, #0f172a)',
  color: 'inherit',
  outline: 'none',
}

const labelStyle: React.CSSProperties = {
  fontSize: 12,
  fontWeight: 600,
  display: 'block',
  marginBottom: 5,
  color: 'var(--color-foreground, #f8fafc)',
}

export function ReadyMadeProductMasterForm({
  onClose,
  onSuccess,
  initialProduct,
}: ReadyMadeProductMasterFormProps) {
  const { data: categories = [] } = useProductCategories()
  const createMutation = useCreateProduct()
  const updateMutation = useUpdateProduct()

  // ─── Section A: Product Information ──────────────────────────────────────────
  const [productCategory, setProductCategory] = useState(() => {
    return initialProduct?.categoryId || 'Rings'
  })
  const [articleType, setArticleType] = useState(() => {
    return (initialProduct?.metadata as any)?.articleType || 'Ring'
  })
  const [name, setName] = useState(() => initialProduct?.name || '')
  const [collection, setCollection] = useState(() => initialProduct?.collection || '')
  const [sku, setSku] = useState(() => initialProduct?.sku || '')
  const [brand, setBrand] = useState(() => initialProduct?.brand || 'JewelOS Signature')
  const [description, setDescription] = useState(() => initialProduct?.description || '')
  const [imageUrl, setImageUrl] = useState(() => (initialProduct?.metadata as any)?.imageUrl || '')
  const [hsnCode, setHsnCode] = useState(() => initialProduct?.hsnCode || '7113')

  // ─── Section B: Metal Specifications ─────────────────────────────────────────
  const [metalType, setMetalType] = useState<'GOLD' | 'SILVER' | 'PLATINUM'>(() => {
    const m = (initialProduct?.metalType || 'GOLD').toUpperCase()
    return m === 'SILVER' ? 'SILVER' : m === 'PLATINUM' ? 'PLATINUM' : 'GOLD'
  })
  const [metalColor, setMetalColor] = useState(() => {
    return (initialProduct?.metadata as any)?.metalColor || 'Yellow'
  })
  const [purity, setPurity] = useState(() => initialProduct?.purity || '22K')
  const [grossWeight, setGrossWeight] = useState(() => String(initialProduct?.grossWeight ?? '8.500'))
  const [wastagePercent, setWastagePercent] = useState(() => String(initialProduct?.wastagePercent ?? '2.5'))
  const [makingCharge, setMakingCharge] = useState(() => String(initialProduct?.makingCharge ?? '450'))
  const [makingChargeType, setMakingChargeType] = useState<'PER_GRAM' | 'FIXED' | 'PERCENTAGE'>(() => {
    return (initialProduct?.makingChargeType as any) || 'PER_GRAM'
  })

  // ─── Section C: Multi-Stone & Diamond Specifications ─────────────────────────
  const [stones, setStones] = useState<StoneSpecificationItem[]>(() => {
    const metaStones = (initialProduct?.metadata as any)?.stones
    if (Array.isArray(metaStones) && metaStones.length > 0) {
      return metaStones
    }
    if (initialProduct?.diamondCarat || initialProduct?.diamondClarity) {
      return [
        {
          id: 'stone-init-1',
          stoneType: initialProduct.gemstoneType || 'Natural Diamond',
          isLabGrown: false,
          shape: initialProduct.diamondShape || 'Round',
          cut: initialProduct.diamondCut || 'Ideal / Excellent',
          color: initialProduct.diamondColor || 'G',
          clarity: initialProduct.diamondClarity || 'VVS1',
          stoneCount: (initialProduct.metadata as any)?.stonePieces || 1,
          totalCarats: Number(initialProduct.diamondCarat) || 0.5,
          certificateRequirement: initialProduct.certificateIssuer || 'GIA',
        },
      ]
    }
    return []
  })

  // ─── Section D: Pricing ──────────────────────────────────────────────────────
  const [costPrice, setCostPrice] = useState(() => String(initialProduct?.costPrice ?? '45000'))
  const [markupPercent, setMarkupPercent] = useState(() => {
    const cost = Number(initialProduct?.costPrice) || 0
    const retail = Number(initialProduct?.sellingPrice) || 0
    if (cost > 0 && retail > cost) {
      return ((retail - cost) / cost * 100).toFixed(1)
    }
    return '25'
  })
  const [sellingPrice, setSellingPrice] = useState(() => String(initialProduct?.sellingPrice ?? '56250'))
  const [taxRate, setTaxRate] = useState(() => String(initialProduct?.taxRate ?? '3.0'))

  const [saving, setSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  // Auto-generate unique SKU helper
  const handleAutoGenerateSku = () => {
    const prefix = metalType === 'PLATINUM' ? 'PLT' : metalType === 'SILVER' ? 'SLV' : 'GLD'
    const artPrefix = articleType.slice(0, 3).toUpperCase()
    const rand = Math.floor(1000 + Math.random() * 9000)
    const year = new Date().getFullYear().toString().slice(-2)
    setSku(`RM-${prefix}-${artPrefix}${year}-${rand}`)
  }

  // Set default SKU if none exists
  useEffect(() => {
    if (!sku) {
      handleAutoGenerateSku()
    }
  }, [])

  // Update available purities when metalType changes
  const availablePurities = useMemo(() => {
    return getPuritiesForMetal(metalType)
  }, [metalType])

  useEffect(() => {
    if (!availablePurities.includes(purity)) {
      setPurity(availablePurities[0] || '22K')
    }
  }, [metalType, availablePurities])

  // Aggregate stone carats and grams from multi-stone array
  const totalStoneCarats = useMemo(() => {
    return Number(
      stones.reduce((sum, s) => sum + (Number(s.totalCarats) || 0), 0).toFixed(4)
    )
  }, [stones])

  // 1 carat = 0.20 grams
  const stoneWeightGrams = useMemo(() => {
    return Number((totalStoneCarats * 0.2).toFixed(4))
  }, [totalStoneCarats])

  // Net Metal Weight (Gross - Stone Weight in grams)
  const netMetalWeight = useMemo(() => {
    const gross = parseFloat(grossWeight) || 0
    const net = Math.max(0, gross - stoneWeightGrams)
    return Number(net.toFixed(4))
  }, [grossWeight, stoneWeightGrams])

  // Fine Metal Weight
  const fineMetalWeight = useMemo(() => {
    const factor = PURITY_FACTORS[purity] || (metalType === 'SILVER' ? 0.925 : 0.916)
    return Number((netMetalWeight * factor).toFixed(4))
  }, [netMetalWeight, purity, metalType])

  // Pricing synchronization
  const handleCostPriceChange = (newCostStr: string) => {
    setCostPrice(newCostStr)
    const cost = parseFloat(newCostStr) || 0
    const markup = parseFloat(markupPercent) || 0
    if (cost > 0) {
      const calculatedRetail = Math.round(cost * (1 + markup / 100))
      setSellingPrice(String(calculatedRetail))
    }
  }

  const handleMarkupChange = (newMarkupStr: string) => {
    setMarkupPercent(newMarkupStr)
    const markup = parseFloat(newMarkupStr) || 0
    const cost = parseFloat(costPrice) || 0
    if (cost > 0) {
      const calculatedRetail = Math.round(cost * (1 + markup / 100))
      setSellingPrice(String(calculatedRetail))
    }
  }

  const handleSellingPriceChange = (newRetailStr: string) => {
    setSellingPrice(newRetailStr)
    const retail = parseFloat(newRetailStr) || 0
    const cost = parseFloat(costPrice) || 0
    if (cost > 0 && retail > 0) {
      const calculatedMarkup = (((retail - cost) / cost) * 100).toFixed(1)
      setMarkupPercent(calculatedMarkup)
    }
  }

  // Stone management handlers
  const handleAddStone = () => {
    const newStone: StoneSpecificationItem = {
      id: `stone-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      stoneType: 'Natural Diamond',
      isLabGrown: false,
      shape: 'Round',
      cut: 'Ideal / Excellent',
      color: 'G',
      clarity: 'VS1',
      stoneCount: 1,
      totalCarats: 0.25,
      certificateRequirement: 'GIA',
    }
    setStones([...stones, newStone])
  }

  const handleRemoveStone = (id: string) => {
    setStones(stones.filter((s) => s.id !== id))
  }

  const handleStoneFieldChange = (id: string, field: keyof StoneSpecificationItem, value: any) => {
    setStones(
      stones.map((s) => {
        if (s.id !== id) return s
        return { ...s, [field]: value }
      })
    )
  }

  // Submit Handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)

    if (!name.trim()) {
      setErrorMsg('Product Name is required.')
      return
    }

    if (!sku.trim()) {
      setErrorMsg('Product SKU / Design Code is required.')
      return
    }

    const gross = parseFloat(grossWeight) || 0
    if (gross <= 0) {
      setErrorMsg('Gross weight must be greater than 0.')
      return
    }

    if (netMetalWeight <= 0) {
      setErrorMsg('Net metal weight cannot be 0 or negative. Check stone weight and gross weight.')
      return
    }

    setSaving(true)

    // Primary stone extract for top-level schema fields
    const primaryStone = stones[0]

    const payload: CreateProductInput = {
      name: name.trim(),
      sku: sku.trim().toUpperCase(),
      productType: 'JEWELLERY',
      categoryId: productCategory.startsWith('cat-') ? productCategory : undefined,
      collection: collection.trim() || undefined,
      brand: brand.trim() || undefined,
      description: description.trim() || undefined,
      metalType,
      purity,
      grossWeight: gross,
      netWeight: netMetalWeight,
      fineWeight: fineMetalWeight,
      stoneWeight: stoneWeightGrams,
      makingCharge: parseFloat(makingCharge) || 0,
      makingChargeType,
      wastagePercent: parseFloat(wastagePercent) || 0,
      taxRate: parseFloat(taxRate) || 3.0,
      hsnCode: hsnCode.trim() || '7113',
      costPrice: parseFloat(costPrice) || 0,
      sellingPrice: parseFloat(sellingPrice) || 0,
      status: 'ACTIVE',
      unit: 'PIECE',
      // Primary stone attributes for backward compatibility
      diamondCarat: primaryStone ? Number(primaryStone.totalCarats) : undefined,
      diamondCut: primaryStone?.cut || undefined,
      diamondColor: primaryStone?.color || undefined,
      diamondClarity: primaryStone?.clarity || undefined,
      diamondShape: primaryStone?.shape || undefined,
      gemstoneType: primaryStone?.stoneType || undefined,
      certificateIssuer: primaryStone?.certificateRequirement !== 'None' ? primaryStone?.certificateRequirement : undefined,
      metadata: {
        articleType,
        metalColor,
        imageUrl: imageUrl.trim() || undefined,
        stones,
        totalStoneCarats,
        stoneWeightGrams,
        standardPurchaseCost: parseFloat(costPrice) || 0,
        suggestedRetailPrice: parseFloat(sellingPrice) || 0,
        markupPercent: parseFloat(markupPercent) || 0,
      },
    }

    try {
      let saved: Product
      if (initialProduct?.id) {
        saved = await updateMutation.mutateAsync({ id: initialProduct.id, input: payload })
        toast.success(`Ready-Made Product Master '${saved.name}' updated successfully.`)
      } else {
        saved = await createMutation.mutateAsync(payload)
        toast.success(`Ready-Made Product Master '${saved.name}' created successfully.`)
      }
      onSuccess(saved)
    } catch (err: any) {
      console.error('Failed to save Ready-Made Product Master:', err)
      setErrorMsg(err.message || 'Failed to save Ready-Made Product Master. Please check fields.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 600,
        background: 'rgba(0, 0, 0, 0.7)',
        backdropFilter: 'blur(3px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        style={{
          background: 'var(--color-card, #0f172a)',
          color: 'var(--color-foreground, #f8fafc)',
          borderRadius: 10,
          width: 980,
          maxWidth: '96vw',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 25px 60px rgba(0,0,0,0.4)',
          border: '1px solid var(--color-border, #334155)',
        }}
      >
        {/* Modal Header */}
        <div
          style={{
            padding: '16px 22px',
            borderBottom: '1px solid var(--color-border, #334155)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'hsl(var(--muted) / 0.3)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 32,
                height: 32,
                borderRadius: 8,
                background: 'rgba(234, 179, 8, 0.15)',
                color: '#eab308',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Sparkles size={18} />
            </div>
            <div>
              <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>
                {initialProduct ? 'Edit Ready-Made Product Master' : 'Add Ready-Made Product Master'}
              </h2>
              <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: 0 }}>
                Define central finished jewellery design catalog, metal purity, multi-stone specifications and retail pricing
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn btn-secondary btn-sm"
            style={{ padding: '6px 10px' }}
            title="Close"
          >
            <X size={16} />
          </button>
        </div>

        {/* Modal Body / Scrollable Content */}
        <form onSubmit={handleSubmit} style={{ overflowY: 'auto', padding: '20px 22px', flex: 1 }}>
          {errorMsg && (
            <div
              style={{
                background: 'rgba(239, 68, 68, 0.12)',
                border: '1px solid rgba(239, 68, 68, 0.3)',
                color: '#f87171',
                padding: '10px 14px',
                borderRadius: 6,
                marginBottom: 16,
                fontSize: 13,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <AlertCircle size={16} />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Section A: Product Information */}
          <div style={cardStyle}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                marginBottom: 14,
                borderBottom: '1px solid var(--color-border)',
                paddingBottom: 8,
              }}
            >
              <Layers size={16} style={{ color: '#eab308' }} />
              <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: 'var(--color-foreground)' }}>
                A. Product Information
              </h3>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
              <div>
                <label style={labelStyle}>Jewellery Article Type *</label>
                <select
                  value={articleType}
                  onChange={(e) => setArticleType(e.target.value)}
                  style={inputStyle}
                  required
                >
                  {ARTICLE_TYPES.map((art) => (
                    <option key={art} value={art}>
                      {art}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={labelStyle}>Product Category</label>
                <select
                  value={productCategory}
                  onChange={(e) => setProductCategory(e.target.value)}
                  style={inputStyle}
                >
                  {categories.length > 0
                    ? categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))
                    : ARTICLE_TYPES.map((art) => (
                        <option key={art} value={art}>
                          {art} Jewellery
                        </option>
                      ))}
                </select>
              </div>

              <div style={{ gridColumn: 'span 2' }}>
                <label style={labelStyle}>Product Name *</label>
                <input
                  type="text"
                  placeholder="e.g. 22K Royal Floral Diamond Ring"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  style={inputStyle}
                  required
                />
              </div>

              <div>
                <label style={labelStyle}>Design Name / Collection</label>
                <input
                  type="text"
                  placeholder="e.g. Heritage Royale 2026"
                  value={collection}
                  onChange={(e) => setCollection(e.target.value)}
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>
                  Design Code / SKU *
                  <button
                    type="button"
                    onClick={handleAutoGenerateSku}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: '#eab308',
                      fontSize: 11,
                      cursor: 'pointer',
                      marginLeft: 8,
                      textDecoration: 'underline',
                    }}
                  >
                    Auto Generate
                  </button>
                </label>
                <input
                  type="text"
                  placeholder="e.g. RM-GLD-RNG26-1042"
                  value={sku}
                  onChange={(e) => setSku(e.target.value.toUpperCase())}
                  style={inputStyle}
                  required
                />
              </div>

              <div>
                <label style={labelStyle}>Brand / Line</label>
                <input
                  type="text"
                  placeholder="e.g. JewelOS Signature"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>HSN Code</label>
                <input
                  type="text"
                  placeholder="7113"
                  value={hsnCode}
                  onChange={(e) => setHsnCode(e.target.value)}
                  style={inputStyle}
                />
              </div>

              <div style={{ gridColumn: 'span 2' }}>
                <label style={labelStyle}>Description</label>
                <input
                  type="text"
                  placeholder="Design details, craftsmanship notes, setting style..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  style={inputStyle}
                />
              </div>

              <div style={{ gridColumn: 'span 2' }}>
                <label style={labelStyle}>Product Image URL (Optional)</label>
                <input
                  type="url"
                  placeholder="https://images.unsplash.com/photo-..."
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  style={inputStyle}
                />
              </div>
            </div>
          </div>

          {/* Section B: Metal Specifications */}
          <div style={cardStyle}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                marginBottom: 14,
                borderBottom: '1px solid var(--color-border)',
                paddingBottom: 8,
              }}
            >
              <Scale size={16} style={{ color: '#eab308' }} />
              <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: 'var(--color-foreground)' }}>
                B. Metal Specifications
              </h3>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 14 }}>
              <div>
                <label style={labelStyle}>Metal Type *</label>
                <select
                  value={metalType}
                  onChange={(e) => setMetalType(e.target.value as any)}
                  style={inputStyle}
                >
                  <option value="GOLD">Gold</option>
                  <option value="SILVER">Silver</option>
                  <option value="PLATINUM">Platinum</option>
                </select>
              </div>

              <div>
                <label style={labelStyle}>Metal Colour</label>
                <select
                  value={metalColor}
                  onChange={(e) => setMetalColor(e.target.value)}
                  style={inputStyle}
                >
                  {METAL_COLORS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={labelStyle}>Purity *</label>
                <select
                  value={purity}
                  onChange={(e) => setPurity(e.target.value)}
                  style={inputStyle}
                >
                  {availablePurities.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={labelStyle}>Gross Weight (g) *</label>
                <input
                  type="number"
                  step="0.001"
                  min="0.001"
                  value={grossWeight}
                  onChange={(e) => setGrossWeight(e.target.value)}
                  style={inputStyle}
                  required
                />
              </div>

              <div>
                <label style={labelStyle}>Stone Weight (ct)</label>
                <input
                  type="number"
                  step="0.001"
                  value={totalStoneCarats}
                  readOnly
                  style={{ ...inputStyle, background: 'rgba(255,255,255,0.03)', opacity: 0.9 }}
                  title="Summed automatically from Stone & Diamond Specifications"
                />
              </div>

              <div>
                <label style={labelStyle}>Stone Weight (g)</label>
                <input
                  type="number"
                  step="0.001"
                  value={stoneWeightGrams}
                  readOnly
                  style={{ ...inputStyle, background: 'rgba(255,255,255,0.03)', opacity: 0.9 }}
                  title="Calculated as Stone Carats × 0.20"
                />
              </div>

              <div>
                <label style={labelStyle}>Net Metal Weight (g)</label>
                <input
                  type="number"
                  step="0.001"
                  value={netMetalWeight}
                  readOnly
                  style={{
                    ...inputStyle,
                    background: 'rgba(234, 179, 8, 0.08)',
                    borderColor: '#eab308',
                    fontWeight: 600,
                  }}
                  title="Gross Weight − Stone Weight (g)"
                />
              </div>

              <div>
                <label style={labelStyle}>Fine Metal Weight (g)</label>
                <input
                  type="number"
                  step="0.001"
                  value={fineMetalWeight}
                  readOnly
                  style={{ ...inputStyle, background: 'rgba(255,255,255,0.03)', opacity: 0.9 }}
                  title="Net Metal Weight × Purity Factor"
                />
              </div>

              <div>
                <label style={labelStyle}>Wastage (%)</label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={wastagePercent}
                  onChange={(e) => setWastagePercent(e.target.value)}
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>Making Charges (₹)</label>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    value={makingCharge}
                    onChange={(e) => setMakingCharge(e.target.value)}
                    style={{ ...inputStyle, flex: 1 }}
                  />
                  <select
                    value={makingChargeType}
                    onChange={(e) => setMakingChargeType(e.target.value as any)}
                    style={{ ...inputStyle, width: 110 }}
                  >
                    <option value="PER_GRAM">/ Gram</option>
                    <option value="FIXED">Fixed</option>
                    <option value="PERCENTAGE">%</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Section C: Stone and Diamond Specifications */}
          <div style={cardStyle}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 14,
                borderBottom: '1px solid var(--color-border)',
                paddingBottom: 8,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Gem size={16} style={{ color: '#eab308' }} />
                <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: 'var(--color-foreground)' }}>
                  C. Stone and Diamond Specifications
                </h3>
                <span
                  style={{
                    fontSize: 11,
                    background: 'rgba(234, 179, 8, 0.15)',
                    color: '#eab308',
                    padding: '2px 8px',
                    borderRadius: 12,
                    fontWeight: 600,
                  }}
                >
                  {stones.length} {stones.length === 1 ? 'Stone Spec' : 'Stone Specs'}
                </span>
              </div>

              <button
                type="button"
                onClick={handleAddStone}
                className="btn btn-secondary btn-sm"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '4px 10px',
                  fontSize: 12,
                  borderColor: '#eab308',
                  color: '#eab308',
                }}
              >
                <Plus size={14} /> + Add Stone / Diamond
              </button>
            </div>

            {stones.length === 0 ? (
              <div
                style={{
                  padding: '20px',
                  textAlign: 'center',
                  border: '1px dashed var(--color-border)',
                  borderRadius: 6,
                  color: 'var(--color-muted-foreground)',
                  fontSize: 12.5,
                }}
              >
                <p style={{ margin: '0 0 8px' }}>No stones added to this design. (Plain metal jewellery)</p>
                <button
                  type="button"
                  onClick={handleAddStone}
                  className="btn btn-secondary btn-sm"
                  style={{ fontSize: 12 }}
                >
                  + Add Stone / Diamond Specification
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {stones.map((st, idx) => (
                  <div
                    key={st.id}
                    style={{
                      background: 'rgba(255,255,255,0.02)',
                      border: '1px solid var(--color-border)',
                      borderRadius: 6,
                      padding: 12,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span style={{ fontSize: 12, fontWeight: 700, color: '#eab308' }}>
                        Stone #{idx + 1}: {st.stoneType} ({st.shape}, {st.totalCarats} ct)
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveStone(st.id)}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: '#ef4444',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 4,
                          fontSize: 11.5,
                        }}
                      >
                        <Trash2 size={13} /> Remove
                      </button>
                    </div>

                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                        gap: 10,
                      }}
                    >
                      <div>
                        <label style={{ ...labelStyle, fontSize: 11 }}>Stone Type</label>
                        <select
                          value={st.stoneType}
                          onChange={(e) => handleStoneFieldChange(st.id, 'stoneType', e.target.value)}
                          style={{ ...inputStyle, height: 32, fontSize: 12 }}
                        >
                          {STONE_TYPES.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label style={{ ...labelStyle, fontSize: 11 }}>Origin</label>
                        <select
                          value={st.isLabGrown ? 'LAB_GROWN' : 'NATURAL'}
                          onChange={(e) =>
                            handleStoneFieldChange(st.id, 'isLabGrown', e.target.value === 'LAB_GROWN')
                          }
                          style={{ ...inputStyle, height: 32, fontSize: 12 }}
                        >
                          <option value="NATURAL">Natural</option>
                          <option value="LAB_GROWN">Lab-Grown</option>
                        </select>
                      </div>

                      <div>
                        <label style={{ ...labelStyle, fontSize: 11 }}>Shape</label>
                        <select
                          value={st.shape}
                          onChange={(e) => handleStoneFieldChange(st.id, 'shape', e.target.value)}
                          style={{ ...inputStyle, height: 32, fontSize: 12 }}
                        >
                          {STONE_SHAPES.map((sh) => (
                            <option key={sh} value={sh}>
                              {sh}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label style={{ ...labelStyle, fontSize: 11 }}>Cut</label>
                        <select
                          value={st.cut}
                          onChange={(e) => handleStoneFieldChange(st.id, 'cut', e.target.value)}
                          style={{ ...inputStyle, height: 32, fontSize: 12 }}
                        >
                          {STONE_CUTS.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label style={{ ...labelStyle, fontSize: 11 }}>Colour</label>
                        <select
                          value={st.color}
                          onChange={(e) => handleStoneFieldChange(st.id, 'color', e.target.value)}
                          style={{ ...inputStyle, height: 32, fontSize: 12 }}
                        >
                          {STONE_COLORS.map((co) => (
                            <option key={co} value={co}>
                              {co}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label style={{ ...labelStyle, fontSize: 11 }}>Clarity</label>
                        <select
                          value={st.clarity}
                          onChange={(e) => handleStoneFieldChange(st.id, 'clarity', e.target.value)}
                          style={{ ...inputStyle, height: 32, fontSize: 12 }}
                        >
                          {STONE_CLARITIES.map((cl) => (
                            <option key={cl} value={cl}>
                              {cl}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label style={{ ...labelStyle, fontSize: 11 }}>Stone Count</label>
                        <input
                          type="number"
                          min="1"
                          value={st.stoneCount}
                          onChange={(e) =>
                            handleStoneFieldChange(st.id, 'stoneCount', parseInt(e.target.value, 10) || 1)
                          }
                          style={{ ...inputStyle, height: 32, fontSize: 12 }}
                        />
                      </div>

                      <div>
                        <label style={{ ...labelStyle, fontSize: 11 }}>Total Carat Wt</label>
                        <input
                          type="number"
                          step="0.01"
                          min="0.001"
                          value={st.totalCarats}
                          onChange={(e) =>
                            handleStoneFieldChange(st.id, 'totalCarats', parseFloat(e.target.value) || 0)
                          }
                          style={{ ...inputStyle, height: 32, fontSize: 12 }}
                        />
                      </div>

                      <div>
                        <label style={{ ...labelStyle, fontSize: 11 }}>Certificate</label>
                        <select
                          value={st.certificateRequirement}
                          onChange={(e) =>
                            handleStoneFieldChange(st.id, 'certificateRequirement', e.target.value)
                          }
                          style={{ ...inputStyle, height: 32, fontSize: 12 }}
                        >
                          {CERT_ISSUERS.map((ci) => (
                            <option key={ci} value={ci}>
                              {ci}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Section D: Pricing */}
          <div style={cardStyle}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                marginBottom: 14,
                borderBottom: '1px solid var(--color-border)',
                paddingBottom: 8,
              }}
            >
              <DollarSign size={16} style={{ color: '#eab308' }} />
              <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: 'var(--color-foreground)' }}>
                D. Pricing
              </h3>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 14 }}>
              <div>
                <label style={labelStyle}>Default Purchase Cost (₹)</label>
                <input
                  type="number"
                  step="1"
                  min="0"
                  value={costPrice}
                  onChange={(e) => handleCostPriceChange(e.target.value)}
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>Retail Markup (%)</label>
                <div style={{ display: 'flex', alignItems: 'center', position: 'relative' }}>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={markupPercent}
                    onChange={(e) => handleMarkupChange(e.target.value)}
                    style={inputStyle}
                  />
                  <Percent size={13} style={{ position: 'absolute', right: 10, color: 'var(--color-muted-foreground)' }} />
                </div>
              </div>

              <div>
                <label style={labelStyle}>Suggested Retail Price (₹)</label>
                <input
                  type="number"
                  step="1"
                  min="0"
                  value={sellingPrice}
                  onChange={(e) => handleSellingPriceChange(e.target.value)}
                  style={{
                    ...inputStyle,
                    borderColor: '#eab308',
                    color: '#eab308',
                    fontWeight: 700,
                  }}
                />
              </div>

              <div>
                <label style={labelStyle}>GST Rate (%)</label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={taxRate}
                  onChange={(e) => setTaxRate(e.target.value)}
                  style={inputStyle}
                />
              </div>
            </div>

            <div
              style={{
                marginTop: 14,
                padding: '10px 14px',
                borderRadius: 6,
                background: 'rgba(234, 179, 8, 0.08)',
                border: '1px solid rgba(234, 179, 8, 0.2)',
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                fontSize: 12.5,
              }}
            >
              <Info size={16} style={{ color: '#eab308', flexShrink: 0 }} />
              <span>
                <strong>Bidirectional Engine:</strong> Changing Purchase Cost or Markup % recalculates Suggested Retail Price. Changing Retail Price automatically adjusts Markup %.
              </span>
            </div>
          </div>

          {/* Section E: Save Confirmation Note */}
          <div
            style={{
              padding: '10px 14px',
              borderRadius: 6,
              background: 'rgba(59, 130, 246, 0.08)',
              border: '1px solid rgba(59, 130, 246, 0.2)',
              fontSize: 12.5,
              color: 'var(--color-muted-foreground)',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              marginBottom: 10,
            }}
          >
            <ShieldCheck size={16} style={{ color: '#3b82f6', flexShrink: 0 }} />
            <span>
              <strong>Product Master Definition Only:</strong> Saving creates a catalogue design record. It will NOT create inventory items, barcodes, or increase physical warehouse stock. Stock inward is executed separately in Ready-Made Stock Entry.
            </span>
          </div>

          {/* Form Actions */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              gap: 12,
              paddingTop: 10,
              borderTop: '1px solid var(--color-border)',
            }}
          >
            <button type="button" onClick={onClose} className="btn btn-secondary" disabled={saving}>
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn btn-primary"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                background: '#eab308',
                borderColor: '#eab308',
                color: '#000',
                fontWeight: 700,
                padding: '8px 20px',
              }}
            >
              {saving ? <RefreshCw size={15} className="spin" /> : <Save size={15} />}
              {saving ? 'Saving Design...' : initialProduct ? 'Update Product Master' : 'Save Ready-Made Product Master'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

