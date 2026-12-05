import React, { useState, useEffect, useMemo } from 'react'
import {
  X,
  Save,
  AlertCircle,
  Coins,
  Sparkles,
  Gem,
  Wrench,
  Layers,
  Tag,
  Scale,
  DollarSign,
  ShieldCheck,
  RefreshCw,
  Info,
  CheckCircle2,
} from 'lucide-react'
import {
  type Product,
  type CreateProductInput,
  useProductCategories,
  useCreateProduct,
  useUpdateProduct,
} from '@/api/productApi'
import { toast } from 'sonner'

export type LooseMaterialType =
  | 'GOLD'
  | 'SILVER'
  | 'PLATINUM'
  | 'LOOSE_DIAMOND'
  | 'LOOSE_GEMSTONE'
  | 'OTHER_LOOSE'

export interface LooseProductMasterFormProps {
  onClose: () => void
  onSuccess: (product: Product) => void
  initialProduct?: Product | null
}

const MATERIAL_OPTIONS: Array<{
  id: LooseMaterialType
  label: string
  sublabel: string
  icon: string
  productType: string
  color: string
}> = [
  { id: 'GOLD', label: 'Loose Gold Bullion', sublabel: 'Cast bars, minted coins, 24K/22K grains', icon: '🟡', productType: 'GOLD_BULLION', color: '#eab308' },
  { id: 'SILVER', label: 'Loose Silver Bullion', sublabel: '999 fine silver bars, 925 sterling grains', icon: '⚪', productType: 'SILVER_BULLION', color: '#94a3b8' },
  { id: 'PLATINUM', label: 'Loose Platinum Bullion', sublabel: '950 pure platinum ingots, rods, casting bars', icon: '🔘', productType: 'PLATINUM_BULLION', color: '#a855f7' },
  { id: 'LOOSE_DIAMOND', label: 'Loose Diamonds', sublabel: 'Certified solitaires, parcels, melee lots', icon: '💎', productType: 'DIAMOND', color: '#38bdf8' },
  { id: 'LOOSE_GEMSTONE', label: 'Loose Gemstones', sublabel: 'Rubies, sapphires, emeralds, semi-precious', icon: '💠', productType: 'GEMSTONE', color: '#ec4899' },
  { id: 'OTHER_LOOSE', label: 'Other Loose Materials', sublabel: 'Master alloys, solder wire, casting supplies', icon: '🔧', productType: 'RAW_MATERIAL', color: '#10b981' },
]

const GOLD_PURITIES = ['24K (999 Fine)', '995 Mint Bar', '22K (916)', '18K (750)', '14K (585)', 'Custom Purity']
const SILVER_PURITIES = ['999 Fine Silver', '990 Silver', '925 Sterling Silver', '800 Silver', 'Custom Purity']
const PLATINUM_PURITIES = ['950 Platinum', '999 Platinum', '900 Platinum', 'Custom Purity']

const UNITS_OF_MEASUREMENT = ['Gram (g)', 'Kilogram (kg)', 'Piece (pc)', 'Carat (ct)', 'Tola (11.66g)']

const DIAMOND_SHAPES = [
  'Round Brilliant',
  'Princess',
  'Cushion',
  'Oval',
  'Emerald Cut',
  'Pear',
  'Marquise',
  'Radiant',
  'Heart',
  'Asscher',
  'Other',
]

