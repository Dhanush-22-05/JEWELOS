import React, { useState, useMemo, useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Package,
  Layers,
  Coins,
  Wrench,
  FlaskConical,
  Barcode,
  Save,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  Truck,
  Warehouse as WarehouseIcon,
  Tag,
  Scale,
  DollarSign,
  Printer,
  PlusCircle,
  ShieldCheck,
  Percent,
  FileText,
  Info,
  Eye,
} from 'lucide-react'
import { inventoryApi } from '@/api/inventoryApi'
import { useSuppliers } from '@/api/supplierApi'
import { useWarehouses, warehouseApi } from '@/api/warehouseApi'
import { useProducts, type Product } from '@/api/productApi'
import { PrintTagModal } from '@/components/PrintTagModal'
import { ProductDetailsModal } from '@/components/ProductDetailsModal'
import { toast } from 'sonner'

export type GenericMaterialCategory =
  | 'GOLD_BULLION'
  | 'SILVER_BULLION'
  | 'PLATINUM_BULLION'
  | 'RAW_MATERIAL'
  | 'CONSUMABLE'

export interface QuickGenericItemFormProps {
  initialCategory?: GenericMaterialCategory
  onSuccess?: (result: any) => void
  onCancel?: () => void
}

interface CategoryConfig {
  id: GenericMaterialCategory
  label: string
  shortLabel: string
  icon: string
  metal?: 'GOLD' | 'SILVER' | 'PLATINUM'
  prefix: string
  defaultPurties: string[]
  defaultForms?: string[]
  defaultUnits: string[]
  isBullion: boolean
}

const CATEGORY_CONFIGS: Record<GenericMaterialCategory, CategoryConfig> = {
  GOLD_BULLION: {
    id: 'GOLD_BULLION',
    label: 'Loose Gold Bullion',
    shortLabel: 'Gold Bullion',
    icon: '🟡',
    metal: 'GOLD',
    prefix: 'GBULL',
    defaultPurties: ['24K (999 Fine)', '995 Mint Bar', '22K (916)', '18K (750)', 'Other'],
    defaultForms: ['CAST_BAR', 'MINTED_COIN', 'GRAINS', 'INGOT', 'ROD', 'SCRAP', 'SHEET'],
    defaultUnits: ['GRAM', 'KG'],
    isBullion: true,
  },
  SILVER_BULLION: {
    id: 'SILVER_BULLION',
    label: 'Loose Silver Bullion',
    shortLabel: 'Silver Bullion',
    icon: '⚪',
    metal: 'SILVER',
    prefix: 'SBULL',
    defaultPurties: ['999 Fine Bullion', '995 Silver Bar', '925 Sterling', 'Other'],
    defaultForms: ['CAST_BAR', 'MINTED_COIN', 'GRAINS', 'INGOT', 'ROD', 'SCRAP', 'SHEET'],
    defaultUnits: ['GRAM', 'KG'],
    isBullion: true,
  },
  PLATINUM_BULLION: {
    id: 'PLATINUM_BULLION',
    label: 'Loose Platinum Bullion',
    shortLabel: 'Platinum Bullion',
    icon: '🔘',
    metal: 'PLATINUM',
    prefix: 'PBULL',
    defaultPurties: ['999 Fine Platinum', '950 Platinum', '900 Platinum', 'Other'],
    defaultForms: ['CAST_BAR', 'MINTED_COIN', 'GRAINS', 'INGOT', 'ROD', 'SCRAP', 'SHEET'],
    defaultUnits: ['GRAM', 'KG'],
    isBullion: true,
  },
  RAW_MATERIAL: {
    id: 'RAW_MATERIAL',
    label: 'Workshop Raw Materials',
    shortLabel: 'Raw Materials',
    icon: '🔧',
    prefix: 'WRAW',
    defaultPurties: [],
    defaultUnits: ['GRAM', 'KG', 'PIECE', 'METRE', 'ROLL', 'PACKET'],
    isBullion: false,
  },
  CONSUMABLE: {
    id: 'CONSUMABLE',
    label: 'Workshop Consumables & Supplies',
    shortLabel: 'Consumables',
    icon: '🧪',
    prefix: 'CONS',
    defaultPurties: [],
    defaultUnits: ['PIECE', 'MILLILITRE', 'LITRE', 'PACKET', 'ROLL', 'GRAM', 'KG'],
    isBullion: false,
  },
}

const WORKSHOP_MATERIAL_TYPES = [
  'Solder Wire (Gold/Silver/Plat)',
  'Master Alloy (Gold/Silver)',
  'Zinc Granules',
  'Copper Wire/Sheet',
  'Rhodium Plating Solution',
  'Polishing Rouge / Dialux',
  'Emery Paper / Sanding Discs',
  'Flux / Borax Compound',
  'Crucible (Ceramic/Graphite)',
  'Needle Files & Burs',
  'Pickling Acid / Salts',
  'Packaging Boxes / Pouches',
  'Other Workshop Consumable',
]

function getPurityFactor(purity: string, metal: string): number {
  const p = (purity || '').toUpperCase()
  if (p.includes('999') || p.includes('24K') || p.includes('FINE')) return 0.999
  if (p.includes('995')) return 0.995
  if (p.includes('950')) return 0.95
  if (p.includes('925') || p.includes('STERLING')) return 0.925
  if (p.includes('916') || p.includes('22K')) return 0.916
  if (p.includes('900')) return 0.9
  if (p.includes('750') || p.includes('18K')) return 0.75
  if (p.includes('585') || p.includes('14K')) return 0.585
  if (p.includes('375') || p.includes('9K')) return 0.375
  const match = p.match(/\b(9\d\d|[1-9]\d)\b/)
  if (match) {
    const val = parseFloat(match[1])
    if (val >= 100 && val <= 1000) return val / 1000
    if (val > 0 && val <= 24) return (val / 24)
  }
  if (metal === 'GOLD') return 0.999
  if (metal === 'SILVER') return 0.999
  if (metal === 'PLATINUM') return 0.95
  return 1.0
}

function generateRandomSku(prefix: string): string {
  const rand = Math.floor(100000 + Math.random() * 900000)
  return `${prefix}-${rand}`
}

