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
  Gem,
  Award,
  Plus,
  Search,
  X,
  Eye,
  Edit2,
} from 'lucide-react'
import { inventoryApi } from '@/api/inventoryApi'
import { stonesApi } from '@/api/stonesApi'
import { supplierApi } from '@/api/supplierApi'
import { warehouseApi } from '@/api/warehouseApi'
import { productApi, type Product } from '@/api/productApi'
import { PrintTagModal } from '@/components/PrintTagModal'
import { ProductDetailsModal } from '@/components/ProductDetailsModal'
import { ProductForm } from '@/components/ProductForm'
import { toast } from 'sonner'

export type MetalCategory = 'GOLD' | 'SILVER' | 'DIAMOND' | 'PLATINUM'

export interface ReadyMadeJewelleryStockEntryFormProps {
  initialMetal?: MetalCategory
  initialProductId?: string
  lockMetal?: boolean
  allowedMetals?: MetalCategory[]
  onSuccess?: (createdResult: any) => void
  onCancel?: () => void
}

const METAL_TABS: Array<{ id: MetalCategory; label: string; icon: string; color: string }> = [
  { id: 'GOLD', label: 'Gold Jewellery', icon: '🟡', color: '#eab308' },
  { id: 'SILVER', label: 'Silver Jewellery', icon: '⚪', color: '#94a3b8' },
  { id: 'DIAMOND', label: 'Diamond Jewellery', icon: '💎', color: '#38bdf8' },
  { id: 'PLATINUM', label: 'Platinum Jewellery', icon: '🔘', color: '#a855f7' },
]

const ARTICLE_TYPES: Record<MetalCategory, Array<{ value: string; label: string; defaultName: string; prefix: string }>> = {
  GOLD: [
    { value: 'RING', label: 'Gold Ring', defaultName: '22K Gold Cast Ring', prefix: 'GRING' },
    { value: 'NECKLACE', label: 'Gold Necklace', defaultName: '22K Royal Gold Choker Necklace', prefix: 'GNK' },
    { value: 'BANGLES', label: 'Gold Bangles (Pair)', defaultName: '22K Traditional Gold Bangles', prefix: 'GBGL' },
    { value: 'CHAIN', label: 'Gold Chain', defaultName: '22K Handcrafted Gold Chain', prefix: 'GCHN' },
    { value: 'EARRINGS', label: 'Gold Earrings', defaultName: '22K Jhumka Gold Earrings', prefix: 'GEAR' },
    { value: 'PENDANT', label: 'Gold Pendant', defaultName: '22K Classic Gold Pendant', prefix: 'GPND' },
    { value: 'MANGALSUTRA', label: 'Mangalsutra', defaultName: '22K Traditional Mangalsutra', prefix: 'GMNG' },
    { value: 'BRACELET', label: 'Gold Bracelet', defaultName: '22K Mens Gold Bracelet', prefix: 'GBRC' },
    { value: 'COIN', label: 'Gold Coin / Bar', defaultName: '24K 999 Fine Gold Minted Bar', prefix: 'GCOIN' },
    { value: 'KADA', label: 'Kada / Kangan', defaultName: '22K Solid Gold Kada', prefix: 'GKADA' },
    { value: 'OTHER', label: 'Other Gold Article', defaultName: 'Finished Gold Jewellery Article', prefix: 'GJWL' },
  ],
  SILVER: [
    { value: 'ANKLET', label: 'Silver Anklet (Payal)', defaultName: '925 Sterling Silver Bridal Payal', prefix: 'SPAY' },
    { value: 'UTENSIL', label: 'Utensil / Dinner Set', defaultName: '925 Silver Thali Dinner Set', prefix: 'SUTN' },
    { value: 'IDOL', label: 'Puja Idol / Diya', defaultName: '999 Fine Silver Lakshmi Ganesh Idol', prefix: 'SIDL' },
    { value: 'COIN', label: 'Silver Coin / Bar', defaultName: '999 Fine Silver Minted Bar', prefix: 'SCOIN' },
    { value: 'RING', label: 'Silver Ring', defaultName: '925 Sterling Silver Ring', prefix: 'SRING' },
    { value: 'BRACELET', label: 'Silver Bracelet', defaultName: '925 Sterling Silver Chain Bracelet', prefix: 'SBRC' },
    { value: 'OTHER', label: 'Other Silver Article', defaultName: 'Finished Silver Jewellery Article', prefix: 'SJWL' },
  ],
  DIAMOND: [
    { value: 'RING', label: 'Diamond Ring', defaultName: 'Solitaire Diamond Engagement Ring', prefix: 'DRING' },
    { value: 'NECKLACE', label: 'Diamond Necklace', defaultName: 'Royal Floral Diamond Necklace', prefix: 'DNK' },
    { value: 'EARRINGS', label: 'Diamond Earrings', defaultName: 'Diamond Cluster Drop Earrings', prefix: 'DEAR' },
    { value: 'BRACELET', label: 'Diamond Bracelet', defaultName: 'Tennis Diamond Line Bracelet', prefix: 'DBRC' },
    { value: 'PENDANT', label: 'Diamond Pendant', defaultName: 'Classic Solitaire Diamond Pendant', prefix: 'DPND' },
    { value: 'BANGLES', label: 'Diamond Bangles', defaultName: 'Eternity Diamond Bangle Pair', prefix: 'DBGL' },
    { value: 'CHAIN', label: 'Diamond Chain', defaultName: 'Diamond Link Italian Chain', prefix: 'DCHN' },
    { value: 'OTHER', label: 'Other Diamond Jewellery', defaultName: 'Finished Diamond Jewellery Article', prefix: 'DJWL' },
  ],
  PLATINUM: [
    { value: 'RING', label: 'Platinum Ring', defaultName: '950 Platinum Love Band Ring', prefix: 'PRING' },
    { value: 'CHAIN', label: 'Platinum Chain', defaultName: '950 Platinum Cable Chain', prefix: 'PCHN' },
    { value: 'BRACELET', label: 'Platinum Bracelet', defaultName: '950 Platinum Link Bracelet', prefix: 'PBRC' },
    { value: 'OTHER', label: 'Other Platinum Article', defaultName: 'Finished Platinum Jewellery Article', prefix: 'PJWL' },
  ],
}

const PURITIES: Record<MetalCategory, string[]> = {
  GOLD: ['22K (916)', '18K (750)', '14K (585)', '24K (999)', '9K (375)'],
  SILVER: ['925 Sterling', '999 Fine', '900 Silver', '800 Silver'],
  DIAMOND: ['18K (750)', '14K (585)', '950 Platinum', '22K (916)'],
  PLATINUM: ['950 Platinum', '900 Platinum'],
}

const DIAMOND_QUALITIES = [
  'EF-VVS (Superior Brilliance)',
  'GH-VS (High Commercial)',
  'IJ-SI (Commercial Range)',
  'DEF-IF (Collection Grade)',
  'F-VVS1 (Ideal Solitaire)',
  'G-VS2 (Classic Fine)',
  'Custom Mix Grade',
]

const CERT_ISSUERS = ['IGI', 'GIA', 'SGL', 'HRD', 'IN_HOUSE', 'NONE']

const cardStyle: React.CSSProperties = {
  background: 'var(--color-card, #1e293b)',
  border: '1px solid var(--color-border)',
  borderRadius: 8,
  padding: 20,
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  height: 36,
  fontSize: 13,
  padding: '0 12px',
  borderRadius: 6,
  border: '1px solid var(--color-border)',
  background: 'var(--color-input, #0f172a)',
  color: 'inherit',
  outline: 'none',
}

const labelStyle: React.CSSProperties = {
  fontSize: 12,
  fontWeight: 600,
  display: 'block',
  marginBottom: 6,
  color: 'var(--color-foreground)',
}

