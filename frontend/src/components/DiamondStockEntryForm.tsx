import React, { useState, useMemo, useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Sparkles,
  Barcode,
  Save,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  TrendingUp,
  FileText,
  Warehouse as WarehouseIcon,
  Truck,
  DollarSign,
  ShieldCheck,
  Percent,
  Layers,
  ArrowRight,
  Info,
  Scale,
  Printer,
  Package,
  Tag,
  Coins,
  Check,
  Eye,
  Edit2,
  Plus,
  Search,
  X,
} from 'lucide-react'
import { stonesApi, type ReadyMadeDiamondJewelleryItem, type ReadyMadeJewelleryBatchResponse } from '@/api/stonesApi'
import { supplierApi } from '@/api/supplierApi'
import { warehouseApi } from '@/api/warehouseApi'
import { productApi, type Product } from '@/api/productApi'
import { PrintTagModal } from '@/components/PrintTagModal'
import { ProductDetailsModal } from '@/components/ProductDetailsModal'
import { ProductForm } from '@/components/ProductForm'
import { StickyTableContainer } from '@/components/ui/StickyTableContainer'
import { toast } from 'sonner'

export interface DiamondStockEntryFormProps {
  onSuccess: (createdResult: ReadyMadeJewelleryBatchResponse | any) => void
  onCancel?: () => void
}

const JEWELLERY_TYPES = [
  { value: 'RING', label: 'Diamond Ring' },
  { value: 'NECKLACE', label: 'Diamond Necklace' },
  { value: 'EARRINGS', label: 'Diamond Earrings' },
  { value: 'BRACELET', label: 'Diamond Bracelet' },
  { value: 'PENDANT', label: 'Diamond Pendant' },
  { value: 'BANGLES', label: 'Diamond Bangles' },
  { value: 'CHAIN', label: 'Diamond Chain' },
  { value: 'OTHER', label: 'Other Finished Diamond Jewellery' },
]

const METAL_TYPES = [
  { value: 'GOLD', label: 'Yellow Gold' },
  { value: 'WHITE_GOLD', label: 'White Gold' },
  { value: 'ROSE_GOLD', label: 'Rose Gold' },
  { value: 'PLATINUM', label: 'Platinum' },
  { value: 'SILVER', label: 'Sterling Silver' },
]

const PURITIES: Record<string, string[]> = {
  GOLD: ['18K (750)', '14K (585)', '22K (916)', '9K (375)'],
  WHITE_GOLD: ['18K (750)', '14K (585)', '10K (417)'],
  ROSE_GOLD: ['18K (750)', '14K (585)', '22K (916)'],
  PLATINUM: ['950 Platinum', '900 Platinum'],
  SILVER: ['925 Sterling', '999 Fine'],
}

const DIAMOND_QUALITIES = [
  'EF-VVS (Superior Brilliance)',
  'GH-VS (High Commercial)',
  'IJ-SI (Commercial Range)',
  'DEF-IF (Collection Grade)',
  'F-VVS1 (Ideal Solitaire)',
  'G-VS2 (Classic Fine)',
  'Fancy Yellow / Champagne',
  'Custom Mix Grade',
]

const CERT_ISSUERS = ['IGI', 'GIA', 'SGL', 'HRD', 'IN_HOUSE', 'NONE']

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