export function QuickGenericItemForm({
  initialCategory = 'GOLD_BULLION',
  onSuccess,
  onCancel,
}: QuickGenericItemFormProps) {
  const queryClient = useQueryClient()
  const [category, setCategory] = useState<GenericMaterialCategory>(initialCategory)
  const [masterMode, setMasterMode] = useState<'NEW' | 'EXISTING'>('NEW')
  const [selectedProductId, setSelectedProductId] = useState<string>('')
  const [viewingMasterProduct, setViewingMasterProduct] = useState<Product | null>(null)

  // Submissions & Status
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submissionError, setSubmissionError] = useState<string | null>(null)
  const [inwardSuccessResult, setInwardSuccessResult] = useState<any | null>(null)
  const [showPrintModal, setShowPrintModal] = useState(false)

  // Master Fields
  const [materialName, setMaterialName] = useState('')
  const [skuPrefix, setSkuPrefix] = useState(() => generateRandomSku(CATEGORY_CONFIGS[initialCategory].prefix))
  const [description, setDescription] = useState('')
  const [brand, setBrand] = useState('')
  const [notes, setNotes] = useState('')

  // Bullion Specifics
  const [purity, setPurity] = useState(CATEGORY_CONFIGS[initialCategory].defaultPurties[0] || '24K (999 Fine)')
  const [materialForm, setMaterialForm] = useState('CAST_BAR')
  const [grossWeight, setGrossWeight] = useState<string>('')
  const [weightUnit, setWeightUnit] = useState<string>('GRAM')
  const [assayCertificate, setAssayCertificate] = useState('')
  const [assayerName, setAssayerName] = useState('')

  // Workshop Raw Materials Specifics
  const [materialType, setMaterialType] = useState(WORKSHOP_MATERIAL_TYPES[0])
  const [grade, setGrade] = useState('')
  const [quantity, setQuantity] = useState<string>('')
  const [unit, setUnit] = useState<string>('GRAM')
  const [reorderLevel, setReorderLevel] = useState<string>('')

  // Supplier & Purchase Details
  const [supplierId, setSupplierId] = useState('')
  const [supplierName, setSupplierName] = useState('')
  const [purchaseInvoiceNo, setPurchaseInvoiceNo] = useState('')
  const [purchaseDate, setPurchaseDate] = useState(() => new Date().toISOString().split('T')[0])
  const [purchaseType, setPurchaseType] = useState<'SUPPLIER_PURCHASE' | 'OPENING_STOCK' | 'STOCK_ADJUSTMENT' | 'INTERNAL_TRANSFER'>('SUPPLIER_PURCHASE')
  const [purchaseRate, setPurchaseRate] = useState<string>('')
  const [taxRate, setTaxRate] = useState<number>(3) // 3% default for bullion
  const [otherCharges, setOtherCharges] = useState<string>('')
  const [sellingPrice, setSellingPrice] = useState<string>('')

  // Warehouse & Storage
  const [warehouseId, setWarehouseId] = useState('')
  const [locationId, setLocationId] = useState('')
  const [batchLot, setBatchLot] = useState(() => `LOT-${new Date().getFullYear()}${String(new Date().getMonth() + 1).padStart(2, '0')}-${Math.floor(1000 + Math.random() * 9000)}`)
  const [supplierLotNo, setSupplierLotNo] = useState('')
  const [customBarcode, setCustomBarcode] = useState('')

  // External Queries
  const { data: rawSuppliers } = useSuppliers()
  const suppliers = useMemo(() => {
    if (!rawSuppliers) return []
    return Array.isArray(rawSuppliers) ? rawSuppliers : (rawSuppliers as any).items || []
  }, [rawSuppliers])

  const { data: rawWarehouses } = useWarehouses()
  const warehouses = useMemo(() => {
    if (!rawWarehouses) return []
    return Array.isArray(rawWarehouses) ? rawWarehouses : (rawWarehouses as any).items || []
  }, [rawWarehouses])

  const { data: rawProducts, isLoading: isProductsLoading } = useProducts({
    productType: category,
  })
  const existingProducts = useMemo(() => {
    if (!rawProducts) return []
    const list = Array.isArray(rawProducts) ? rawProducts : (rawProducts as any).items || []
    return list.filter((p: Product) => !p.productType || p.productType === category)
  }, [rawProducts, category])

  // Set default warehouse if available
  useEffect(() => {
    if (warehouses.length > 0 && !warehouseId) {
      setWarehouseId(warehouses[0].id)
    }
  }, [warehouses, warehouseId])

  const { data: rawWarehouseBins = [] } = useQuery({
    queryKey: ['warehouses', warehouseId, 'locations'],
    queryFn: () => {
      if (!warehouseId || typeof (warehouseApi as any)?.listLocations !== 'function') {
        return Promise.resolve([])
      }
      return warehouseApi.listLocations(warehouseId)
    },
    enabled: Boolean(warehouseId),
  })

  const warehouseBins = useMemo(() => {
    if (!Array.isArray(rawWarehouseBins)) return []
    return rawWarehouseBins.filter(
      (b: any) => !b.status || String(b.status).toUpperCase() === 'ACTIVE'
    )
  }, [rawWarehouseBins])

  // Handle Category Switch
  const handleCategoryChange = (newCat: GenericMaterialCategory) => {
    setCategory(newCat)
    setSelectedProductId('')
    setMasterMode('NEW')
    const config = CATEGORY_CONFIGS[newCat]
    setSkuPrefix(generateRandomSku(config.prefix))
    if (config.isBullion) {
      setPurity(config.defaultPurties[0] || '999 Fine')
      setTaxRate(3) // Gold/Silver/Plat Bullion standard GST 3%
      setUnit('GRAM')
      setWeightUnit('GRAM')
    } else {
      setTaxRate(18) // Consumables / Tools GST 18%
      setUnit(config.defaultUnits[0] || 'PIECE')
    }
  }

  // Handle Selecting Existing Product Master
  const handleSelectProduct = (productId: string) => {
    setSelectedProductId(productId)
    if (!productId) return
    const prod = existingProducts.find((p: Product) => p.id === productId)
    if (prod) {
      setMaterialName(prod.name)
      setSkuPrefix(prod.sku)
      setDescription(prod.description || '')
      setBrand(prod.brand || '')
      if (prod.metalType && CATEGORY_CONFIGS[category].isBullion) {
        if (prod.purity) setPurity(prod.purity)
      }
    }
  }

  // Calculations
  const config = CATEGORY_CONFIGS[category]
  const isBullion = config.isBullion

  const parsedGrossWeight = parseFloat(grossWeight) || 0
  const normalizedGrossWeightInGrams = weightUnit === 'KG' ? parsedGrossWeight * 1000 : parsedGrossWeight
  const purityFactor = isBullion ? getPurityFactor(purity, config.metal || 'GOLD') : 1.0
  const fineWeight = isBullion ? normalizedGrossWeightInGrams * purityFactor : 0

  const parsedQuantity = parseFloat(quantity) || 0
  const parsedRate = parseFloat(purchaseRate) || 0
  const parsedOtherCharges = parseFloat(otherCharges) || 0

  const subtotal = useMemo(() => {
    if (isBullion) {
      // Inward bullion: rate is per gram
      return normalizedGrossWeightInGrams * parsedRate
    } else {
      // Inward workshop material: rate is per unit
      return parsedQuantity * parsedRate
    }
  }, [isBullion, normalizedGrossWeightInGrams, parsedQuantity, parsedRate])

  const taxAmount = (subtotal * taxRate) / 100
  const totalCost = subtotal + taxAmount + parsedOtherCharges

  const effectiveUnitCost = useMemo(() => {
    if (isBullion) {
      return normalizedGrossWeightInGrams > 0 ? totalCost / normalizedGrossWeightInGrams : 0
    } else {
      return parsedQuantity > 0 ? totalCost / parsedQuantity : 0
    }
  }, [isBullion, normalizedGrossWeightInGrams, parsedQuantity, totalCost])

  // Handle Form Submit
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmissionError(null)

    // Validation
    if (!materialName.trim()) {
      setSubmissionError('Material name is required.')
      toast.error('Material name is required.')
      return
    }

    if (!skuPrefix.trim()) {
      setSubmissionError('Item code / SKU is required.')
      toast.error('Item code / SKU is required.')
      return
    }

    if (isBullion) {
      if (parsedGrossWeight <= 0) {
        setSubmissionError('Gross weight must be greater than 0.')
        toast.error('Gross weight must be greater than 0.')
        return
      }
    } else {
      if (parsedQuantity <= 0) {
        setSubmissionError('Quantity must be greater than 0.')
        toast.error('Quantity must be greater than 0.')
        return
      }
    }

    setIsSubmitting(true)
    try {
      const selectedSupplier = suppliers.find((s: any) => s.id === supplierId)
      const selectedWarehouse = warehouses.find((w: any) => w.id === warehouseId)

      const payload = {
        materialCategory: category,
        name: materialName.trim(),
        sku: skuPrefix.trim(),
        productId: masterMode === 'EXISTING' ? selectedProductId : undefined,
        description: description.trim() || undefined,
        brand: brand.trim() || undefined,
        notes: notes.trim() || undefined,

        // Bullion
        metalType: isBullion ? config.metal : undefined,
        purity: isBullion ? purity : undefined,
        materialForm: isBullion ? materialForm : undefined,
        assayCertificate: isBullion && assayCertificate.trim() ? assayCertificate.trim() : undefined,
        assayerName: isBullion && assayerName.trim() ? assayerName.trim() : undefined,
        grossWeight: isBullion ? normalizedGrossWeightInGrams : undefined,
        fineWeight: isBullion ? fineWeight : undefined,
        weightUnit: isBullion ? 'GRAM' : undefined,

        // Workshop Raw Materials
        materialType: !isBullion ? materialType : undefined,
        grade: !isBullion && grade.trim() ? grade.trim() : undefined,
        quantity: !isBullion ? parsedQuantity : undefined,
        unit: !isBullion ? unit : undefined,
        reorderLevel: !isBullion && reorderLevel ? parseFloat(reorderLevel) : undefined,

        // Supplier & Purchase
        supplierId: supplierId || undefined,
        supplierName: selectedSupplier?.name || supplierName.trim() || undefined,
        purchaseInvoiceNo: purchaseInvoiceNo.trim() || undefined,
        purchaseDate: purchaseDate || undefined,
        purchaseType: purchaseType || 'SUPPLIER_PURCHASE',
        purchaseRate: parsedRate > 0 ? parsedRate : undefined,
        subtotal: subtotal > 0 ? subtotal : undefined,
        taxRate: taxRate,
        taxAmount: taxAmount > 0 ? taxAmount : undefined,
        otherCharges: parsedOtherCharges > 0 ? parsedOtherCharges : undefined,
        totalCost: totalCost > 0 ? totalCost : undefined,
        unitCost: effectiveUnitCost > 0 ? effectiveUnitCost : undefined,
        sellingPrice: sellingPrice && parseFloat(sellingPrice) > 0 ? parseFloat(sellingPrice) : undefined,

        // Warehouse & Stock
        warehouseId: warehouseId || undefined,
        warehouseName: selectedWarehouse?.name || undefined,
        locationId: locationId.trim() || undefined,
        batchLot: batchLot.trim() || undefined,
        supplierLotNo: supplierLotNo.trim() || undefined,
        customBarcode: customBarcode.trim() || undefined,
        idempotencyKey: `GINW-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      }

      const res = await inventoryApi.createGenericMaterial(payload)
      setInwardSuccessResult(res.data)
      queryClient.invalidateQueries({ queryKey: ['inventory'] })
      queryClient.invalidateQueries({ queryKey: ['products'] })
      queryClient.invalidateQueries({ queryKey: ['warehouses'] })
      toast.success(res.message || 'Generic material inwarded successfully!')
      if (onSuccess) {
        onSuccess(res.data)
      }
    } catch (err: any) {
      console.error('Failed to inward generic material:', err)
      const msg = err.response?.data?.message || err.message || 'Failed to inward material.'
      setSubmissionError(msg)
      toast.error(msg)
    } finally {
      setIsSubmitting(false)
    }
  }

  // Multi-item Inward: Reset fields but keep Invoice & Supplier info
  const handleInwardAnotherOnSameInvoice = () => {
    setInwardSuccessResult(null)
    setSubmissionError(null)
    setMasterMode('NEW')
    setSelectedProductId('')
    setMaterialName('')
    setSkuPrefix(generateRandomSku(config.prefix))
    setDescription('')
    setBrand('')
    setNotes('')
    setGrossWeight('')
    setQuantity('')
    setPurchaseRate('')
    setOtherCharges('')
    setCustomBarcode('')
    setSupplierLotNo('')
    setBatchLot(`LOT-${new Date().getFullYear()}${String(new Date().getMonth() + 1).padStart(2, '0')}-${Math.floor(1000 + Math.random() * 9000)}`)
  }

  // Full Reset
  const handleResetForm = () => {
    setSubmissionError(null)
    setMasterMode('NEW')
    setSelectedProductId('')
    setMaterialName('')
    setSkuPrefix(generateRandomSku(config.prefix))
    setDescription('')
    setBrand('')
    setNotes('')
    setGrossWeight('')
    setQuantity('')
    setPurchaseRate('')
    setOtherCharges('')
    setPurchaseInvoiceNo('')
    setSupplierId('')
    setSupplierName('')
    setCustomBarcode('')
    setSupplierLotNo('')
  }

  // Render Success Receipt
  if (inwardSuccessResult) {
    const item = inwardSuccessResult.item
    const barcode = inwardSuccessResult.barcode || item?.barcode || item?.itemCode
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20, padding: 8 }}>
        <div
          style={{
            background: 'linear-gradient(135deg, rgba(34, 197, 94, 0.12), rgba(16, 185, 129, 0.05))',
            border: '1.5px solid #22c55e',
            borderRadius: 12,
            padding: '24px 20px',
            textAlign: 'center',
          }}
        >
          <div style={{ display: 'inline-flex', padding: 10, borderRadius: '50%', background: 'rgba(34, 197, 94, 0.2)', marginBottom: 12 }}>
            <CheckCircle2 size={36} color="#22c55e" />
          </div>
          <h3 style={{ fontSize: 20, fontWeight: 800, color: 'var(--color-foreground)', margin: 0 }}>
            Material Stock Inwarded Successfully!
          </h3>
          <p style={{ fontSize: 13, color: 'var(--color-muted-foreground)', marginTop: 4, marginBottom: 16 }}>
            {config.label} record saved and stock ledger balance updated.
          </p>

          <div
            style={{
              display: 'inline-block',
              background: 'var(--color-card)',
              border: '1px dashed #22c55e',
              padding: '10px 24px',
              borderRadius: 8,
              marginBottom: 12,
            }}
          >
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Sequential Barcode / Lot Serial
            </div>
            <div style={{ fontSize: 28, fontWeight: 900, color: '#22c55e', letterSpacing: '0.08em', marginTop: 2 }}>
              {barcode}
            </div>
          </div>
        </div>

        <div
          style={{
            background: 'var(--color-card)',
            border: '1px solid var(--color-border)',
            borderRadius: 10,
            padding: 16,
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: 14,
            fontSize: 13,
          }}
        >
          <div>
            <span style={{ color: 'var(--color-muted-foreground)', fontSize: 11, display: 'block' }}>Material Name</span>
            <strong>{inwardSuccessResult.material?.name || item?.name || materialName}</strong>
          </div>
          <div>
            <span style={{ color: 'var(--color-muted-foreground)', fontSize: 11, display: 'block' }}>Piece SKU</span>
            <code>{item?.sku || `${skuPrefix}-${barcode}`}</code>
          </div>
          <div>
            <span style={{ color: 'var(--color-muted-foreground)', fontSize: 11, display: 'block' }}>Category</span>
            <span className="badge badge-info">{config.label}</span>
          </div>
          {isBullion ? (
            <>
              <div>
                <span style={{ color: 'var(--color-muted-foreground)', fontSize: 11, display: 'block' }}>Gross Weight</span>
                <strong>{Number(inwardSuccessResult.grossWeight || item?.grossWeight || normalizedGrossWeightInGrams).toFixed(3)} g</strong>
              </div>
              <div>
                <span style={{ color: 'var(--color-muted-foreground)', fontSize: 11, display: 'block' }}>Fine Weight ({purity})</span>
                <strong style={{ color: '#eab308' }}>
                  {Number(inwardSuccessResult.fineWeight || item?.fineWeight || fineWeight).toFixed(3)} g
                </strong>
              </div>
            </>
          ) : (
            <div>
              <span style={{ color: 'var(--color-muted-foreground)', fontSize: 11, display: 'block' }}>Received Quantity</span>
              <strong>{item?.quantity || parsedQuantity} {unit}</strong>
            </div>
          )}
          <div>
            <span style={{ color: 'var(--color-muted-foreground)', fontSize: 11, display: 'block' }}>Total Inward Cost</span>
            <strong>₹{Number(inwardSuccessResult.totalCost || totalCost).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong>
          </div>
          <div>
            <span style={{ color: 'var(--color-muted-foreground)', fontSize: 11, display: 'block' }}>Warehouse / Location</span>
            <span>
              {inwardSuccessResult.warehouseName || 'Assigned Warehouse'}
              {(() => {
                const selectedBin = warehouseBins.find((b: any) => b.id === locationId)
                const locLabel = inwardSuccessResult.item?.locationName || selectedBin?.bin
                return locLabel ? ` (${locLabel})` : ''
              })()}
            </span>
          </div>
          {purchaseInvoiceNo && (
            <div>
              <span style={{ color: 'var(--color-muted-foreground)', fontSize: 11, display: 'block' }}>Invoice No</span>
              <span>{purchaseInvoiceNo}</span>
            </div>
          )}
        </div>

        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'flex-end', marginTop: 10 }}>
          <button
            type="button"
            onClick={handleInwardAnotherOnSameInvoice}
            className="btn btn-secondary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13 }}
          >
            <PlusCircle size={16} />
            Inward Another Item (Same Invoice)
          </button>

          <button
            type="button"
            onClick={() => setShowPrintModal(true)}
            className="btn btn-secondary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13 }}
          >
            <Printer size={16} />
            Print Lot Label
          </button>

          <button
            type="button"
            onClick={onCancel || (() => setInwardSuccessResult(null))}
            className="btn btn-primary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13 }}
          >
            Done / Close
          </button>
        </div>

        {showPrintModal && (
          <PrintTagModal
            preloadedTag={{
              id: item?.id || 'gen-tag',
              tagNumber: barcode,
              category: config.label,
              metal: config.metal || 'OTHER',
              purity: isBullion ? purity : 'N/A',
              grossWeight: normalizedGrossWeightInGrams,
              netWeight: normalizedGrossWeightInGrams,
              fineWeight: fineWeight,
              price: totalCost,
              branch: 'Main Warehouse',
              status: 'IN_STOCK',
              itemCode: barcode,
              sku: item?.sku || `${skuPrefix}-${barcode}`,
              barcode: barcode,
              productName: materialName,
              createdAt: new Date().toISOString(),
            }}
            onClose={() => setShowPrintModal(false)}
          />
        )}
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* ─── Top Category Tabs ──────────────────────────────────────────────── */}
      <div>
        <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-muted-foreground)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          Select Material Inward Category
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: 10,
          }}
        >
          {(Object.keys(CATEGORY_CONFIGS) as GenericMaterialCategory[]).map((catKey) => {
            const cat = CATEGORY_CONFIGS[catKey]
            const isSelected = category === catKey
            return (
              <button
                key={catKey}
                type="button"
                onClick={() => handleCategoryChange(catKey)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '10px 14px',
                  borderRadius: 8,
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: 'pointer',
                  textAlign: 'left',
                  transition: 'all 0.15s ease',
                  border: isSelected
                    ? '2px solid hsl(var(--primary))'
                    : '1px solid var(--color-border)',
                  background: isSelected
                    ? 'hsl(var(--primary) / 0.15)'
                    : 'var(--color-card)',
                  color: isSelected ? 'hsl(var(--primary))' : 'var(--color-foreground)',
                }}
              >
                <span style={{ fontSize: 18 }}>{cat.icon}</span>
                <div style={{ lineHeight: 1.2 }}>
                  <div style={{ fontWeight: 700 }}>{cat.shortLabel}</div>
                  <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                    {cat.isBullion ? 'Fine Raw Metal' : 'Workshop Supply'}
                  </div>
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* ─── Material Master Mode Toggle ────────────────────────────────────── */}
      <div
        style={{
          display: 'flex',
          gap: 12,
          padding: 4,
          borderRadius: 8,
          background: 'var(--color-muted)',
          alignSelf: 'flex-start',
        }}
      >
        <button
          type="button"
          onClick={() => {
            setMasterMode('NEW')
            setSelectedProductId('')
          }}
          style={{
            padding: '6px 14px',
            borderRadius: 6,
            fontSize: 12,
            fontWeight: 700,
            cursor: 'pointer',
            border: 'none',
            background: masterMode === 'NEW' ? 'var(--color-card)' : 'transparent',
            color: masterMode === 'NEW' ? 'var(--color-foreground)' : 'var(--color-muted-foreground)',
            boxShadow: masterMode === 'NEW' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
          }}
        >
          ✨ New Material Master (Auto-link)
        </button>
        <button
          type="button"
          onClick={() => setMasterMode('EXISTING')}
          style={{
            padding: '6px 14px',
            borderRadius: 6,
            fontSize: 12,
            fontWeight: 700,
            cursor: 'pointer',
            border: 'none',
            background: masterMode === 'EXISTING' ? 'var(--color-card)' : 'transparent',
            color: masterMode === 'EXISTING' ? 'var(--color-foreground)' : 'var(--color-muted-foreground)',
            boxShadow: masterMode === 'EXISTING' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
          }}
        >
          📋 Select from Existing Master ({existingProducts.length})
        </button>
      </div>

      {/* Existing Master Dropdown */}
      {masterMode === 'EXISTING' && (
        <div
          style={{
            background: 'var(--color-muted) / 0.5',
            border: '1px dashed var(--color-border)',
            borderRadius: 8,
            padding: 14,
          }}
        >
          <label htmlFor="select-existing-master-dropdown" style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
            Select Existing {config.label} Master <span style={{ color: '#ef4444' }}>*</span>
          </label>
          <select
            id="select-existing-master-dropdown"
            aria-label={`Select Existing ${config.label} Master`}
            value={selectedProductId}
            onChange={(e) => handleSelectProduct(e.target.value)}
            style={{
              width: '100%',
              padding: '9px 12px',
              borderRadius: 6,
              border: '1px solid var(--color-border)',
              background: 'var(--color-card)',
              color: 'var(--color-foreground)',
              fontSize: 13,
            }}
          >
            <option value="">-- Choose from existing catalogue masters --</option>
            {isProductsLoading && <option disabled>Loading catalogue masters...</option>}
            {existingProducts.map((p: Product) => (
              <option key={p.id} value={p.id}>
                {p.name} [{p.sku}] {p.metalType ? `(${p.metalType})` : ''}
              </option>
            ))}
          </select>
          {existingProducts.length === 0 && !isProductsLoading && (
            <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginTop: 6 }}>
              No existing masters found for {config.label}. Switch to &ldquo;New Material Master&rdquo; to create one.
            </div>
          )}

          {selectedProductId && (
            <div style={{ marginTop: 10, padding: '12px 14px', borderRadius: 8, background: 'hsl(var(--primary) / 0.1)', border: '1px solid hsl(var(--primary) / 0.25)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, fontSize: 12, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ color: 'hsl(var(--primary))', fontWeight: 700 }}>Linked Material Master:</span>
                  <span style={{ fontWeight: 600 }}>{materialName} (SKU: {skuPrefix})</span>
                </div>
                <span style={{ color: 'var(--color-muted-foreground)', fontSize: 11.5 }}>
                  Category: {config.label} {isBullion ? `| Purity: ${purity} | Form: ${materialForm}` : `| Type: ${materialType}`}
                </span>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <button
                  type="button"
                  onClick={() => {
                    const match = existingProducts.find((p: Product) => p.id === selectedProductId)
                    if (match) setViewingMasterProduct(match)
                  }}
                  className="btn btn-secondary btn-sm"
                  style={{ display: 'inline-flex', gap: 5, alignItems: 'center', padding: '5px 12px', fontSize: 12 }}
                >
                  <Eye size={13} /> View Master Details
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ─── SECTION 1: Material Master Definition ─────────────────────────── */}
      <div
        style={{
          background: 'var(--color-card)',
          border: '1px solid var(--color-border)',
          borderRadius: 10,
          padding: 16,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
          <Package size={17} style={{ color: 'hsl(var(--primary))' }} />
          <h4 style={{ margin: 0, fontSize: 14, fontWeight: 700 }}>
            1. {config.shortLabel.toUpperCase()} Master Information
          </h4>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
              Material Name <span style={{ color: '#ef4444' }}>*</span>
            </label>
            <input
              type="text"
              aria-label="Material Name"
              placeholder={
                isBullion
                  ? 'e.g. 999 Fine Gold Minted Bar 100g'
                  : 'e.g. Silver Solder Wire Medium'
              }
              value={materialName}
              onChange={(e) => setMaterialName(e.target.value)}
              style={{
                width: '100%',
                padding: '8px 12px',
                borderRadius: 6,
                border: '1px solid var(--color-border)',
                background: 'var(--color-card)',
                color: 'var(--color-foreground)',
                fontSize: 13,
              }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
              Base SKU / Master Item Code <span style={{ color: '#ef4444' }}>*</span>
            </label>
            <input
              type="text"
              aria-label="Item Code"
              value={skuPrefix}
              onChange={(e) => setSkuPrefix(e.target.value.toUpperCase())}
              style={{
                width: '100%',
                padding: '8px 12px',
                borderRadius: 6,
                border: '1px solid var(--color-border)',
                background: 'var(--color-card)',
                color: 'var(--color-foreground)',
                fontSize: 13,
                fontFamily: 'monospace',
                fontWeight: 600,
              }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
              Brand / Refinery / Manufacturer
            </label>
            <input
              type="text"
              placeholder={isBullion ? 'e.g. MMTC-PAMP, Valcambi' : 'e.g. Cookson, Dialux'}
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              style={{
                width: '100%',
                padding: '8px 12px',
                borderRadius: 6,
                border: '1px solid var(--color-border)',
                background: 'var(--color-card)',
                color: 'var(--color-foreground)',
                fontSize: 13,
              }}
            />
          </div>
        </div>

        <div style={{ marginTop: 12 }}>
          <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
            Description & Notes
          </label>
          <input
            type="text"
            placeholder="Technical details, specifications or inward notes..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            style={{
              width: '100%',
              padding: '8px 12px',
              borderRadius: 6,
              border: '1px solid var(--color-border)',
              background: 'var(--color-card)',
              color: 'var(--color-foreground)',
              fontSize: 13,
            }}
          />
        </div>
      </div>

      {/* ─── SECTION 2: Conditional Material Specifications ───────────────── */}
      <div
        style={{
          background: 'var(--color-card)',
          border: '1px solid var(--color-border)',
          borderRadius: 10,
          padding: 16,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
          {isBullion ? (
            <Coins size={17} style={{ color: 'hsl(var(--primary))' }} />
          ) : (
            <Wrench size={17} style={{ color: 'hsl(var(--primary))' }} />
          )}
          <h4 style={{ margin: 0, fontSize: 14, fontWeight: 700 }}>
            2. {isBullion ? 'Bullion & Fine Weight Specifications' : 'Workshop Material Specifications'}
          </h4>
        </div>

        {isBullion ? (
          /* BULLION SPECIFICATIONS */
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                  Metal Type
                </label>
                <input
                  type="text"
                  disabled
                  value={config.metal}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: 6,
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-muted)',
                    color: 'var(--color-foreground)',
                    fontSize: 13,
                    fontWeight: 700,
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                  Purity / Fineness <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <select
                  value={purity}
                  onChange={(e) => setPurity(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: 6,
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-card)',
                    color: 'var(--color-foreground)',
                    fontSize: 13,
                  }}
                >
                  {config.defaultPurties.map((pur) => (
                    <option key={pur} value={pur}>
                      {pur}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                  Material Form
                </label>
                <select
                  value={materialForm}
                  onChange={(e) => setMaterialForm(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: 6,
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-card)',
                    color: 'var(--color-foreground)',
                    fontSize: 13,
                  }}
                >
                  <option value="CAST_BAR">Cast Bar</option>
                  <option value="MINTED_COIN">Minted Coin / Token</option>
                  <option value="GRAINS">Grains / Granules</option>
                  <option value="INGOT">Ingot / Brick</option>
                  <option value="ROD">Rod / Wire</option>
                  <option value="SCRAP">Scrap / Recycled Metal</option>
                  <option value="SHEET">Rolled Sheet</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                  Weight Unit
                </label>
                <select
                  value={weightUnit}
                  onChange={(e) => setWeightUnit(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: 6,
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-card)',
                    color: 'var(--color-foreground)',
                    fontSize: 13,
                  }}
                >
                  <option value="GRAM">Grams (g)</option>
                  <option value="KG">Kilograms (kg)</option>
                </select>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                  Gross Weight ({weightUnit === 'KG' ? 'kg' : 'g'}) <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <input
                  type="number"
                  aria-label="Gross Weight"
                  step="0.001"
                  min="0.001"
                  placeholder="0.000"
                  value={grossWeight}
                  onChange={(e) => setGrossWeight(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: 6,
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-card)',
                    color: 'var(--color-foreground)',
                    fontSize: 14,
                    fontWeight: 700,
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                  Calculated Fine Weight (g)
                </label>
                <div
                  style={{
                    padding: '8px 12px',
                    borderRadius: 6,
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-muted)',
                    color: '#eab308',
                    fontSize: 14,
                    fontWeight: 800,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <span>{fineWeight.toFixed(3)} g</span>
                  <span style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)', fontWeight: 500 }}>
                    Factor: {purityFactor.toFixed(3)}
                  </span>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                  Assay Certificate No
                </label>
                <input
                  type="text"
                  placeholder="e.g. ASSAY-999-0412"
                  value={assayCertificate}
                  onChange={(e) => setAssayCertificate(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: 6,
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-card)',
                    color: 'var(--color-foreground)',
                    fontSize: 13,
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                  Assayer / Refinery Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Govt Approved Assay Lab"
                  value={assayerName}
                  onChange={(e) => setAssayerName(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: 6,
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-card)',
                    color: 'var(--color-foreground)',
                    fontSize: 13,
                  }}
                />
              </div>
            </div>
          </div>
        ) : (
          /* WORKSHOP RAW MATERIALS SPECIFICATIONS */
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                Material Classification Type <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <select
                value={materialType}
                onChange={(e) => setMaterialType(e.target.value)}
                style={{
                  width: '100%',
                  padding: '8px 12px',
                  borderRadius: 6,
                  border: '1px solid var(--color-border)',
                  background: 'var(--color-card)',
                  color: 'var(--color-foreground)',
                  fontSize: 13,
                }}
              >
                {WORKSHOP_MATERIAL_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                Grade / Ratio / Specification
              </label>
              <input
                type="text"
                placeholder="e.g. Hard Solder 75%, 200 Mesh"
                value={grade}
                onChange={(e) => setGrade(e.target.value)}
                style={{
                  width: '100%',
                  padding: '8px 12px',
                  borderRadius: 6,
                  border: '1px solid var(--color-border)',
                  background: 'var(--color-card)',
                  color: 'var(--color-foreground)',
                  fontSize: 13,
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                Quantity <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <input
                type="number"
                aria-label="Quantity"
                step="any"
                min="0.001"
                placeholder="0"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                style={{
                  width: '100%',
                  padding: '8px 12px',
                  borderRadius: 6,
                  border: '1px solid var(--color-border)',
                  background: 'var(--color-card)',
                  color: 'var(--color-foreground)',
                  fontSize: 14,
                  fontWeight: 700,
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                Unit of Measurement
              </label>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                style={{
                  width: '100%',
                  padding: '8px 12px',
                  borderRadius: 6,
                  border: '1px solid var(--color-border)',
                  background: 'var(--color-card)',
                  color: 'var(--color-foreground)',
                  fontSize: 13,
                }}
              >
                {config.defaultUnits.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                Minimum Reorder Level
              </label>
              <input
                type="number"
                placeholder="Alert threshold..."
                value={reorderLevel}
                onChange={(e) => setReorderLevel(e.target.value)}
                style={{
                  width: '100%',
                  padding: '8px 12px',
                  borderRadius: 6,
                  border: '1px solid var(--color-border)',
                  background: 'var(--color-card)',
                  color: 'var(--color-foreground)',
                  fontSize: 13,
                }}
              />
            </div>
          </div>
        )}
      </div>

      {/* ─── SECTION 3: Supplier & Inward Source ───────────────────────────── */}
      <div
        style={{
          background: 'var(--color-card)',
          border: '1px solid var(--color-border)',
          borderRadius: 10,
          padding: 16,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
          <Truck size={17} style={{ color: 'hsl(var(--primary))' }} />
          <h4 style={{ margin: 0, fontSize: 14, fontWeight: 700 }}>
            3. Supplier & Inward Documentation
          </h4>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
              Select Supplier
            </label>
            <select
              value={supplierId}
              onChange={(e) => {
                setSupplierId(e.target.value)
                const s = suppliers.find((cand: any) => cand.id === e.target.value)
                if (s) setSupplierName(s.name)
              }}
              style={{
                width: '100%',
                padding: '8px 12px',
                borderRadius: 6,
                border: '1px solid var(--color-border)',
                background: 'var(--color-card)',
                color: 'var(--color-foreground)',
                fontSize: 13,
              }}
            >
              <option value="">-- Direct Supplier or Cash Purchase --</option>
              {suppliers.map((s: any) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.phone || s.city || 'Vendor'})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
              Purchase Invoice / Challan No
            </label>
            <input
              type="text"
              placeholder="e.g. INV-BULL-2026-081"
              value={purchaseInvoiceNo}
              onChange={(e) => setPurchaseInvoiceNo(e.target.value)}
              style={{
                width: '100%',
                padding: '8px 12px',
                borderRadius: 6,
                border: '1px solid var(--color-border)',
                background: 'var(--color-card)',
                color: 'var(--color-foreground)',
                fontSize: 13,
              }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
              Invoice / Delivery Date
            </label>
            <input
              type="date"
              value={purchaseDate}
              onChange={(e) => setPurchaseDate(e.target.value)}
              style={{
                width: '100%',
                padding: '8px 12px',
                borderRadius: 6,
                border: '1px solid var(--color-border)',
                background: 'var(--color-card)',
                color: 'var(--color-foreground)',
                fontSize: 13,
              }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
              Inward Source Type
            </label>
            <select
              value={purchaseType}
              onChange={(e) => setPurchaseType(e.target.value as any)}
              style={{
                width: '100%',
                padding: '8px 12px',
                borderRadius: 6,
                border: '1px solid var(--color-border)',
                background: 'var(--color-card)',
                color: 'var(--color-foreground)',
                fontSize: 13,
              }}
            >
              <option value="SUPPLIER_PURCHASE">Supplier Inward Purchase</option>
              <option value="OPENING_STOCK">Opening Stock Valuation</option>
              <option value="STOCK_ADJUSTMENT">Stock Adjustment / Audit</option>
              <option value="INTERNAL_TRANSFER">Internal Refinery Transfer</option>
            </select>
          </div>
        </div>
      </div>

      {/* ─── SECTION 4: Purchase & Valuation Breakdown ─────────────────────── */}
      <div
        style={{
          background: 'var(--color-card)',
          border: '1px solid var(--color-border)',
          borderRadius: 10,
          padding: 16,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
          <DollarSign size={17} style={{ color: 'hsl(var(--primary))' }} />
          <h4 style={{ margin: 0, fontSize: 14, fontWeight: 700 }}>
            4. Purchase Cost & Valuation Details
          </h4>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14 }}>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
              Purchase Rate (₹ / {isBullion ? 'gram' : unit})
            </label>
            <input
              type="number"
              aria-label="Purchase Rate"
              step="any"
              placeholder="0.00"
              value={purchaseRate}
              onChange={(e) => setPurchaseRate(e.target.value)}
              style={{
                width: '100%',
                padding: '8px 12px',
                borderRadius: 6,
                border: '1px solid var(--color-border)',
                background: 'var(--color-card)',
                color: 'var(--color-foreground)',
                fontSize: 14,
                fontWeight: 700,
              }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
              Subtotal (₹)
            </label>
            <div
              style={{
                padding: '8px 12px',
                borderRadius: 6,
                border: '1px solid var(--color-border)',
                background: 'var(--color-muted)',
                color: 'var(--color-foreground)',
                fontSize: 14,
                fontWeight: 700,
              }}
            >
              ₹{subtotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
              GST Rate %
            </label>
            <select
              value={taxRate}
              onChange={(e) => setTaxRate(parseFloat(e.target.value))}
              style={{
                width: '100%',
                padding: '8px 12px',
                borderRadius: 6,
                border: '1px solid var(--color-border)',
                background: 'var(--color-card)',
                color: 'var(--color-foreground)',
                fontSize: 13,
              }}
            >
              <option value="0">0% (Nil / Excluded)</option>
              <option value="3">3% (Precious Metals / Bullion)</option>
              <option value="5">5% (Essential Materials)</option>
              <option value="12">12% (Intermediate Supplies)</option>
              <option value="18">18% (Standard Supplies / Consumables)</option>
              <option value="28">28% (Luxury Goods)</option>
            </select>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
              GST Amount (₹)
            </label>
            <div
              style={{
                padding: '8px 12px',
                borderRadius: 6,
                border: '1px solid var(--color-border)',
                background: 'var(--color-muted)',
                color: 'var(--color-foreground)',
                fontSize: 14,
                fontWeight: 700,
              }}
            >
              ₹{taxAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
              Other Charges / Freight / Refining (₹)
            </label>
            <input
              type="number"
              aria-label="Other Charges"
              step="any"
              placeholder="0.00"
              value={otherCharges}
              onChange={(e) => setOtherCharges(e.target.value)}
              style={{
                width: '100%',
                padding: '8px 12px',
                borderRadius: 6,
                border: '1px solid var(--color-border)',
                background: 'var(--color-card)',
                color: 'var(--color-foreground)',
                fontSize: 14,
              }}
            />
          </div>
        </div>

        {/* Valuation Total Highlight */}
        <div
          style={{
            marginTop: 14,
            padding: '12px 16px',
            borderRadius: 8,
            background: 'hsl(var(--primary) / 0.08)',
            border: '1px solid hsl(var(--primary) / 0.25)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div>
            <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'hsl(var(--primary))' }}>
              Total Landing Cost
            </span>
            <div style={{ fontSize: 20, fontWeight: 900, color: 'var(--color-foreground)' }}>
              ₹{totalCost.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>

          <div>
            <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--color-muted-foreground)' }}>
              Effective Unit Cost
            </span>
            <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-foreground)' }}>
              ₹{effectiveUnitCost.toFixed(2)} / {isBullion ? 'g' : unit}
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 11, fontWeight: 600, marginBottom: 2 }}>
              Benchmark / Selling Rate (₹)
            </label>
            <input
              type="number"
              step="any"
              placeholder="Optional..."
              value={sellingPrice}
              onChange={(e) => setSellingPrice(e.target.value)}
              style={{
                padding: '5px 10px',
                borderRadius: 6,
                border: '1px solid var(--color-border)',
                background: 'var(--color-card)',
                color: 'var(--color-foreground)',
                fontSize: 13,
                width: 140,
              }}
            />
          </div>
        </div>
      </div>

      {/* ─── SECTION 5: Warehouse & Storage Location ──────────────────────── */}
      <div
        style={{
          background: 'var(--color-card)',
          border: '1px solid var(--color-border)',
          borderRadius: 10,
          padding: 16,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
          <WarehouseIcon size={17} style={{ color: 'hsl(var(--primary))' }} />
          <h4 style={{ margin: 0, fontSize: 14, fontWeight: 700 }}>
            5. Warehouse & Lot Storage
          </h4>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
              Destination Warehouse <span style={{ color: '#ef4444' }}>*</span>
            </label>
            <select
              aria-label="Destination Warehouse"
              required
              value={warehouseId}
              onChange={(e) => {
                setWarehouseId(e.target.value)
                setLocationId('')
              }}
              style={{
                width: '100%',
                padding: '8px 12px',
                borderRadius: 6,
                border: '1px solid var(--color-border)',
                background: 'var(--color-card)',
                color: 'var(--color-foreground)',
                fontSize: 13,
              }}
            >
              <option value="">-- Select Active Warehouse --</option>
              {warehouses.map((w: any) => (
                <option key={w.id} value={w.id}>
                  {w.name} {w.branch ? `(${w.branch.name})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
              Storage Vault / Shelf / Bin
            </label>
            <select
              aria-label="Storage Vault / Bin"
              value={locationId}
              onChange={(e) => setLocationId(e.target.value)}
              disabled={!warehouseId}
              style={{
                width: '100%',
                padding: '8px 12px',
                borderRadius: 6,
                border: '1px solid var(--color-border)',
                background: 'var(--color-card)',
                color: 'var(--color-foreground)',
                fontSize: 13,
              }}
            >
              <option value="">
                {warehouseBins.length === 0
                  ? 'Vault Level (No active bins registered)'
                  : '-- Unassigned / Vault Level --'}
              </option>
              {warehouseBins.map((bin: any) => {
                const labelParts = [
                  bin.bin || bin.code || bin.id,
                  bin.description || (bin.zone || bin.rack ? [bin.zone, bin.rack].filter(Boolean).join(' / ') : null),
                ].filter(Boolean)
                return (
                  <option key={bin.id} value={bin.id}>
                    {labelParts.join(' — ')}
                  </option>
                )
              })}
            </select>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
              Batch / Lot Number
            </label>
            <input
              type="text"
              value={batchLot}
              onChange={(e) => setBatchLot(e.target.value)}
              style={{
                width: '100%',
                padding: '8px 12px',
                borderRadius: 6,
                border: '1px solid var(--color-border)',
                background: 'var(--color-card)',
                color: 'var(--color-foreground)',
                fontSize: 13,
              }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
              Custom Barcode / Serial Override
            </label>
            <input
              type="text"
              placeholder={`Auto-generated (${isBullion ? 'BUL-XXXXXX' : 'RAW-XXXXXX'})`}
              value={customBarcode}
              onChange={(e) => setCustomBarcode(e.target.value)}
              style={{
                width: '100%',
                padding: '8px 12px',
                borderRadius: 6,
                border: '1px solid var(--color-border)',
                background: 'var(--color-card)',
                color: 'var(--color-foreground)',
                fontSize: 13,
                fontFamily: 'monospace',
              }}
            />
          </div>
        </div>
      </div>

      {/* ─── ERROR ALERT ───────────────────────────────────────────────────── */}
      {submissionError && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '12px 16px',
            borderRadius: 8,
            background: 'rgba(239, 68, 68, 0.12)',
            border: '1.5px solid #ef4444',
            color: '#ef4444',
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          <AlertCircle size={18} />
          <span>{submissionError}</span>
        </div>
      )}

      {/* ─── FORM FOOTER & BUTTONS ─────────────────────────────────────────── */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
          paddingTop: 10,
          borderTop: '1px solid var(--color-border)',
        }}
      >
        <div style={{ display: 'flex', gap: 10 }}>
          <button
            type="button"
            onClick={handleResetForm}
            className="btn btn-secondary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}
          >
            <RotateCcw size={15} />
            Reset Form
          </button>

          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="btn btn-ghost"
              style={{ fontSize: 13 }}
            >
              Cancel
            </button>
          )}
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="btn btn-primary"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            fontSize: 14,
            fontWeight: 700,
            padding: '10px 24px',
          }}
        >
          {isSubmitting ? (
            <>
              <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true" />
              Recording Inward...
            </>
          ) : (
            <>
              <Save size={16} />
              Inward {config.shortLabel} into Stock
            </>
          )}
        </button>
      </div>

      {/* Material Master Details Modal */}
      {viewingMasterProduct && (
        <ProductDetailsModal
          product={viewingMasterProduct}
          onClose={() => setViewingMasterProduct(null)}
          onEdit={() => setViewingMasterProduct(null)}
        />
      )}
    </form>
  )
}
