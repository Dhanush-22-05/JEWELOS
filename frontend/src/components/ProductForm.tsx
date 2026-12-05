import React, { useEffect, useState, useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  X,
  Save,
  AlertCircle,
  Sparkles,
  Gem,
  Layers,
  Tag,
  ChevronRight,
  ChevronLeft,
  Calculator,
  ShieldCheck,
  CheckCircle2,
  HelpCircle,
  Info,
  Check,
} from 'lucide-react'
import {
  type Product,
  METALS,
  PURITIES,
  METAL_PURITY_MAP,
  getPuritiesForMetal,
  getDefaultPurityForMetal,
  PRODUCT_TYPES,
  MAKING_CHARGE_TYPES,
  DIAMOND_CUTS,
  DIAMOND_COLORS,
  DIAMOND_CLARITIES,
  DIAMOND_SHAPES,
  useProductCategories,
  useCreateProduct,
  useUpdateProduct,
} from '@/api/productApi'

// ─── Zod Validation Schema ───────────────────────────────────────────────────

const formSchema = z
  .object({
    sku: z.string().trim().max(50).optional().or(z.literal('')),
    name: z.string().trim().min(2, 'Product Name is required').max(150),
    categoryId: z.string().optional().or(z.literal('')),
    subcategory: z.string().trim().optional().or(z.literal('')),
    productType: z.string().default('JEWELLERY'),
    metalType: z.string().default('GOLD'),
    purity: z.string().default('22K'),
    grossWeight: z.coerce.number().min(0, 'Gross weight cannot be negative'),
    stoneWeight: z.coerce.number().min(0, 'Stone weight cannot be negative').default(0),
    netWeight: z.coerce.number().min(0, 'Net weight cannot be negative'),
    fineWeight: z.coerce.number().min(0).optional().default(0),
    makingCharge: z.coerce.number().min(0).default(0),
    makingChargeType: z.enum(['PERCENTAGE', 'PER_GRAM', 'FIXED']).default('PER_GRAM'),
    labourCharge: z.coerce.number().min(0).default(0),
    wastagePercent: z.coerce.number().min(0).max(100).default(0),
    taxRate: z.coerce.number().min(0).max(100).default(3.0),
    hsnCode: z.string().trim().default('7113'),
    costPrice: z.coerce.number().min(0).default(0),
    sellingPrice: z.coerce.number().min(0).default(0),
    status: z.enum(['ACTIVE', 'INACTIVE', 'DISCONTINUED']).default('ACTIVE'),
    unit: z.string().default('PIECE'),
    hasStones: z.boolean().default(false),
    diamondCarat: z.coerce.number().min(0).optional().or(z.literal(0)),
    stonePieces: z.coerce.number().min(0).optional().default(0),
    stonePrice: z.coerce.number().min(0).optional().default(0),
    diamondCut: z.string().optional().or(z.literal('')),
    diamondColor: z.string().optional().or(z.literal('')),
    diamondClarity: z.string().optional().or(z.literal('')),
    diamondShape: z.string().optional().or(z.literal('')),
    gemstoneType: z.string().trim().optional().or(z.literal('')),
    certificateNumber: z.string().trim().optional().or(z.literal('')),
    certificateIssuer: z.string().trim().optional().or(z.literal('')),
    collection: z.string().trim().optional().or(z.literal('')),
    brand: z.string().trim().optional().or(z.literal('')),
    description: z.string().trim().optional().or(z.literal('')),
  })
  .refine((data) => data.netWeight <= data.grossWeight, {
    message: 'Net weight cannot exceed gross weight',
    path: ['netWeight'],
  })

type ProductFormData = z.infer<typeof formSchema>

interface Props {
  onClose: () => void
  onSuccess: (product: Product) => void
  initialProduct?: Product | null
}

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
  '925': 0.925,
  '950': 0.95,
  '900': 0.9,
  '850': 0.85,
  '800': 0.8,
  '500': 0.5,
}

type TabId = 'general' | 'specs' | 'pricing' | 'diamond'

interface TabConfig {
  id: TabId
  step: number
  label: string
  nextLabel: string
  icon: React.ReactNode
}

const TABS: TabConfig[] = [
  { id: 'general', step: 1, label: 'Basic & Identity', nextLabel: 'Weights & Metal', icon: <Tag size={13} /> },
  { id: 'specs', step: 2, label: 'Weights & Metal', nextLabel: 'Charges & Taxes', icon: <Layers size={13} /> },
  { id: 'pricing', step: 3, label: 'Charges & Taxes', nextLabel: 'Diamond & Gemstone', icon: <Sparkles size={13} /> },
  { id: 'diamond', step: 4, label: 'Diamond & Gemstone', nextLabel: '', icon: <Gem size={13} /> },
]