export function ReadyMadeJewelleryStockEntryForm({
  initialMetal = 'GOLD',
  initialProductId,
  lockMetal = false,
  allowedMetals,
  onSuccess,
  onCancel,
}: ReadyMadeJewelleryStockEntryFormProps) {
  const visibleMetalTabs = useMemo(() => {
    if (!allowedMetals || allowedMetals.length === 0) return METAL_TABS
    return METAL_TABS.filter((tab) => allowedMetals.includes(tab.id))
  }, [allowedMetals])

  const initialSelected = useMemo<MetalCategory>(() => {
    if (allowedMetals && allowedMetals.length > 0) {
      if (allowedMetals.includes(initialMetal)) return initialMetal
      return allowedMetals[0]!
    }
    return initialMetal
  }, [allowedMetals, initialMetal])

  // ─── Metal Selection ────────────────────────────────────────────────────────
  const [selectedMetal, setSelectedMetal] = useState<MetalCategory>(initialSelected)

  useEffect(() => {
    if (allowedMetals && allowedMetals.length > 0 && !allowedMetals.includes(selectedMetal)) {
      const fallback = allowedMetals[0]!
      setSelectedMetal(fallback)
      resetDefaultsForMetal(fallback)
    }
  }, [allowedMetals, selectedMetal])

  // ─── Mode: Catalog vs Custom Design ─────────────────────────────────────────
  const [entryMode, setEntryMode] = useState<'NEW_DESIGN' | 'CATALOG'>(initialProductId ? 'CATALOG' : 'NEW_DESIGN')
  const [selectedCatalogProductId, setSelectedCatalogProductId] = useState<string>(initialProductId || '')
  const [viewingMasterProduct, setViewingMasterProduct] = useState<Product | null>(null)
  const [editingMasterProduct, setEditingMasterProduct] = useState<Product | null>(null)

  // ─── Article & Basic Specs ──────────────────────────────────────────────────
  const [productType, setProductType] = useState('RING')
  const [sku, setSku] = useState('')
  const [name, setName] = useState('')
  const [designName, setDesignName] = useState('')
  const [brand, setBrand] = useState('JewelOS Signature')
  const [description, setDescription] = useState('')

  // ─── Metal & Weights ────────────────────────────────────────────────────────
  const [purity, setPurity] = useState('22K (916)')
  const [grossWeight, setGrossWeight] = useState('5.500')
  const [stoneWeight, setStoneWeight] = useState('0.300')
  const [netWeight, setNetWeight] = useState('5.200')

  // ─── Diamond Specifics (when active or studded) ─────────────────────────────
  const [diamondCarat, setDiamondCarat] = useState('0.000')
  const [diamondStoneCount, setDiamondStoneCount] = useState('0')
  const [diamondQuality, setDiamondQuality] = useState('EF-VVS (Superior Brilliance)')
  const [certificateIssuer, setCertificateIssuer] = useState('NONE')
  const [certificateNumber, setCertificateNumber] = useState('')
  const [certificateDate, setCertificateDate] = useState('')

  // ─── Gold / Silver Hallmarking & Making Charges ─────────────────────────────
  const [huid, setHuid] = useState('')
  const [makingCharge, setMakingCharge] = useState('650')
  const [makingChargeType, setMakingChargeType] = useState<'PER_GRAM' | 'FIXED' | 'PERCENTAGE'>('PER_GRAM')
  const [labourCharge, setLabourCharge] = useState('0')
  const [wastagePercent, setWastagePercent] = useState('2.0')
  const [taxRate, setTaxRate] = useState('3')

  // ─── Supplier & Purchasing ──────────────────────────────────────────────────
  const [supplierId, setSupplierId] = useState('')
  const [supplierName, setSupplierName] = useState('')
  const [purchaseInvoiceNo, setPurchaseInvoiceNo] = useState('')
  const [purchaseDate, setPurchaseDate] = useState(() => new Date().toISOString().split('T')[0])
  const [purchaseReference, setPurchaseReference] = useState('')
  const [warehouseId, setWarehouseId] = useState('')

  // ─── Quantity & Pricing ─────────────────────────────────────────────────────
  const [quantity, setQuantity] = useState('1')
  const [unitCost, setUnitCost] = useState('40000')
  const [markupPercent, setMarkupPercent] = useState('20')
  const [sellingPrice, setSellingPrice] = useState('48000')
  const [notes, setNotes] = useState('')

  // ─── UI & Submission State ──────────────────────────────────────────────────
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [createdBatch, setCreatedBatch] = useState<any | null>(null)
  const [printTagTarget, setPrintTagTarget] = useState<any | null>(null)

  const queryClient = useQueryClient()

  // ─── Remote Queries ─────────────────────────────────────────────────────────
  const { data: suppliers = [], refetch: refetchSuppliers } = useQuery({
    queryKey: ['active-suppliers-dropdown'],
    queryFn: () => supplierApi.list({ limit: '1000' } as any),
  })

  const { data: warehouses = [], refetch: refetchWarehouses } = useQuery({
    queryKey: ['active-warehouses-dropdown'],
    queryFn: async () => {
      try {
        const res = await warehouseApi.list({ branchId: 'all' })
        if (Array.isArray(res) && res.length > 0) return res
      } catch {
        // Fallback to default list without branch filter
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

  // Fetch all master catalog products (all 49 finished products)
  const { data: catalogProductsResponse, isLoading: isLoadingCatalog, isError: isErrorCatalog, refetch: refetchCatalogProducts } = useQuery({
    queryKey: ['products', 'catalog-ready-made-all'],
    queryFn: async () => {
      if (typeof productApi?.getProducts !== 'function') {
        return { items: [], meta: { page: 1, limit: 500, total: 0, totalPages: 1 } }
      }
      try {
        const res = await productApi.getProducts({ page: 1, limit: 500, masterType: 'PRODUCT' })
        if (res.items && res.items.length > 0) return res
      } catch (err) {
        console.warn('Failed to fetch master catalog products with masterType=PRODUCT:', err)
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
        console.warn('Failed to fetch fallback catalog products:', err2)
      }
      return { items: [], meta: { page: 1, limit: 500, total: 0, totalPages: 1 } }
    },
    staleTime: 5_000,
  })

  // Extract products from response with fallback to any queryClient cached products from Product Master page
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

  // Auto-select catalog product if initialProductId is passed
  useEffect(() => {
    if (initialProductId && catalogProducts.length > 0 && !selectedCatalogProductId) {
      const match = catalogProducts.find((p) => p.id === initialProductId)
      if (match) {
        setSelectedCatalogProductId(match.id)
        applyCatalogProduct(match)
      }
    }
  }, [initialProductId, catalogProducts, selectedCatalogProductId])

  // ─── Catalog Search & Filter State ──────────────────────────────────────────
  const [catalogSearchTerm, setCatalogSearchTerm] = useState('')
  const [filterCatalogByMetal, setFilterCatalogByMetal] = useState(false)

  const displayedCatalogProducts = useMemo(() => {
    let list = catalogProducts
    if (filterCatalogByMetal && selectedMetal) {
      list = list.filter((p) => {
        if (!p.metalType) return true
        return p.metalType.toUpperCase() === selectedMetal.toUpperCase()
      })
    }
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
  }, [catalogProducts, filterCatalogByMetal, selectedMetal, catalogSearchTerm])

  // ─── Quick Create Supplier Modal State ──────────────────────────────────────
  const [showCreateSupplierModal, setShowCreateSupplierModal] = useState(false)
  const [newSupplierName, setNewSupplierName] = useState('')
  const [newSupplierPhone, setNewSupplierPhone] = useState('')
  const [newSupplierBusiness, setNewSupplierBusiness] = useState('')
  const [newSupplierContact, setNewSupplierContact] = useState('')
  const [newSupplierGstin, setNewSupplierGstin] = useState('')
  const [newSupplierCity, setNewSupplierCity] = useState('')
  const [newSupplierType, setNewSupplierType] = useState('WHOLESALER')
  const [savingSupplier, setSavingSupplier] = useState(false)

  // ─── Quick Create Warehouse Modal State ─────────────────────────────────────
  const [showCreateWarehouseModal, setShowCreateWarehouseModal] = useState(false)
  const [newWarehouseName, setNewWarehouseName] = useState('')
  const [newWarehouseDesc, setNewWarehouseDesc] = useState('')
  const [savingWarehouse, setSavingWarehouse] = useState(false)

  const { data: recentReceipts = [], refetch: refetchRecent } = useQuery({
    queryKey: ['recent-ready-made-jewellery-receipts', selectedMetal],
    queryFn: () => inventoryApi.listReadyMadeJewellery({ metalType: selectedMetal, limit: '8' }),
  })

  // ─── Initialize Defaults for Current Metal ──────────────────────────────────
  const resetDefaultsForMetal = (metal: MetalCategory) => {
    const articles = ARTICLE_TYPES[metal] || ARTICLE_TYPES.GOLD
    const firstArticle = articles[0]
    setProductType(firstArticle.value)
    setName(firstArticle.defaultName)
    setDesignName(firstArticle.defaultName)
    setSku(`${firstArticle.prefix}-${Math.floor(100000 + Math.random() * 900000)}`)

    const purities = PURITIES[metal] || PURITIES.GOLD
    setPurity(purities[0])

    if (metal === 'GOLD') {
      setGrossWeight('5.500')
      setStoneWeight('0.300')
      setNetWeight('5.200')
      setMakingCharge('650')
      setMakingChargeType('PER_GRAM')
      setWastagePercent('2.0')
      setDiamondCarat('0.000')
      setDiamondStoneCount('0')
      setCertificateIssuer('NONE')
      setUnitCost('38000')
      setSellingPrice('45600')
      setDescription('Finished 22K Gold Jewellery article received from supplier.')
    } else if (metal === 'SILVER') {
      setGrossWeight('45.000')
      setStoneWeight('0.000')
      setNetWeight('45.000')
      setMakingCharge('25')
      setMakingChargeType('PER_GRAM')
      setWastagePercent('1.5')
      setDiamondCarat('0.000')
      setDiamondStoneCount('0')
      setCertificateIssuer('NONE')
      setUnitCost('4500')
      setSellingPrice('5850')
      setDescription('Hallmarked 925 Sterling Silver article received from supplier.')
    } else if (metal === 'DIAMOND') {
      setGrossWeight('5.500')
      setStoneWeight('0.500')
      setNetWeight('5.000')
      setMakingCharge('4500')
      setMakingChargeType('FIXED')
      setWastagePercent('2.5')
      setDiamondCarat('2.500')
      setDiamondStoneCount('25')
      setDiamondQuality('EF-VVS (Superior Brilliance)')
      setCertificateIssuer('IGI')
      setUnitCost('120000')
      setSellingPrice('156000')
      setDescription('Handcrafted finished diamond jewellery piece with certified stones.')
    } else if (metal === 'PLATINUM') {
      setGrossWeight('8.500')
      setStoneWeight('0.000')
      setNetWeight('8.500')
      setMakingCharge('900')
      setMakingChargeType('PER_GRAM')
      setWastagePercent('3.0')
      setDiamondCarat('0.000')
      setDiamondStoneCount('0')
      setCertificateIssuer('NONE')
      setUnitCost('35000')
      setSellingPrice('45500')
      setDescription('Finished 950 Platinum article received from supplier.')
    }
  }

  useEffect(() => {
    if (!initialProductId) {
      resetDefaultsForMetal(selectedMetal)
    }
  }, [selectedMetal])

  // ─── Handle Initial Product ID Preload ──────────────────────────────────────
  useEffect(() => {
    if (initialProductId && catalogProducts.length > 0) {
      const match = catalogProducts.find((p) => p.id === initialProductId)
      if (match) {
        applyCatalogProduct(match)
      }
    }
  }, [initialProductId, catalogProducts])

  // ─── Article Type Change Handler ────────────────────────────────────────────
  const handleProductTypeChange = (type: string) => {
    setProductType(type)
    const articles = ARTICLE_TYPES[selectedMetal] || ARTICLE_TYPES.GOLD
    const found = articles.find((a) => a.value === type) || articles[0]
    setSku(`${found.prefix}-${Math.floor(100000 + Math.random() * 900000)}`)
    setName(found.defaultName)
    setDesignName(found.defaultName)
  }

  // ─── Weight Auto-Balancing ──────────────────────────────────────────────────
  const handleGrossChange = (val: string) => {
    setGrossWeight(val)
    const g = parseFloat(val) || 0
    const s = parseFloat(stoneWeight) || 0
    if (g >= s) {
      setNetWeight((g - s).toFixed(3))
    }
  }

  const handleStoneChange = (val: string) => {
    setStoneWeight(val)
    const g = parseFloat(grossWeight) || 0
    const s = parseFloat(val) || 0
    if (g >= s) {
      setNetWeight((g - s).toFixed(3))
    }
  }

  const handleNetChange = (val: string) => {
    setNetWeight(val)
    const n = parseFloat(val) || 0
    const s = parseFloat(stoneWeight) || 0
    setGrossWeight((n + s).toFixed(3))
  }

  // ─── Price & Markup Calculator ──────────────────────────────────────────────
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

  const applyMarkupPreset = (pct: number) => {
    setMarkupPercent(pct.toString())
    const c = parseFloat(unitCost) || 0
    setSellingPrice(Math.round(c * (1 + pct / 100)).toString())
  }

  const pricingMetrics = useMemo(() => {
    const qty = parseInt(quantity, 10) || 1
    const cost = parseFloat(unitCost) || 0
    const price = parseFloat(sellingPrice) || 0
    const net = parseFloat(netWeight) || 0

    const totalCost = qty * cost
    const totalValuation = qty * price
    const grossMargin = totalValuation - totalCost
    const marginPercent = price > 0 ? (((price - cost) / price) * 100).toFixed(1) : '0'

    const costPerGram = net > 0 ? (cost / net).toFixed(2) : null
    const retailPerGram = net > 0 ? (price / net).toFixed(2) : null

    return {
      qty,
      cost,
      price,
      totalCost,
      totalValuation,
      grossMargin,
      marginPercent,
      costPerGram,
      retailPerGram,
    }
  }, [quantity, unitCost, sellingPrice, netWeight])

  // ─── Quick Create Handlers ──────────────────────────────────────────────────
  const handleCreateSupplier = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newSupplierName.trim()) {
      toast.error('Supplier name is required.')
      return
    }
    if (!newSupplierPhone.trim() || newSupplierPhone.trim().length < 8) {
      toast.error('A valid phone number (at least 8 digits) is required.')
      return
    }

    setSavingSupplier(true)
    try {
      const created = await supplierApi.create({
        name: newSupplierName.trim(),
        phone: newSupplierPhone.trim(),
        businessName: newSupplierBusiness.trim() || undefined,
        contactPerson: newSupplierContact.trim() || undefined,
        gstin: newSupplierGstin.trim().toUpperCase() || undefined,
        city: newSupplierCity.trim() || undefined,
        supplierType: newSupplierType,
        status: 'ACTIVE',
      })

      setSupplierId(created.id)
      setSupplierName(created.name)
      setShowCreateSupplierModal(false)
      setNewSupplierName('')
      setNewSupplierPhone('')
      setNewSupplierBusiness('')
      setNewSupplierContact('')
      setNewSupplierGstin('')
      setNewSupplierCity('')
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

  const handleCloseSupplierModal = () => {
    if (savingSupplier) return
    setShowCreateSupplierModal(false)
    if (supplierId === '__CREATE_NEW__') {
      setSupplierId('')
    }
  }

  const handleCloseWarehouseModal = () => {
    if (savingWarehouse) return
    setShowCreateWarehouseModal(false)
    if (warehouseId === '__CREATE_NEW__') {
      setWarehouseId('')
    }
  }

  // ─── Catalog Selection ──────────────────────────────────────────────────────
  const applyCatalogProduct = (p: Product) => {
    setSelectedCatalogProductId(p.id)
    if (p.sku) setSku(p.sku)
    setName(p.name)
    setDesignName(p.collection || p.name)
    if (p.brand) setBrand(p.brand)
    if (p.description) setDescription(p.description)
    if (p.productType) setProductType(p.productType)
    if (p.metalType) {
      const metalKey = p.metalType.toUpperCase() as MetalCategory
      if (METAL_TABS.some((t) => t.id === metalKey)) {
        setSelectedMetal(metalKey)
      }
    }
    if (p.purity) setPurity(p.purity)
    setGrossWeight(Number(p.grossWeight || 0).toFixed(3))
    setNetWeight(Number(p.netWeight || 0).toFixed(3))
    setStoneWeight(Number(p.stoneWeight || 0).toFixed(3))
    if (p.makingCharge) setMakingCharge(p.makingCharge.toString())
    if (p.makingChargeType) setMakingChargeType(p.makingChargeType as any)
    if (p.wastagePercent) setWastagePercent(p.wastagePercent.toString())
    if (p.taxRate !== undefined && p.taxRate !== null) setTaxRate(p.taxRate.toString())
    if (p.costPrice && Number(p.costPrice) > 0) {
      setUnitCost(p.costPrice.toString())
      if (p.sellingPrice && Number(p.sellingPrice) > 0) {
        setSellingPrice(p.sellingPrice.toString())
        const m = (((Number(p.sellingPrice) - Number(p.costPrice)) / Number(p.costPrice)) * 100).toFixed(1)
        setMarkupPercent(m)
      } else {
        const m = parseFloat(markupPercent) || 20
        setSellingPrice(Math.round(Number(p.costPrice) * (1 + m / 100)).toString())
      }
    } else if (p.sellingPrice && Number(p.sellingPrice) > 0) {
      setSellingPrice(p.sellingPrice.toString())
      const c = parseFloat(unitCost) || 0
      if (c > 0) {
        const m = (((Number(p.sellingPrice) - c) / c) * 100).toFixed(1)
        setMarkupPercent(m)
      }
    }
    if (p.diamondCarat) setDiamondCarat(p.diamondCarat.toString())
    if (p.certificateIssuer) setCertificateIssuer(p.certificateIssuer)
    if (p.certificateNumber) setCertificateNumber(p.certificateNumber)
    setSku(p.sku || '')
  }

  // ─── Submission Handler ─────────────────────────────────────────────────────
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    // Validations
    const gross = parseFloat(grossWeight) || 0
    const net = parseFloat(netWeight) || 0
    const stone = parseFloat(stoneWeight) || 0
    const qty = parseInt(quantity, 10) || 1
    const cost = parseFloat(unitCost) || 0
    const price = parseFloat(sellingPrice) || 0

    if (entryMode === 'CATALOG' && !selectedCatalogProductId) {
      setError('Please choose a product from the existing Product Master catalog, or switch to "New Supplier Design".')
      return
    }

    if (!name.trim()) {
      setError('Please provide a jewellery product name.')
      return
    }
    if (gross <= 0) {
      setError('Gross weight must be greater than zero.')
      return
    }
    if (net <= 0) {
      setError('Net weight must be greater than zero.')
      return
    }
    if (net > gross) {
      setError('Net weight cannot exceed gross weight.')
      return
    }
    if (qty <= 0) {
      setError('Quantity received must be at least 1.')
      return
    }
    if (cost <= 0) {
      setError('Unit cost price must be greater than 0.')
      return
    }

    if (huid && huid.trim().length !== 6) {
      setError('Hallmark Unique Identification (HUID) must be exactly 6 alphanumeric characters.')
      return
    }

    setSaving(true)
    try {
      const payload = {
        productId: entryMode === 'CATALOG' && selectedCatalogProductId ? selectedCatalogProductId : undefined,
        sku: sku.trim() || undefined,
        productCategory: `${selectedMetal.charAt(0) + selectedMetal.slice(1).toLowerCase()} Jewellery`,
        productType: 'JEWELLERY',
        name: name.trim(),
        designName: designName.trim() || name.trim(),
        brand: brand.trim() || undefined,
        description: description.trim() || undefined,
        metalType: selectedMetal,
        purity,
        grossWeight: gross,
        netWeight: net,
        stoneWeight: stone > 0 ? stone : undefined,
        diamondCarat: parseFloat(diamondCarat) || 0,
        diamondStoneCount: parseInt(diamondStoneCount, 10) || 0,
        diamondQuality: selectedMetal === 'DIAMOND' ? diamondQuality : undefined,
        certificateIssuer: certificateIssuer !== 'NONE' ? certificateIssuer : undefined,
        certificateNumber: certificateNumber.trim() || undefined,
        certificateDate: certificateDate || undefined,
        huid: huid.trim().toUpperCase() || undefined,
        makingCharge: parseFloat(makingCharge) || 0,
        makingChargeType,
        labourCharge: parseFloat(labourCharge) || 0,
        wastagePercent: parseFloat(wastagePercent) || 0,
        taxRate: parseFloat(taxRate) || 3,
        supplierId: supplierId || undefined,
        supplierName: suppliers.find((s: any) => s.id === supplierId)?.name || supplierName.trim() || undefined,
        purchaseInvoiceNo: purchaseInvoiceNo.trim() || undefined,
        purchaseDate,
        purchaseReference: purchaseReference.trim() || undefined,
        warehouseId: warehouseId || undefined,
        quantity: qty,
        unitCost: cost,
        totalCost: cost * qty,
        sellingPrice: price,
        retailSellingPrice: price,
        sellingPriceMarkupPercent: parseFloat(markupPercent) || 0,
        notes: notes.trim() || undefined,
      }

      const result = await inventoryApi.createReadyMadeJewellery(payload)
      setCreatedBatch(result)
      toast.success(result.message || `Successfully received ${qty} finished piece(s) into stock!`)
      refetchRecent()

      if (onSuccess) {
        onSuccess(result)
      }
    } catch (err: any) {
      console.error('[ReadyMadeJewellery] Inward error:', err)
      setError(err?.message || 'Failed to complete stock inward. Please review your entries.')
      toast.error(err?.message || 'Stock Inward Failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* ─── Header & Metal Tabs ─────────────────────────────────────────────── */}
      <div
        style={{
          ...cardStyle,
          padding: '16px 20px',
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
          background: 'linear-gradient(135deg, rgba(30,41,59,0.95), rgba(15,23,42,0.95))',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 22 }}>✨</span>
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, letterSpacing: '-0.01em' }}>
                Ready-Made Finished Jewellery Inward
              </h2>
            </div>
            <p style={{ margin: '4px 0 0', fontSize: 12.5, color: 'var(--color-muted-foreground)' }}>
              Direct supplier stock entry for finished goods. Generates active inventory, sequential barcodes (JWL-XXXXXX), and sellable POS tags instantly.
            </p>
          </div>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '4px 10px',
                borderRadius: 999,
                fontSize: 11.5,
                fontWeight: 600,
                background: 'rgba(34, 197, 94, 0.15)',
                color: '#22c55e',
                border: '1px solid rgba(34, 197, 94, 0.3)',
              }}
            >
              <CheckCircle2 size={13} /> Direct POS Eligible (No Production Order)
            </span>
          </div>
        </div>

        {/* Metal Category Pills */}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {visibleMetalTabs.map((tab) => {
            const isSelected = selectedMetal === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                disabled={lockMetal && tab.id !== initialMetal}
                onClick={() => {
                  setSelectedMetal(tab.id)
                  resetDefaultsForMetal(tab.id)
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 16px',
                  borderRadius: 8,
                  fontSize: 13,
                  fontWeight: isSelected ? 700 : 500,
                  cursor: lockMetal && tab.id !== initialMetal ? 'not-allowed' : 'pointer',
                  border: isSelected ? `2px solid ${tab.color}` : '1px solid var(--color-border)',
                  background: isSelected ? `${tab.color}22` : 'var(--color-input, #0f172a)',
                  color: isSelected ? tab.color : 'var(--color-muted-foreground)',
                  transition: 'all 0.15s ease',
                  opacity: lockMetal && tab.id !== initialMetal ? 0.4 : 1,
                }}
              >
                <span>{tab.icon}</span>
                <span>{tab.label}</span>
                {isSelected && <Check size={14} style={{ strokeWidth: 3 }} />}
              </button>
            )
          })}
        </div>

        {/* Notice for Diamond Jewellery Module Separation */}
        {allowedMetals && !allowedMetals.includes('DIAMOND') && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'color-mix(in srgb, #38bdf8 8%, transparent)',
              border: '1px solid color-mix(in srgb, #38bdf8 25%, transparent)',
              borderRadius: 6,
              padding: '8px 14px',
              fontSize: 12,
              color: 'var(--color-foreground)',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 16 }}>💎</span>
              <span>
                <strong>Finished Diamond Jewellery</strong> is registered and managed exclusively in the <strong>Diamond & Gemstones</strong> module.
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                onCancel?.()
                window.location.href = '/stones?tab=entry'
              }}
              className="btn btn-secondary btn-sm"
              style={{
                padding: '4px 10px',
                fontSize: 11.5,
                fontWeight: 600,
                borderColor: '#38bdf8',
                color: '#0284c7',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                cursor: 'pointer',
              }}
            >
              Go to Diamond Stock Entry <ArrowRight size={12} />
            </button>
          </div>
        )}
      </div>

      {/* ─── Mode Switch: Catalog vs Custom ──────────────────────────────────── */}
      <div style={{ display: 'flex', gap: 12 }}>
        <button
          type="button"
          onClick={() => {
            setEntryMode('NEW_DESIGN')
            setSelectedCatalogProductId('')
            resetDefaultsForMetal(selectedMetal)
          }}
          style={{
            flex: 1,
            padding: '12px 16px',
            borderRadius: 8,
            fontSize: 13,
            fontWeight: 600,
            cursor: 'pointer',
            border: entryMode === 'NEW_DESIGN' ? '2px solid hsl(var(--primary))' : '1px solid var(--color-border)',
            background: entryMode === 'NEW_DESIGN' ? 'hsl(var(--primary) / 0.12)' : 'var(--color-card)',
            color: entryMode === 'NEW_DESIGN' ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
          }}
        >
          <Sparkles size={16} />
          <span>New Supplier Design (Auto-link Product Master)</span>
        </button>

        <button
          type="button"
          onClick={() => setEntryMode('CATALOG')}
          style={{
            flex: 1,
            padding: '12px 16px',
            borderRadius: 8,
            fontSize: 13,
            fontWeight: 600,
            cursor: 'pointer',
            border: entryMode === 'CATALOG' ? '2px solid hsl(var(--primary))' : '1px solid var(--color-border)',
            background: entryMode === 'CATALOG' ? 'hsl(var(--primary) / 0.12)' : 'var(--color-card)',
            color: entryMode === 'CATALOG' ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
          }}
        >
          <Layers size={16} />
          <span>Select from Existing Product Master Catalog {isLoadingCatalog ? '(Loading...)' : `(${catalogProducts.length} items)`}</span>
        </button>
      </div>

      {/* ─── Catalog Picker Dropdown (when CATALOG mode active) ────────────────── */}
      {entryMode === 'CATALOG' && (
        <div style={{ ...cardStyle, background: 'hsl(var(--primary) / 0.05)', borderColor: 'hsl(var(--primary) / 0.3)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 8 }}>
            <label style={{ ...labelStyle, color: 'hsl(var(--primary))', margin: 0, fontWeight: 700 }}>
              Choose Product from Master Catalog ({catalogProducts.length} Items Available)
            </label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, cursor: 'pointer', color: 'var(--color-muted-foreground)' }}>
                <input
                  type="checkbox"
                  checked={filterCatalogByMetal}
                  onChange={(e) => setFilterCatalogByMetal(e.target.checked)}
                  style={{ cursor: 'pointer' }}
                />
                <span>Filter to {selectedMetal} items only</span>
              </label>
              <button
                type="button"
                onClick={() => refetchCatalogProducts()}
                className="btn btn-secondary btn-sm"
                style={{ padding: '3px 8px', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                title="Reload products from Product Master"
              >
                <RotateCcw size={12} /> Reload ({catalogProducts.length})
              </button>
            </div>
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
            id="catalog-product-selector"
            aria-label="Choose Product from Master Catalog"
            value={selectedCatalogProductId}
            onChange={(e) => {
              const prod = catalogProducts.find((p) => p.id === e.target.value)
              if (prod) applyCatalogProduct(prod)
            }}
            style={{ ...inputStyle, height: 42, fontSize: 13.5 }}
          >
            {isLoadingCatalog ? (
              <option value="">-- Loading master catalog products... --</option>
            ) : (
              <option value="">
                -- Select Catalog Product to Receive ({displayedCatalogProducts.length} items available) --
              </option>
            )}
            {displayedCatalogProducts.map((p) => (
              <option key={p.id} value={p.id}>
                {p.sku} — {p.name} {p.metalType ? `[${p.metalType}]` : ''} ({p.purity || 'Standard'}, Gross: {Number(p.grossWeight || 0).toFixed(2)}g, Selling: ₹{Number(p.sellingPrice || 0).toLocaleString('en-IN')})
              </option>
            ))}
          </select>

          {displayedCatalogProducts.length === 0 && (
            <div style={{ margin: '8px 0 0', fontSize: 12, color: 'var(--color-muted-foreground)', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span>
                {catalogProducts.length === 0
                  ? 'No master catalog products found.'
                  : `No catalog products matched your search or filter. Uncheck "Filter to ${selectedMetal} items only" or clear search to browse all ${catalogProducts.length} products.`}
              </span>
              <button
                type="button"
                onClick={() => {
                  setFilterCatalogByMetal(false)
                  setCatalogSearchTerm('')
                  refetchCatalogProducts()
                }}
                style={{ background: 'none', border: 'none', color: 'hsl(var(--primary))', textDecoration: 'underline', cursor: 'pointer', padding: 0, fontSize: 12 }}
              >
                Show all products
              </button>
            </div>
          )}

          <p style={{ margin: '6px 0 0', fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>
            Selecting a catalog item pre-populates name, category, purity, and standard weights. You can fine-tune actual received weight and supplier invoice details below.
          </p>

          {selectedCatalogProductId && (
            <div style={{ marginTop: 10, padding: '12px 14px', borderRadius: 8, background: 'hsl(var(--primary) / 0.1)', border: '1px solid hsl(var(--primary) / 0.25)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, fontSize: 12, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ color: 'hsl(var(--primary))', fontWeight: 700 }}>Linked Product Master:</span>
                  <span style={{ fontWeight: 600 }}>{name} (SKU: {sku})</span>
                </div>
                <span style={{ color: 'var(--color-muted-foreground)', fontSize: 11.5 }}>
                  Gross: {grossWeight}g | Net: {netWeight}g | Purity: {purity} | Unit Cost: ₹{Number(unitCost || 0).toLocaleString('en-IN')} | Selling Price: ₹{Number(sellingPrice || 0).toLocaleString('en-IN')}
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

      {/* ─── Main Form Grid ──────────────────────────────────────────────────── */}
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        {/* Error Alert */}
        {error && (
          <div
            style={{
              padding: '12px 16px',
              borderRadius: 6,
              background: 'rgba(239, 68, 68, 0.15)',
              border: '1px solid rgba(239, 68, 68, 0.4)',
              color: '#ef4444',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              fontSize: 13,
            }}
          >
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        {/* Section 1: Product & Article Specifications */}
        <div style={cardStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
            <Tag size={17} style={{ color: 'hsl(var(--primary))' }} />
            <h3 style={{ margin: 0, fontSize: 14.5, fontWeight: 600 }}>
              1. {selectedMetal} Article Information
            </h3>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
            {/* Article Type */}
            <div>
              <label style={labelStyle}>Article Type *</label>
              <select
                value={productType}
                onChange={(e) => handleProductTypeChange(e.target.value)}
                style={inputStyle}
              >
                {(ARTICLE_TYPES[selectedMetal] || ARTICLE_TYPES.GOLD).map((art) => (
                  <option key={art.value} value={art.value}>
                    {art.label}
                  </option>
                ))}
              </select>
            </div>

            {/* SKU / Design Code */}
            <div>
              <label style={labelStyle}>
                {entryMode === 'CATALOG' ? 'Product Master SKU (Design Code)' : 'Item Code / SKU Prefix *'}
              </label>
              <input
                type="text"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="e.g. GRING-100293"
                readOnly={entryMode === 'CATALOG'}
                style={{
                  ...inputStyle,
                  ...(entryMode === 'CATALOG'
                    ? { background: 'hsl(var(--muted) / 0.5)', cursor: 'not-allowed', color: 'hsl(var(--foreground))' }
                    : {}),
                }}
                required
              />
              {entryMode === 'CATALOG' && (
                <span style={{ fontSize: 11, color: 'hsl(var(--primary))', marginTop: 4, display: 'block' }}>
                  ✓ Reusing Product Master SKU. Physical piece barcodes (JWL-XXXXXX) will be generated uniquely.
                </span>
              )}
            </div>

            {/* Product Name */}
            <div style={{ gridColumn: 'span 2' }}>
              <label style={labelStyle}>Product Name *</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. 22K Traditional Gold Temple Choker"
                style={inputStyle}
                required
              />
            </div>

            {/* Design / Collection */}
            <div>
              <label style={labelStyle}>Design / Collection</label>
              <input
                type="text"
                value={designName}
                onChange={(e) => setDesignName(e.target.value)}
                placeholder="e.g. Royal Rajwada Series"
                style={inputStyle}
              />
            </div>

            {/* Brand / Label */}
            <div>
              <label style={labelStyle}>Brand / Label</label>
              <input
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="JewelOS Signature"
                style={inputStyle}
              />
            </div>
          </div>
        </div>

        {/* Section 2: Metal, Purity, Weights & Hallmarking */}
        <div style={cardStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
            <Scale size={17} style={{ color: 'hsl(var(--primary))' }} />
            <h3 style={{ margin: 0, fontSize: 14.5, fontWeight: 600 }}>
              2. Metal Purity, Weights & Hallmarking
            </h3>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}>
            {/* Purity */}
            <div>
              <label style={labelStyle}>Purity Standard *</label>
              <select
                value={purity}
                onChange={(e) => setPurity(e.target.value)}
                style={inputStyle}
              >
                {(PURITIES[selectedMetal] || PURITIES.GOLD).map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            {/* Gross Weight */}
            <div>
              <label style={labelStyle}>Gross Weight (g) *</label>
              <input
                type="number"
                step="0.001"
                min="0.001"
                value={grossWeight}
                onChange={(e) => handleGrossChange(e.target.value)}
                style={inputStyle}
                required
              />
            </div>

            {/* Stone / Enamel Weight */}
            <div>
              <label style={labelStyle}>Stone / Bead Weight (g)</label>
              <input
                type="number"
                step="0.001"
                min="0"
                value={stoneWeight}
                onChange={(e) => handleStoneChange(e.target.value)}
                style={inputStyle}
              />
            </div>

            {/* Net Weight */}
            <div>
              <label style={{ ...labelStyle, color: 'hsl(var(--primary))' }}>Net Metal Weight (g) *</label>
              <input
                type="number"
                step="0.001"
                min="0.001"
                value={netWeight}
                onChange={(e) => handleNetChange(e.target.value)}
                style={{ ...inputStyle, borderColor: 'hsl(var(--primary) / 0.5)', fontWeight: 600 }}
                required
              />
            </div>

            {/* Hallmarking HUID */}
            <div>
              <label style={labelStyle}>Hallmarking HUID (6-digit)</label>
              <input
                type="text"
                maxLength={6}
                value={huid}
                onChange={(e) => setHuid(e.target.value.toUpperCase())}
                placeholder="e.g. AB12CD"
                style={{ ...inputStyle, letterSpacing: '0.15em', textTransform: 'uppercase' }}
              />
            </div>

            {/* Wastage % */}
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
          </div>
        </div>

        {/* Section 3: Diamond & Gemstones (Rendered conditionally for Diamond or Studded Jewellery) */}
        {(selectedMetal === 'DIAMOND' || parseFloat(diamondCarat) > 0) && (
          <div style={{ ...cardStyle, background: 'rgba(56, 189, 248, 0.04)', borderColor: 'rgba(56, 189, 248, 0.25)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
              <Gem size={17} style={{ color: '#38bdf8' }} />
              <h3 style={{ margin: 0, fontSize: 14.5, fontWeight: 600, color: '#38bdf8' }}>
                3. Diamond & Stone Specifications
              </h3>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}>
              <div>
                <label style={labelStyle}>Diamond Total Carat (ct) *</label>
                <input
                  type="number"
                  step="0.001"
                  min="0"
                  value={diamondCarat}
                  onChange={(e) => setDiamondCarat(e.target.value)}
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>Stone Pieces Count</label>
                <input
                  type="number"
                  min="0"
                  value={diamondStoneCount}
                  onChange={(e) => setDiamondStoneCount(e.target.value)}
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>Diamond Quality Grade</label>
                <select
                  value={diamondQuality}
                  onChange={(e) => setDiamondQuality(e.target.value)}
                  style={inputStyle}
                >
                  {DIAMOND_QUALITIES.map((q) => (
                    <option key={q} value={q}>
                      {q}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={labelStyle}>Certification Agency</label>
                <select
                  value={certificateIssuer}
                  onChange={(e) => setCertificateIssuer(e.target.value)}
                  style={inputStyle}
                >
                  {CERT_ISSUERS.map((iss) => (
                    <option key={iss} value={iss}>
                      {iss}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={labelStyle}>Certificate Number</label>
                <input
                  type="text"
                  value={certificateNumber}
                  onChange={(e) => setCertificateNumber(e.target.value)}
                  placeholder="e.g. IGI-5928104"
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>Certificate Date</label>
                <input
                  type="date"
                  value={certificateDate}
                  onChange={(e) => setCertificateDate(e.target.value)}
                  style={inputStyle}
                />
              </div>
            </div>
          </div>
        )}

        {/* Section 4: Supplier, Invoicing & Vault Placement */}
        <div style={cardStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
            <Truck size={17} style={{ color: 'hsl(var(--primary))' }} />
            <h3 style={{ margin: 0, fontSize: 14.5, fontWeight: 600 }}>
              4. Supplier Invoice & Vault Destination
            </h3>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
            {/* Supplier Selector */}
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
                id="ready-made-supplier-select"
                aria-label="Supplier"
                value={supplierId}
                onChange={(e) => {
                  if (e.target.value === '__CREATE_NEW__') {
                    setShowCreateSupplierModal(true)
                  } else {
                    setSupplierId(e.target.value)
                    const found = suppliers.find((s: any) => s.id === e.target.value)
                    if (found) setSupplierName(found.name || found.businessName || '')
                    else setSupplierName('')
                  }
                }}
                style={inputStyle}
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
                {suppliers.map((s: any) => (
                  <option key={s.id} value={s.id}>
                    {s.name} {s.businessName && s.businessName !== s.name ? `(${s.businessName})` : ''} {s.city ? `— ${s.city}` : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* Supplier Invoice No */}
            <div>
              <label style={labelStyle}>Supplier Invoice No</label>
              <input
                type="text"
                value={purchaseInvoiceNo}
                onChange={(e) => setPurchaseInvoiceNo(e.target.value)}
                placeholder="e.g. ZVR-INV-2026-901"
                style={inputStyle}
              />
            </div>

            {/* Purchase Date */}
            <div>
              <label style={labelStyle}>Invoice Date</label>
              <input
                type="date"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                style={inputStyle}
              />
            </div>

            {/* Destination Warehouse / Vault */}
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
                id="ready-made-warehouse-select"
                aria-label="Receiving Vault / Warehouse"
                value={warehouseId}
                onChange={(e) => {
                  if (e.target.value === '__CREATE_NEW__') {
                    setShowCreateWarehouseModal(true)
                  } else {
                    setWarehouseId(e.target.value)
                  }
                }}
                style={inputStyle}
                required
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
                {warehouses.map((w: any) => (
                  <option key={w.id} value={w.id}>
                    {w.name} {w.branch?.name ? `(${w.branch.name})` : ''} {w.code ? `[${w.code}]` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Section 5: Quantity, Costing, Retail Markup & Selling Price */}
        <div style={{ ...cardStyle, background: 'rgba(234, 179, 8, 0.04)', borderColor: 'rgba(234, 179, 8, 0.25)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, flexWrap: 'wrap', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <DollarSign size={17} style={{ color: '#eab308' }} />
              <h3 style={{ margin: 0, fontSize: 14.5, fontWeight: 600, color: '#eab308' }}>
                5. Quantity & Retail Pricing Engine
              </h3>
            </div>
            {/* Quick Markup Presets */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', fontWeight: 500 }}>Quick Markup:</span>
              {[15, 20, 22, 25, 30, 35, 40].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => applyMarkupPreset(pct)}
                  style={{
                    padding: '3px 8px',
                    borderRadius: 4,
                    fontSize: 11,
                    fontWeight: 600,
                    cursor: 'pointer',
                    border: parseFloat(markupPercent) === pct ? '1px solid #eab308' : '1px solid var(--color-border)',
                    background: parseFloat(markupPercent) === pct ? 'rgba(234, 179, 8, 0.2)' : 'var(--color-input, #0f172a)',
                    color: parseFloat(markupPercent) === pct ? '#eab308' : 'var(--color-muted-foreground)',
                  }}
                >
                  {pct}%
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}>
            {/* Quantity */}
            <div>
              <label htmlFor="ready-made-qty" style={labelStyle}>Quantity Received *</label>
              <input
                id="ready-made-qty"
                type="number"
                min="1"
                max="1000"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                style={{ ...inputStyle, fontWeight: 700 }}
                required
              />
              <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                Each piece receives a unique sequential barcode (JWL-XXXXXX).
              </span>
            </div>

            {/* Unit Cost */}
            <div>
              <label htmlFor="ready-made-unit-cost" style={labelStyle}>Supplier Unit Cost (₹) *</label>
              <input
                id="ready-made-unit-cost"
                type="number"
                min="0"
                step="any"
                value={unitCost}
                onChange={(e) => handleCostChange(e.target.value)}
                style={inputStyle}
                required
              />
            </div>

            {/* Retail Markup % */}
            <div>
              <label htmlFor="ready-made-markup" style={labelStyle}>Retail Markup (%)</label>
              <div style={{ position: 'relative' }}>
                <input
                  id="ready-made-markup"
                  type="number"
                  step="0.1"
                  value={markupPercent}
                  onChange={(e) => handleMarkupChange(e.target.value)}
                  style={inputStyle}
                />
                <Percent size={13} style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted-foreground)' }} />
              </div>
            </div>

            {/* Retail Selling Price (₹) */}
            <div>
              <label htmlFor="ready-made-selling-price" style={{ ...labelStyle, color: '#eab308', fontWeight: 700 }}>
                Retail Selling Price (₹) *
              </label>
              <input
                id="ready-made-selling-price"
                type="number"
                min="0"
                step="any"
                value={sellingPrice}
                onChange={(e) => handleSellingPriceChange(e.target.value)}
                style={{ ...inputStyle, borderColor: '#eab308', fontWeight: 700, fontSize: 14 }}
                required
              />
            </div>
          </div>

          {/* Live Valuation Summary Strip */}
          <div
            style={{
              marginTop: 14,
              padding: '12px 16px',
              borderRadius: 8,
              background: 'rgba(234, 179, 8, 0.08)',
              border: '1px solid rgba(234, 179, 8, 0.25)',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: 12,
              fontSize: 12.5,
            }}
          >
            <div>
              <span style={{ color: 'var(--color-muted-foreground)', display: 'block', fontSize: 11 }}>
                Total Consignment Cost ({pricingMetrics.qty} pcs)
              </span>
              <strong style={{ fontSize: 14, color: 'var(--color-foreground)' }}>
                ₹{pricingMetrics.totalCost.toLocaleString('en-IN')}
              </strong>
            </div>

            <div>
              <span style={{ color: 'var(--color-muted-foreground)', display: 'block', fontSize: 11 }}>
                Total Retail Valuation
              </span>
              <strong style={{ fontSize: 14, color: '#eab308' }}>
                ₹{pricingMetrics.totalValuation.toLocaleString('en-IN')}
              </strong>
            </div>

            <div>
              <span style={{ color: 'var(--color-muted-foreground)', display: 'block', fontSize: 11 }}>
                Projected Gross Profit (Margin)
              </span>
              <strong style={{ fontSize: 14, color: '#22c55e' }}>
                +₹{pricingMetrics.grossMargin.toLocaleString('en-IN')}{' '}
                <span style={{ fontSize: 11.5, fontWeight: 500 }}>
                  ({pricingMetrics.marginPercent}% margin)
                </span>
              </strong>
            </div>

            {pricingMetrics.costPerGram && pricingMetrics.retailPerGram && (
              <div>
                <span style={{ color: 'var(--color-muted-foreground)', display: 'block', fontSize: 11 }}>
                  Per Gram Rate ({netWeight}g net)
                </span>
                <span style={{ fontSize: 12, color: 'var(--color-foreground)' }}>
                  Cost: <strong>₹{pricingMetrics.costPerGram}/g</strong> → Retail: <strong style={{ color: '#eab308' }}>₹{pricingMetrics.retailPerGram}/g</strong>
                </span>
              </div>
            )}
          </div>
        </div>

        {/* ─── Action Buttons ────────────────────────────────────────────────── */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, alignItems: 'center', paddingTop: 10 }}>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="btn btn-secondary"
              disabled={saving}
            >
              Cancel
            </button>
          )}

          <button
            type="submit"
            className="btn btn-primary"
            disabled={saving}
            style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 24px', fontSize: 14 }}
          >
            {saving ? (
              <>Processing Inward...</>
            ) : (
              <>
                <Save size={16} />
                Receive Finished Jewellery into Stock
              </>
            )}
          </button>
        </div>
      </form>

      {/* ─── Success Feedback & Instant Tag Printing Modal ───────────────────── */}
      {createdBatch && (
        <div
          style={{
            ...cardStyle,
            borderColor: 'rgba(34, 197, 94, 0.4)',
            background: 'rgba(34, 197, 94, 0.08)',
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <CheckCircle2 size={24} style={{ color: '#22c55e' }} />
              <div>
                <h4 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#22c55e' }}>
                  Stock Inward Successful! ({createdBatch.count} Piece{createdBatch.count > 1 ? 's' : ''})
                </h4>
                <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--color-muted-foreground)' }}>
                  All items are in stock, registered in Product Master, and immediately eligible for POS checkout.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                const tagIds = createdBatch.tags?.map((t: any) => t.id) || []
                setPrintTagTarget({ tagIds })
              }}
              className="btn btn-primary btn-sm"
              style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 16px', background: '#22c55e', borderColor: '#22c55e' }}
            >
              <Printer size={15} />
              Print Barcode Tags ({createdBatch.count})
            </button>
          </div>

          {/* Items Summary Table */}
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', fontSize: 12.5, borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--color-border)', color: 'var(--color-muted-foreground)' }}>
                  <th style={{ padding: '6px 8px' }}>Barcode</th>
                  <th style={{ padding: '6px 8px' }}>SKU</th>
                  <th style={{ padding: '6px 8px' }}>Product</th>
                  <th style={{ padding: '6px 8px' }}>Gross Wt</th>
                  <th style={{ padding: '6px 8px' }}>Net Wt</th>
                  <th style={{ padding: '6px 8px' }}>Selling Price</th>
                  <th style={{ padding: '6px 8px' }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {createdBatch.items?.map((item: any) => (
                  <tr key={item.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                    <td style={{ padding: '6px 8px', fontWeight: 600, color: 'hsl(var(--primary))' }}>{item.barcode}</td>
                    <td style={{ padding: '6px 8px' }}>{item.sku}</td>
                    <td style={{ padding: '6px 8px' }}>{item.name}</td>
                    <td style={{ padding: '6px 8px' }}>{Number(item.grossWeight).toFixed(3)}g</td>
                    <td style={{ padding: '6px 8px' }}>{Number(item.netWeight).toFixed(3)}g</td>
                    <td style={{ padding: '6px 8px', fontWeight: 600 }}>₹{Number(item.sellingPrice).toLocaleString('en-IN')}</td>
                    <td style={{ padding: '6px 8px' }}>
                      <span className="badge badge-active">{item.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ─── Tag Printing Modal ──────────────────────────────────────────────── */}
      {printTagTarget && (
        <PrintTagModal
          tagIds={printTagTarget.tagIds}
          tagId={printTagTarget.tagId}
          onClose={() => setPrintTagTarget(null)}
        />
      )}

      {/* ─── Quick Create Supplier Modal ────────────────────────────────────── */}
      {showCreateSupplierModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(0, 0, 0, 0.75)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) handleCloseSupplierModal()
          }}
        >
          <div
            style={{
              background: 'hsl(var(--card))',
              border: '1px solid var(--color-border)',
              borderRadius: 12,
              padding: 24,
              width: '100%',
              maxWidth: 520,
              boxShadow: '0 20px 40px rgba(0, 0, 0, 0.5)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Truck size={18} style={{ color: 'hsl(var(--primary))' }} />
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Add New Supplier</h3>
              </div>
              <button
                type="button"
                onClick={handleCloseSupplierModal}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)' }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateSupplier} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label style={labelStyle}>Supplier Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Navkar Jewellers Wholesale"
                  value={newSupplierName}
                  onChange={(e) => setNewSupplierName(e.target.value)}
                  style={inputStyle}
                  autoFocus
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={labelStyle}>Phone / Mobile *</label>
                  <input
                    type="tel"
                    required
                    placeholder="e.g. 9876543210"
                    value={newSupplierPhone}
                    onChange={(e) => setNewSupplierPhone(e.target.value)}
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelStyle}>Supplier Type</label>
                  <select
                    value={newSupplierType}
                    onChange={(e) => setNewSupplierType(e.target.value)}
                    style={inputStyle}
                  >
                    <option value="WHOLESALER">Wholesaler</option>
                    <option value="MANUFACTURER">Manufacturer</option>
                    <option value="BULLION_DEALER">Bullion Dealer</option>
                    <option value="ARTISAN">Artisan / Karigar</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={labelStyle}>Contact Person</label>
                  <input
                    type="text"
                    placeholder="e.g. Rajesh Shah"
                    value={newSupplierContact}
                    onChange={(e) => setNewSupplierContact(e.target.value)}
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelStyle}>GSTIN (Optional)</label>
                  <input
                    type="text"
                    placeholder="e.g. 27AAAAA0000A1Z5"
                    value={newSupplierGstin}
                    onChange={(e) => setNewSupplierGstin(e.target.value.toUpperCase())}
                    style={inputStyle}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={labelStyle}>Business / Trade Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Navkar Bullion Pvt Ltd"
                    value={newSupplierBusiness}
                    onChange={(e) => setNewSupplierBusiness(e.target.value)}
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelStyle}>City / State</label>
                  <input
                    type="text"
                    placeholder="e.g. Mumbai, Maharashtra"
                    value={newSupplierCity}
                    onChange={(e) => setNewSupplierCity(e.target.value)}
                    style={inputStyle}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
                <button
                  type="button"
                  onClick={handleCloseSupplierModal}
                  className="btn btn-secondary btn-sm"
                  disabled={savingSupplier}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={savingSupplier}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  {savingSupplier ? 'Saving...' : 'Create & Select Supplier'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── Quick Create Warehouse Modal ───────────────────────────────────── */}
      {showCreateWarehouseModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(0, 0, 0, 0.75)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) handleCloseWarehouseModal()
          }}
        >
          <div
            style={{
              background: 'hsl(var(--card))',
              border: '1px solid var(--color-border)',
              borderRadius: 12,
              padding: 24,
              width: '100%',
              maxWidth: 480,
              boxShadow: '0 20px 40px rgba(0, 0, 0, 0.5)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <WarehouseIcon size={18} style={{ color: 'hsl(var(--primary))' }} />
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Add Store Vault / Warehouse</h3>
              </div>
              <button
                type="button"
                onClick={handleCloseWarehouseModal}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)' }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateWarehouse} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label style={labelStyle}>Quick Suggestions</label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {['Main Showroom Vault', 'Central Warehouse', 'Display Counter 1', 'Display Counter 2', 'Safe Locker A', 'Workshop / Karigar Store'].map((suggested) => (
                    <button
                      key={suggested}
                      type="button"
                      onClick={() => setNewWarehouseName(suggested)}
                      style={{
                        padding: '4px 8px',
                        borderRadius: 4,
                        fontSize: 11,
                        background: newWarehouseName === suggested ? 'hsl(var(--primary) / 0.2)' : 'hsl(var(--muted))',
                        border: newWarehouseName === suggested ? '1px solid hsl(var(--primary))' : '1px solid var(--color-border)',
                        color: newWarehouseName === suggested ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
                        cursor: 'pointer',
                      }}
                    >
                      {suggested}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label style={labelStyle}>Vault / Warehouse Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Main Showroom Vault"
                  value={newWarehouseName}
                  onChange={(e) => setNewWarehouseName(e.target.value)}
                  style={inputStyle}
                  autoFocus
                />
              </div>

              <div>
                <label style={labelStyle}>Description / Notes (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Primary display safe for finished 22K jewellery"
                  value={newWarehouseDesc}
                  onChange={(e) => setNewWarehouseDesc(e.target.value)}
                  style={inputStyle}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
                <button
                  type="button"
                  onClick={handleCloseWarehouseModal}
                  className="btn btn-secondary btn-sm"
                  disabled={savingWarehouse}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={savingWarehouse}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  {savingWarehouse ? 'Saving...' : 'Create & Select Warehouse'}
                </button>
              </div>
            </form>
          </div>
        </div>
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
            queryClient.invalidateQueries({ queryKey: ['catalog-finished-products'] })
            applyCatalogProduct(updated)
            toast.success(`Product Master '${updated.name}' updated successfully!`)
          }}
        />
      )}
    </div>
  )
}

