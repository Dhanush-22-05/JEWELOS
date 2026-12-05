import React, { useState, useEffect, useMemo } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Sparkles,
  Barcode,
  Save,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  Warehouse as WarehouseIcon,
  Truck,
  DollarSign,
  ShieldCheck,
  Percent,
  Layers,
  Scale,
  Plus,
  Info,
  Tag,
  Building2,
} from 'lucide-react'
import { stonesApi, type DiamondMasterItem } from '@/api/stonesApi'
import { supplierApi } from '@/api/supplierApi'
import { warehouseApi } from '@/api/warehouseApi'
import { toast } from 'sonner'

export interface LooseDiamondStockEntryFormProps {
  onSuccess: (createdDiamond: DiamondMasterItem) => void
  onCancel?: () => void
}

const DIAMOND_SHAPES = [
  'ROUND',
  'PRINCESS',
  'OVAL',
  'PEAR',
  'EMERALD',
  'CUSHION',
  'MARQUISE',
  'RADIANT',
  'HEART',
  'ASSCHER',
  'OTHER',
]

const DIAMOND_CUTS = ['EXCELLENT', 'VERY_GOOD', 'GOOD', 'FAIR', 'POOR', 'NOT_APPLICABLE']

const DIAMOND_COLORS = ['D', 'E', 'F', 'G', 'H', 'I', 'J', 'K_AND_BELOW', 'FANCY_COLOR', 'CUSTOM']

const DIAMOND_CLARITIES = ['FL', 'IF', 'VVS1', 'VVS2', 'VS1', 'VS2', 'SI1', 'SI2', 'I1', 'I2', 'I3', 'CUSTOM']

const CERT_LABS = ['GIA', 'IGI', 'HRD', 'SGL', 'IN_HOUSE', 'NONE']

const cardStyle: React.CSSProperties = {
  background: 'var(--color-card)',
  border: '1px solid var(--color-border)',
  borderRadius: 8,
  padding: 18,
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  height: 36,
  fontSize: 13,
  padding: '0 12px',
  borderRadius: 6,
  border: '1px solid var(--color-border)',
  background: 'var(--color-card)',
  color: 'var(--color-foreground)',
  outline: 'none',
}

const labelStyle: React.CSSProperties = {
  fontSize: 12,
  fontWeight: 600,
  display: 'block',
  marginBottom: 6,
  color: 'var(--color-foreground)',
}