export function DiamondStockEntryForm({ onSuccess, onCancel }: DiamondStockEntryFormProps) {
  const queryClient = useQueryClient()

  // ─── Mode: New Design vs Catalog Selection ────────────────────────────────
  const [entryMode, setEntryMode] = useState<'NEW_DESIGN' | 'CATALOG'>('NEW_DESIGN')
  const [selectedCatalogProductId, setSelectedCatalogProductId] = useState<string>('')
  const [viewingMasterProduct, setViewingMasterProduct] = useState<Product | null>(null)
  const [editingMasterProduct, setEditingMasterProduct] = useState<Product | null>(null)

  // ─── Section A: Product Information ─────────────────────────────────────────
  const [productType, setProductType] = useState('RING')
  const [sku, setSku] = useState(() => 'DRING-' + Math.floor(100000 + Math.random() * 900000))
  const [name, setName] = useState('Solitaire Diamond Engagement Ring')
  const [designName, setDesignName] = useState('Royal Floral Solitaire')
  const [brand, setBrand] = useState('JewelOS Signature')
  const [description, setDescription] = useState('Handcrafted diamond ring set with brilliant micro-pavé halo diamonds.')

  // ─── Section B: Jewellery Specifications ────────────────────────────────────
  const [metalType, setMetalType] = useState('GOLD')
  const [purity, setPurity] = useState('18K (750)')
  const [grossWeight, setGrossWeight] = useState('5.500')
  const [netWeight, setNetWeight] = useState('5.000')
  const [diamondCarat, setDiamondCarat] = useState('2.500')
  const [diamondStoneCount, setDiamondStoneCount] = useState('25')
  const [diamondQuality, setDiamondQuality] = useState('EF-VVS (Superior Brilliance)')

  // Certification Details
  const [certificateIssuer, setCertificateIssuer] = useState('IGI')
  const [certificateNumber, setCertificateNumber] = useState('')
  const [certificateDate, setCertificateDate] = useState('')

  // Financial Costing & Rates
  const [makingCharge, setMakingCharge] = useState('4500')
  const [wastagePercent, setWastagePercent] = useState('2.5')
  const [taxRate, setTaxRate] = useState('3')

  // ─── Section C: Supplier & Purchase Information ─────────────────────────────
  const [supplierId, setSupplierId] = useState('')
  const [supplierName, setSupplierName] = useState('')
  const [purchaseInvoiceNo, setPurchaseInvoiceNo] = useState('')
  const [purchaseDate, setPurchaseDate] = useState(() => new Date().toISOString().split('T')[0])
  const [purchaseReference, setPurchaseReference] = useState('')
  const [warehouseId, setWarehouseId] = useState('')

  // Quantity & Purchase Valuation
  const [quantity, setQuantity] = useState('1')
  const [unitCost, setUnitCost] = useState('120000')
  const [markupPercent, setMarkupPercent] = useState('30')
  const [sellingPrice, setSellingPrice] = useState('156000') // 30% markup default
  const [notes, setNotes] = useState('')
  const [catalogSearchTerm, setCatalogSearchTerm] = useState('')

  // ─── State & UI Feedback ────────────────────────────────────────────────────
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [printTagTarget, setPrintTagTarget] = useState<any | null>(null)

  // ─── Quick Create Supplier & Warehouse State ──────────────────────────────
  const [showCreateSupplierModal, setShowCreateSupplierModal] = useState(false)
  const [newSupplierName, setNewSupplierName] = useState('')
  const [newSupplierPhone, setNewSupplierPhone] = useState('')
  const [newSupplierBusiness, setNewSupplierBusiness] = useState('')
  const [savingSupplier, setSavingSupplier] = useState(false)

  const [showCreateWarehouseModal, setShowCreateWarehouseModal] = useState(false)
  const [newWarehouseName, setNewWarehouseName] = useState('')
  const [newWarehouseDesc, setNewWarehouseDesc] = useState('')
  const [savingWarehouse, setSavingWarehouse] = useState(false)

  // ─── Remote Lookups ─────────────────────────────────────────────────────────
  const { data: suppliers = [], refetch: refetchSuppliers } = useQuery({
    queryKey: ['active-suppliers-dropdown'],
    queryFn: () => supplierApi.list(),
  })

  const { data: warehouses = [], refetch: refetchWarehouses } = useQuery({
    queryKey: ['active-warehouses-dropdown'],
    queryFn: async () => {
      try {
        const res = await warehouseApi.list({ branchId: 'all' })
        if (Array.isArray(res) && res.length > 0) return res
      } catch {
        // Fallback
      }
      return warehouseApi.list()
    },
    staleTime: 5_000,
  })

  // Set default warehouse if none selected
  useEffect(() => {
    if (warehouses.length > 0 && !warehouseId) {
      const defaultWh =
        warehouses.find((w: any) => w.name && w.name.toLowerCase().includes('main showroom vault')) ||
        warehouses.find((w: any) => w.name && w.name.toLowerCase().includes('main vault')) ||
        warehouses.find((w: any) => w.name && w.name.toLowerCase().includes('vault')) ||
        warehouses[0]
      if (defaultWh) {
        setWarehouseId(defaultWh.id)
      }
    }
  }, [warehouses, warehouseId])

  const { data: catalogProductsResponse, isLoading: isLoadingCatalog, refetch: refetchCatalogProducts } = useQuery({
    queryKey: ['products', 'catalog-diamond-products-all'],
    queryFn: async () => {
      if (typeof productApi?.getProducts !== 'function') {
        return { items: [], meta: { page: 1, limit: 500, total: 0, totalPages: 1 } }
      }
      try {
        const res = await productApi.getProducts({ page: 1, limit: 500, masterType: 'PRODUCT' })
        if (res.items && res.items.length > 0) return res
      } catch (err) {
        console.warn('Failed to fetch full diamond product catalog:', err)
      }
      try {
        const resAll = await productApi.getProducts({ page: 1, limit: 500 })
        if (resAll.items && resAll.items.length > 0) {
          const rawExcluded = resAll.items.filter(
            (p) => !['GOLD_BULLION', 'SILVER_BULLION', 'PLATINUM_BULLION', 'DIAMOND', 'GEMSTONE', 'RAW_MATERIAL', 'CONSUMABLE'].includes(p.productType || '')
          )
          return { ...resAll, items: rawExcluded }
        }
      } catch (err2) {
        console.warn('Failed to fetch fallback diamond products:', err2)
      }
      return { items: [], meta: { page: 1, limit: 500, total: 0, totalPages: 1 } }
    },
    staleTime: 5_000,
  })

  // Extract products with fallback to any queryClient cached products from Product Master page
  const catalogProducts = useMemo<Product[]>(() => {
    if (catalogProductsResponse?.items && catalogProductsResponse.items.length > 0) {
      return catalogProductsResponse.items
    }
    const allCached = queryClient.getQueriesData<any>({ queryKey: ['products'] })
    for (const [, queryVal] of allCached) {
      if (queryVal?.items && Array.isArray(queryVal.items) && queryVal.items.length > 0) {
        return queryVal.items.filter(
          (p: Product) => !['GOLD_BULLION', 'SILVER_BULLION', 'PLATINUM_BULLION', 'RAW_MATERIAL', 'CONSUMABLE'].includes(p.productType || '')
        )
      }
    }
    return []
  }, [catalogProductsResponse, queryClient])

  const displayedCatalogProducts = useMemo(() => {
    let list = catalogProducts
    if (catalogSearchTerm.trim()) {
      const q = catalogSearchTerm.toLowerCase().trim()
      list = list.filter((p) =>
        (p.name && p.name.toLowerCase().includes(q)) ||
        (p.sku && p.sku.toLowerCase().includes(q)) ||
        (p.barcode && p.barcode.toLowerCase().includes(q)) ||
        (p.collection && p.collection.toLowerCase().includes(q)) ||
        (p.purity && p.purity.toLowerCase().includes(q))
      )
    }
    return list
  }, [catalogProducts, catalogSearchTerm])

  const { data: recentReceipts = [], refetch: refetchRecent } = useQuery({
    queryKey: ['recent-ready-made-jewellery-receipts'],
    queryFn: () => stonesApi.listReadyMadeJewellery({ limit: 10 }),
  })

  // ─── Auto-update SKU Prefix on Product Type change ──────────────────────────
  const handleProductTypeChange = (type: string) => {
    setProductType(type)
    const prefixMap: Record<string, string> = {
      RING: 'DRING',
      NECKLACE: 'DNK',
      EARRINGS: 'DEAR',
      BRACELET: 'DBRC',
      PENDANT: 'DPND',
      BANGLES: 'DBGL',
      CHAIN: 'DCHN',
      OTHER: 'DJWL',
    }
    const prefix = prefixMap[type] || 'DJWL'
    setSku(`${prefix}-${Math.floor(100000 + Math.random() * 900000)}`)

    const defaultNames: Record<string, string> = {
      RING: 'Solitaire Diamond Engagement Ring',
      NECKLACE: 'Royal Floral Diamond Necklace',
      EARRINGS: 'Diamond Cluster Drop Earrings',
      BRACELET: 'Tennis Diamond Line Bracelet',
      PENDANT: 'Classic Solitaire Diamond Pendant',
      BANGLES: 'Eternity Diamond Bangle Pair',
      CHAIN: 'Diamond Link Italian Chain',
      OTHER: 'Finished Diamond Jewellery Article',
    }
    setName(defaultNames[type] || 'Finished Diamond Jewellery Article')
  }

  // ─── Auto-update Purities on Metal Type change ──────────────────────────────
  const handleMetalTypeChange = (metal: string) => {
    setMetalType(metal)
    const available = PURITIES[metal] || ['18K (750)', '22K (916)']
    setPurity(available[0])
  }

  // ─── Apply Catalog Product Selection ────────────────────────────────────────
  const handleSelectCatalogProduct = (prodId: string) => {
    setSelectedCatalogProductId(prodId)
    const found = catalogProducts.find((p) => p.id === prodId)
    if (found) {
      setName(found.name)
      if (found.sku) setSku(found.sku)
      if (found.metalType) setMetalType(found.metalType.toUpperCase())
      if (found.purity) setPurity(found.purity)
      if (found.grossWeight) setGrossWeight(String(found.grossWeight))
      if (found.netWeight) setNetWeight(String(found.netWeight))
      if (found.diamondCarat) setDiamondCarat(String(found.diamondCarat))
      if (found.costPrice && Number(found.costPrice) > 0) {
        setUnitCost(String(found.costPrice))
        if (found.sellingPrice && Number(found.sellingPrice) > 0) {
          setSellingPrice(String(found.sellingPrice))
          const m = (((Number(found.sellingPrice) - Number(found.costPrice)) / Number(found.costPrice)) * 100).toFixed(1)
          setMarkupPercent(m)
        } else {
          const m = parseFloat(markupPercent) || 30
          setSellingPrice(Math.round(Number(found.costPrice) * (1 + m / 100)).toString())
        }
      } else if (found.sellingPrice && Number(found.sellingPrice) > 0) {
        setSellingPrice(String(found.sellingPrice))
        const c = parseFloat(unitCost) || 0
        if (c > 0) {
          const m = (((Number(found.sellingPrice) - c) / c) * 100).toFixed(1)
          setMarkupPercent(m)
        }
      }
    }
  }

  // ─── Quantity & Pricing Handlers ───────────────────────────────────────────
  const handleCostChange = (val: string) => {
    setUnitCost(val)
    const c = parseFloat(val) || 0
    const m = parseFloat(markupPercent) || 0
    setSellingPrice(Math.round(c * (1 + m / 100)).toString())
  }

  const handleMarkupChange = (val: string) => {
    setMarkupPercent(val)
    const c = parseFloat(unitCost) || 0
    const m = parseFloat(val) || 0
    setSellingPrice(Math.round(c * (1 + m / 100)).toString())
  }

  const handleSellingPriceChange = (val: string) => {
    setSellingPrice(val)
    const s = parseFloat(val) || 0
    const c = parseFloat(unitCost) || 0
    if (c > 0) {
      setMarkupPercent((((s - c) / c) * 100).toFixed(1))
    }
  }

  const handleApplyMarkup = (pct: number) => {
    setMarkupPercent(pct.toString())
    const c = parseFloat(unitCost) || 0
    if (c > 0) {
      setSellingPrice(Math.round(c * (1 + pct / 100)).toString())
    }
  }

  // ─── Auto-generate Random SKU ───────────────────────────────────────────────
  const handleRegenerateSku = () => {
    const prefixMap: Record<string, string> = {
      RING: 'DRING',
      NECKLACE: 'DNK',
      EARRINGS: 'DEAR',
      BRACELET: 'DBRC',
      PENDANT: 'DPND',
      BANGLES: 'DBGL',
      CHAIN: 'DCHN',
      OTHER: 'DJWL',
    }
    const prefix = prefixMap[productType] || 'DJWL'
    setSku(`${prefix}-${Math.floor(100000 + Math.random() * 900000)}`)
  }

  // ─── Handle Supplier Selection ──────────────────────────────────────────────
  const handleSupplierChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const id = e.target.value
    if (id === '__CREATE_NEW__') {
      setShowCreateSupplierModal(true)
      return
    }
    setSupplierId(id)
    const found = suppliers.find((s) => s.id === id)
    setSupplierName(found?.name || found?.businessName || '')
  }

  const handleCreateSupplier = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newSupplierName.trim()) {
      toast.error('Supplier name is required.')
      return
    }
    setSavingSupplier(true)
    try {
      const created = await supplierApi.create({
        name: newSupplierName.trim(),
        phone: newSupplierPhone.trim() || undefined,
        businessName: newSupplierBusiness.trim() || undefined,
        status: 'ACTIVE',
      })
      setSupplierId(created.id)
      setSupplierName(created.name)
      setShowCreateSupplierModal(false)
      setNewSupplierName('')
      setNewSupplierPhone('')
      setNewSupplierBusiness('')
      queryClient.setQueryData(['active-suppliers-dropdown'], (old: any) => {
        if (!old || !Array.isArray(old)) return [created]
        return [created, ...old.filter((s: any) => s.id !== created.id)]
      })
      queryClient.setQueryData(['suppliers'], (old: any) => {
        if (!old || !Array.isArray(old)) return [created]
        return [created, ...old.filter((s: any) => s.id !== created.id)]
      })
      await queryClient.invalidateQueries({ queryKey: ['active-suppliers-dropdown'] })
      await queryClient.invalidateQueries({ queryKey: ['suppliers'] })
      await refetchSuppliers()
      toast.success(`Supplier "${created.name}" created and selected!`)
    } catch (err: any) {
      toast.error(err?.message || 'Failed to create supplier.')
    } finally {
      setSavingSupplier(false)
    }
  }

  const handleCreateWarehouse = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newWarehouseName.trim()) {
      toast.error('Warehouse / Vault name is required.')
      return
    }
    setSavingWarehouse(true)
    try {
      const created = await warehouseApi.create({
        name: newWarehouseName.trim(),
        description: newWarehouseDesc.trim() || 'Store vault / display location',
        status: 'ACTIVE',
      })
      setWarehouseId(created.id)
      setShowCreateWarehouseModal(false)
      setNewWarehouseName('')
      setNewWarehouseDesc('')
      queryClient.setQueryData(['active-warehouses-dropdown'], (old: any) => {
        if (!old || !Array.isArray(old)) return [created]
        return [created, ...old.filter((w: any) => w.id !== created.id)]
      })
      queryClient.setQueryData(['warehouses'], (old: any) => {
        if (!old || !Array.isArray(old)) return [created]
        return [created, ...old.filter((w: any) => w.id !== created.id)]
      })
      await queryClient.invalidateQueries({ queryKey: ['active-warehouses-dropdown'] })
      await queryClient.invalidateQueries({ queryKey: ['warehouses'] })
      await refetchWarehouses()
      toast.success(`Warehouse "${created.name}" created and selected!`)
    } catch (err: any) {
      toast.error(err?.message || 'Failed to create warehouse.')
    } finally {
      setSavingWarehouse(false)
    }
  }

  // ─── Mathematical Computations & Validations ────────────────────────────────
  const parsedGross = parseFloat(grossWeight) || 0
  const parsedNet = parseFloat(netWeight) || 0
  const parsedCarat = parseFloat(diamondCarat) || 0
  const parsedStones = parseInt(diamondStoneCount, 10) || 0
  const parsedQty = Math.max(1, parseInt(quantity, 10) || 1)
  const parsedUnitCost = parseFloat(unitCost) || 0
  const parsedSelling = parseFloat(sellingPrice) || 0
  const parsedTaxRate = parseFloat(taxRate) || 3

  // Diamond carat in grams: 1 ct = 0.200 grams
  const diamondWeightInGrams = Number((parsedCarat * 0.2).toFixed(3))
  const calculatedTotalGrossWeight = Number((parsedNet + diamondWeightInGrams).toFixed(3))

  const totalPurchaseValue = parsedUnitCost * parsedQty
  const totalSellingValue = parsedSelling * parsedQty
  const estimatedTaxPerPiece = (parsedSelling * (parsedTaxRate / 100)).toFixed(2)
  const totalTaxAmount = Number(estimatedTaxPerPiece) * parsedQty

  // ─── Form Submission ────────────────────────────────────────────────────────
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (!name.trim()) {
      setError('Product name is required.')
      return
    }

    if (parsedGross <= 0 || parsedNet <= 0) {
      setError('Gross weight and net metal weight must be greater than zero.')
      return
    }

    if (parsedCarat < 0) {
      setError('Diamond carat weight cannot be negative.')
      return
    }

    if (parsedUnitCost < 0) {
      setError('Purchase cost per piece cannot be negative.')
      return
    }

    setSaving(true)
    try {
      const response = await stonesApi.createReadyMadeJewellery({
        productId: entryMode === 'CATALOG' && selectedCatalogProductId ? selectedCatalogProductId : undefined,
        sku: sku.trim() || undefined,
        productCategory: 'Diamond Jewellery',
        productType,
        name: name.trim(),
        designName: designName.trim() || undefined,
        brand: brand.trim() || undefined,
        description: description.trim() || undefined,
        metalType,
        purity,
        grossWeight: parsedGross,
        netWeight: parsedNet,
        diamondCarat: parsedCarat,
        diamondStoneCount: parsedStones > 0 ? parsedStones : undefined,
        diamondQuality: diamondQuality || undefined,
        certificateIssuer: certificateIssuer !== 'NONE' ? certificateIssuer : undefined,
        certificateNumber: certificateNumber.trim() || undefined,
        certificateDate: certificateDate || undefined,
        makingCharge: parseFloat(makingCharge) || 0,
        wastagePercent: parseFloat(wastagePercent) || 0,
        taxRate: parsedTaxRate,
        taxAmount: totalTaxAmount,
        supplierId: supplierId || undefined,
        supplierName: supplierName.trim() || undefined,
        purchaseInvoiceNo: purchaseInvoiceNo.trim() || undefined,
        purchaseDate: purchaseDate || undefined,
        purchaseReference: purchaseReference.trim() || undefined,
        quantity: parsedQty,
        unitCost: parsedUnitCost,
        totalCost: totalPurchaseValue,
        sellingPrice: parsedSelling || parsedUnitCost * 1.25,
        warehouseId: warehouseId || undefined,
        notes: notes.trim() || undefined,
      })

      const firstPiece = response?.items?.[0]
      const countMsg = parsedQty > 1 ? `${parsedQty} pieces of ready-made diamond jewellery` : `Ready-made ${name}`
      toast.success(
        `${countMsg} registered successfully into finished-goods inventory! Unique barcode(s) and tag(s) assigned.`
      )

      // Automatically prepare jewellery tag printing for the created piece
      if (firstPiece) {
        setPrintTagTarget({
          barcode: firstPiece.barcode,
          productName: firstPiece.name,
          sku: firstPiece.sku,
          purity: firstPiece.purity,
          grossWeight: firstPiece.grossWeight,
          netWeight: firstPiece.netWeight,
          diamondCarat: firstPiece.diamondCarat,
          price: firstPiece.sellingPrice,
        })
      }

      refetchRecent()
      onSuccess(response)
    } catch (err: any) {
      const msg = err?.message || 'Failed to register ready-made diamond jewellery stock entry.'
      setError(msg)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* ─── Compact Header: Ready-Made Diamond Jewellery ─────────────────── */}
      <div
        style={{
          background: 'var(--color-card)',
          border: '1px solid var(--color-border)',
          borderLeft: '3px solid hsl(var(--primary))',
          borderRadius: 8,
          padding: '12px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: 8,
              background: 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)',
              color: 'hsl(var(--primary))',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Package size={18} aria-hidden="true" />
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 14.5, color: 'var(--color-foreground)' }}>
              Ready-Made Diamond Jewellery Stock Entry
            </div>
            <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
              Auto-allocates <strong style={{ color: 'hsl(var(--primary))' }}>JWL-XXXXXX</strong> barcodes &amp; jewellery tags for finished goods.
            </div>
          </div>
        </div>

        <div
          role="group"
          aria-label="Entry source mode"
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
            aria-pressed={entryMode === 'NEW_DESIGN'}
            onClick={() => setEntryMode('NEW_DESIGN')}
            className={`btn btn-sm ${entryMode === 'NEW_DESIGN' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ border: 'none' }}
          >
            Custom Supplier Design
          </button>
          <button
            type="button"
            aria-pressed={entryMode === 'CATALOG'}
            onClick={() => setEntryMode('CATALOG')}
            className={`btn btn-sm ${entryMode === 'CATALOG' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ border: 'none' }}
          >
            Product Catalog Template
          </button>
        </div>
      </div>

      {/* ─── Error Alert ──────────────────────────────────────────────────────── */}
      {error && (
        <div
          role="alert"
          data-testid="modal-error-banner"
          style={{
            padding: '12px 16px',
            borderRadius: 6,
            background: 'rgba(239, 68, 68, 0.15)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            color: '#f87171',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            fontSize: 13,
          }}
        >
          <AlertCircle size={16} />
          <div>{error}</div>
        </div>
      )}

      {/* ─── Main Stock Entry Form ───────────────────────────────────────────── */}
      <form data-testid="ready-made-stock-entry-form" onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        {/* SECTION A: Product Information */}
        <div style={cardStyle}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, borderBottom: '1px solid var(--color-border)', paddingBottom: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Sparkles size={16} style={{ color: '#f59e0b' }} />
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>A. Product Information</h3>
            </div>
            <button
              type="button"
              onClick={handleRegenerateSku}
              className="btn btn-secondary btn-sm"
              style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}
            >
              <RotateCcw size={12} /> New SKU
            </button>
          </div>

          {entryMode === 'CATALOG' && (
            <div style={{ marginBottom: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 8 }}>
                <label style={{ ...labelStyle, color: 'hsl(var(--primary))', margin: 0, fontWeight: 700 }}>
                  Select Product Catalog Template ({catalogProducts.length} Items Available) *
                </label>
              </div>

              <div style={{ display: 'flex', gap: 10, marginBottom: 10 }}>
                <div style={{ position: 'relative', flex: 1 }}>
                  <input
                    type="text"
                    placeholder="Search catalog by name, SKU, design or collection..."
                    value={catalogSearchTerm}
                    onChange={(e) => setCatalogSearchTerm(e.target.value)}
                    style={{ ...inputStyle, paddingLeft: 34, height: 38, fontSize: 13 }}
                  />
                  <Search size={15} style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted-foreground)' }} />
                  {catalogSearchTerm && (
                    <button
                      type="button"
                      onClick={() => setCatalogSearchTerm('')}
                      style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)' }}
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
              </div>

              <select
                className="input"
                style={{ ...inputStyle, height: 40 }}
                value={selectedCatalogProductId}
                onChange={(e) => handleSelectCatalogProduct(e.target.value)}
              >
                <option value="">
                  -- Choose an existing product template ({displayedCatalogProducts.length} available) --
                </option>
                {displayedCatalogProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.sku} — {p.name} ({p.metalType || 'Gold'} {p.purity || '18K'}, Gross: {Number(p.grossWeight || 0).toFixed(2)}g, Selling: ₹{Number(p.sellingPrice || 0).toLocaleString('en-IN')})
                  </option>
                ))}
              </select>

              {displayedCatalogProducts.length === 0 && (
                <p style={{ margin: '8px 0 0', fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                  No catalog products matched your search. Clear search to browse all {catalogProducts.length} products.
                </p>
              )}

              {selectedCatalogProductId && (
                <div style={{ marginTop: 10, padding: '12px 14px', borderRadius: 8, background: 'hsl(var(--primary) / 0.1)', border: '1px solid hsl(var(--primary) / 0.25)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, fontSize: 12, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ color: 'hsl(var(--primary))', fontWeight: 700 }}>Linked Product Master:</span>
                      <span style={{ fontWeight: 600 }}>{name} (SKU: {sku})</span>
                    </div>
                    <span style={{ color: 'var(--color-muted-foreground)', fontSize: 11.5 }}>
                      Gross: {grossWeight}g | Net: {netWeight}g | Diamond: {diamondCarat} ct | Purity: {purity} | Unit Cost: ₹{Number(unitCost || 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <button
                      type="button"
                      onClick={() => {
                        const match = catalogProducts.find((p) => p.id === selectedCatalogProductId)
                        if (match) setViewingMasterProduct(match)
                      }}
                      className="btn btn-secondary btn-sm"
                      style={{ display: 'inline-flex', gap: 5, alignItems: 'center', padding: '5px 12px', fontSize: 12 }}
                    >
                      <Eye size={13} /> View Master Details
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const match = catalogProducts.find((p) => p.id === selectedCatalogProductId)
                        if (match) setEditingMasterProduct(match)
                      }}
                      className="btn btn-secondary btn-sm"
                      style={{ display: 'inline-flex', gap: 5, alignItems: 'center', padding: '5px 12px', fontSize: 12 }}
                    >
                      <Edit2 size={13} /> Edit Master
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
            <div>
              <label style={labelStyle}>Product Category</label>
              <input className="input" style={{ ...inputStyle, background: 'hsl(var(--muted))', opacity: 0.85 }} value="Diamond Jewellery" disabled />
            </div>

            <div>
              <label style={labelStyle}>Jewellery Article Type *</label>
              <select
                className="input"
                style={inputStyle}
                value={productType}
                onChange={(e) => handleProductTypeChange(e.target.value)}
              >
                {JEWELLERY_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </div>

            <div>
              <label style={labelStyle}>Product Name *</label>
              <input
                className="input"
                style={inputStyle}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Solitaire Diamond Engagement Ring"
                required
              />
            </div>

            <div>
              <label style={labelStyle}>Design Name / Collection</label>
              <input
                className="input"
                style={inputStyle}
                value={designName}
                onChange={(e) => setDesignName(e.target.value)}
                placeholder="e.g. Royal Heritage Floral"
              />
            </div>

            <div>
              <label style={labelStyle}>Design Code / SKU *</label>
              <input
                className="input"
                style={{ ...inputStyle, fontFamily: 'monospace', fontWeight: 600 }}
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="e.g. DRING-100234"
                required
              />
            </div>

            <div>
              <label style={labelStyle}>Brand / Line</label>
              <input
                className="input"
                style={inputStyle}
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="e.g. JewelOS Signature"
              />
            </div>
          </div>

          <div style={{ marginTop: 14 }}>
            <label style={labelStyle}>Design Description & Characteristics</label>
            <input
              className="input"
              style={inputStyle}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Micro-pavé halo setting with 18K white gold rhodium plating..."
            />
          </div>
        </div>

        {/* SECTION B: Jewellery Specifications */}
        <div style={cardStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16, borderBottom: '1px solid var(--color-border)', paddingBottom: 10 }}>
            <Scale size={16} style={{ color: '#f59e0b' }} />
            <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>B. Jewellery Specifications & Diamond Carats</h3>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
            <div>
              <label style={labelStyle}>Precious Metal Type *</label>
              <select
                className="input"
                style={inputStyle}
                value={metalType}
                onChange={(e) => handleMetalTypeChange(e.target.value)}
              >
                {METAL_TYPES.map((m) => (
                  <option key={m.value} value={m.value}>{m.label}</option>
                ))}
              </select>
            </div>

            <div>
              <label style={labelStyle}>Metal Purity *</label>
              <select
                className="input"
                style={inputStyle}
                value={purity}
                onChange={(e) => setPurity(e.target.value)}
              >
                {(PURITIES[metalType] || ['18K (750)', '22K (916)']).map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>

            <div>
              <label style={labelStyle}>Gross Weight (g) *</label>
              <input
                className="input"
                style={inputStyle}
                type="number"
                step="0.001"
                min="0.001"
                value={grossWeight}
                onChange={(e) => setGrossWeight(e.target.value)}
                required
              />
            </div>

            <div>
              <label style={labelStyle}>Net Metal Weight (g) *</label>
              <input
                className="input"
                style={inputStyle}
                type="number"
                step="0.001"
                min="0.001"
                value={netWeight}
                onChange={(e) => setNetWeight(e.target.value)}
                required
              />
            </div>

            <div>
              <label style={labelStyle}>Total Diamond Weight (Carats) *</label>
              <input
                className="input"
                style={{ ...inputStyle, borderColor: '#f59e0b' }}
                type="number"
                step="0.001"
                min="0"
                value={diamondCarat}
                onChange={(e) => setDiamondCarat(e.target.value)}
                required
              />
            </div>

            <div>
              <label style={labelStyle}>Number of Embedded Stones</label>
              <input
                className="input"
                style={inputStyle}
                type="number"
                step="1"
                min="0"
                value={diamondStoneCount}
                onChange={(e) => setDiamondStoneCount(e.target.value)}
                placeholder="e.g. 24"
              />
            </div>

            <div>
              <label style={labelStyle}>Diamond Quality / Color-Clarity Grade</label>
              <select
                className="input"
                style={inputStyle}
                value={diamondQuality}
                onChange={(e) => setDiamondQuality(e.target.value)}
              >
                {DIAMOND_QUALITIES.map((q) => (
                  <option key={q} value={q}>{q}</option>
                ))}
              </select>
            </div>

            <div>
              <label style={labelStyle}>Certification Lab (if certified)</label>
              <select
                className="input"
                style={inputStyle}
                value={certificateIssuer}
                onChange={(e) => setCertificateIssuer(e.target.value)}
              >
                {CERT_ISSUERS.map((c) => (
                  <option key={c} value={c}>{c === 'NONE' ? 'Uncertified / Retail Guarantee' : c}</option>
                ))}
              </select>
            </div>

            <div>
              <label style={labelStyle}>Certificate Number</label>
              <input
                className="input"
                style={inputStyle}
                value={certificateNumber}
                onChange={(e) => setCertificateNumber(e.target.value)}
                placeholder="e.g. IGI-2489102482"
              />
            </div>

            <div>
              <label style={labelStyle}>Making Charge (₹)</label>
              <input
                className="input"
                style={inputStyle}
                type="number"
                step="0.01"
                min="0"
                value={makingCharge}
                onChange={(e) => setMakingCharge(e.target.value)}
              />
            </div>

            <div>
              <label style={labelStyle}>Wastage %</label>
              <input
                className="input"
                style={inputStyle}
                type="number"
                step="0.1"
                min="0"
                value={wastagePercent}
                onChange={(e) => setWastagePercent(e.target.value)}
              />
            </div>

            <div>
              <label style={labelStyle}>GST Tax Rate (%)</label>
              <input
                className="input"
                style={inputStyle}
                type="number"
                step="0.5"
                min="0"
                value={taxRate}
                onChange={(e) => setTaxRate(e.target.value)}
              />
            </div>
          </div>

          {/* Interactive Weight & Diamond Balance Banner */}
          <div
            style={{
              marginTop: 14,
              padding: '10px 14px',
              borderRadius: 6,
              background: 'rgba(0,0,0,0.2)',
              border: '1px solid var(--color-border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 12,
              fontSize: 12,
            }}
          >
            <div>
              Metal: <strong>{parsedNet.toFixed(3)} g</strong> + Diamonds: <strong>{parsedCarat.toFixed(3)} ct ({diamondWeightInGrams} g)</strong> = Calculated Gross: <strong>{calculatedTotalGrossWeight} g</strong>
            </div>
            <div style={{ color: Math.abs(parsedGross - calculatedTotalGrossWeight) < 0.05 ? '#22c55e' : '#f59e0b', fontWeight: 600 }}>
              {Math.abs(parsedGross - calculatedTotalGrossWeight) < 0.05
                ? '✓ Weight Verification Balanced'
                : `Entered Gross: ${parsedGross.toFixed(3)} g`}
            </div>
          </div>
        </div>

        {/* SECTION 4: Supplier & Purchase Information */}
        <div style={cardStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16, borderBottom: '1px solid var(--color-border)', paddingBottom: 10 }}>
            <Truck size={16} style={{ color: '#f59e0b' }} />
            <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>C. Supplier Invoice & Vault Destination</h3>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <label style={{ ...labelStyle, margin: 0 }}>Supplier *</label>
                <button
                  type="button"
                  onClick={() => setShowCreateSupplierModal(true)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'hsl(var(--primary))',
                    fontSize: 11.5,
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 3,
                    padding: 0,
                  }}
                >
                  <Plus size={13} /> + Create Supplier
                </button>
              </div>
              <select
                className="input"
                style={inputStyle}
                value={supplierId}
                onChange={handleSupplierChange}
              >
                <option value="">-- Direct Supplier Inward ({suppliers.length} registered suppliers) --</option>
                <option value="__CREATE_NEW__" style={{ color: 'hsl(var(--primary))', fontWeight: 600 }}>
                  ➕ + Create New Supplier & Select...
                </option>
                {supplierId && !suppliers.some((s: any) => s.id === supplierId) && (
                  <option key={supplierId} value={supplierId}>
                    {supplierName || 'Newly Created Supplier'}
                  </option>
                )}
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name || s.businessName} {s.city ? `(${s.city})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={labelStyle}>Supplier Invoice Number</label>
              <input
                className="input"
                style={inputStyle}
                value={purchaseInvoiceNo}
                onChange={(e) => setPurchaseInvoiceNo(e.target.value)}
                placeholder="e.g. SUP-INV-2026-890"
              />
            </div>

            <div>
              <label style={labelStyle}>Purchase Date</label>
              <input
                className="input"
                style={inputStyle}
                type="date"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
              />
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <label style={{ ...labelStyle, margin: 0 }}>Receiving Vault / Warehouse *</label>
                <button
                  type="button"
                  onClick={() => setShowCreateWarehouseModal(true)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'hsl(var(--primary))',
                    fontSize: 11.5,
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 3,
                    padding: 0,
                  }}
                >
                  <Plus size={13} /> + Create Warehouse
                </button>
              </div>
              <select
                className="input"
                style={inputStyle}
                value={warehouseId}
                onChange={(e) => {
                  if (e.target.value === '__CREATE_NEW__') {
                    setShowCreateWarehouseModal(true)
                  } else {
                    setWarehouseId(e.target.value)
                  }
                }}
              >
                <option value="">-- Select Receiving Vault / Warehouse ({warehouses.length} available) --</option>
                <option value="__CREATE_NEW__" style={{ color: 'hsl(var(--primary))', fontWeight: 600 }}>
                  ➕ + Create New Vault / Warehouse...
                </option>
                {warehouseId && !warehouses.some((w: any) => w.id === warehouseId) && (
                  <option key={warehouseId} value={warehouseId}>
                    {newWarehouseName || 'Newly Created Vault / Warehouse'}
                  </option>
                )}
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.code ? `${w.code} — ` : ''}{w.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* SECTION 5: Quantity & Retail Pricing Engine */}
        <div style={{ ...cardStyle, background: 'rgba(234, 179, 8, 0.04)', borderColor: 'rgba(234, 179, 8, 0.25)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, flexWrap: 'wrap', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <DollarSign size={17} style={{ color: '#f59e0b' }} />
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#f59e0b' }}>
                5. Quantity & Retail Pricing Engine
              </h3>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>

            <div>
              <label style={labelStyle}>Quantity Received (Physical Pieces) *</label>
              <input
                className="input"
                style={{ ...inputStyle, fontWeight: 700 }}
                type="number"
                min="1"
                step="1"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                required
              />
              <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2, display: 'block' }}>
                {parsedQty > 1 ? `Allocates ${parsedQty} individual sequential barcodes & tags` : 'Single individual piece tag'}
              </span>
            </div>

            <div>
              <label style={labelStyle}>Purchase Cost Per Piece (₹) *</label>
              <input
                className="input"
                style={inputStyle}
                type="number"
                step="1"
                min="0"
                value={unitCost}
                onChange={(e) => handleCostChange(e.target.value)}
                required
              />
            </div>

            <div>
              <label style={labelStyle}>Retail Markup (%)</label>
              <div style={{ position: 'relative' }}>
                <input
                  className="input"
                  style={inputStyle}
                  type="number"
                  step="0.1"
                  value={markupPercent}
                  onChange={(e) => handleMarkupChange(e.target.value)}
                />
                <Percent size={13} style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted-foreground)' }} />
              </div>
            </div>

            <div>
              <label style={{ ...labelStyle, color: '#f59e0b', fontWeight: 700 }}>Retail Selling Price Per Piece (₹) *</label>
              <input
                className="input"
                style={{ ...inputStyle, fontWeight: 700, borderColor: '#f59e0b' }}
                type="number"
                step="1"
                min="0"
                value={sellingPrice}
                onChange={(e) => handleSellingPriceChange(e.target.value)}
                required
              />
            </div>
          </div>

          {/* Quick Markup Selector */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>Quick Retail Markup:</span>
            {[15, 20, 22, 25, 30, 35, 40].map((pct) => (
              <button
                key={pct}
                type="button"
                onClick={() => handleApplyMarkup(pct)}
                className="btn btn-secondary btn-sm"
                style={{
                  padding: '2px 8px',
                  fontSize: 11,
                  fontWeight: 600,
                  cursor: 'pointer',
                  border: parseFloat(markupPercent) === pct ? '1px solid hsl(var(--primary))' : '1px solid var(--color-border)',
                  background: parseFloat(markupPercent) === pct ? 'color-mix(in srgb, hsl(var(--primary)) 18%, transparent)' : 'var(--color-card)',
                  color: parseFloat(markupPercent) === pct ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
                }}
              >
                +{pct}%
              </button>
            ))}
          </div>

          {/* Valuation Summary Card */}
          <div
            style={{
              marginTop: 16,
              padding: 16,
              borderRadius: 6,
              background: 'color-mix(in srgb, hsl(var(--primary)) 8%, var(--color-card))',
              border: '1px solid color-mix(in srgb, hsl(var(--primary)) 25%, transparent)',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: 12,
            }}
          >
            <div>
              <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>Total Purchase Inward Value</div>
              <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--color-foreground)', marginTop: 2 }}>
                ₹{totalPurchaseValue.toLocaleString('en-IN')}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>Total Retail Inventory Value</div>
              <div style={{ fontSize: 18, fontWeight: 800, color: '#f59e0b', marginTop: 2 }}>
                ₹{totalSellingValue.toLocaleString('en-IN')}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>Estimated Gross Margin</div>
              <div style={{ fontSize: 18, fontWeight: 800, color: '#22c55e', marginTop: 2 }}>
                ₹{(totalSellingValue - totalPurchaseValue).toLocaleString('en-IN')} ({parsedUnitCost > 0 ? (((parsedSelling - parsedUnitCost) / parsedUnitCost) * 100).toFixed(1) : 0}%)
              </div>
            </div>
          </div>
        </div>

        {/* ─── Submit Actions Bar ────────────────────────────────────────────── */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 12 }}>
          {onCancel && (
            <button type="button" onClick={onCancel} className="btn btn-secondary">
              Cancel
            </button>
          )}
          <button
            type="submit"
            disabled={saving}
            className="btn btn-primary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '10px 24px', fontSize: 14, fontWeight: 700 }}
          >
            {saving ? (
              <>Saving & Tagging Finished Jewellery…</>
            ) : (
              <>
                <Save size={16} /> Save & Receive Finished Jewellery ({parsedQty} pc{parsedQty > 1 ? 's' : ''})
              </>
            )}
          </button>
        </div>
      </form>

      {/* ─── Recent Stock Receipts Table ─────────────────────────────────────── */}
      <div style={cardStyle}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <FileText size={16} style={{ color: '#f59e0b' }} />
            <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>Recent Ready-Made Diamond Jewellery Receipts</h3>
          </div>
          <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
            {recentReceipts.length} finished article{recentReceipts.length === 1 ? '' : 's'} recorded
          </span>
        </div>

        <StickyTableContainer
          maxHeight="none"
          scrollbarLabel="Recent ready-made diamond jewellery receipts horizontal scrollbar"
          hideNativeScrollbar
          style={{ border: '1px solid var(--color-border)', borderRadius: 6, background: 'transparent' }}
        >
          <table style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
            <thead>
              <tr style={{ background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)' }}>
                <th style={{ textAlign: 'left', padding: '10px 12px', fontWeight: 600 }}>Barcode / Tag</th>
                <th style={{ textAlign: 'left', padding: '10px 12px', fontWeight: 600 }}>Article & Design</th>
                <th style={{ textAlign: 'left', padding: '10px 12px', fontWeight: 600 }}>Type</th>
                <th style={{ textAlign: 'left', padding: '10px 12px', fontWeight: 600 }}>Metal & Purity</th>
                <th style={{ textAlign: 'right', padding: '10px 12px', fontWeight: 600 }}>Gross Wt</th>
                <th style={{ textAlign: 'right', padding: '10px 12px', fontWeight: 600 }}>Diamond Carat</th>
                <th style={{ textAlign: 'right', padding: '10px 12px', fontWeight: 600 }}>Purchase Cost</th>
                <th style={{ textAlign: 'right', padding: '10px 12px', fontWeight: 600 }}>Selling Price</th>
                <th style={{ textAlign: 'center', padding: '10px 12px', fontWeight: 600 }}>Status</th>
                <th style={{ textAlign: 'center', padding: '10px 12px', fontWeight: 600 }}>Tag Action</th>
              </tr>
            </thead>
            <tbody>
              {recentReceipts.length === 0 ? (
                <tr>
                  <td colSpan={10} style={{ textAlign: 'center', padding: 24, color: 'var(--color-muted-foreground)' }}>
                    No ready-made diamond jewellery stock receipts recorded yet. Complete the form above to inward finished jewellery.
                  </td>
                </tr>
              ) : (
                recentReceipts.map((item) => (
                  <tr key={item.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                    <td style={{ padding: '10px 12px', fontFamily: 'monospace', fontWeight: 700, color: '#f59e0b' }}>
                      {item.barcode || item.tagNumber}
                    </td>
                    <td style={{ padding: '10px 12px' }}>
                      <div style={{ fontWeight: 600 }}>{item.name}</div>
                      {item.designName && item.designName !== item.name && (
                        <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{item.designName}</div>
                      )}
                    </td>
                    <td style={{ padding: '10px 12px' }}>{item.productType}</td>
                    <td style={{ padding: '10px 12px' }}>{item.metalType} {item.purity}</td>
                    <td style={{ padding: '10px 12px', textAlign: 'right' }}>{Number(item.grossWeight || 0).toFixed(3)} g</td>
                    <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 600 }}>{Number(item.diamondCarat || 0).toFixed(3)} ct</td>
                    <td style={{ padding: '10px 12px', textAlign: 'right' }}>₹{Number(item.costPrice || 0).toLocaleString('en-IN')}</td>
                    <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700, color: '#22c55e' }}>
                      ₹{Number(item.sellingPrice || 0).toLocaleString('en-IN')}
                    </td>
                    <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                      <span
                        style={{
                          padding: '2px 8px',
                          borderRadius: 999,
                          fontSize: 10.5,
                          fontWeight: 700,
                          background: item.status === 'IN_STOCK' ? 'rgba(34, 197, 94, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                          color: item.status === 'IN_STOCK' ? '#22c55e' : '#f87171',
                        }}
                      >
                        {item.status}
                      </span>
                    </td>
                    <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                      <button
                        type="button"
                        onClick={() =>
                          setPrintTagTarget({
                            barcode: item.barcode || item.tagNumber,
                            productName: item.name,
                            sku: item.sku,
                            purity: item.purity,
                            grossWeight: item.grossWeight,
                            netWeight: item.netWeight,
                            diamondCarat: item.diamondCarat,
                            price: item.sellingPrice,
                          })
                        }
                        className="btn btn-secondary btn-sm"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '4px 8px', fontSize: 11 }}
                      >
                        <Printer size={12} /> Print Tag
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </StickyTableContainer>
      </div>

      {/* ─── Jewellery Tag Printing Modal Integration ─────────────────────────── */}
      {printTagTarget && (
        <PrintTagModal
          preloadedTag={{
            barcode: printTagTarget.barcode,
            productName: printTagTarget.productName,
            sku: printTagTarget.sku,
            purity: printTagTarget.purity,
            grossWeight: printTagTarget.grossWeight,
            netWeight: printTagTarget.netWeight,
          }}
          onClose={() => setPrintTagTarget(null)}
        />
      )}

      {/* Product Master Details View Modal */}
      {viewingMasterProduct && (
        <ProductDetailsModal
          product={viewingMasterProduct}
          onClose={() => setViewingMasterProduct(null)}
          onEdit={(prod) => {
            setViewingMasterProduct(null)
            setEditingMasterProduct(prod)
          }}
        />
      )}

      {/* Product Master Quick Edit Modal */}
      {editingMasterProduct && (
        <ProductForm
          initialProduct={editingMasterProduct}
          onClose={() => setEditingMasterProduct(null)}
          onSuccess={(updated) => {
            setEditingMasterProduct(null)
            queryClient.invalidateQueries({ queryKey: ['catalog-diamond-products'] })
            handleSelectCatalogProduct(updated.id)
            toast.success(`Product Master '${updated.name}' updated successfully!`)
          }}
        />
      )}
      {/* ─── Quick Create Supplier Modal ────────────────────────────────────── */}
      {showCreateSupplierModal && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ ...cardStyle, width: '100%', maxWidth: 440, background: 'var(--color-card)' }}>
            <h4 style={{ margin: '0 0 16px', fontSize: 16, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Truck size={18} style={{ color: 'hsl(var(--primary))' }} /> Quick Create Diamond Supplier
            </h4>
            <form onSubmit={handleCreateSupplier} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label style={labelStyle}>Supplier Name *</label>
                <input
                  type="text"
                  value={newSupplierName}
                  onChange={(e) => setNewSupplierName(e.target.value)}
                  placeholder="e.g. Surat Diamond Exporters"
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
                  placeholder="e.g. 9876543210"
                  style={inputStyle}
                />
              </div>
              <div>
                <label style={labelStyle}>Company / Business Name</label>
                <input
                  type="text"
                  value={newSupplierBusiness}
                  onChange={(e) => setNewSupplierBusiness(e.target.value)}
                  placeholder="e.g. Bharat Diamond Bourse"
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
                  type="submit"
                  disabled={savingSupplier || !newSupplierName.trim()}
                  className="btn btn-primary btn-sm"
                >
                  {savingSupplier ? 'Saving...' : 'Create & Select'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── Quick Create Warehouse Modal ───────────────────────────────────── */}
      {showCreateWarehouseModal && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ ...cardStyle, width: '100%', maxWidth: 440, background: 'var(--color-card)' }}>
            <h4 style={{ margin: '0 0 16px', fontSize: 16, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
              <WarehouseIcon size={18} style={{ color: 'hsl(var(--primary))' }} /> Quick Create Store Vault / Warehouse
            </h4>
            <form onSubmit={handleCreateWarehouse} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label style={labelStyle}>Vault / Warehouse Name *</label>
                <input
                  type="text"
                  value={newWarehouseName}
                  onChange={(e) => setNewWarehouseName(e.target.value)}
                  placeholder="e.g. High-Security Diamond Vault"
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
                  placeholder="e.g. Main showroom display vault"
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
                  type="submit"
                  disabled={savingWarehouse || !newWarehouseName.trim()}
                  className="btn btn-primary btn-sm"
                >
                  {savingWarehouse ? 'Saving...' : 'Create & Select'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