export function ProductForm({ onClose, onSuccess, initialProduct }: Props) {
  const isEdit = Boolean(initialProduct?.id)
  const [activeTab, setActiveTab] = useState<TabId>('general')
  const [serverError, setServerError] = useState<string | null>(null)
  const [showCancelPrompt, setShowCancelPrompt] = useState(false)

  // Reference metal rate for live preview in Step 3
  const [previewMetalRate, setPreviewMetalRate] = useState<number>(7200)

  const { data: categories = [] } = useProductCategories()
  const createMutation = useCreateProduct()
  const updateMutation = useUpdateProduct()

  const defaultSku = isEdit
    ? initialProduct!.sku
    : ''

  const initialHasStones = Boolean(
    Number(initialProduct?.diamondCarat) > 0 ||
    initialProduct?.diamondCut ||
    initialProduct?.diamondColor ||
    initialProduct?.diamondClarity ||
    initialProduct?.diamondShape ||
    initialProduct?.gemstoneType ||
    initialProduct?.certificateNumber
  )

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    trigger,
    setError,
    clearErrors,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<ProductFormData>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      sku: initialProduct?.sku || defaultSku,
      name: initialProduct?.name || '',
      categoryId: initialProduct?.categoryId || '',
      subcategory: (initialProduct?.metadata as any)?.subcategory || '',
      productType: initialProduct?.productType || 'JEWELLERY',
      metalType: initialProduct?.metalType || 'GOLD',
      purity: initialProduct?.purity || '22K',
      grossWeight: initialProduct ? Number(initialProduct.grossWeight) : 0,
      stoneWeight: initialProduct ? Number(initialProduct.stoneWeight || 0) : 0,
      netWeight: initialProduct ? Number(initialProduct.netWeight) : 0,
      fineWeight: initialProduct ? Number(initialProduct.fineWeight || 0) : 0,
      makingCharge: initialProduct ? Number(initialProduct.makingCharge || 0) : 0,
      makingChargeType: (initialProduct?.makingChargeType as any) || 'PER_GRAM',
      labourCharge: initialProduct ? Number(initialProduct.labourCharge || 0) : 0,
      wastagePercent: initialProduct ? Number(initialProduct.wastagePercent || 0) : 0,
      taxRate: initialProduct ? Number(initialProduct.taxRate ?? 3.0) : 3.0,
      hsnCode: initialProduct?.hsnCode || '7113',
      costPrice: initialProduct ? Number(initialProduct.costPrice || 0) : 0,
      sellingPrice: initialProduct ? Number(initialProduct.sellingPrice || 0) : 0,
      status: (initialProduct?.status as any) || 'ACTIVE',
      unit: initialProduct?.unit || 'PIECE',
      hasStones: initialHasStones,
      diamondCarat: initialProduct?.diamondCarat ? Number(initialProduct.diamondCarat) : 0,
      stonePieces: (initialProduct?.metadata as any)?.stonePieces || 0,
      stonePrice: (initialProduct?.metadata as any)?.stonePrice || 0,
      diamondCut: initialProduct?.diamondCut || '',
      diamondColor: initialProduct?.diamondColor || '',
      diamondClarity: initialProduct?.diamondClarity || '',
      diamondShape: initialProduct?.diamondShape || '',
      gemstoneType: initialProduct?.gemstoneType || '',
      certificateNumber: initialProduct?.certificateNumber || '',
      certificateIssuer: initialProduct?.certificateIssuer || '',
      collection: initialProduct?.collection || '',
      brand: initialProduct?.brand || '',
      description: initialProduct?.description || '',
    },
  })

  const watchedGross = watch('grossWeight')
  const watchedStone = watch('stoneWeight')
  const watchedNet = watch('netWeight')
  const watchedMetalType = watch('metalType') || 'GOLD'
  const watchedPurity = watch('purity') || '22K'
  const watchedProductType = watch('productType')
  const watchedCategoryId = watch('categoryId')
  const watchedHasStones = watch('hasStones')
  const watchedMakingCharge = watch('makingCharge') || 0
  const watchedMakingType = watch('makingChargeType') || 'PER_GRAM'
  const watchedWastagePercent = watch('wastagePercent') || 0
  const watchedLabourCharge = watch('labourCharge') || 0
  const watchedTaxRate = watch('taxRate') ?? 3.0
  const watchedCostPrice = watch('costPrice') || 0
  const watchedSellingPrice = watch('sellingPrice') || 0

  // Available purities based on selected metal
  const availablePurities = useMemo(() => {
    return getPuritiesForMetal(watchedMetalType)
  }, [watchedMetalType])

  // Subcategories for selected category
  const selectedCategoryObj = useMemo(() => {
    return categories.find((c) => c.id === watchedCategoryId)
  }, [categories, watchedCategoryId])

  // Calculate Net Weight & Fine Weight on explicit request or trigger
  const calculateNetWeightHelper = () => {
    const gross = Number(watchedGross) || 0
    const stone = Number(watchedStone) || 0
    const calculatedNet = Math.max(0, Number((gross - stone).toFixed(3)))
    setValue('netWeight', calculatedNet, { shouldValidate: true })

    const factor = PURITY_FACTORS[watchedPurity] || 0.916
    const calculatedFine = Number((calculatedNet * factor).toFixed(3))
    setValue('fineWeight', calculatedFine)
    clearErrors('netWeight')
  }

  // Recalculate fine weight whenever purity or net weight updates
  useEffect(() => {
    const net = Number(watchedNet) || 0
    const factor = PURITY_FACTORS[watchedPurity] || 0.916
    const calculatedFine = Number((net * factor).toFixed(3))
    setValue('fineWeight', calculatedFine)
  }, [watchedPurity, watchedNet, setValue])

  // Handle metal change: update purity options and set default
  const handleMetalChange = (newMetal: string) => {
    setValue('metalType', newMetal)
    const purities = getPuritiesForMetal(newMetal)
    if (!purities.includes(watchedPurity)) {
      setValue('purity', getDefaultPurityForMetal(newMetal))
    }
    // Adjust preview rate based on metal
    if (newMetal === 'GOLD') setPreviewMetalRate(7200)
    else if (newMetal === 'SILVER') setPreviewMetalRate(92)
    else if (newMetal === 'PLATINUM') setPreviewMetalRate(3600)
    else if (newMetal === 'PALLADIUM') setPreviewMetalRate(3100)
  }

  // Auto-suggest HSN by product type
  const handleProductTypeChange = (pt: string) => {
    setValue('productType', pt)
    if (pt === 'GOLD_BULLION') setValue('hsnCode', '7108')
    else if (pt === 'SILVER_BULLION') setValue('hsnCode', '7106')
    else if (pt === 'DIAMOND') setValue('hsnCode', '7102')
    else if (pt === 'JEWELLERY') setValue('hsnCode', '7113')
  }

  useEffect(() => {
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = 'auto'
    }
  }, [])

  // ─── Live Calculation Preview Values ───────────────────────────────────────
  const previewCalculations = useMemo(() => {
    const net = Number(watchedNet) || 0
    const rate = Number(previewMetalRate) || 0
    const metalVal = net * rate

    let makingVal = 0
    if (watchedMakingType === 'PER_GRAM') {
      makingVal = net * Number(watchedMakingCharge)
    } else if (watchedMakingType === 'PERCENTAGE') {
      makingVal = (metalVal * Number(watchedMakingCharge)) / 100
    } else {
      makingVal = Number(watchedMakingCharge)
    }

    const wastageGrams = (net * Number(watchedWastagePercent)) / 100
    const wastageVal = wastageGrams * rate
    const labourVal = Number(watchedLabourCharge) || 0

    const taxableVal = metalVal + makingVal + wastageVal + labourVal
    const taxVal = (taxableVal * Number(watchedTaxRate)) / 100
    const estimatedTotal = Math.round(taxableVal + taxVal)

    return {
      net,
      rate,
      metalVal,
      makingVal,
      wastageGrams,
      wastageVal,
      labourVal,
      taxableVal,
      taxVal,
      estimatedTotal,
    }
  }, [
    watchedNet,
    previewMetalRate,
    watchedMakingType,
    watchedMakingCharge,
    watchedWastagePercent,
    watchedLabourCharge,
    watchedTaxRate,
  ])

  // ─── Submission Handler ───────────────────────────────────────────────────
  const onSubmit = async (data: ProductFormData) => {
    setServerError(null)
    try {
      const payload = {
        sku: data.sku?.trim() || undefined,
        name: data.name.trim(),
        description: data.description?.trim() || undefined,
        productType: data.productType,
        categoryId: data.categoryId || undefined,
        collection: data.collection?.trim() || undefined,
        brand: data.brand?.trim() || undefined,
        metalType: data.metalType,
        purity: data.purity,
        grossWeight: Number(data.grossWeight),
        netWeight: Number(data.netWeight),
        fineWeight: Number(data.fineWeight || 0),
        stoneWeight: Number(data.stoneWeight || 0),
        makingCharge: Number(data.makingCharge || 0),
        makingChargeType: data.makingChargeType,
        labourCharge: Number(data.labourCharge || 0),
        wastagePercent: Number(data.wastagePercent || 0),
        taxRate: Number(data.taxRate ?? 3.0),
        hsnCode: data.hsnCode?.trim() || '7113',
        costPrice: Number(data.costPrice || 0),
        sellingPrice: Number(data.sellingPrice || 0),
        status: data.status,
        unit: data.unit || 'PIECE',
        diamondCarat: data.hasStones && data.diamondCarat ? Number(data.diamondCarat) : undefined,
        diamondCut: data.hasStones ? data.diamondCut || undefined : undefined,
        diamondColor: data.hasStones ? data.diamondColor || undefined : undefined,
        diamondClarity: data.hasStones ? data.diamondClarity || undefined : undefined,
        diamondShape: data.hasStones ? data.diamondShape || undefined : undefined,
        gemstoneType: data.hasStones ? data.gemstoneType?.trim() || undefined : undefined,
        certificateNumber: data.hasStones ? data.certificateNumber?.trim() || undefined : undefined,
        certificateIssuer: data.hasStones ? data.certificateIssuer?.trim() || undefined : undefined,
        metadata: {
          subcategory: data.subcategory?.trim() || null,
          stonePieces: data.hasStones ? Number(data.stonePieces || 0) : 0,
          stonePrice: data.hasStones ? Number(data.stonePrice || 0) : 0,
          hasStones: data.hasStones,
        },
      }

      let saved: Product
      if (isEdit && initialProduct) {
        saved = await updateMutation.mutateAsync({ id: initialProduct.id, input: payload })
      } else {
        saved = await createMutation.mutateAsync(payload)
      }

      onSuccess(saved)
      onClose()
    } catch (err: any) {
      console.error('[ProductForm] Save error:', err)
      const msg = err.message || 'Failed to save product. Please check your inputs and try again.'
      setServerError(msg)
    }
  }

  const isSaving = isSubmitting || createMutation.isPending || updateMutation.isPending

  const getTabHasError = (tabId: TabId): boolean => {
    if (tabId === 'general') {
      return Boolean(errors.name || errors.categoryId || errors.productType)
    }
    if (tabId === 'specs') {
      return Boolean(errors.grossWeight || errors.netWeight || errors.metalType || errors.purity)
    }
    if (tabId === 'pricing') {
      return Boolean(errors.makingCharge || errors.taxRate || errors.hsnCode)
    }
    if (tabId === 'diamond') {
      return Boolean(errors.diamondCarat)
    }
    return false
  }

  const currentStepIndex = TABS.findIndex((t) => t.id === activeTab)
  const currentTabConfig = TABS[currentStepIndex] || TABS[0]

  // Sequential Step Navigation
  const handleNext = async () => {
    setServerError(null)
    if (activeTab === 'general') {
      const valid = await trigger(['name', 'categoryId', 'productType'])
      if (!valid) {
        setServerError('Please provide the required Product Name and Category.')
        return
      }
      setActiveTab('specs')
    } else if (activeTab === 'specs') {
      const gross = Number(watch('grossWeight') || 0)
      const net = Number(watch('netWeight') || 0)
      if (net > gross) {
        setError('netWeight', { type: 'manual', message: 'Net weight cannot exceed gross weight' })
        setServerError('Net weight cannot exceed gross weight.')
        return
      }
      const valid = await trigger(['grossWeight', 'netWeight', 'stoneWeight', 'metalType', 'purity'])
      if (!valid) {
        setServerError('Please check weights and metal specifications.')
        return
      }
      setActiveTab('pricing')
    } else if (activeTab === 'pricing') {
      const valid = await trigger([
        'makingCharge',
        'makingChargeType',
        'labourCharge',
        'wastagePercent',
        'taxRate',
        'hsnCode',
        'costPrice',
        'sellingPrice',
      ])
      if (!valid) {
        setServerError('Please review pricing and tax fields.')
        return
      }
      setActiveTab('diamond')
    }
  }

  const handleBack = () => {
    setServerError(null)
    if (activeTab === 'diamond') setActiveTab('pricing')
    else if (activeTab === 'pricing') setActiveTab('specs')
    else if (activeTab === 'specs') setActiveTab('general')
  }

  const handleSafeCancel = () => {
    if (isDirty) {
      setShowCancelPrompt(true)
    } else {
      onClose()
    }
  }

  const onInvalid = (fieldErrors: any) => {
    console.warn('[ProductForm] Validation failed:', fieldErrors)
    if (fieldErrors.name || fieldErrors.categoryId) {
      setActiveTab('general')
      setServerError(fieldErrors.name?.message || 'Please complete required fields in Basic & Identity.')
    } else if (fieldErrors.grossWeight || fieldErrors.netWeight || fieldErrors.metalType || fieldErrors.purity) {
      setActiveTab('specs')
      setServerError(fieldErrors.netWeight?.message || fieldErrors.grossWeight?.message || 'Please check weight specifications.')
    } else if (fieldErrors.hsnCode || fieldErrors.taxRate || fieldErrors.sellingPrice || fieldErrors.costPrice) {
      setActiveTab('pricing')
      setServerError('Please review charges and tax settings.')
    } else {
      setActiveTab('diamond')
      setServerError('Please review diamond and gemstone settings.')
    }
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 500,
        background: 'rgba(0,0,0,0.5)',
        backdropFilter: 'blur(2px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
      onMouseDown={(e) => e.target === e.currentTarget && handleSafeCancel()}
    >
      <div
        style={{
          background: 'var(--color-card, #ffffff)',
          color: 'var(--color-foreground, #1f2937)',
          borderRadius: 10,
          width: 820,
          maxWidth: '96vw',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 20px 60px rgba(0,0,0,0.25)',
          border: '1px solid var(--color-border, #e5e7eb)',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '16px 22px',
            borderBottom: '1px solid var(--color-border, #e5e7eb)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            background: 'hsl(var(--muted) / 0.4)',
            flexShrink: 0,
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 30,
                  height: 30,
                  borderRadius: 6,
                  background: 'hsl(var(--primary) / 0.15)',
                  color: 'hsl(var(--primary))',
                }}
              >
                <Tag size={16} />
              </span>
              <h2 style={{ fontSize: 17, fontWeight: 700, margin: 0 }}>
                {isEdit ? `Edit Product: ${initialProduct?.sku}` : 'Add New Jewellery Product'}
              </h2>
            </div>
            <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--color-muted-foreground)' }}>
              {isEdit
                ? 'Update catalogue master specifications, reference weights, or pricing rules.'
                : 'Define SKU, metal, purity, reference weights, charges, and gemstone specifications.'}
            </p>
          </div>
          <button
            onClick={handleSafeCancel}
            aria-label="Close dialog"
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              color: 'var(--color-muted-foreground)',
              padding: 6,
              borderRadius: 6,
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* 4-Step Navigation Tabs */}
        <div
          style={{
            display: 'flex',
            gap: 4,
            padding: '8px 22px 0',
            borderBottom: '1px solid var(--color-border, #e5e7eb)',
            background: 'var(--color-card, #ffffff)',
            overflowX: 'auto',
          }}
        >
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id
            const hasError = getTabHasError(tab.id)

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setServerError(null)
                  setActiveTab(tab.id)
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '8px 14px',
                  fontSize: 12.5,
                  fontWeight: isActive ? 600 : 500,
                  color: isActive ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
                  borderBottom: isActive ? '2px solid hsl(var(--primary))' : '2px solid transparent',
                  background: 'none',
                  borderTop: 'none',
                  borderLeft: 'none',
                  borderRight: 'none',
                  cursor: 'pointer',
                  marginBottom: -1,
                  whiteSpace: 'nowrap',
                }}
              >
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: 20,
                    height: 20,
                    borderRadius: '50%',
                    fontSize: 11,
                    fontWeight: 700,
                    background: isActive
                      ? 'hsl(var(--primary))'
                      : hasError
                      ? '#ef4444'
                      : 'hsl(var(--muted))',
                    color: isActive ? '#000000' : hasError ? '#ffffff' : 'inherit',
                  }}
                >
                  {tab.step}
                </span>
                {tab.icon}
                <span>{tab.label}</span>
                {hasError && (
                  <span
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: '50%',
                      background: '#ef4444',
                    }}
                    title="Validation issue in this step"
                  />
                )}
              </button>
            )
          })}
        </div>

        {/* Error Alert Banner */}
        {serverError && (
          <div
            style={{
              margin: '12px 22px 0',
              padding: '10px 14px',
              borderRadius: 6,
              background: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#b91c1c',
              fontSize: 13,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <AlertCircle size={16} style={{ flexShrink: 0 }} />
            <span>{serverError}</span>
          </div>
        )}

        {/* Form Body */}
        <form
          onSubmit={handleSubmit(onSubmit, onInvalid)}
          style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}
        >
          <div style={{ padding: '20px 22px', overflowY: 'auto', flex: 1 }}>
            {/* ─── STEP 1: BASIC & IDENTITY ───────────────────────────────────── */}
            {activeTab === 'general' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <FormGroup
                  label={isEdit ? "Product SKU / Design Code *" : "Product SKU / Design Code (Auto-generated if blank)"}
                  error={errors.sku?.message}
                  hint={isEdit ? "Master catalogue design SKU identifier" : "Leave blank to auto-generate unique design SKU upon saving"}
                >
                  <Input
                    {...register('sku')}
                    placeholder={isEdit ? "e.g. SKU-10492" : "Auto-generated upon save (or enter custom design code)"}
                    readOnly={isEdit}
                  />
                </FormGroup>

                <FormGroup label="Product Name *" error={errors.name?.message} hint="Clear title for catalogue and POS search">
                  <Input {...register('name')} placeholder="e.g. 22K Traditional Bridal Gold Choker" />
                </FormGroup>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                  <FormGroup label="Category *" error={errors.categoryId?.message} hint="Main jewellery category">
                    <Select {...register('categoryId')}>
                      <option value="">Select Category...</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </Select>
                  </FormGroup>

                  <FormGroup
                    label="Subcategory / Style"
                    error={errors.subcategory?.message}
                    hint="e.g. Temple, Antique, Modern, Solitaire"
                  >
                    <Input {...register('subcategory')} placeholder="e.g. Antique Choker, Studs, Bangles" />
                  </FormGroup>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16 }}>
                  <FormGroup label="Jewellery / Product Type" error={errors.productType?.message}>
                    <Select
                      {...register('productType')}
                      onChange={(e) => handleProductTypeChange(e.target.value)}
                    >
                      {PRODUCT_TYPES.map((pt) => (
                        <option key={pt.value} value={pt.value}>
                          {pt.label}
                        </option>
                      ))}
                    </Select>
                  </FormGroup>

                  <FormGroup label="Metal Type *" error={errors.metalType?.message}>
                    <Select
                      {...register('metalType')}
                      onChange={(e) => handleMetalChange(e.target.value)}
                    >
                      {METALS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </Select>
                  </FormGroup>

                  <FormGroup
                    label="Purity / Fineness *"
                    error={errors.purity?.message}
                    hint={`Filtered for ${watchedMetalType}`}
                  >
                    <Select {...register('purity')}>
                      {availablePurities.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </Select>
                  </FormGroup>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16 }}>
                  <FormGroup label="HSN / SAC Code *" error={errors.hsnCode?.message} hint="Standard 7113 (Jewellery)">
                    <Input {...register('hsnCode')} placeholder="7113" />
                  </FormGroup>

                  <FormGroup label="Status" error={errors.status?.message}>
                    <Select {...register('status')}>
                      <option value="ACTIVE">Active (Available)</option>
                      <option value="INACTIVE">Inactive (Disabled)</option>
                      <option value="DISCONTINUED">Discontinued</option>
                    </Select>
                  </FormGroup>

                  <FormGroup label="Unit of Measurement" error={errors.unit?.message}>
                    <Select {...register('unit')}>
                      <option value="PIECE">Piece (Pcs)</option>
                      <option value="PAIR">Pair (Pr)</option>
                      <option value="SET">Set</option>
                      <option value="GRAM">Gram (g)</option>
                    </Select>
                  </FormGroup>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                  <FormGroup label="Collection" error={errors.collection?.message}>
                    <Input {...register('collection')} placeholder="e.g. Royal Heritage, Festive 2026" />
                  </FormGroup>
                  <FormGroup label="Brand" error={errors.brand?.message}>
                    <Input {...register('brand')} placeholder="e.g. JewelOS Signature, In-House" />
                  </FormGroup>
                </div>

                <FormGroup label="Product Description & Craftsmanship Details" error={errors.description?.message}>
                  <textarea
                    {...register('description')}
                    rows={2}
                    placeholder="Provide details about craftsmanship, design inspiration, or finish..."
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      padding: '8px 12px',
                      fontSize: 13,
                      borderRadius: 6,
                      border: '1px solid var(--color-border, #d1d5db)',
                      background: 'var(--color-input, #ffffff)',
                      color: 'inherit',
                      fontFamily: 'inherit',
                      outline: 'none',
                      resize: 'vertical',
                    }}
                  />
                </FormGroup>
              </div>
            )}

            {/* ─── STEP 2: WEIGHTS & METAL ────────────────────────────────────── */}
            {activeTab === 'specs' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {/* Clarity Notice Banner */}
                <div
                  style={{
                    padding: '12px 16px',
                    borderRadius: 8,
                    background: 'hsl(var(--muted) / 0.35)',
                    border: '1px solid var(--color-border, #e5e7eb)',
                    borderLeft: '4px solid hsl(var(--primary))',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 10,
                  }}
                >
                  <Info size={18} style={{ color: 'hsl(var(--primary))', marginTop: 1, flexShrink: 0 }} />
                  <div style={{ fontSize: 12.5, lineHeight: 1.45, color: 'var(--color-foreground)' }}>
                    <strong>Default / Reference Catalogue Specifications:</strong> The weights configured here serve as
                    the standard design specification. Actual measured weights are entered per piece during{' '}
                    <strong>New Stock Entry</strong> or manufacturing output. Net weight can be calculated via the
                    helper button without overwriting custom values.
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                  <FormGroup label="Metal Type" hint="Selected from Step 1">
                    <Input value={watchedMetalType} disabled style={{ background: 'hsl(var(--muted))', opacity: 0.85 }} />
                  </FormGroup>

                  <FormGroup label="Purity / Fineness" hint="Selected from Step 1">
                    <Input
                      value={`${watchedPurity} (${Math.round((PURITY_FACTORS[watchedPurity] || 0.916) * 1000)} Fineness)`}
                      disabled
                      style={{ background: 'hsl(var(--muted))', opacity: 0.85 }}
                    />
                  </FormGroup>
                </div>

                <div
                  style={{
                    background: 'hsl(var(--muted) / 0.25)',
                    padding: '16px',
                    borderRadius: 8,
                    border: '1px solid var(--color-border, #e5e7eb)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 14,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h4 style={{ margin: 0, fontSize: 13.5, fontWeight: 600, color: 'hsl(var(--primary))' }}>
                      Reference Weight Matrix (Grams, 3 Decimals)
                    </h4>
                    <button
                      type="button"
                      onClick={calculateNetWeightHelper}
                      className="btn btn-secondary btn-sm"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        fontSize: 12,
                        padding: '4px 10px',
                      }}
                      title="Calculate Net Weight as Gross minus Stone Weight"
                    >
                      <Calculator size={13} /> Calculate Net Weight
                    </button>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                    <FormGroup
                      label="Reference Gross Weight (g) *"
                      error={errors.grossWeight?.message}
                      hint="Total reference piece weight on scale"
                    >
                      <Input type="number" step="0.001" {...register('grossWeight')} placeholder="0.000" />
                    </FormGroup>

                    <FormGroup
                      label="Reference Stone Weight (g)"
                      error={errors.stoneWeight?.message}
                      hint="Default stone/enamel allowance (grams)"
                    >
                      <Input type="number" step="0.001" {...register('stoneWeight')} placeholder="0.000" />
                    </FormGroup>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                    <FormGroup
                      label="Reference Net Weight (g) *"
                      error={errors.netWeight?.message}
                      hint="Net precious metal content (Gross - Stone)"
                    >
                      <Input type="number" step="0.001" {...register('netWeight')} placeholder="0.000" />
                    </FormGroup>

                    <FormGroup
                      label="Reference Fine Weight (24K Equiv)"
                      error={errors.fineWeight?.message}
                      hint="Fine weight calculated using purity fineness factor"
                    >
                      <Input type="number" step="0.001" {...register('fineWeight')} placeholder="0.000" />
                    </FormGroup>
                  </div>
                </div>
              </div>
            )}

            {/* ─── STEP 3: CHARGES & TAXES ────────────────────────────────────── */}
            {activeTab === 'pricing' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16 }}>
                  <FormGroup label="Making Charge Method *" error={errors.makingChargeType?.message}>
                    <Select {...register('makingChargeType')}>
                      {MAKING_CHARGE_TYPES.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </Select>
                  </FormGroup>

                  <FormGroup
                    label="Making Charge Rate / Value"
                    error={errors.makingCharge?.message}
                    hint={
                      watchedMakingType === 'PER_GRAM'
                        ? 'Amount per gram (₹/g)'
                        : watchedMakingType === 'PERCENTAGE'
                        ? 'Percent of metal value (%)'
                        : 'Fixed flat charge (₹)'
                    }
                  >
                    <Input type="number" step="0.01" {...register('makingCharge')} placeholder="0.00" />
                  </FormGroup>

                  <FormGroup
                    label="Wastage Allowance (%)"
                    error={errors.wastagePercent?.message}
                    hint="Melting & smithing wastage %"
                  >
                    <Input type="number" step="0.01" {...register('wastagePercent')} placeholder="0.00" />
                  </FormGroup>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16 }}>
                  <FormGroup label="Labour / Artisan Charge (₹)" error={errors.labourCharge?.message} hint="Additional fixed labour">
                    <Input type="number" step="0.01" {...register('labourCharge')} placeholder="0.00" />
                  </FormGroup>

                  <FormGroup label="HSN Code *" error={errors.hsnCode?.message} hint="Jewellery GST classification">
                    <Input {...register('hsnCode')} placeholder="7113" />
                  </FormGroup>

                  <FormGroup label="GST Tax Rate (%) *" error={errors.taxRate?.message} hint="Standard 3.0% for jewellery">
                    <Input type="number" step="0.1" {...register('taxRate')} placeholder="3.0" />
                  </FormGroup>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                  <FormGroup
                    label="Catalogue Base Cost Price (₹)"
                    error={errors.costPrice?.message}
                    hint="Internal acquisition or baseline production cost"
                  >
                    <Input type="number" step="0.01" {...register('costPrice')} placeholder="0.00" />
                  </FormGroup>

                  <FormGroup
                    label="Catalogue Tag Selling Price (₹)"
                    error={errors.sellingPrice?.message}
                    hint="Suggested default retail tag price"
                  >
                    <Input type="number" step="0.01" {...register('sellingPrice')} placeholder="0.00" />
                  </FormGroup>
                </div>

                {/* Live Charge & Price Preview Box */}
                <div
                  style={{
                    background: 'hsl(var(--muted) / 0.3)',
                    padding: '16px',
                    borderRadius: 8,
                    border: '1px solid var(--color-border, #e5e7eb)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 12,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Sparkles size={16} style={{ color: 'hsl(var(--primary))' }} />
                      <h4 style={{ margin: 0, fontSize: 13.5, fontWeight: 600 }}>
                        Live Commercial Charge & Price Preview
                      </h4>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                      <label style={{ color: 'var(--color-muted-foreground)' }}>Ref Metal Rate:</label>
                      <input
                        type="number"
                        value={previewMetalRate}
                        onChange={(e) => setPreviewMetalRate(parseFloat(e.target.value) || 0)}
                        style={{
                          width: 80,
                          padding: '2px 6px',
                          fontSize: 12,
                          borderRadius: 4,
                          border: '1px solid var(--color-border)',
                          background: 'var(--color-card)',
                          color: 'inherit',
                        }}
                      />
                      <span style={{ color: 'var(--color-muted-foreground)' }}>₹/g</span>
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(4, 1fr)',
                      gap: 10,
                      background: 'var(--color-card)',
                      padding: '12px',
                      borderRadius: 6,
                      border: '1px solid var(--color-border)',
                    }}
                  >
                    <div>
                      <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Metal Value ({previewCalculations.net}g)</span>
                      <div style={{ fontSize: 13.5, fontWeight: 600 }}>
                        ₹{previewCalculations.metalVal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                      </div>
                    </div>
                    <div>
                      <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                        Making Charges ({watchedMakingType === 'PER_GRAM' ? `₹${watchedMakingCharge}/g` : `${watchedMakingCharge}%`})
                      </span>
                      <div style={{ fontSize: 13.5, fontWeight: 600 }}>
                        +₹{previewCalculations.makingVal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                      </div>
                    </div>
                    <div>
                      <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                        Wastage ({watchedWastagePercent}% / {previewCalculations.wastageGrams.toFixed(3)}g)
                      </span>
                      <div style={{ fontSize: 13.5, fontWeight: 600 }}>
                        +₹{previewCalculations.wastageVal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                      </div>
                    </div>
                    <div>
                      <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>GST ({watchedTaxRate}%)</span>
                      <div style={{ fontSize: 13.5, fontWeight: 600 }}>
                        +₹{previewCalculations.taxVal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                      </div>
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '10px 14px',
                      background: 'hsl(var(--primary) / 0.1)',
                      borderRadius: 6,
                      border: '1px solid hsl(var(--primary) / 0.25)',
                    }}
                  >
                    <span style={{ fontSize: 12.5, fontWeight: 600, color: 'hsl(var(--primary))' }}>
                      Estimated Reference Retail Price:
                    </span>
                    <span style={{ fontSize: 16, fontWeight: 700, color: 'hsl(var(--primary))' }}>
                      ₹{previewCalculations.estimatedTotal.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* ─── STEP 4: DIAMOND & GEMSTONE ─────────────────────────────────── */}
            {activeTab === 'diamond' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {/* Applicability Switch */}
                <div
                  style={{
                    padding: '14px 16px',
                    borderRadius: 8,
                    background: watchedHasStones ? 'hsl(var(--primary) / 0.08)' : 'hsl(var(--muted) / 0.3)',
                    border: watchedHasStones
                      ? '1px solid hsl(var(--primary) / 0.3)'
                      : '1px solid var(--color-border)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Gem size={20} style={{ color: 'hsl(var(--primary))' }} />
                    <div>
                      <h4 style={{ margin: 0, fontSize: 13.5, fontWeight: 600 }}>
                        Does this product contain diamonds or gemstones?
                      </h4>
                      <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                        Enable to specify carat weight, cut, color, clarity, shape, or gemstone certification.
                      </p>
                    </div>
                  </div>

                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontWeight: 600, fontSize: 13 }}>
                    <input
                      type="checkbox"
                      {...register('hasStones')}
                      style={{ width: 16, height: 16, cursor: 'pointer' }}
                    />
                    <span>{watchedHasStones ? 'Studded Product' : 'Plain Gold/Silver'}</span>
                  </label>
                </div>

                {watchedHasStones ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16 }}>
                      <FormGroup label="Total Diamond Carat (cts)" error={errors.diamondCarat?.message}>
                        <Input type="number" step="0.001" {...register('diamondCarat')} placeholder="e.g. 0.50" />
                      </FormGroup>

                      <FormGroup label="Diamond Shape" error={errors.diamondShape?.message}>
                        <Select {...register('diamondShape')}>
                          <option value="">Select Shape...</option>
                          {DIAMOND_SHAPES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </Select>
                      </FormGroup>

                      <FormGroup label="Diamond Cut" error={errors.diamondCut?.message}>
                        <Select {...register('diamondCut')}>
                          <option value="">Select Cut...</option>
                          {DIAMOND_CUTS.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </Select>
                      </FormGroup>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16 }}>
                      <FormGroup label="Diamond Color" error={errors.diamondColor?.message}>
                        <Select {...register('diamondColor')}>
                          <option value="">Select Color Grade...</option>
                          {DIAMOND_COLORS.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </Select>
                      </FormGroup>

                      <FormGroup label="Diamond Clarity" error={errors.diamondClarity?.message}>
                        <Select {...register('diamondClarity')}>
                          <option value="">Select Clarity Grade...</option>
                          {DIAMOND_CLARITIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </Select>
                      </FormGroup>

                      <FormGroup label="Gemstone Type" error={errors.gemstoneType?.message}>
                        <Input {...register('gemstoneType')} placeholder="e.g. Ruby, Emerald, Sapphire" />
                      </FormGroup>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                      <FormGroup label="Certificate Number" error={errors.certificateNumber?.message}>
                        <Input {...register('certificateNumber')} placeholder="e.g. GIA-20491823" />
                      </FormGroup>

                      <FormGroup label="Certificate Issuer" error={errors.certificateIssuer?.message}>
                        <Input {...register('certificateIssuer')} placeholder="e.g. GIA, IGI, SGL, BIS" />
                      </FormGroup>
                    </div>
                  </div>
                ) : (
                  <div
                    style={{
                      padding: '24px 20px',
                      borderRadius: 8,
                      background: 'hsl(var(--muted) / 0.25)',
                      border: '1px solid var(--color-border)',
                      textAlign: 'center',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 8,
                      color: 'var(--color-muted-foreground)',
                    }}
                  >
                    <ShieldCheck size={32} style={{ color: 'hsl(var(--primary))' }} />
                    <span style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--color-foreground)' }}>
                      Plain Metal Jewellery Item
                    </span>
                    <span style={{ fontSize: 12.5, maxWidth: 440 }}>
                      This product is marked as plain metal without studded stones or diamonds. All commercial charges
                      will be governed strictly by metal weight and making charge rates.
                    </span>
                  </div>
                )}

                {/* Final 4-Step Summary & Review Card */}
                <div
                  style={{
                    marginTop: 8,
                    padding: '16px',
                    borderRadius: 8,
                    background: 'hsl(var(--muted) / 0.35)',
                    border: '1px solid var(--color-border)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, fontSize: 13 }}>
                    <CheckCircle2 size={15} style={{ color: '#16a34a' }} />
                    <span>Step 4 Summary: Final Catalogue Review</span>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, fontSize: 12 }}>
                    <div>
                      <span style={{ color: 'var(--color-muted-foreground)' }}>Product:</span>
                      <div style={{ fontWeight: 600 }}>{watch('name') || '—'}</div>
                      <div style={{ fontSize: 11, color: 'hsl(var(--primary))' }}>{watch('sku')}</div>
                    </div>
                    <div>
                      <span style={{ color: 'var(--color-muted-foreground)' }}>Metal & Purity:</span>
                      <div style={{ fontWeight: 600 }}>
                        {watchedMetalType} ({watchedPurity})
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                        Net: {Number(watchedNet).toFixed(3)}g / Gross: {Number(watchedGross).toFixed(3)}g
                      </div>
                    </div>
                    <div>
                      <span style={{ color: 'var(--color-muted-foreground)' }}>Making & Tax:</span>
                      <div style={{ fontWeight: 600 }}>
                        {watchedMakingType}: {watchedMakingCharge}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                        Wastage: {watchedWastagePercent}% | GST: {watchedTaxRate}%
                      </div>
                    </div>
                    <div>
                      <span style={{ color: 'var(--color-muted-foreground)' }}>Stones:</span>
                      <div style={{ fontWeight: 600 }}>
                        {watchedHasStones ? `${watch('diamondCarat') || 0} cts` : 'Plain Metal'}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                        {watchedHasStones ? watch('diamondShape') || 'Studded' : 'No stones'}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Footer Actions */}
          <div
            style={{
              padding: '14px 22px',
              borderTop: '1px solid var(--color-border, #e5e7eb)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: 'hsl(var(--muted) / 0.2)',
              flexShrink: 0,
              flexWrap: 'wrap',
              gap: 12,
            }}
          >
            <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
              {activeTab === 'general' && '* Required fields. Step 1 of 4: Enter basic product information.'}
              {activeTab === 'specs' && '* Required fields. Step 2 of 4: Specify metal purity and reference weights.'}
              {activeTab === 'pricing' && 'Step 3 of 4: Configure making charges, wastage, and tax rates.'}
              {activeTab === 'diamond' && 'Step 4 of 4: Review diamond/gemstone specs and save product.'}
            </div>

            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <button
                type="button"
                onClick={handleSafeCancel}
                disabled={isSaving}
                className="btn btn-secondary btn-sm"
                style={{ padding: '8px 16px', borderRadius: 6, cursor: 'pointer' }}
              >
                Cancel
              </button>

              {activeTab !== 'general' && (
                <button
                  type="button"
                  onClick={handleBack}
                  disabled={isSaving}
                  className="btn btn-secondary btn-sm"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '8px 16px',
                    borderRadius: 6,
                    cursor: 'pointer',
                  }}
                >
                  <ChevronLeft size={14} />
                  Back
                </button>
              )}

              {activeTab !== 'diamond' ? (
                <button
                  type="button"
                  onClick={handleNext}
                  disabled={isSaving}
                  className="btn btn-primary btn-sm"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '8px 18px',
                    borderRadius: 6,
                    cursor: isSaving ? 'not-allowed' : 'pointer',
                    fontWeight: 600,
                  }}
                >
                  <span>Next: {currentTabConfig.nextLabel}</span>
                  <ChevronRight size={14} />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={isSaving}
                  className="btn btn-primary btn-sm"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '8px 20px',
                    borderRadius: 6,
                    cursor: isSaving ? 'not-allowed' : 'pointer',
                    opacity: isSaving ? 0.7 : 1,
                    fontWeight: 600,
                  }}
                >
                  <Save size={14} />
                  {isSaving ? 'Saving...' : isEdit ? 'Update Product' : 'Create Product'}
                </button>
              )}

              {isEdit && activeTab !== 'diamond' && (
                <button
                  type="submit"
                  disabled={isSaving}
                  className="btn btn-primary btn-sm"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '8px 16px',
                    borderRadius: 6,
                    cursor: isSaving ? 'not-allowed' : 'pointer',
                    opacity: isSaving ? 0.7 : 1,
                  }}
                >
                  <Save size={14} />
                  {isSaving ? 'Saving...' : 'Update Product'}
                </button>
              )}
            </div>
          </div>
        </form>

        {/* Cancel Confirmation Prompt */}
        {showCancelPrompt && (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 600,
              background: 'rgba(0,0,0,0.6)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 16,
            }}
          >
            <div
              style={{
                background: 'var(--color-card, #ffffff)',
                padding: '20px',
                borderRadius: 8,
                maxWidth: 400,
                width: '100%',
                boxShadow: '0 10px 40px rgba(0,0,0,0.3)',
                border: '1px solid var(--color-border)',
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
              }}
            >
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Discard Unsaved Changes?</h3>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--color-muted-foreground)' }}>
                You have unsaved changes in this product form. Are you sure you want to discard your edits and close?
              </p>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 4 }}>
                <button
                  type="button"
                  onClick={() => setShowCancelPrompt(false)}
                  className="btn btn-secondary btn-sm"
                  style={{ padding: '6px 14px' }}
                >
                  Keep Editing
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowCancelPrompt(false)
                    onClose()
                  }}
                  className="btn btn-primary btn-sm"
                  style={{ padding: '6px 14px', background: '#dc2626', borderColor: '#dc2626', color: '#ffffff' }}
                >
                  Discard Changes
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// ─── UI Helper Components ─────────────────────────────────────────────────────