const DIAMOND_CUTS = ['Ideal / Excellent', 'Very Good', 'Good', 'Fair', 'Poor', 'Not Applicable']
const DIAMOND_COLORS = ['D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'Fancy Yellow', 'Fancy Pink', 'Fancy Blue', 'Other']
const DIAMOND_CLARITIES = ['FL', 'IF', 'VVS1', 'VVS2', 'VS1', 'VS2', 'SI1', 'SI2', 'I1', 'I2', 'I3']
const CERT_LABS = ['GIA', 'IGI', 'HRD', 'SGL', 'AGS', 'In-House Certified', 'Non-Certified']
const CERT_TYPES = ['Full Diamond Grading Report', 'Diamond Dossier', 'Mini Report / Card', 'Certificate of Authenticity', 'None']

const GEMSTONE_NAMES = [
  'Blue Sapphire',
  'Ruby',
  'Emerald',
  'Yellow Sapphire',
  'Tanzanite',
  'Aquamarine',
  'Alexandrite',
  'Opal',
  'Tourmaline',
  'Spinel',
  'Garnet',
  'Pearl',
  'Other Gemstone',
]

const GEMSTONE_QUALITIES = [
  'AAA (Top Gem Grade)',
  'AA (Fine Quality)',
  'A (Commercial Quality)',
  'Eye-Clean',
  'Moderately Included',
  'Cabochon Grade',
]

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

export function LooseProductMasterForm({
  onClose,
  onSuccess,
  initialProduct,
}: LooseProductMasterFormProps) {
  const createMutation = useCreateProduct()
  const updateMutation = useUpdateProduct()

  // Material Type detection from initial product
  const getInitialMaterialType = (): LooseMaterialType => {
    if (!initialProduct) return 'GOLD'
    const pt = initialProduct.productType || ''
    if (pt === 'GOLD_BULLION') return 'GOLD'
    if (pt === 'SILVER_BULLION') return 'SILVER'
    if (pt === 'PLATINUM_BULLION') return 'PLATINUM'
    if (pt === 'DIAMOND') return 'LOOSE_DIAMOND'
    if (pt === 'GEMSTONE') return 'LOOSE_GEMSTONE'
    return 'OTHER_LOOSE'
  }

  const [materialType, setMaterialType] = useState<LooseMaterialType>(getInitialMaterialType)

  // ─── Section A: Product Information ──────────────────────────────────────────
  const [name, setName] = useState(() => initialProduct?.name || '')
  const [category, setCategory] = useState(() => initialProduct?.categoryId || 'Loose Bullion & Materials')
  const [sku, setSku] = useState(() => initialProduct?.sku || '')
  const [description, setDescription] = useState(() => initialProduct?.description || '')
  const [brand, setBrand] = useState(() => initialProduct?.brand || 'MMTC-PAMP / Standard')
  const [imageUrl, setImageUrl] = useState(() => (initialProduct?.metadata as any)?.imageUrl || '')

  // ─── Section B: Metal Specifications (Gold, Silver, Platinum) ────────────────
  const [metalPurity, setMetalPurity] = useState(() => initialProduct?.purity || '24K (999 Fine)')
  const [metalColor, setMetalColor] = useState(() => (initialProduct?.metadata as any)?.metalColor || 'Yellow')
  const [unitOfMeasurement, setUnitOfMeasurement] = useState(() => initialProduct?.unit || 'Gram (g)')
  const [standardPurchaseUnit, setStandardPurchaseUnit] = useState(() => (initialProduct?.metadata as any)?.standardPurchaseUnit || 'Gram (g)')
  const [standardSellingUnit, setStandardSellingUnit] = useState(() => (initialProduct?.metadata as any)?.standardSellingUnit || 'Gram (g)')
  const [metalHsnCode, setMetalHsnCode] = useState(() => initialProduct?.hsnCode || '7108')
  const [metalPurchasePrice, setMetalPurchasePrice] = useState(() => String(initialProduct?.costPrice ?? '7200'))
  const [metalSellingPrice, setMetalSellingPrice] = useState(() => String(initialProduct?.sellingPrice ?? '7450'))

  // ─── Section C: Loose Diamond Specifications ─────────────────────────────────
  const [diamondType, setDiamondType] = useState<'NATURAL' | 'LAB_GROWN'>(() => {
    return (initialProduct?.metadata as any)?.diamondType || 'NATURAL'
  })
  const [diamondShape, setDiamondShape] = useState(() => initialProduct?.diamondShape || 'Round Brilliant')
  const [diamondCut, setDiamondCut] = useState(() => initialProduct?.diamondCut || 'Ideal / Excellent')
  const [diamondColor, setDiamondColor] = useState(() => initialProduct?.diamondColor || 'F')
  const [diamondClarity, setDiamondClarity] = useState(() => initialProduct?.diamondClarity || 'VVS1')
  const [diamondLab, setDiamondLab] = useState(() => initialProduct?.certificateIssuer || 'GIA')
  const [diamondCertType, setDiamondCertType] = useState(() => (initialProduct?.metadata as any)?.certificateType || 'Full Diamond Grading Report')
  const [diamondCaratWeight, setDiamondCaratWeight] = useState(() => String(initialProduct?.diamondCarat ?? '1.00'))
  const [diamondPricePerCarat, setDiamondPricePerCarat] = useState(() => String(initialProduct?.costPrice ?? '185000'))
  const [diamondSellingPricePerCarat, setDiamondSellingPricePerCarat] = useState(() => String(initialProduct?.sellingPrice ?? '235000'))
  const [diamondHsnCode, setDiamondHsnCode] = useState(() => initialProduct?.hsnCode || '7102')

  // ─── Section D: Loose Gemstone Specifications ────────────────────────────────
  const [gemstoneName, setGemstoneName] = useState(() => initialProduct?.gemstoneType || 'Blue Sapphire')
  const [gemstoneCategoryType, setGemstoneCategoryType] = useState(() => (initialProduct?.metadata as any)?.gemstoneCategoryType || 'Precious')
  const [gemstoneTreatment, setGemstoneTreatment] = useState(() => (initialProduct?.metadata as any)?.gemstoneTreatment || 'Natural (Unheated)')
  const [gemstoneShape, setGemstoneShape] = useState(() => (initialProduct?.metadata as any)?.shape || 'Oval')
  const [gemstoneColor, setGemstoneColor] = useState(() => (initialProduct?.metadata as any)?.color || 'Royal Blue')
  const [gemstoneQuality, setGemstoneQuality] = useState(() => (initialProduct?.metadata as any)?.quality || 'AAA (Top Gem Grade)')
  const [gemstoneUnitTracking, setGemstoneUnitTracking] = useState<'CARAT' | 'PIECE'>(() => {
    return (initialProduct?.metadata as any)?.unitTracking || 'CARAT'
  })
  const [gemstonePurchasePrice, setGemstonePurchasePrice] = useState(() => String(initialProduct?.costPrice ?? '45000'))
  const [gemstoneSellingPrice, setGemstoneSellingPrice] = useState(() => String(initialProduct?.sellingPrice ?? '65000'))
  const [gemstoneHsnCode, setGemstoneHsnCode] = useState(() => initialProduct?.hsnCode || '7103')

  // ─── Section E: Other Loose Materials ────────────────────────────────────────
  const [otherMaterialCategory, setOtherMaterialCategory] = useState<'RAW_MATERIAL' | 'CONSUMABLE'>(() => {
    return initialProduct?.productType === 'CONSUMABLE' ? 'CONSUMABLE' : 'RAW_MATERIAL'
  })
  const [otherUnit, setOtherUnit] = useState(() => initialProduct?.unit || 'Gram (g)')
  const [otherPurchasePrice, setOtherPurchasePrice] = useState(() => String(initialProduct?.costPrice ?? '1200'))
  const [otherSellingPrice, setOtherSellingPrice] = useState(() => String(initialProduct?.sellingPrice ?? '1500'))
  const [otherHsnCode, setOtherHsnCode] = useState(() => initialProduct?.hsnCode || '7110')

  const [saving, setSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  // Auto-generate SKU based on Material Type
  const handleAutoGenerateSku = (typeOverride?: LooseMaterialType) => {
    const t = typeOverride || materialType
    const rand = Math.floor(10000 + Math.random() * 90000)
    switch (t) {
      case 'GOLD':
        setSku(`GBULL-${rand}`)
        break
      case 'SILVER':
        setSku(`SBULL-${rand}`)
        break
      case 'PLATINUM':
        setSku(`PBULL-${rand}`)
        break
      case 'LOOSE_DIAMOND':
        setSku(`DIA-${rand}`)
        break
      case 'LOOSE_GEMSTONE':
        setSku(`GEM-${rand}`)
        break
      default:
        setSku(`MAT-${rand}`)
        break
    }
  }

  // Set default SKU and default values when Material Type switches
  const handleMaterialTypeChange = (newType: LooseMaterialType) => {
    setMaterialType(newType)
    handleAutoGenerateSku(newType)

    // Set default name and HSN
    switch (newType) {
      case 'GOLD':
        setMetalPurity('24K (999 Fine)')
        setMetalHsnCode('7108')
        if (!name || name.includes('Silver') || name.includes('Diamond') || name.includes('Gemstone')) {
          setName('24K 999 Fine Gold Bullion Bar')
        }
        break
      case 'SILVER':
        setMetalPurity('999 Fine Silver')
        setMetalHsnCode('7106')
        if (!name || name.includes('Gold') || name.includes('Diamond') || name.includes('Gemstone')) {
          setName('999 Fine Silver Bullion Bar')
        }
        break
      case 'PLATINUM':
        setMetalPurity('950 Platinum')
        setMetalHsnCode('7110')
        if (!name || name.includes('Gold') || name.includes('Silver') || name.includes('Diamond')) {
          setName('950 Pure Platinum Casting Ingot')
        }
        break
      case 'LOOSE_DIAMOND':
        if (!name || name.includes('Gold') || name.includes('Silver') || name.includes('Bullion')) {
          setName('Round Brilliant Natural Loose Diamond 1.00ct GIA')
        }
        break
      case 'LOOSE_GEMSTONE':
        if (!name || name.includes('Gold') || name.includes('Diamond') || name.includes('Bullion')) {
          setName('Oval Cut Natural Blue Sapphire AAA')
        }
        break
      case 'OTHER_LOOSE':
        if (!name || name.includes('Diamond') || name.includes('Bullion')) {
          setName('Master Casting Alloy Granules')
        }
        break
    }
  }

  useEffect(() => {
    if (!sku) {
      handleAutoGenerateSku()
    }
  }, [])

  // Submit Handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)

    if (!name.trim()) {
      setErrorMsg('Product Name is required.')
      return
    }

    if (!sku.trim()) {
      setErrorMsg('Product SKU is required.')
      return
    }

    setSaving(true)

    let payload: CreateProductInput

    if (materialType === 'GOLD' || materialType === 'SILVER' || materialType === 'PLATINUM') {
      const metal = materialType
      const pPrice = parseFloat(metalPurchasePrice) || 0
      const sPrice = parseFloat(metalSellingPrice) || 0

      payload = {
        name: name.trim(),
        sku: sku.trim().toUpperCase(),
        productType:
          metal === 'GOLD'
            ? 'GOLD_BULLION'
            : metal === 'SILVER'
            ? 'SILVER_BULLION'
            : 'PLATINUM_BULLION',
        categoryId: category || undefined,
        metalType: metal,
        purity: metalPurity,
        grossWeight: 0,
        netWeight: 0,
        fineWeight: 0,
        stoneWeight: 0,
        costPrice: pPrice,
        sellingPrice: sPrice,
        hsnCode: metalHsnCode.trim() || (metal === 'GOLD' ? '7108' : metal === 'SILVER' ? '7106' : '7110'),
        unit: unitOfMeasurement,
        description: description.trim() || undefined,
        brand: brand.trim() || undefined,
        status: 'ACTIVE',
        metadata: {
          materialType,
          metalColor,
          standardPurchaseUnit,
          standardSellingUnit,
          imageUrl: imageUrl.trim() || undefined,
          isBullion: true,
        },
      }
    } else if (materialType === 'LOOSE_DIAMOND') {
      const pPrice = parseFloat(diamondPricePerCarat) || 0
      const sPrice = parseFloat(diamondSellingPricePerCarat) || 0
      const caratVal = parseFloat(diamondCaratWeight) || 1.0
      // 1 carat = 0.20 grams
      const weightInGrams = Number((caratVal * 0.2).toFixed(4))

      payload = {
        name: name.trim(),
        sku: sku.trim().toUpperCase(),
        productType: 'DIAMOND',
        categoryId: category || 'Loose Diamonds',
        metalType: 'DIAMOND',
        purity: diamondClarity,
        grossWeight: weightInGrams,
        netWeight: weightInGrams,
        stoneWeight: weightInGrams,
        costPrice: pPrice,
        sellingPrice: sPrice,
        hsnCode: diamondHsnCode.trim() || '7102',
        unit: 'Carat (ct)',
        diamondCarat: caratVal,
        diamondCut,
        diamondColor,
        diamondClarity,
        diamondShape,
        gemstoneType: diamondType === 'LAB_GROWN' ? 'Lab-Grown Diamond' : 'Natural Diamond',
        certificateIssuer: diamondLab !== 'Non-Certified' ? diamondLab : undefined,
        description: description.trim() || undefined,
        brand: brand.trim() || undefined,
        status: 'ACTIVE',
        metadata: {
          materialType: 'LOOSE_DIAMOND',
          diamondType,
          certificateType: diamondCertType,
          standardUnit: 'Carat (1 ct = 0.20g)',
          imageUrl: imageUrl.trim() || undefined,
        },
      }
    } else if (materialType === 'LOOSE_GEMSTONE') {
      const pPrice = parseFloat(gemstonePurchasePrice) || 0
      const sPrice = parseFloat(gemstoneSellingPrice) || 0

      payload = {
        name: name.trim(),
        sku: sku.trim().toUpperCase(),
        productType: 'GEMSTONE',
        categoryId: category || 'Loose Gemstones',
        metalType: 'GEMSTONE',
        purity: gemstoneQuality,
        grossWeight: 0,
        netWeight: 0,
        stoneWeight: 0,
        costPrice: pPrice,
        sellingPrice: sPrice,
        hsnCode: gemstoneHsnCode.trim() || '7103',
        unit: gemstoneUnitTracking === 'CARAT' ? 'Carat (ct)' : 'Piece (pc)',
        gemstoneType: gemstoneName,
        description: description.trim() || undefined,
        brand: brand.trim() || undefined,
        status: 'ACTIVE',
        metadata: {
          materialType: 'LOOSE_GEMSTONE',
          gemstoneName,
          gemstoneCategoryType,
          gemstoneTreatment,
          shape: gemstoneShape,
          color: gemstoneColor,
          quality: gemstoneQuality,
          unitTracking: gemstoneUnitTracking,
          imageUrl: imageUrl.trim() || undefined,
        },
      }
    } else {
      // OTHER_LOOSE
      const pPrice = parseFloat(otherPurchasePrice) || 0
      const sPrice = parseFloat(otherSellingPrice) || 0

      payload = {
        name: name.trim(),
        sku: sku.trim().toUpperCase(),
        productType: otherMaterialCategory,
        categoryId: category || 'Workshop Supplies',
        metalType: 'OTHER',
        purity: 'STANDARD',
        grossWeight: 0,
        netWeight: 0,
        stoneWeight: 0,
        costPrice: pPrice,
        sellingPrice: sPrice,
        hsnCode: otherHsnCode.trim() || '7110',
        unit: otherUnit,
        description: description.trim() || undefined,
        brand: brand.trim() || undefined,
        status: 'ACTIVE',
        metadata: {
          materialType: 'OTHER_LOOSE',
          categoryType: otherMaterialCategory,
          imageUrl: imageUrl.trim() || undefined,
        },
      }
    }

    try {
      let saved: Product
      if (initialProduct?.id) {
        saved = await updateMutation.mutateAsync({ id: initialProduct.id, input: payload })
        toast.success(`Loose Product Master '${saved.name}' updated successfully.`)
      } else {
        saved = await createMutation.mutateAsync(payload)
        toast.success(`Loose Product Master '${saved.name}' created successfully.`)
      }
      onSuccess(saved)
    } catch (err: any) {
      console.error('Failed to save Loose Product Master:', err)
      setErrorMsg(err.message || 'Failed to save Loose Product Master. Please check fields.')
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
                background: 'rgba(56, 189, 248, 0.15)',
                color: '#38bdf8',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Coins size={18} />
            </div>
            <div>
              <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>
                {initialProduct ? 'Edit Loose Product Master' : 'Add Loose Product Master'}
              </h2>
              <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: 0 }}>
                Master definitions for bullion, casting grains, loose diamonds, gemstones, and workshop materials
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

        {/* Modal Body */}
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

          {/* Material Type Selector Grid */}
          <div style={{ ...cardStyle, background: 'rgba(255,255,255,0.015)' }}>
            <label style={{ ...labelStyle, fontSize: 13, marginBottom: 10, color: '#eab308' }}>
              Select Loose Material Type *
            </label>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                gap: 10,
              }}
            >
              {MATERIAL_OPTIONS.map((opt) => {
                const isSelected = materialType === opt.id
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleMaterialTypeChange(opt.id)}
                    style={{
                      background: isSelected ? 'rgba(234, 179, 8, 0.15)' : 'var(--color-input, #0f172a)',
                      border: isSelected ? '2px solid #eab308' : '1px solid var(--color-border)',
                      borderRadius: 8,
                      padding: '10px 12px',
                      cursor: 'pointer',
                      textAlign: 'left',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span style={{ fontSize: 18 }}>{opt.icon}</span>
                      {isSelected && <CheckCircle2 size={14} style={{ color: '#eab308' }} />}
                    </div>
                    <span style={{ fontSize: 12.5, fontWeight: 700, color: isSelected ? '#eab308' : 'inherit' }}>
                      {opt.label}
                    </span>
                    <span style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)', lineHeight: 1.2 }}>
                      {opt.sublabel}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Section A: Loose Product Information */}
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
              <Layers size={16} style={{ color: '#38bdf8' }} />
              <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: 'var(--color-foreground)' }}>
                A. Loose Product Information
              </h3>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
              <div style={{ gridColumn: 'span 2' }}>
                <label style={labelStyle}>Product Name *</label>
                <input
                  type="text"
                  placeholder="e.g. 24K 999 Fine Gold Bullion Bar 100g"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  style={inputStyle}
                  required
                />
              </div>

              <div>
                <label style={labelStyle}>
                  Product SKU *
                  <button
                    type="button"
                    onClick={() => handleAutoGenerateSku()}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: '#38bdf8',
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
                  value={sku}
                  onChange={(e) => setSku(e.target.value.toUpperCase())}
                  style={inputStyle}
                  required
                />
              </div>

              <div>
                <label style={labelStyle}>Brand / Supplier Brand</label>
                <input
                  type="text"
                  placeholder="e.g. MMTC-PAMP, PAMP Suisse, GIA"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  style={inputStyle}
                />
              </div>

              <div style={{ gridColumn: 'span 2' }}>
                <label style={labelStyle}>Description</label>
                <input
                  type="text"
                  placeholder="Purity mark, refiner hallmark, certification standards..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  style={inputStyle}
                />
              </div>

              <div style={{ gridColumn: 'span 2' }}>
                <label style={labelStyle}>Product Image URL (Optional)</label>
                <input
                  type="url"
                  placeholder="https://..."
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  style={inputStyle}
                />
              </div>
            </div>
          </div>

          {/* Conditional Section B: Metal Specifications (Gold, Silver, Platinum) */}
          {(materialType === 'GOLD' || materialType === 'SILVER' || materialType === 'PLATINUM') && (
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
                  B. Metal Specifications ({materialType} Bullion)
                </h3>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 14 }}>
                <div>
                  <label style={labelStyle}>Purity *</label>
                  <select
                    value={metalPurity}
                    onChange={(e) => setMetalPurity(e.target.value)}
                    style={inputStyle}
                  >
                    {(materialType === 'GOLD'
                      ? GOLD_PURITIES
                      : materialType === 'SILVER'
                      ? SILVER_PURITIES
                      : PLATINUM_PURITIES
                    ).map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={labelStyle}>Metal Colour</label>
                  <select
                    value={metalColor}
                    onChange={(e) => setMetalColor(e.target.value)}
                    style={inputStyle}
                  >
                    <option value="Yellow">Yellow</option>
                    <option value="White">White</option>
                    <option value="Rose">Rose</option>
                  </select>
                </div>

                <div>
                  <label style={labelStyle}>Unit of Measurement *</label>
                  <select
                    value={unitOfMeasurement}
                    onChange={(e) => {
                      setUnitOfMeasurement(e.target.value)
                      setStandardPurchaseUnit(e.target.value)
                      setStandardSellingUnit(e.target.value)
                    }}
                    style={inputStyle}
                  >
                    {UNITS_OF_MEASUREMENT.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={labelStyle}>Standard Purchase Unit</label>
                  <input
                    type="text"
                    value={standardPurchaseUnit}
                    onChange={(e) => setStandardPurchaseUnit(e.target.value)}
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelStyle}>Standard Selling Unit</label>
                  <input
                    type="text"
                    value={standardSellingUnit}
                    onChange={(e) => setStandardSellingUnit(e.target.value)}
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelStyle}>HSN Code</label>
                  <input
                    type="text"
                    value={metalHsnCode}
                    onChange={(e) => setMetalHsnCode(e.target.value)}
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelStyle}>Standard Purchase Price (₹ / unit)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={metalPurchasePrice}
                    onChange={(e) => setMetalPurchasePrice(e.target.value)}
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelStyle}>Suggested Selling Price (₹ / unit)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={metalSellingPrice}
                    onChange={(e) => setMetalSellingPrice(e.target.value)}
                    style={{ ...inputStyle, borderColor: '#eab308', fontWeight: 600 }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Conditional Section C: Loose Diamond Specifications */}
          {materialType === 'LOOSE_DIAMOND' && (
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
                <Sparkles size={16} style={{ color: '#38bdf8' }} />
                <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: 'var(--color-foreground)' }}>
                  C. Loose Diamond Specifications (4Cs & Certification)
                </h3>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 14 }}>
                <div>
                  <label style={labelStyle}>Diamond Type *</label>
                  <select
                    value={diamondType}
                    onChange={(e) => setDiamondType(e.target.value as any)}
                    style={inputStyle}
                  >
                    <option value="NATURAL">Natural Mined Diamond</option>
                    <option value="LAB_GROWN">Lab-Grown Diamond (CVD/HPHT)</option>
                  </select>
                </div>

                <div>
                  <label style={labelStyle}>Shape *</label>
                  <select
                    value={diamondShape}
                    onChange={(e) => setDiamondShape(e.target.value)}
                    style={inputStyle}
                  >
                    {DIAMOND_SHAPES.map((sh) => (
                      <option key={sh} value={sh}>
                        {sh}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={labelStyle}>Cut Grade *</label>
                  <select
                    value={diamondCut}
                    onChange={(e) => setDiamondCut(e.target.value)}
                    style={inputStyle}
                  >
                    {DIAMOND_CUTS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={labelStyle}>Colour Grade *</label>
                  <select
                    value={diamondColor}
                    onChange={(e) => setDiamondColor(e.target.value)}
                    style={inputStyle}
                  >
                    {DIAMOND_COLORS.map((co) => (
                      <option key={co} value={co}>
                        {co}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={labelStyle}>Clarity Grade *</label>
                  <select
                    value={diamondClarity}
                    onChange={(e) => setDiamondClarity(e.target.value)}
                    style={inputStyle}
                  >
                    {DIAMOND_CLARITIES.map((cl) => (
                      <option key={cl} value={cl}>
                        {cl}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={labelStyle}>Certification Laboratory</label>
                  <select
                    value={diamondLab}
                    onChange={(e) => setDiamondLab(e.target.value)}
                    style={inputStyle}
                  >
                    {CERT_LABS.map((lab) => (
                      <option key={lab} value={lab}>
                        {lab}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={labelStyle}>Certificate Type</label>
                  <select
                    value={diamondCertType}
                    onChange={(e) => setDiamondCertType(e.target.value)}
                    style={inputStyle}
                  >
                    {CERT_TYPES.map((ct) => (
                      <option key={ct} value={ct}>
                        {ct}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={labelStyle}>Standard Unit</label>
                  <input
                    type="text"
                    value="Carat (1 ct = 0.20g)"
                    readOnly
                    style={{ ...inputStyle, background: 'rgba(255,255,255,0.03)', opacity: 0.9 }}
                  />
                </div>

                <div>
                  <label style={labelStyle}>Standard Purchase Price / Carat (₹)</label>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    value={diamondPricePerCarat}
                    onChange={(e) => setDiamondPricePerCarat(e.target.value)}
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelStyle}>Suggested Selling Price / Carat (₹)</label>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    value={diamondSellingPricePerCarat}
                    onChange={(e) => setDiamondSellingPricePerCarat(e.target.value)}
                    style={{ ...inputStyle, borderColor: '#38bdf8', fontWeight: 600 }}
                  />
                </div>

                <div>
                  <label style={labelStyle}>HSN Code</label>
                  <input
                    type="text"
                    value={diamondHsnCode}
                    onChange={(e) => setDiamondHsnCode(e.target.value)}
                    style={inputStyle}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Conditional Section D: Loose Gemstone Specifications */}
          {materialType === 'LOOSE_GEMSTONE' && (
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
                <Gem size={16} style={{ color: '#ec4899' }} />
                <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: 'var(--color-foreground)' }}>
                  D. Loose Gemstone Specifications
                </h3>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 14 }}>
                <div>
                  <label style={labelStyle}>Gemstone Name *</label>
                  <select
                    value={gemstoneName}
                    onChange={(e) => setGemstoneName(e.target.value)}
                    style={inputStyle}
                  >
                    {GEMSTONE_NAMES.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={labelStyle}>Gemstone Category Type</label>
                  <select
                    value={gemstoneCategoryType}
                    onChange={(e) => setGemstoneCategoryType(e.target.value)}
                    style={inputStyle}
                  >
                    <option value="Precious">Precious (Ruby, Sapphire, Emerald)</option>
                    <option value="Semi-Precious">Semi-Precious (Tanzanite, Opal, Topaz)</option>
                    <option value="Organic">Organic (Pearl, Amber, Coral)</option>
                  </select>
                </div>

                <div>
                  <label style={labelStyle}>Origin / Treatment</label>
                  <select
                    value={gemstoneTreatment}
                    onChange={(e) => setGemstoneTreatment(e.target.value)}
                    style={inputStyle}
                  >
                    <option value="Natural (Unheated)">Natural (Unheated / Untreated)</option>
                    <option value="Natural (Heated)">Natural (Traditional Heated)</option>
                    <option value="Treated / Enhanced">Treated / Clarity Enhanced</option>
                    <option value="Synthetic">Synthetic / Lab-Created</option>
                  </select>
                </div>

                <div>
                  <label style={labelStyle}>Shape</label>
                  <select
                    value={gemstoneShape}
                    onChange={(e) => setGemstoneShape(e.target.value)}
                    style={inputStyle}
                  >
                    {DIAMOND_SHAPES.map((sh) => (
                      <option key={sh} value={sh}>
                        {sh}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={labelStyle}>Colour Description</label>
                  <input
                    type="text"
                    placeholder="e.g. Royal Blue, Pigeon Blood Red, Vivid Green"
                    value={gemstoneColor}
                    onChange={(e) => setGemstoneColor(e.target.value)}
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelStyle}>Clarity / Quality Grade</label>
                  <select
                    value={gemstoneQuality}
                    onChange={(e) => setGemstoneQuality(e.target.value)}
                    style={inputStyle}
                  >
                    {GEMSTONE_QUALITIES.map((q) => (
                      <option key={q} value={q}>
                        {q}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={labelStyle}>Unit Tracking *</label>
                  <select
                    value={gemstoneUnitTracking}
                    onChange={(e) => setGemstoneUnitTracking(e.target.value as any)}
                    style={inputStyle}
                  >
                    <option value="CARAT">Carat-based (Weight)</option>
                    <option value="PIECE">Piece-based (Count)</option>
                  </select>
                </div>

                <div>
                  <label style={labelStyle}>
                    Standard Purchase Price (₹ / {gemstoneUnitTracking === 'CARAT' ? 'ct' : 'pc'})
                  </label>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    value={gemstonePurchasePrice}
                    onChange={(e) => setGemstonePurchasePrice(e.target.value)}
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelStyle}>
                    Suggested Selling Price (₹ / {gemstoneUnitTracking === 'CARAT' ? 'ct' : 'pc'})
                  </label>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    value={gemstoneSellingPrice}
                    onChange={(e) => setGemstoneSellingPrice(e.target.value)}
                    style={{ ...inputStyle, borderColor: '#ec4899', fontWeight: 600 }}
                  />
                </div>

                <div>
                  <label style={labelStyle}>HSN Code</label>
                  <input
                    type="text"
                    value={gemstoneHsnCode}
                    onChange={(e) => setGemstoneHsnCode(e.target.value)}
                    style={inputStyle}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Conditional Section E: Other Loose Materials */}
          {materialType === 'OTHER_LOOSE' && (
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
                <Wrench size={16} style={{ color: '#10b981' }} />
                <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: 'var(--color-foreground)' }}>
                  E. Workshop Raw Materials & Supplies
                </h3>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 14 }}>
                <div>
                  <label style={labelStyle}>Material Classification</label>
                  <select
                    value={otherMaterialCategory}
                    onChange={(e) => setOtherMaterialCategory(e.target.value as any)}
                    style={inputStyle}
                  >
                    <option value="RAW_MATERIAL">Workshop Raw Material (Alloy, Solder, Wire)</option>
                    <option value="CONSUMABLE">Consumable & Supply (Polishing, Chemicals, Packaging)</option>
                  </select>
                </div>

                <div>
                  <label style={labelStyle}>Unit of Measurement</label>
                  <select
                    value={otherUnit}
                    onChange={(e) => setOtherUnit(e.target.value)}
                    style={inputStyle}
                  >
                    <option value="Gram (g)">Gram (g)</option>
                    <option value="Kilogram (kg)">Kilogram (kg)</option>
                    <option value="Piece (pc)">Piece (pc)</option>
                    <option value="Litre (L)">Litre (L)</option>
                    <option value="Pack / Box">Pack / Box</option>
                  </select>
                </div>

                <div>
                  <label style={labelStyle}>Standard Purchase Cost (₹)</label>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    value={otherPurchasePrice}
                    onChange={(e) => setOtherPurchasePrice(e.target.value)}
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelStyle}>Suggested Issue / Sale Rate (₹)</label>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    value={otherSellingPrice}
                    onChange={(e) => setOtherSellingPrice(e.target.value)}
                    style={{ ...inputStyle, borderColor: '#10b981', fontWeight: 600 }}
                  />
                </div>

                <div>
                  <label style={labelStyle}>HSN Code</label>
                  <input
                    type="text"
                    value={otherHsnCode}
                    onChange={(e) => setOtherHsnCode(e.target.value)}
                    style={inputStyle}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Save Behaviour Note */}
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
              <strong>Master Catalog Definition:</strong> Saving creates a Loose Product Master. It does NOT create physical stock or increase inventory balance. Physical stock receipt occurs separately in Loose Stock Entry or Bullion Inward.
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
                background: '#38bdf8',
                borderColor: '#38bdf8',
                color: '#000',
                fontWeight: 700,
                padding: '8px 20px',
              }}
            >
              {saving ? <RefreshCw size={15} className="spin" /> : <Save size={15} />}
              {saving ? 'Saving...' : initialProduct ? 'Update Loose Product Master' : 'Save Loose Product Master'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