export function LooseDiamondStockEntryForm({ onSuccess, onCancel }: LooseDiamondStockEntryFormProps) {
  const queryClient = useQueryClient()

  // ─── Mode: Single Stone vs Lot ─────────────────────────────────────────────
  const [trackingMode, setTrackingMode] = useState<'SINGLE' | 'LOT'>('SINGLE')

  // ─── Product Information ───────────────────────────────────────────────────
  const [sku, setSku] = useState(() => 'DIA-' + Math.floor(100000 + Math.random() * 900000))
  const [category, setCategory] = useState('Loose Diamonds')
  const [diamondType, setDiamondType] = useState<'NATURAL' | 'LAB_GROWN'>('NATURAL')
  const [name, setName] = useState('')
  const [shape, setShape] = useState('ROUND')
  const [designName, setDesignName] = useState('')
  const [supplierDesignCode, setSupplierDesignCode] = useState('')
  const [brand, setBrand] = useState('JewelOS Certified Diamonds')
  const [description, setDescription] = useState('')

  // ─── Diamond Specifications (4Cs & Physical) ───────────────────────────────
  const [cut, setCut] = useState('EXCELLENT')
  const [color, setColor] = useState('F')
  const [clarity, setClarity] = useState('VS1')
  const [customColor, setCustomColor] = useState('')
  const [customClarity, setCustomClarity] = useState('')

  const [caratPerStone, setCaratPerStone] = useState('1.00')
  const [numberOfStones, setNumberOfStones] = useState('1')
  const [totalCarat, setTotalCarat] = useState('1.00')
  const [dimensions, setDimensions] = useState('6.50 x 6.52 x 4.02 mm')

  const [certLab, setCertLab] = useState('GIA')
  const [certNumber, setCertNumber] = useState('')
  const [laserInscription, setLaserInscription] = useState('')
  const [certDate, setCertDate] = useState('')

  // ─── Supplier & Receiving Information ──────────────────────────────────────
  const [supplierId, setSupplierId] = useState('')
  const [supplierName, setSupplierName] = useState('')
  const [purchaseInvoiceNo, setPurchaseInvoiceNo] = useState('')
  const [purchaseDate, setPurchaseDate] = useState(() => new Date().toISOString().split('T')[0])
  const [warehouseId, setWarehouseId] = useState('')
  const [lotNumber, setLotNumber] = useState('')

  // Valuation
  const [ratePerCarat, setRatePerCarat] = useState('185000')
  const [totalCost, setTotalCost] = useState('185000')
  const [sellingRatePerCarat, setSellingRatePerCarat] = useState('230000')
  const [totalRetailValue, setTotalRetailValue] = useState('230000')
  const [taxRate, setTaxRate] = useState('3')
  const [notes, setNotes] = useState('')

  // ─── Quick Create Modals State ─────────────────────────────────────────────
  const [showCreateSupplierModal, setShowCreateSupplierModal] = useState(false)
  const [newSupplierName, setNewSupplierName] = useState('')
  const [newSupplierPhone, setNewSupplierPhone] = useState('')
  const [newSupplierBusiness, setNewSupplierBusiness] = useState('')
  const [savingSupplier, setSavingSupplier] = useState(false)

  const [showCreateWarehouseModal, setShowCreateWarehouseModal] = useState(false)
  const [newWarehouseName, setNewWarehouseName] = useState('')
  const [newWarehouseDesc, setNewWarehouseDesc] = useState('')
  const [savingWarehouse, setSavingWarehouse] = useState(false)

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // ─── Remote Queries ────────────────────────────────────────────────────────
  const { data: suppliers = [], refetch: refetchSuppliers } = useQuery({
    queryKey: ['active-suppliers-dropdown'],
    queryFn: () => supplierApi.list(),
  })

  const { data: warehouses = [], refetch: refetchWarehouses } = useQuery({
    queryKey: ['active-warehouses-dropdown'],
    queryFn: () => warehouseApi.list(),
  })

  // Set default warehouse
  useEffect(() => {
    if (warehouses.length > 0 && !warehouseId) {
      setWarehouseId(warehouses[0].id)
    }
  }, [warehouses, warehouseId])

  // Set default supplier
  useEffect(() => {
    if (suppliers.length > 0 && !supplierId) {
      setSupplierId(suppliers[0].id)
      setSupplierName(suppliers[0].name)
    }
  }, [suppliers, supplierId])

  // ─── Bidirectional Calculations ────────────────────────────────────────────
  // When number of stones or carat per stone changes:
  const handleStoneCountChange = (val: string) => {
    setNumberOfStones(val)
    const count = Math.max(1, parseInt(val, 10) || 1)
    const perStone = parseFloat(caratPerStone) || 0
    const calculatedTotal = Number((count * perStone).toFixed(4))
    setTotalCarat(String(calculatedTotal))

    const rate = parseFloat(ratePerCarat) || 0
    const sellRate = parseFloat(sellingRatePerCarat) || 0
    setTotalCost(String(Math.round(calculatedTotal * rate)))
    setTotalRetailValue(String(Math.round(calculatedTotal * sellRate)))
  }

  const handleCaratPerStoneChange = (val: string) => {
    setCaratPerStone(val)
    const perStone = parseFloat(val) || 0
    const count = Math.max(1, parseInt(numberOfStones, 10) || 1)
    const calculatedTotal = Number((count * perStone).toFixed(4))
    setTotalCarat(String(calculatedTotal))

    const rate = parseFloat(ratePerCarat) || 0
    const sellRate = parseFloat(sellingRatePerCarat) || 0
    setTotalCost(String(Math.round(calculatedTotal * rate)))
    setTotalRetailValue(String(Math.round(calculatedTotal * sellRate)))
  }

  const handleTotalCaratChange = (val: string) => {
    setTotalCarat(val)
    const total = parseFloat(val) || 0
    const count = Math.max(1, parseInt(numberOfStones, 10) || 1)
    if (count > 0) {
      setCaratPerStone(String(Number((total / count).toFixed(4))))
    }
    const rate = parseFloat(ratePerCarat) || 0
    const sellRate = parseFloat(sellingRatePerCarat) || 0
    setTotalCost(String(Math.round(total * rate)))
    setTotalRetailValue(String(Math.round(total * sellRate)))
  }

  const handleRatePerCaratChange = (val: string) => {
    setRatePerCarat(val)
    const rate = parseFloat(val) || 0
    const total = parseFloat(totalCarat) || 0
    setTotalCost(String(Math.round(total * rate)))
    // Default 25% markup
    const suggestedSell = Math.round(rate * 1.25)
    setSellingRatePerCarat(String(suggestedSell))
    setTotalRetailValue(String(Math.round(total * suggestedSell)))
  }

  const handleTotalCostChange = (val: string) => {
    setTotalCost(val)
    const cost = parseFloat(val) || 0
    const total = parseFloat(totalCarat) || 0
    if (total > 0) {
      setRatePerCarat(String(Math.round(cost / total)))
    }
  }

  const handleSellingRateChange = (val: string) => {
    setSellingRatePerCarat(val)
    const sellRate = parseFloat(val) || 0
    const total = parseFloat(totalCarat) || 0
    setTotalRetailValue(String(Math.round(total * sellRate)))
  }

  const handleTotalRetailChange = (val: string) => {
    setTotalRetailValue(val)
    const retail = parseFloat(val) || 0
    const total = parseFloat(totalCarat) || 0
    if (total > 0) {
      setSellingRatePerCarat(String(Math.round(retail / total)))
    }
  }

  // Auto-generate name based on specs
  useEffect(() => {
    const c = parseFloat(totalCarat) || 0
    const stones = parseInt(numberOfStones, 10) || 1
    const clr = color === 'CUSTOM' ? (customColor || 'Custom') : color
    const cla = clarity === 'CUSTOM' ? (customClarity || 'Custom') : clarity
    const typeLabel = diamondType === 'LAB_GROWN' ? 'Lab-Grown' : 'Natural'

    if (stones > 1) {
      setName(`${stones}x ${shape} ${typeLabel} Diamonds (${c.toFixed(2)}ct lot)`)
    } else {
      setName(`${c.toFixed(2)}ct ${shape} ${typeLabel} Diamond (${clr}/${cla})`)
    }
  }, [totalCarat, numberOfStones, shape, color, clarity, customColor, customClarity, diamondType])

  // ─── Submit Handler ────────────────────────────────────────────────────────
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    const finalCarat = parseFloat(totalCarat)
    if (!finalCarat || finalCarat <= 0) {
      setError('Total carat weight must be greater than 0.')
      return
    }

    const stonesCount = Math.max(1, parseInt(numberOfStones, 10) || 1)
    const cost = parseFloat(totalCost) || 0
    const selling = parseFloat(totalRetailValue) || 0
    const rateCarat = parseFloat(ratePerCarat) || (finalCarat > 0 ? cost / finalCarat : 0)
    const sellCarat = parseFloat(sellingRatePerCarat) || (finalCarat > 0 ? selling / finalCarat : 0)

    const finalColor = color === 'CUSTOM' ? customColor.trim() || 'CUSTOM' : color
    const finalClarity = clarity === 'CUSTOM' ? customClarity.trim() || 'CUSTOM' : clarity

    try {
      setSaving(true)
      const payload = {
        sku: sku.trim(),
        name: name.trim(),
        diamondType,
        shape,
        cut,
        color: finalColor,
        clarity: finalClarity,
        carat: finalCarat,
        numberOfStones: stonesCount,
        lotNumber: lotNumber.trim() || undefined,
        ratePerCarat: rateCarat,
        sellingPricePerCarat: sellCarat,
        costPrice: cost,
        sellingPrice: selling,
        category: category.trim() || 'Loose Diamonds',
        designName: designName.trim() || undefined,
        brand: brand.trim() || undefined,
        description: description.trim() || undefined,
        supplierDesignCode: supplierDesignCode.trim() || undefined,
        dimensions: dimensions.trim() || undefined,
        certificateNumber: certLab !== 'NONE' && certNumber.trim() ? certNumber.trim() : undefined,
        certificateIssuer: certLab !== 'NONE' ? certLab : undefined,
        certificateDate: certDate || undefined,
        laserInscription: laserInscription.trim() || undefined,
        supplierId: supplierId || undefined,
        supplierName: supplierName || undefined,
        purchaseDate: purchaseDate || undefined,
        purchaseInvoiceNo: purchaseInvoiceNo.trim() || undefined,
        warehouseId: warehouseId || undefined,
        taxRate: parseFloat(taxRate) || 3,
        notes: notes.trim() || undefined,
      }

      const res = await stonesApi.createDiamond(payload)
      queryClient.invalidateQueries({ queryKey: ['diamonds-list'] })
      queryClient.invalidateQueries({ queryKey: ['diamonds-overview'] })
      queryClient.invalidateQueries({ queryKey: ['diamonds-stock'] })
      queryClient.invalidateQueries({ queryKey: ['diamond-stock-summary'] })
      queryClient.invalidateQueries({ queryKey: ['stones-ledger'] })

      toast.success(
        stonesCount > 1
          ? `Diamond lot (${stonesCount} stones, ${finalCarat.toFixed(2)}ct) registered with SKU ${res.sku}!`
          : `Loose Diamond (${finalCarat.toFixed(2)}ct ${shape}) registered with SKU ${res.sku}!`
      )

      onSuccess(res)
    } catch (err: any) {
      const msg = err.response?.data?.message || err.message || 'Failed to save loose diamond stock entry'
      setError(msg)
      toast.error(msg)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form data-testid="loose-diamond-stock-entry-form" onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* ─── Compact Mode & Stock Type Header ──────────────────────────────── */}
      <div
        style={{
          ...cardStyle,
          borderLeft: '3px solid hsl(var(--primary))',
          padding: '12px 16px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <h3 style={{ margin: '0 0 2px', fontSize: 14.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Sparkles size={16} style={{ color: 'hsl(var(--primary))' }} aria-hidden="true" />
            <span>Loose Diamond Stock Entry</span>
          </h3>
          <p style={{ margin: 0, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
            Inward certified or commercial loose diamonds and parcel lots into vault stock.
          </p>
        </div>

        <div
          role="group"
          aria-label="Diamond tracking mode"
          style={{
            display: 'inline-flex',
            gap: 4,
            padding: 3,
            borderRadius: 6,
            background: 'hsl(var(--muted))',
            border: '1px solid var(--color-border)',
          }}
        >
          <button
            type="button"
            aria-pressed={trackingMode === 'SINGLE'}
            onClick={() => {
              setTrackingMode('SINGLE')
              setNumberOfStones('1')
              setTotalCarat(caratPerStone || '1.00')
            }}
            className={`btn btn-sm ${trackingMode === 'SINGLE' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ border: 'none' }}
          >
            Single Diamond
          </button>
          <button
            type="button"
            aria-pressed={trackingMode === 'LOT'}
            onClick={() => {
              setTrackingMode('LOT')
              if (numberOfStones === '1') setNumberOfStones('10')
            }}
            className={`btn btn-sm ${trackingMode === 'LOT' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ border: 'none' }}
          >
            Diamond Parcel / Lot
          </button>
        </div>
      </div>

      {error && (
        <div style={{ padding: '12px 16px', borderRadius: 6, background: 'hsl(var(--destructive) / 0.1)', border: '1px solid hsl(var(--destructive) / 0.3)', color: 'hsl(var(--destructive))', display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* ─── 1. Product Information ─────────────────────────────────────────── */}
      <div style={cardStyle}>
        <h4 style={{ margin: '0 0 16px', fontSize: 14, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8, color: 'hsl(var(--primary))' }}>
          <Layers size={16} /> 1. Product & Identification Information
        </h4>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
          <div>
            <label style={labelStyle}>Diamond SKU *</label>
            <input
              type="text"
              value={sku}
              onChange={(e) => setSku(e.target.value)}
              style={inputStyle}
              required
            />
          </div>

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
            <label style={labelStyle}>Product / Article Name *</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              style={inputStyle}
              required
            />
          </div>

          <div>
            <label style={labelStyle}>Category</label>
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              style={inputStyle}
            />
          </div>

          <div>
            <label style={labelStyle}>Design / Collection</label>
            <input
              type="text"
              value={designName}
              onChange={(e) => setDesignName(e.target.value)}
              placeholder="e.g. Royal Solitaire Parcel"
              style={inputStyle}
            />
          </div>

          <div>
            <label style={labelStyle}>Supplier Design Code</label>
            <input
              type="text"
              value={supplierDesignCode}
              onChange={(e) => setSupplierDesignCode(e.target.value)}
              placeholder="e.g. SUP-DMD-901"
              style={inputStyle}
            />
          </div>

          <div>
            <label style={labelStyle}>Brand / Supplier Label</label>
            <input
              type="text"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              style={inputStyle}
            />
          </div>

          <div style={{ gridColumn: 'span 2' }}>
            <label style={labelStyle}>Description</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Excellent polish and symmetry, eye-clean clarity, high fire brilliance"
              style={inputStyle}
            />
          </div>
        </div>
      </div>

      {/* ─── 2. Diamond Specifications & 4Cs ─────────────────────────────────── */}
      <div style={cardStyle}>
        <h4 style={{ margin: '0 0 16px', fontSize: 14, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8, color: 'hsl(var(--primary))' }}>
          <Sparkles size={16} /> 2. Diamond Specifications & 4Cs Grading
        </h4>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
          <div>
            <label style={labelStyle}>Diamond Shape *</label>
            <select
              value={shape}
              onChange={(e) => setShape(e.target.value)}
              style={inputStyle}
            >
              {DIAMOND_SHAPES.map((s) => (
                <option key={s} value={s}>
                  {s.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label style={labelStyle}>Cut Grade *</label>
            <select
              value={cut}
              onChange={(e) => setCut(e.target.value)}
              style={inputStyle}
            >
              {DIAMOND_CUTS.map((c) => (
                <option key={c} value={c}>
                  {c.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label style={labelStyle}>Color Grade *</label>
            <select
              value={color}
              onChange={(e) => setColor(e.target.value)}
              style={inputStyle}
            >
              {DIAMOND_COLORS.map((c) => (
                <option key={c} value={c}>
                  {c.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
            {color === 'CUSTOM' && (
              <input
                type="text"
                placeholder="Custom color grade (e.g. Fancy Intense Yellow)"
                value={customColor}
                onChange={(e) => setCustomColor(e.target.value)}
                style={{ ...inputStyle, marginTop: 6 }}
              />
            )}
          </div>

          <div>
            <label style={labelStyle}>Clarity Grade *</label>
            <select
              value={clarity}
              onChange={(e) => setClarity(e.target.value)}
              style={inputStyle}
            >
              {DIAMOND_CLARITIES.map((c) => (
                <option key={c} value={c}>
                  {c.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
            {clarity === 'CUSTOM' && (
              <input
                type="text"
                placeholder="Custom clarity grade (e.g. Mixed SI-I1)"
                value={customClarity}
                onChange={(e) => setCustomClarity(e.target.value)}
                style={{ ...inputStyle, marginTop: 6 }}
              />
            )}
          </div>

          <div>
            <label style={labelStyle}>
              {trackingMode === 'LOT' ? 'Average Weight per Stone (ct)' : 'Carat Weight (ct) *'}
            </label>
            <input
              type="number"
              step="0.001"
              min="0.001"
              value={caratPerStone}
              onChange={(e) => handleCaratPerStoneChange(e.target.value)}
              style={inputStyle}
              required
            />
          </div>

          <div>
            <label style={labelStyle}>
              {trackingMode === 'LOT' ? 'Number of Stones in Lot *' : 'Number of Stones *'}
            </label>
            <input
              type="number"
              min="1"
              value={numberOfStones}
              onChange={(e) => handleStoneCountChange(e.target.value)}
              style={inputStyle}
              required
            />
          </div>

          <div>
            <label style={labelStyle}>Total Carat Weight (ct) *</label>
            <input
              type="number"
              step="0.001"
              min="0.001"
              value={totalCarat}
              onChange={(e) => handleTotalCaratChange(e.target.value)}
              style={{ ...inputStyle, fontWeight: 700, borderColor: 'hsl(var(--primary))' }}
              required
            />
            <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 4, display: 'block' }}>
              = {Number(totalCarat || 0) * 0.2} grams (1 ct = 0.200 g)
            </span>
          </div>

          <div>
            <label style={labelStyle}>Dimensions (mm)</label>
            <input
              type="text"
              value={dimensions}
              onChange={(e) => setDimensions(e.target.value)}
              placeholder="e.g. 6.50 x 6.52 x 4.02 mm"
              style={inputStyle}
            />
          </div>

          <div>
            <label style={labelStyle}>Certification Lab</label>
            <select
              value={certLab}
              onChange={(e) => setCertLab(e.target.value)}
              style={inputStyle}
            >
              {CERT_LABS.map((lab) => (
                <option key={lab} value={lab}>
                  {lab === 'NONE' ? 'Uncertified / In-house' : lab}
                </option>
              ))}
            </select>
          </div>

          {certLab !== 'NONE' && (
            <>
              <div>
                <label style={labelStyle}>Certificate Number *</label>
                <input
                  type="text"
                  value={certNumber}
                  onChange={(e) => setCertNumber(e.target.value)}
                  placeholder="e.g. 2146892341"
                  style={inputStyle}
                  required={certLab !== 'NONE'}
                />
              </div>

              <div>
                <label style={labelStyle}>Laser Inscription Number</label>
                <input
                  type="text"
                  value={laserInscription}
                  onChange={(e) => setLaserInscription(e.target.value)}
                  placeholder="e.g. GIA 2146892341"
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>Certificate Date</label>
                <input
                  type="date"
                  value={certDate}
                  onChange={(e) => setCertDate(e.target.value)}
                  style={inputStyle}
                />
              </div>
            </>
          )}
        </div>
      </div>

      {/* ─── 3. Supplier, Receiving & Valuation ──────────────────────────────── */}
      <div style={cardStyle}>
        <h4 style={{ margin: '0 0 16px', fontSize: 14, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8, color: 'hsl(var(--primary))' }}>
          <DollarSign size={16} /> 3. Supplier, Inward Destination & Valuation Engine
        </h4>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
          <div>
            <label style={labelStyle}>Supplier *</label>
            <select
              value={supplierId}
              onChange={(e) => {
                if (e.target.value === '__CREATE__') {
                  setShowCreateSupplierModal(true)
                  return
                }
                setSupplierId(e.target.value)
                const found = suppliers.find((s) => s.id === e.target.value)
                if (found) setSupplierName(found.name)
              }}
              style={inputStyle}
              required
            >
              <option value="">-- Select Supplier --</option>
              <option value="__CREATE__" style={{ fontWeight: 700, color: 'hsl(var(--primary))' }}>
                + Create New Supplier...
              </option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.code || s.city || 'Wholesaler'})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label style={labelStyle}>Supplier Invoice Number</label>
            <input
              type="text"
              value={purchaseInvoiceNo}
              onChange={(e) => setPurchaseInvoiceNo(e.target.value)}
              placeholder="e.g. DIA-INV-2026-09"
              style={inputStyle}
            />
          </div>

          <div>
            <label style={labelStyle}>Purchase Date</label>
            <input
              type="date"
              value={purchaseDate}
              onChange={(e) => setPurchaseDate(e.target.value)}
              style={inputStyle}
            />
          </div>

          <div>
            <label style={labelStyle}>Receiving Vault / Warehouse *</label>
            <select
              value={warehouseId}
              onChange={(e) => {
                if (e.target.value === '__CREATE__') {
                  setShowCreateWarehouseModal(true)
                  return
                }
                setWarehouseId(e.target.value)
              }}
              style={inputStyle}
              required
            >
              <option value="">-- Select Receiving Vault --</option>
              <option value="__CREATE__" style={{ fontWeight: 700, color: 'hsl(var(--primary))' }}>
                + Create New Vault / Warehouse...
              </option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.code || 'Vault'})
                </option>
              ))}
            </select>
          </div>

          {trackingMode === 'LOT' && (
            <div>
              <label style={labelStyle}>Lot / Parcel Number</label>
              <input
                type="text"
                value={lotNumber}
                onChange={(e) => setLotNumber(e.target.value)}
                placeholder="e.g. LOT-RND-1004"
                style={inputStyle}
              />
            </div>
          )}

          <div>
            <label style={labelStyle}>Purchase Cost per Carat (₹/ct) *</label>
            <input
              type="number"
              min="0"
              value={ratePerCarat}
              onChange={(e) => handleRatePerCaratChange(e.target.value)}
              style={inputStyle}
              required
            />
          </div>

          <div>
            <label style={labelStyle}>Total Purchase Cost (₹) *</label>
            <input
              type="number"
              min="0"
              value={totalCost}
              onChange={(e) => handleTotalCostChange(e.target.value)}
              style={{ ...inputStyle, fontWeight: 700 }}
              required
            />
          </div>

          <div>
            <label style={labelStyle}>Selling Price per Carat (₹/ct) *</label>
            <input
              type="number"
              min="0"
              value={sellingRatePerCarat}
              onChange={(e) => handleSellingRateChange(e.target.value)}
              style={inputStyle}
              required
            />
          </div>

          <div>
            <label style={labelStyle}>Total Estimated Retail Value (₹) *</label>
            <input
              type="number"
              min="0"
              value={totalRetailValue}
              onChange={(e) => handleTotalRetailChange(e.target.value)}
              style={{ ...inputStyle, fontWeight: 700, borderColor: 'hsl(var(--primary))' }}
              required
            />
          </div>

          <div>
            <label style={labelStyle}>GST Rate (%)</label>
            <input
              type="number"
              min="0"
              max="100"
              value={taxRate}
              onChange={(e) => setTaxRate(e.target.value)}
              style={inputStyle}
            />
          </div>

          <div style={{ gridColumn: 'span 2' }}>
            <label style={labelStyle}>Inward Notes</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Verified under 10x loupe; direct sight parcel import"
              style={inputStyle}
            />
          </div>
        </div>
      </div>

      {/* ─── Actions ────────────────────────────────────────────────────────── */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="btn btn-secondary"
            style={{ padding: '8px 20px', fontSize: 13 }}
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={saving}
          className="btn btn-primary"
          style={{ padding: '8px 24px', fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 8 }}
        >
          {saving ? <RotateCcw size={15} className="animate-spin" /> : <Save size={15} />}
          {saving ? 'Registering Stock...' : 'Save Loose Diamond Stock Entry'}
        </button>
      </div>

      {/* ─── Quick Create Supplier Modal ────────────────────────────────────── */}
      {showCreateSupplierModal && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ ...cardStyle, width: '100%', maxWidth: 440, background: 'var(--color-card, #1e293b)' }}>
            <h4 style={{ margin: '0 0 16px', fontSize: 16, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Building2 size={18} style={{ color: 'hsl(var(--primary))' }} /> Quick Create Diamond Supplier
            </h4>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label style={labelStyle}>Supplier Name *</label>
                <input
                  type="text"
                  value={newSupplierName}
                  onChange={(e) => setNewSupplierName(e.target.value)}
                  placeholder="e.g. Rosy Blue Diamond Sight-holder"
                  style={inputStyle}
                  required
                />
              </div>

              <div>
                <label style={labelStyle}>Phone Number</label>
                <input
                  type="text"
                  value={newSupplierPhone}
                  onChange={(e) => setNewSupplierPhone(e.target.value)}
                  placeholder="+91 98200 12345"
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>Company / Business Name</label>
                <input
                  type="text"
                  value={newSupplierBusiness}
                  onChange={(e) => setNewSupplierBusiness(e.target.value)}
                  placeholder="e.g. Bharat Diamond Bourse Trader"
                  style={inputStyle}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 12 }}>
                <button
                  type="button"
                  onClick={() => setShowCreateSupplierModal(false)}
                  className="btn btn-secondary btn-sm"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingSupplier || !newSupplierName.trim()}
                  onClick={async () => {
                    try {
                      setSavingSupplier(true)
                      const created = await supplierApi.create({
                        name: newSupplierName.trim(),
                        phone: newSupplierPhone.trim() || undefined,
                        companyName: newSupplierBusiness.trim() || undefined,
                        supplierType: 'WHOLESALER',
                      })
                      await refetchSuppliers()
                      setSupplierId(created.id)
                      setSupplierName(created.name)
                      setShowCreateSupplierModal(false)
                      toast.success(`Supplier '${created.name}' created and selected!`)
                    } catch (err: any) {
                      toast.error(err.message || 'Failed to create supplier')
                    } finally {
                      setSavingSupplier(false)
                    }
                  }}
                  className="btn btn-primary btn-sm"
                >
                  {savingSupplier ? 'Saving...' : 'Create & Select'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── Quick Create Warehouse Modal ───────────────────────────────────── */}
      {showCreateWarehouseModal && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ ...cardStyle, width: '100%', maxWidth: 440, background: 'var(--color-card, #1e293b)' }}>
            <h4 style={{ margin: '0 0 16px', fontSize: 16, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
              <WarehouseIcon size={18} style={{ color: 'hsl(var(--primary))' }} /> Quick Create Diamond Vault / Safe
            </h4>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label style={labelStyle}>Vault / Warehouse Name *</label>
                <input
                  type="text"
                  value={newWarehouseName}
                  onChange={(e) => setNewWarehouseName(e.target.value)}
                  placeholder="e.g. Diamond Certified Solitaire Safe"
                  style={inputStyle}
                  required
                />
              </div>

              <div>
                <label style={labelStyle}>Description / Location Notes</label>
                <input
                  type="text"
                  value={newWarehouseDesc}
                  onChange={(e) => setNewWarehouseDesc(e.target.value)}
                  placeholder="e.g. High-security double-lock safe inside main strongroom"
                  style={inputStyle}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 12 }}>
                <button
                  type="button"
                  onClick={() => setShowCreateWarehouseModal(false)}
                  className="btn btn-secondary btn-sm"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingWarehouse || !newWarehouseName.trim()}
                  onClick={async () => {
                    try {
                      setSavingWarehouse(true)
                      const code = `DMD-VLT-${Math.floor(1000 + Math.random() * 9000)}`
                      const created = await warehouseApi.create({
                        name: newWarehouseName.trim(),
                        code,
                        description: newWarehouseDesc.trim() || undefined,
                      })
                      await refetchWarehouses()
                      setWarehouseId(created.id)
                      setShowCreateWarehouseModal(false)
                      toast.success(`Vault '${created.name}' created and selected!`)
                    } catch (err: any) {
                      toast.error(err.message || 'Failed to create warehouse')
                    } finally {
                      setSavingWarehouse(false)
                    }
                  }}
                  className="btn btn-primary btn-sm"
                >
                  {savingWarehouse ? 'Saving...' : 'Create & Select'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </form>
  )
}