function FormGroup({
  label,
  error,
  hint,
  children,
}: {
  label: string
  error?: string
  hint?: string
  children: React.ReactNode
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--color-foreground, #374151)' }}>{label}</label>
      {children}
      {hint && !error && (
        <span style={{ fontSize: 11, color: 'var(--color-muted-foreground, #6b7280)' }}>{hint}</span>
      )}
      {error && <span style={{ fontSize: 11, color: '#dc2626', fontWeight: 500 }}>{error}</span>}
    </div>
  )
}

const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  (props, ref) => (
    <input
      ref={ref}
      {...props}
      style={{
        width: '100%',
        boxSizing: 'border-box',
        padding: '7px 12px',
        fontSize: 13,
        borderRadius: 6,
        border: '1px solid var(--color-border, #d1d5db)',
        background: 'var(--color-input, #ffffff)',
        color: 'inherit',
        fontFamily: 'inherit',
        outline: 'none',
        ...props.style,
      }}
    />
  )
)
Input.displayName = 'Input'

const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  (props, ref) => (
    <select
      ref={ref}
      {...props}
      style={{
        width: '100%',
        boxSizing: 'border-box',
        padding: '7px 12px',
        fontSize: 13,
        borderRadius: 6,
        border: '1px solid var(--color-border, #d1d5db)',
        background: 'var(--color-input, #ffffff)',
        color: 'inherit',
        fontFamily: 'inherit',
        outline: 'none',
        ...props.style,
      }}
    />
  )
)
Select.displayName = 'Select'
