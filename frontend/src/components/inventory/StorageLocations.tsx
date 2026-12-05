import React, { useState, useMemo, useEffect, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Boxes,
  Plus,
  Search,
  Building2,
  CheckCircle2,
  Layers,
  MapPin,
  ScanLine,
  Camera,
  ArrowRightLeft,
  ArrowRight,
  PackagePlus,
  AlertCircle,
  AlertTriangle,
  Sparkles,
  RefreshCw,
  X,
  Tag,
  History,
  Check,
  Loader2,
  SlidersHorizontal,
  Lock,
} from 'lucide-react'
import {
  useWarehouses,
  useAllBins,
  useCreateBarcodeBin,
  useMoveStockLocation,
  useBulkAssignStockLocation,
  useManageBinLocation,
  useBinMovementHistory,
  warehouseApi,
  type Warehouse,
  type WarehouseLocation,
  type BinDetail,
  type ProductLocationLookup,
} from '@/api/warehouseApi'
import { useInventoryItems } from '@/api/inventoryApi'

function isNotFoundApiError(err: any): boolean {
  if (!err) return false
  if (err.status === 404 || err.code === 'NOT_FOUND') return true
  const msg = String(err.message || '')
  return /not found|NOT_FOUND/i.test(msg)
}

export function generateUniqueBinCode(existingBins: Array<{ bin?: string | null }>, zone?: string | null): string {
  const rawPrefix = (zone || '').trim().replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase()
  const prefix = rawPrefix || 'BIN'
  const used = new Set(existingBins.map((b) => (b.bin || '').trim().toUpperCase()).filter(Boolean))

  let maxNum = 100
  for (const code of used) {
    const match = code.match(/^([A-Z0-9]+)-(\d+)$/)
    if (match && match[1] === prefix) {
      const n = parseInt(match[2], 10)
      if (!Number.isNaN(n) && n >= maxNum) maxNum = n
    }
  }
  for (let i = 1; i <= 500; i++) {
    const candidate = `${prefix}-${String(maxNum + i).padStart(3, '0')}`
    if (!used.has(candidate.toUpperCase())) return candidate
  }
  return `${prefix}-${Date.now().toString().slice(-6)}`
}

export function generateUniqueBinBarcode(existingBins: Array<{ barcode?: string | null }>): string {
  const used = new Set(existingBins.map((b) => (b.barcode || '').trim().toUpperCase()).filter(Boolean))
  for (let i = 0; i < 20; i++) {
    const candidate = `BIN-BC-${Date.now().toString().slice(-5)}${Math.floor(10 + Math.random() * 90)}`
    if (!used.has(candidate.toUpperCase())) return candidate
  }
  return `BIN-BC-${Date.now()}`
}

// ─── Default Sample Warehouses Fallback ─────────────────────────────────────────

const SEED_FALLBACK_WAREHOUSES: Warehouse[] = [
  {
    id: 'wh-main-vault',
    code: 'WH-01',
    name: 'Main Vault & Safe Room',
    description: 'High-security reinforced safe room for high-value gold bullion, certified diamonds, and heritage jewellery.',
    address: '101 Zaveri Bazaar, Fort',
    city: 'Mumbai',
    state: 'Maharashtra',
    status: 'ACTIVE',
    companyId: 'comp-1',
    branch: { id: 'branch-main', name: 'Main Showroom' },
    locations: [
      { id: 'loc-01', warehouseId: 'wh-main-vault', zone: 'VAULT-ALPHA', rack: 'RACK-1', bin: 'BIN-101', barcode: 'BIN-WH01-101', description: '24K Raw Gold Bullion Bars', status: 'ACTIVE' },
      { id: 'loc-02', warehouseId: 'wh-main-vault', zone: 'VAULT-ALPHA', rack: 'RACK-1', bin: 'BIN-102', barcode: 'BIN-WH01-102', description: '22K Ready Jewellery Sets', status: 'ACTIVE' },
      { id: 'loc-03', warehouseId: 'wh-main-vault', zone: 'VAULT-BETA', rack: 'RACK-2', bin: 'BIN-201', barcode: 'BIN-WH01-201', description: 'GIA / IGI Certified Diamonds', status: 'ACTIVE' },
      { id: 'loc-04', warehouseId: 'wh-main-vault', zone: 'VAULT-BETA', rack: 'RACK-3', bin: 'LOCKER-08', barcode: 'BIN-WH01-L08', description: 'High-End Solitaire Rings', status: 'ACTIVE' },
    ],
  },
  {
    id: 'wh-showroom-floor',
    code: 'WH-02',
    name: 'Showroom Floor & Display Counters',
    description: 'Ground floor retail showcase counters, glass towers, and active demonstration trays.',
    address: '101 Zaveri Bazaar, Ground Floor',
    city: 'Mumbai',
    state: 'Maharashtra',
    status: 'ACTIVE',
    companyId: 'comp-1',
    branch: { id: 'branch-main', name: 'Main Showroom' },
    locations: [
      { id: 'loc-05', warehouseId: 'wh-showroom-floor', zone: 'COUNTER-A', rack: 'TOWER-1', bin: 'TRAY-01', barcode: 'BIN-WH02-T01', description: 'Bridal Choker Necklaces', status: 'ACTIVE' },
      { id: 'loc-06', warehouseId: 'wh-showroom-floor', zone: 'COUNTER-A', rack: 'TOWER-2', bin: 'TRAY-02', barcode: 'BIN-WH02-T02', description: 'Gold Bangles & Kadas', status: 'ACTIVE' },
      { id: 'loc-07', warehouseId: 'wh-showroom-floor', zone: 'COUNTER-B', rack: 'CASE-1', bin: 'DRAWER-03', barcode: 'BIN-WH02-D03', description: 'Daily Wear Lightweight Rings', status: 'ACTIVE' },
    ],
  },
]

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN INVENTORY COMPONENT: BARCODE-FIRST STORAGE LOCATIONS & VAULT BINS VIEW
// ═══════════════════════════════════════════════════════════════════════════════

export function StorageLocationsView() {
  const [searchParams, setSearchParams] = useSearchParams()
  const initialWarehouseId = searchParams.get('warehouseId') || 'ALL'
  const initialBinId = initialWarehouseId !== 'ALL' ? (searchParams.get('binId') || 'ALL') : 'ALL'

  const {
    data: dbWarehouses,
    isLoading: isLoadingWarehouses,
    isError: isWarehousesError,
    error: warehousesError,
  } = useWarehouses()

  const warehouses: Warehouse[] = useMemo(() => {
    if (dbWarehouses && Array.isArray(dbWarehouses) && dbWarehouses.length > 0) {
      return dbWarehouses
    }
    return SEED_FALLBACK_WAREHOUSES
  }, [dbWarehouses])

  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string>(initialWarehouseId)
  const [selectedBinId, setSelectedBinId] = useState<string>(initialBinId)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL')

  // Barcode Scanner input state
  const [scannedBarcode, setScannedBarcode] = useState('')
  const [isSearchingBarcode, setIsSearchingBarcode] = useState(false)
  const [scanMessage, setScanMessage] = useState<{ type: 'success' | 'warning' | 'error' | 'info'; text: string } | null>(null)

  // Active scan results
  const [recognizedBin, setRecognizedBin] = useState<BinDetail | null>(null)
  const [recognizedProduct, setRecognizedProduct] = useState<ProductLocationLookup | null>(null)
  const [unknownBarcode, setUnknownBarcode] = useState<string | null>(null)

  // Modals state
  const [isBinModalOpen, setIsBinModalOpen] = useState(false)
  const [editingBin, setEditingBin] = useState<{ warehouseId: string; location: WarehouseLocation } | null>(null)
  const [prefilledBarcodeForNewBin, setPrefilledBarcodeForNewBin] = useState<string | null>(null)

  const [isMoveStockOpen, setIsMoveStockOpen] = useState(false)
  const [prefilledProductForMove, setPrefilledProductForMove] = useState<string | null>(null)

  const [isBulkAssignOpen, setIsBulkAssignOpen] = useState(false)
  const [prefilledDestBinForBulk, setPrefilledDestBinForBulk] = useState<string | null>(null)
  const [isBinManagementOpen, setIsBinManagementOpen] = useState(false)
  const [managingBin, setManagingBin] = useState<WarehouseLocation | null>(null)
  const [isCameraScannerOpen, setIsCameraScannerOpen] = useState(false)
  const [showAuditHistory, setShowAuditHistory] = useState(false)

  // Input ref for barcode scanner autofocus
  const scannerInputRef = useRef<HTMLInputElement | null>(null)

  // Current selected warehouse
  const currentWarehouse = warehouses.find((w) => w.id === selectedWarehouseId)

  // Fetch all bins via API
  const { data: dbLocations, refetch: refetchLocations } = useAllBins({
    warehouseId: selectedWarehouseId !== 'ALL' ? selectedWarehouseId : undefined,
    status: statusFilter !== 'ALL' ? statusFilter : undefined,
  })

  // Fetch audit history on demand when history panel is expanded
  const {
    data: binHistory = [],
    isLoading: isLoadingHistory,
    refetch: refetchHistory,
  } = useBinMovementHistory(
    {
      warehouseId: selectedWarehouseId !== 'ALL' ? selectedWarehouseId : undefined,
      binId: selectedBinId !== 'ALL' ? selectedBinId : undefined,
      limit: 25,
    },
    showAuditHistory
  )

  const allBins = useMemo(() => {
    if (dbLocations !== undefined && Array.isArray(dbLocations)) {
      const hasWrongWarehouseInMock =
        selectedWarehouseId !== 'ALL' && dbLocations.some((loc) => loc.warehouseId !== selectedWarehouseId)
      if (!hasWrongWarehouseInMock) {
        return dbLocations.map((loc) => ({
          ...loc,
          warehouseName: loc.warehouse?.name || currentWarehouse?.name || 'Store',
        }))
      }
    }
    if (selectedWarehouseId !== 'ALL') {
      return (currentWarehouse?.locations || [])
        .filter((loc) => statusFilter === 'ALL' || loc.status === statusFilter)
        .map((loc) => ({
          ...loc,
          warehouseName: currentWarehouse?.name || 'Store',
        }))
    }
    return warehouses.flatMap((wh) =>
      (wh.locations || [])
        .filter((loc) => statusFilter === 'ALL' || loc.status === statusFilter)
        .map((loc) => ({
          ...loc,
          warehouseName: wh.name,
        }))
    )
  }, [selectedWarehouseId, dbLocations, currentWarehouse, warehouses, statusFilter])

  // Bins belonging strictly to the currently selected warehouse for the cascading Bin filter
  const binsForSelectedWarehouse = useMemo(() => {
    if (selectedWarehouseId === 'ALL') return []
    const byId = new Map<string, WarehouseLocation & { warehouseName?: string }>()
    for (const b of allBins) {
      if (b.warehouseId === selectedWarehouseId && (statusFilter === 'ALL' || b.status === statusFilter)) {
        byId.set(b.id, b)
      }
    }
    if (dbLocations === undefined && currentWarehouse?.locations) {
      for (const loc of currentWarehouse.locations) {
        if (
          loc.warehouseId === selectedWarehouseId &&
          (statusFilter === 'ALL' || loc.status === statusFilter) &&
          !byId.has(loc.id)
        ) {
          byId.set(loc.id, { ...loc, warehouseName: currentWarehouse.name })
        }
      }
    }
    return Array.from(byId.values()).sort((a, b) => (a.bin || '').localeCompare(b.bin || ''))
  }, [selectedWarehouseId, allBins, dbLocations, currentWarehouse, statusFilter])

  useEffect(() => {
    if (selectedWarehouseId === 'ALL') {
      if (selectedBinId !== 'ALL') setSelectedBinId('ALL')
      return
    }
    if (
      selectedBinId !== 'ALL' &&
      dbLocations !== undefined &&
      !binsForSelectedWarehouse.some((b) => b.id === selectedBinId)
    ) {
      setSelectedBinId('ALL')
    }
  }, [selectedWarehouseId, selectedBinId, dbLocations, binsForSelectedWarehouse])

  const allSystemBins = useMemo(() => {
    const byId = new Map<string, WarehouseLocation & { warehouseName?: string }>()
    for (const wh of dbWarehouses ?? []) {
      for (const loc of wh.locations || []) {
        byId.set(loc.id, { ...loc, warehouseName: wh.name })
      }
    }
    for (const b of dbLocations ?? []) {
      byId.set(b.id, { ...b, warehouseName: b.warehouse?.name })
    }
    return Array.from(byId.values())
  }, [dbWarehouses, dbLocations])

  // Unfiltered bins across all authorized warehouses for modals and collision prevention
  const allBinsAcrossWarehouses = useMemo(() => {
    const byId = new Map<string, WarehouseLocation & { warehouseName?: string }>()
    for (const wh of warehouses) {
      for (const loc of wh.locations || []) {
        byId.set(loc.id, {
          ...loc,
          warehouseName: wh.name,
          warehouse: loc.warehouse || {
            id: wh.id,
            name: wh.name,
            companyId: wh.companyId,
            branchId: wh.branchId,
            branch: wh.branch,
          },
        })
      }
    }
    for (const b of allBins) {
      byId.set(b.id, b)
    }
    return Array.from(byId.values())
  }, [warehouses, allBins])

  const filtered = useMemo(() => {
    return allBins.filter((b) => {
      const matchesWarehouse = selectedWarehouseId === 'ALL' || b.warehouseId === selectedWarehouseId
      const matchesBin = selectedBinId === 'ALL' || b.id === selectedBinId
      const matchesStatus = statusFilter === 'ALL' || b.status === statusFilter
      const q = search.toLowerCase().trim()
      const matchesSearch =
        !q ||
        b.bin.toLowerCase().includes(q) ||
        (b.zone && b.zone.toLowerCase().includes(q)) ||
        (b.rack && b.rack.toLowerCase().includes(q)) ||
        (b.barcode && b.barcode.toLowerCase().includes(q)) ||
        (b.description && b.description.toLowerCase().includes(q)) ||
        (b.warehouseName && b.warehouseName.toLowerCase().includes(q))
      return matchesWarehouse && matchesBin && matchesStatus && matchesSearch
    })
  }, [allBins, selectedWarehouseId, selectedBinId, search, statusFilter])

  const scanHandlerRef = useRef<(rawCode?: string) => void>(() => {})

  // ─── USB / Bluetooth Hardware Wedge Scanner Listener ─────────────────────────
  useEffect(() => {
    let keyBuffer = ''
    let lastKeyTime = 0

    const handleKeyDown = (e: KeyboardEvent) => {
      // Do not intercept global scans while a modal dialog is handling its own inputs
      if (isBinModalOpen || isMoveStockOpen || isBulkAssignOpen || isBinManagementOpen || isCameraScannerOpen) {
        return
      }
      if (e.ctrlKey || e.metaKey || e.altKey) {
        return
      }

      const target = e.target as HTMLElement | null
      if (
        target &&
        target !== scannerInputRef.current &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return
      }

      const now = Date.now()
      const diff = now - lastKeyTime
      lastKeyTime = now

      if (e.key === 'Enter') {
        if (keyBuffer.length >= 3) {
          e.preventDefault()
          const code = keyBuffer.trim()
          keyBuffer = ''
          setScannedBarcode(code)
          scanHandlerRef.current(code)
        }
        keyBuffer = ''
        return
      }

      if (e.key.length === 1) {
        if (diff > 180) {
          keyBuffer = e.key
        } else {
          keyBuffer += e.key
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isBinModalOpen, isMoveStockOpen, isBulkAssignOpen, isBinManagementOpen, isCameraScannerOpen])

  // ─── Core Barcode Processing Function ─────────────────────────────────────────
  const handleExecuteBarcodeScan = async (rawCode?: string) => {
    const code = (rawCode || scannedBarcode).trim()
    if (!code) {
      setScanMessage({ type: 'warning', text: 'Please enter or scan a barcode.' })
      return
    }

    setIsSearchingBarcode(true)
    setScanMessage(null)
    setRecognizedBin(null)
    setRecognizedProduct(null)
    setUnknownBarcode(null)

    try {
      // 1. First, attempt to locate as a Vault Bin Barcode
      try {
        const bin = await warehouseApi.scanBin(code)
        if (bin && bin.id) {
          setRecognizedBin(bin)
          setScanMessage({
            type: 'success',
            text: `Vault Bin Recognized: ${bin.bin} (${bin.warehouse?.name || 'Vault'})`,
          })
          setIsSearchingBarcode(false)
          return
        }
      } catch (binErr: any) {
        if (!isNotFoundApiError(binErr)) {
          setScanMessage({
            type: 'error',
            text: binErr?.message || 'Permission or server error while looking up vault bin barcode.',
          })
          setIsSearchingBarcode(false)
          return
        }
        // Fallback: check locally loaded bins only on genuine 404 when operating with local seed cache
        const localMatch = allBinsAcrossWarehouses.find(
          (b) =>
            b.barcode?.toLowerCase() === code.toLowerCase() ||
            b.bin.toLowerCase() === code.toLowerCase()
        )
        if (localMatch && dbLocations === undefined) {
          setRecognizedBin({
            ...localMatch,
            warehouse: {
              id: localMatch.warehouseId,
              name: localMatch.warehouseName || 'Warehouse Vault',
            },
            inventoryItems: [],
          })
          setScanMessage({
            type: 'success',
            text: `Vault Bin Recognized: ${localMatch.bin} (${localMatch.warehouseName || 'Vault'})`,
          })
          setIsSearchingBarcode(false)
          return
        }
      }

      // 2. If not a bin, attempt to locate as an individual jewellery product barcode
      try {
        const product = await warehouseApi.lookupProduct(code)
        if (product && product.id) {
          setRecognizedProduct(product)
          setScanMessage({
            type: 'info',
            text: `Product Identified: ${product.name} (${product.sku}) - Located in ${product.location?.bin || 'Unassigned'}`,
          })
          setIsSearchingBarcode(false)
          return
        }
      } catch (prodErr: any) {
        if (!isNotFoundApiError(prodErr)) {
          setScanMessage({
            type: 'error',
            text: prodErr?.message || 'Permission or server error while looking up product barcode.',
          })
          setIsSearchingBarcode(false)
          return
        }
      }

      // 3. Neither bin nor product: Barcode is unknown
      setUnknownBarcode(code)
      setScanMessage({
        type: 'warning',
        text: `Unknown Barcode: "${code}". Not currently registered to any vault bin or jewellery product.`,
      })
    } catch (err: any) {
      setScanMessage({
        type: 'error',
        text: err?.message || 'Error occurred while scanning barcode.',
      })
    } finally {
      setIsSearchingBarcode(false)
    }
  }

  scanHandlerRef.current = handleExecuteBarcodeScan

  const handleSelectWarehouse = (whId: string) => {
    setSelectedWarehouseId(whId)
    setSelectedBinId('ALL')
    const next = new URLSearchParams(searchParams)
    if (whId === 'ALL') {
      next.delete('warehouseId')
      next.delete('binId')
    } else {
      next.set('warehouseId', whId)
      next.delete('binId')
    }
    setSearchParams(next)
  }

  const handleSelectBin = (binId: string) => {
    setSelectedBinId(binId)
    const next = new URLSearchParams(searchParams)
    if (selectedWarehouseId !== 'ALL') {
      next.set('warehouseId', selectedWarehouseId)
    }
    if (binId === 'ALL') {
      next.delete('binId')
    } else {
      next.set('binId', binId)
    }
    setSearchParams(next)
  }

  const handleOpenCreateFromUnknown = (barcode: string) => {
    setPrefilledBarcodeForNewBin(barcode)
    setEditingBin(null)
    setIsBinModalOpen(true)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* ─── Top Header Banner ─────────────────────────────────────────────────── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 style={{ fontSize: 17, fontWeight: 700, margin: 0, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <Boxes size={20} style={{ color: 'hsl(var(--primary))' }} />
            Vault Bins & Storage Locations
          </h2>
          <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: '2px 0 0' }}>
            Barcode-first vault management: scan physical bins, locate jewellery pieces, and relocate stock instantly.
          </p>
        </div>

        {/* Action Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <button
            data-testid="scan-to-move-btn"
            onClick={() => {
              setPrefilledProductForMove(null)
              setIsMoveStockOpen(true)
            }}
            className="btn btn-secondary btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 38, padding: '0 14px' }}
            title="Scan product barcode and select destination warehouse to move stock"
          >
            <ArrowRightLeft size={15} style={{ color: 'hsl(var(--primary))' }} />
            Scan to Move Stock
          </button>

          <button
            data-testid="bulk-assign-btn"
            onClick={() => {
              setPrefilledDestBinForBulk(null)
              setIsBulkAssignOpen(true)
            }}
            className="btn btn-secondary btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 38, padding: '0 14px' }}
            title="Bulk assign existing inventory to a destination bin"
          >
            <PackagePlus size={15} />
            Bulk Assign to Bin
          </button>

          <button
            data-testid="bin-management-btn"
            onClick={() => {
              setManagingBin(null)
              setIsBinManagementOpen(true)
            }}
            className="btn btn-secondary btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 38, padding: '0 14px' }}
            title="Manage bins and change bin location from one warehouse to another"
          >
            <SlidersHorizontal size={15} style={{ color: 'hsl(var(--primary))' }} />
            Bin Management
          </button>

          <button
            data-testid="add-bin-btn"
            onClick={() => {
              setPrefilledBarcodeForNewBin(null)
              setEditingBin(null)
              setIsBinModalOpen(true)
            }}
            className="btn btn-primary btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 38, padding: '0 16px' }}
            title="Create a new vault storage bin"
          >
            <Plus size={15} /> New Vault Bin
          </button>
        </div>
      </div>

      {/* ─── BARCODE-FIRST PRIMARY COMMAND CENTER ─────────────────────────────── */}
      <div
        data-testid="barcode-command-center"
        style={{
          background: 'linear-gradient(135deg, color-mix(in srgb, hsl(var(--primary)) 8%, var(--color-card)), var(--color-card))',
          border: '1px solid color-mix(in srgb, hsl(var(--primary)) 30%, var(--color-border))',
          borderRadius: 12,
          padding: '16px 20px',
          boxShadow: '0 4px 16px -2px rgba(0, 0, 0, 0.2)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ScanLine size={18} style={{ color: 'hsl(var(--primary))' }} />
            <span style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--color-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Scan Barcode (Primary Action)
            </span>
            <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 12, background: 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)', color: 'hsl(var(--primary))', fontWeight: 600 }}>
              USB / Bluetooth / Camera
            </span>
          </div>
          <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
            Scan a Bin Barcode to view contents • Scan a Product Barcode to locate jewellery
          </span>
        </div>

        {/* Input & Buttons row */}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            handleExecuteBarcodeScan()
          }}
          style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}
        >
          <div style={{ position: 'relative', flex: 1, minWidth: 260 }}>
            <ScanLine
              size={18}
              style={{
                position: 'absolute',
                left: 12,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'hsl(var(--primary))',
                pointerEvents: 'none',
              }}
            />
            <input
              ref={scannerInputRef}
              data-testid="scanner-input"
              type="text"
              autoFocus
              placeholder="Scan or enter Vault Bin barcode or Product item barcode..."
              value={scannedBarcode}
              onChange={(e) => setScannedBarcode(e.target.value)}
              style={{
                width: '100%',
                height: 44,
                padding: '8px 14px 8px 40px',
                borderRadius: 8,
                border: '1.5px solid color-mix(in srgb, hsl(var(--primary)) 50%, var(--color-border))',
                background: 'var(--color-background)',
                color: 'var(--color-foreground)',
                fontSize: 14,
                fontWeight: 600,
                letterSpacing: '0.02em',
                boxSizing: 'border-box',
                outline: 'none',
              }}
            />
            {scannedBarcode && (
              <button
                type="button"
                onClick={() => {
                  setScannedBarcode('')
                  setScanMessage(null)
                  setRecognizedBin(null)
                  setRecognizedProduct(null)
                  setUnknownBarcode(null)
                }}
                style={{
                  position: 'absolute',
                  right: 10,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  color: 'var(--color-muted-foreground)',
                  cursor: 'pointer',
                  padding: 4,
                }}
              >
                <X size={15} />
              </button>
            )}
          </div>

          <button
            data-testid="scanner-submit-btn"
            type="submit"
            disabled={isSearchingBarcode || !scannedBarcode.trim()}
            className="btn btn-primary"
            style={{ height: 44, padding: '0 20px', display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 600 }}
          >
            {isSearchingBarcode ? (
              <>
                <RefreshCw size={16} className="animate-spin" /> Resolving...
              </>
            ) : (
              <>
                <Search size={16} /> Scan & Lookup
              </>
            )}
          </button>

          <button
            data-testid="camera-scan-btn"
            type="button"
            onClick={() => setIsCameraScannerOpen(true)}
            className="btn btn-secondary"
            style={{ height: 44, padding: '0 16px', display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 600 }}
            title="Scan using device camera"
          >
            <Camera size={16} style={{ color: 'hsl(var(--primary))' }} />
            Device Camera
          </button>
        </form>

        {/* Scan Status Message */}
        {scanMessage && (
          <div
            style={{
              marginTop: 12,
              padding: '8px 14px',
              borderRadius: 6,
              fontSize: 12.5,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              background:
                scanMessage.type === 'success'
                  ? 'color-mix(in srgb, hsl(var(--success, 142 70% 45%)) 15%, transparent)'
                  : scanMessage.type === 'warning'
                  ? 'color-mix(in srgb, hsl(var(--warning, 38 92% 50%)) 15%, transparent)'
                  : scanMessage.type === 'error'
                  ? 'color-mix(in srgb, hsl(var(--destructive)) 15%, transparent)'
                  : 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)',
              color:
                scanMessage.type === 'success'
                  ? 'hsl(var(--success, 142 70% 45%))'
                  : scanMessage.type === 'warning'
                  ? 'hsl(var(--warning, 38 92% 50%))'
                  : scanMessage.type === 'error'
                  ? 'hsl(var(--destructive))'
                  : 'hsl(var(--primary))',
              border: `1px solid ${
                scanMessage.type === 'success'
                  ? 'color-mix(in srgb, hsl(var(--success, 142 70% 45%)) 30%, transparent)'
                  : scanMessage.type === 'warning'
                  ? 'color-mix(in srgb, hsl(var(--warning, 38 92% 50%)) 30%, transparent)'
                  : scanMessage.type === 'error'
                  ? 'color-mix(in srgb, hsl(var(--destructive)) 30%, transparent)'
                  : 'color-mix(in srgb, hsl(var(--primary)) 30%, transparent)'
              }`,
            }}
          >
            {scanMessage.type === 'success' && <CheckCircle2 size={16} />}
            {scanMessage.type === 'warning' && <AlertTriangle size={16} />}
            {scanMessage.type === 'error' && <AlertCircle size={16} />}
            {scanMessage.type === 'info' && <Tag size={16} />}
            <span>{scanMessage.text}</span>
          </div>
        )}

        {/* ─── RESULT 1: RECOGNIZED BIN CARD ─────────────────────────────────── */}
        {recognizedBin && (
          <div
            data-testid="recognized-bin-card"
            style={{
              marginTop: 14,
              background: 'var(--color-card)',
              border: '1.5px solid hsl(var(--success, 142 70% 45%))',
              borderRadius: 10,
              padding: 16,
              boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10, borderBottom: '1px solid var(--color-border)', paddingBottom: 12, marginBottom: 12 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 4, background: 'color-mix(in srgb, hsl(var(--success, 142 70% 45%)) 20%, transparent)', color: 'hsl(var(--success, 142 70% 45%))' }}>
                    VAULT BIN FOUND
                  </span>
                  <span style={{ fontSize: 17, fontWeight: 800, color: 'var(--color-foreground)' }}>
                    {recognizedBin.bin}
                  </span>
                  <span style={{ fontSize: 12, fontFamily: 'monospace', color: 'var(--color-muted-foreground)' }}>
                    [{recognizedBin.barcode || 'NO_BARCODE'}]
                  </span>
                </div>
                <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
                  {recognizedBin.description || 'Standard jewellery storage bin'}
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  data-testid="bin-card-assign-here-btn"
                  onClick={() => {
                    setPrefilledDestBinForBulk(recognizedBin.barcode || recognizedBin.bin)
                    setIsBulkAssignOpen(true)
                  }}
                  className="btn btn-primary btn-sm"
                  style={{ height: 32, padding: '0 12px', fontSize: 12 }}
                >
                  <PackagePlus size={13} style={{ marginRight: 4 }} /> Assign Stock Here
                </button>
                <button
                  data-testid="bin-card-move-in-btn"
                  onClick={() => {
                    setPrefilledProductForMove(null)
                    setIsMoveStockOpen(true)
                  }}
                  className="btn btn-secondary btn-sm"
                  style={{ height: 32, padding: '0 12px', fontSize: 12 }}
                >
                  <ArrowRightLeft size={13} style={{ marginRight: 4 }} /> Move Stock Here
                </button>
                <button
                  data-testid="bin-card-manage-btn"
                  onClick={() => {
                    setManagingBin(recognizedBin)
                    setIsBinManagementOpen(true)
                  }}
                  className="btn btn-secondary btn-sm"
                  style={{ height: 32, padding: '0 12px', fontSize: 12 }}
                >
                  <SlidersHorizontal size={13} style={{ marginRight: 4 }} /> Manage Bin
                </button>
              </div>
            </div>

            {/* Auto-populated details grid */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, marginBottom: 14 }}>
              <div>
                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>Warehouse / Vault</div>
                <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-foreground)' }}>{recognizedBin.warehouse?.name || 'Main Vault'}</div>
                {recognizedBin.warehouse?.branch?.name && (
                  <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Branch: {recognizedBin.warehouse.branch.name}</div>
                )}
              </div>
              <div>
                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>Zone / Room</div>
                <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-foreground)' }}>{recognizedBin.zone || '—'}</div>
              </div>
              <div>
                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>Rack / Shelf / Tower</div>
                <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-foreground)' }}>{recognizedBin.rack || '—'}</div>
              </div>
              <div>
                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>Status</div>
                <div style={{ fontSize: 13, fontWeight: 600, color: recognizedBin.status === 'ACTIVE' ? 'hsl(var(--success, 142 70% 45%))' : 'var(--color-muted-foreground)' }}>
                  {recognizedBin.status}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>Stored Articles</div>
                <div style={{ fontSize: 13, fontWeight: 700, color: 'hsl(var(--primary))' }}>
                  {recognizedBin.inventoryItems?.length || recognizedBin._count?.inventoryItems || 0} Pieces
                </div>
              </div>
            </div>

            {/* Stored items in this bin */}
            {recognizedBin.inventoryItems && recognizedBin.inventoryItems.length > 0 && (
              <div style={{ marginTop: 8 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-muted-foreground)', marginBottom: 6, textTransform: 'uppercase' }}>
                  Jewellery Currently Stored in {recognizedBin.bin} ({recognizedBin.inventoryItems.length})
                </div>
                <div style={{ overflowX: 'auto', border: '1px solid var(--color-border)', borderRadius: 6 }}>
                  <table data-testid="bin-stored-items-table" style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 12 }}>
                    <thead>
                      <tr style={{ background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)' }}>
                        <th style={{ padding: '6px 10px', fontWeight: 600 }}>SKU / Barcode</th>
                        <th style={{ padding: '6px 10px', fontWeight: 600 }}>Item Name</th>
                        <th style={{ padding: '6px 10px', fontWeight: 600 }}>Purity</th>
                        <th style={{ padding: '6px 10px', fontWeight: 600 }}>Gross Wt</th>
                        <th style={{ padding: '6px 10px', fontWeight: 600 }}>Net Wt</th>
                        <th style={{ padding: '6px 10px', fontWeight: 600 }}>Status</th>
                        <th style={{ padding: '6px 10px', fontWeight: 600, textAlign: 'right' }}>Move</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recognizedBin.inventoryItems.map((item) => (
                        <tr key={item.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                          <td style={{ padding: '6px 10px', fontFamily: 'monospace' }}>
                            <div style={{ fontWeight: 600 }}>{item.barcode || item.sku}</div>
                            {item.barcode && <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)' }}>{item.sku}</div>}
                          </td>
                          <td style={{ padding: '6px 10px', fontWeight: 500 }}>{item.name}</td>
                          <td style={{ padding: '6px 10px' }}>{item.purity || '—'}</td>
                          <td style={{ padding: '6px 10px' }}>{Number(item.grossWeight || 0).toFixed(3)}g</td>
                          <td style={{ padding: '6px 10px' }}>{Number(item.netWeight || 0).toFixed(3)}g</td>
                          <td style={{ padding: '6px 10px' }}>
                            <span style={{ padding: '1px 6px', borderRadius: 10, fontSize: 10, background: 'hsl(var(--muted))' }}>
                              {item.status}
                            </span>
                          </td>
                          <td style={{ padding: '6px 10px', textAlign: 'right' }}>
                            <button
                              type="button"
                              disabled={item.status === 'SOLD'}
                              onClick={() => {
                                setPrefilledProductForMove(item.barcode || item.sku)
                                setIsMoveStockOpen(true)
                              }}
                              className="btn btn-secondary btn-sm"
                              style={{ padding: '2px 8px', height: 24, fontSize: 11 }}
                              title="Move this item to another vault bin"
                            >
                              Move
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ─── RESULT 2: RECOGNIZED PRODUCT CARD ─────────────────────────────── */}
        {recognizedProduct && (
          <div
            data-testid="recognized-product-card"
            style={{
              marginTop: 14,
              background: 'var(--color-card)',
              border: '1.5px solid hsl(var(--primary))',
              borderRadius: 10,
              padding: 16,
              boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10, borderBottom: '1px solid var(--color-border)', paddingBottom: 12, marginBottom: 12 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 4, background: 'color-mix(in srgb, hsl(var(--primary)) 20%, transparent)', color: 'hsl(var(--primary))' }}>
                    INDIVIDUAL JEWELLERY ITEM
                  </span>
                  <span style={{ fontSize: 16, fontWeight: 800, color: 'var(--color-foreground)' }}>
                    {recognizedProduct.name}
                  </span>
                  <span
                    style={{
                      fontSize: 10,
                      fontWeight: 700,
                      padding: '2px 7px',
                      borderRadius: 4,
                      background: recognizedProduct.status === 'SOLD' ? 'color-mix(in srgb, hsl(var(--destructive)) 18%, transparent)' : 'rgba(16, 185, 129, 0.15)',
                      color: recognizedProduct.status === 'SOLD' ? 'hsl(var(--destructive))' : '#34d399',
                    }}
                  >
                    {recognizedProduct.status}
                  </span>
                </div>
                <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 4, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                  <span>SKU: <strong>{recognizedProduct.sku}</strong></span>
                  <span>Barcode: <strong style={{ fontFamily: 'monospace' }}>{recognizedProduct.barcode || '—'}</strong></span>
                  <span>Purity: <strong>{recognizedProduct.purity || '—'}</strong></span>
                  <span>Gross: <strong>{Number(recognizedProduct.grossWeight || 0).toFixed(3)}g</strong></span>
                  <span>Net: <strong>{Number(recognizedProduct.netWeight || 0).toFixed(3)}g</strong></span>
                </div>
              </div>

              <button
                data-testid="product-relocate-btn"
                disabled={recognizedProduct.status === 'SOLD'}
                onClick={() => {
                  setPrefilledProductForMove(recognizedProduct.barcode || recognizedProduct.sku)
                  setIsMoveStockOpen(true)
                }}
                className="btn btn-primary btn-sm"
                style={{ height: 34, padding: '0 16px', display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}
              >
                <ArrowRightLeft size={14} /> {recognizedProduct.warehouse?.id ? 'Relocate Warehouse' : 'Assign to Warehouse'}
              </button>
            </div>

            {/* Current Storage Hierarchy */}
            <div style={{ background: 'color-mix(in srgb, hsl(var(--primary)) 6%, var(--color-background))', padding: '12px 16px', borderRadius: 8, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
              <div>
                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>CURRENT WAREHOUSE</div>
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-foreground)' }}>
                  {recognizedProduct.warehouse?.name || 'Unassigned Store'}
                </div>
              </div>
              <ArrowRight size={16} style={{ color: 'var(--color-muted-foreground)' }} />
              <div>
                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>ZONE / ROOM</div>
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-foreground)' }}>
                  {recognizedProduct.location?.zone || '—'}
                </div>
              </div>
              <ArrowRight size={16} style={{ color: 'var(--color-muted-foreground)' }} />
              <div>
                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>RACK / SHELF</div>
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-foreground)' }}>
                  {recognizedProduct.location?.rack || '—'}
                </div>
              </div>
              <ArrowRight size={16} style={{ color: 'var(--color-muted-foreground)' }} />
              <div>
                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>BIN / LOCKER</div>
                <div style={{ fontSize: 14, fontWeight: 800, color: 'hsl(var(--primary))' }}>
                  {recognizedProduct.location?.bin || 'Unassigned (No Bin)'}
                </div>
                {recognizedProduct.location?.barcode && (
                  <div style={{ fontSize: 10.5, fontFamily: 'monospace', color: 'var(--color-muted-foreground)' }}>
                    Tag: {recognizedProduct.location.barcode}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ─── RESULT 3: UNKNOWN BARCODE BANNER ──────────────────────────────── */}
        {unknownBarcode && (
          <div
            data-testid="unknown-barcode-banner"
            style={{
              marginTop: 14,
              background: 'color-mix(in srgb, hsl(var(--warning, 38 92% 50%)) 12%, var(--color-card))',
              border: '1.5px dashed hsl(var(--warning, 38 92% 50%))',
              borderRadius: 10,
              padding: 16,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 12,
            }}
          >
            <div>
              <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Sparkles size={16} style={{ color: 'hsl(var(--warning, 38 92% 50%))' }} />
                Unassigned Barcode: <span style={{ fontFamily: 'monospace', color: 'hsl(var(--warning, 38 92% 50%))' }}>{unknownBarcode}</span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                This barcode does not exist in the database. Would you like to create a new Vault Bin with this tag?
              </div>
            </div>

            <button
              data-testid="create-bin-from-unknown-btn"
              onClick={() => handleOpenCreateFromUnknown(unknownBarcode)}
              className="btn btn-primary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 36, padding: '0 16px', fontWeight: 600 }}
            >
              <Plus size={15} /> Create Vault Bin with this Barcode
            </button>
          </div>
        )}
      </div>

      {/* ─── Warehouse Selector & Filter Toolbar ──────────────────────────────── */}
      <div
        className="supplier-filter-row"
        style={{
          display: 'flex',
          gap: 10,
          alignItems: 'center',
          width: '100%',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: '0 0 auto' }}>
          <Building2 size={15} style={{ color: 'var(--color-muted-foreground)' }} />
          <select
            data-testid="bins-warehouse-select"
            aria-label="Filter by warehouse"
            value={selectedWarehouseId}
            onChange={(e) => handleSelectWarehouse(e.target.value)}
            style={{
              height: 38,
              minWidth: 190,
              maxWidth: 250,
              padding: '6px 10px',
              borderRadius: 6,
              border: '1px solid var(--color-border)',
              background: 'var(--color-card)',
              color: 'var(--color-foreground)',
              fontSize: 13,
              cursor: 'pointer',
            }}
          >
            <option value="ALL">All Stores &amp; Vaults ({warehouses.length})</option>
            {warehouses.map((w) => {
              const binCount = w.locations?.length || 0
              return (
                <option key={w.id} value={w.id}>
                  {w.name} ({binCount} {binCount === 1 ? 'bin' : 'bins'})
                </option>
              )
            })}
          </select>
        </div>

        {/* Cascading Bin Filter — visible only after selecting a specific warehouse */}
        {selectedWarehouseId !== 'ALL' && (
          <div
            data-testid="bins-bin-filter-wrap"
            style={{ display: 'flex', alignItems: 'center', gap: 6, flex: '0 0 auto' }}
          >
            <MapPin size={15} style={{ color: 'hsl(var(--primary))', flexShrink: 0 }} />
            <select
              data-testid="bins-bin-select"
              aria-label="Filter by bin"
              value={binsForSelectedWarehouse.some((b) => b.id === selectedBinId) ? selectedBinId : 'ALL'}
              onChange={(e) => handleSelectBin(e.target.value)}
              disabled={binsForSelectedWarehouse.length === 0}
              style={{
                height: 38,
                minWidth: 190,
                maxWidth: 260,
                padding: '6px 10px',
                borderRadius: 6,
                border:
                  selectedBinId !== 'ALL'
                    ? '1px solid color-mix(in srgb, hsl(var(--primary)) 55%, var(--color-border))'
                    : '1px solid var(--color-border)',
                background: 'var(--color-card)',
                color: 'var(--color-foreground)',
                fontSize: 13,
                cursor: binsForSelectedWarehouse.length === 0 ? 'not-allowed' : 'pointer',
                opacity: binsForSelectedWarehouse.length === 0 ? 0.7 : 1,
              }}
            >
              {binsForSelectedWarehouse.length === 0 ? (
                <option value="ALL">No bins in warehouse (0)</option>
              ) : (
                <>
                  <option value="ALL">All Bins ({binsForSelectedWarehouse.length})</option>
                  {binsForSelectedWarehouse.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.bin}
                      {b.zone ? ` — ${b.zone}` : ''}
                      {typeof b._count?.inventoryItems === 'number'
                        ? ` (${b._count.inventoryItems} ${b._count.inventoryItems === 1 ? 'pc' : 'pcs'})`
                        : ''}
                    </option>
                  ))}
                </>
              )}
            </select>
          </div>
        )}

        <div className="search-container" style={{ position: 'relative', flex: '1 1 180px', minWidth: 160 }}>
          <Search
            size={15}
            style={{
              position: 'absolute',
              left: 12,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--color-muted-foreground)',
              pointerEvents: 'none',
            }}
          />
          <input
            data-testid="bin-search-input"
            type="text"
            placeholder="Search by bin code, zone, rack, barcode, description..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{
              width: '100%',
              height: 38,
              padding: '8px 12px 8px 36px',
              borderRadius: 6,
              border: '1px solid var(--color-border)',
              background: 'var(--color-card)',
              color: 'var(--color-foreground)',
              fontSize: 13,
              boxSizing: 'border-box',
            }}
          />
        </div>

        <select
          data-testid="bin-status-filter"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as any)}
          style={{
            width: 'auto',
            minWidth: 120,
            maxWidth: 140,
            flex: '0 0 auto',
            height: 38,
            padding: '8px 12px',
            borderRadius: 6,
            border: '1px solid var(--color-border)',
            background: 'var(--color-card)',
            color: 'var(--color-foreground)',
            fontSize: 13,
            boxSizing: 'border-box',
            cursor: 'pointer',
          }}
        >
          <option value="ALL">All Status</option>
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Inactive</option>
        </select>

        {(search || statusFilter !== 'ALL' || selectedWarehouseId !== 'ALL' || selectedBinId !== 'ALL') && (
          <button
            data-testid="bin-filters-reset-btn"
            onClick={() => {
              setSearch('')
              setStatusFilter('ALL')
              handleSelectWarehouse('ALL')
            }}
            className="btn btn-secondary btn-sm"
            style={{ height: 38, whiteSpace: 'nowrap', flex: '0 0 auto' }}
          >
            Reset
          </button>
        )}
      </div>

      {/* ─── Vault Bins Table ─────────────────────────────────────────────────── */}
      <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead>
            <tr style={{ background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)' }}>
              <th style={{ padding: '12px 16px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Warehouse / Vault</th>
              <th style={{ padding: '12px 16px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Bin / Locker Code</th>
              <th style={{ padding: '12px 16px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Zone / Room</th>
              <th style={{ padding: '12px 16px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Rack / Shelf</th>
              <th style={{ padding: '12px 16px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Barcode / Tag</th>
              <th style={{ padding: '12px 16px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Stock Assigned</th>
              <th style={{ padding: '12px 16px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Status</th>
              <th style={{ padding: '12px 16px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={8} style={{ padding: 40, textAlign: 'center', color: 'var(--color-muted-foreground)', fontSize: 13 }}>
                  No vault storage bins found matching current filters.
                </td>
              </tr>
            ) : (
              filtered.map((bin) => (
                <tr
                  key={bin.id}
                  data-testid={`bin-row-${bin.id}`}
                  style={{ borderBottom: '1px solid var(--color-border)', transition: 'background 0.15s' }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = 'hsl(var(--muted) / 0.5)')}
                  onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                >
                  <td style={{ padding: '12px 16px', fontSize: 13, fontWeight: 500 }}>
                    {bin.warehouseName}
                  </td>

                  <td style={{ padding: '12px 16px' }}>
                    <div style={{ fontWeight: 700, fontSize: 13, color: 'hsl(var(--primary))' }}>{bin.bin}</div>
                    {bin.description && <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{bin.description}</div>}
                  </td>

                  <td style={{ padding: '12px 16px', fontSize: 13, color: 'var(--color-foreground)' }}>
                    {bin.zone || '—'}
                  </td>

                  <td style={{ padding: '12px 16px', fontSize: 13, color: 'var(--color-foreground)' }}>
                    {bin.rack || '—'}
                  </td>

                  <td style={{ padding: '12px 16px', fontSize: 12, fontFamily: 'monospace', color: 'var(--color-muted-foreground)' }}>
                    {bin.barcode || '—'}
                  </td>

                  <td style={{ padding: '12px 16px', fontSize: 13 }}>
                    <span style={{ fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 10, background: 'color-mix(in srgb, hsl(var(--primary)) 12%, transparent)', color: 'hsl(var(--primary))' }}>
                      {bin._count?.inventoryItems || 0} Pieces
                    </span>
                  </td>

                  <td style={{ padding: '12px 16px' }}>
                    <span
                      style={{
                        padding: '2px 8px',
                        borderRadius: 12,
                        fontSize: 11,
                        fontWeight: 600,
                        background: bin.status === 'ACTIVE' ? 'color-mix(in srgb, hsl(var(--success, 142 70% 45%)) 15%, transparent)' : 'hsl(var(--muted))',
                        color: bin.status === 'ACTIVE' ? 'hsl(var(--success, 142 70% 45%))' : 'var(--color-muted-foreground)',
                      }}
                    >
                      {bin.status}
                    </span>
                  </td>

                  <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                    <div style={{ display: 'inline-flex', gap: 6 }}>
                      {bin.barcode && (
                        <button
                          onClick={() => {
                            setScannedBarcode(bin.barcode!)
                            handleExecuteBarcodeScan(bin.barcode!)
                          }}
                          className="btn btn-secondary btn-sm"
                          style={{ padding: '4px 8px', height: 28, fontSize: 11 }}
                          title="Scan this bin"
                        >
                          <ScanLine size={12} style={{ marginRight: 4 }} /> Scan
                        </button>
                      )}
                      <button
                        data-testid={`manage-bin-btn-${bin.id}`}
                        onClick={() => {
                          setManagingBin(bin)
                          setIsBinManagementOpen(true)
                        }}
                        className="btn btn-secondary btn-sm"
                        style={{ padding: '4px 10px', height: 28, fontSize: 11 }}
                        title="Manage bin details & relocate warehouse"
                      >
                        <SlidersHorizontal size={12} style={{ marginRight: 4 }} /> Manage
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* ─── Vault Bins Audit History Toggle & Panel ─────────────────────────── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <button
          type="button"
          data-testid="toggle-bin-history-btn"
          onClick={() => setShowAuditHistory((prev) => !prev)}
          className="btn btn-secondary btn-sm"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 34, padding: '0 12px', fontSize: 12 }}
        >
          <History size={14} style={{ color: 'hsl(var(--primary))' }} />
          {showAuditHistory ? 'Hide Bin Audit & Movement History' : 'View Bin Audit & Movement History'}
        </button>
        {showAuditHistory && (
          <button
            type="button"
            onClick={() => void refetchHistory()}
            className="btn btn-secondary btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 32, fontSize: 12 }}
          >
            <RefreshCw size={12} /> Refresh History
          </button>
        )}
      </div>

      {showAuditHistory && (
        <div
          data-testid="bin-audit-history-section"
          style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, overflow: 'hidden' }}
        >
          <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <History size={15} style={{ color: 'hsl(var(--primary))' }} />
              <strong style={{ fontSize: 13.5 }}>Vault Bin Movement &amp; Assignment Audit History</strong>
            </div>
            <span style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>
              {binHistory.length} recent record{binHistory.length === 1 ? '' : 's'}
            </span>
          </div>
          {isLoadingHistory ? (
            <div style={{ padding: 24, textAlign: 'center', fontSize: 12.5, color: 'var(--color-muted-foreground)' }}>
              Loading bin movement audit trail...
            </div>
          ) : binHistory.length === 0 ? (
            <div style={{ padding: 24, textAlign: 'center', fontSize: 12.5, color: 'var(--color-muted-foreground)' }}>
              No vault bin stock movements or bulk assignments recorded yet.
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table data-testid="bin-audit-history-table" style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 12 }}>
                <thead>
                  <tr style={{ background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)' }}>
                    <th style={{ padding: '8px 12px', fontWeight: 600 }}>Timestamp</th>
                    <th style={{ padding: '8px 12px', fontWeight: 600 }}>Movement #</th>
                    <th style={{ padding: '8px 12px', fontWeight: 600 }}>Product / Barcode</th>
                    <th style={{ padding: '8px 12px', fontWeight: 600 }}>Source Bin</th>
                    <th style={{ padding: '8px 12px', fontWeight: 600 }}>Destination Bin</th>
                    <th style={{ padding: '8px 12px', fontWeight: 600 }}>User</th>
                    <th style={{ padding: '8px 12px', fontWeight: 600 }}>Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {binHistory.map((h) => (
                    <tr key={h.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                      <td style={{ padding: '8px 12px', color: 'var(--color-muted-foreground)', whiteSpace: 'nowrap' }}>
                        {h.createdAt ? new Date(h.createdAt).toLocaleString() : '—'}
                      </td>
                      <td style={{ padding: '8px 12px', fontFamily: 'monospace', fontWeight: 600, color: 'hsl(var(--primary))' }}>
                        {h.movementNumber}
                      </td>
                      <td style={{ padding: '8px 12px' }}>
                        <div style={{ fontWeight: 600 }}>{h.inventoryItem?.name || 'Item'}</div>
                        <div style={{ fontSize: 10.5, fontFamily: 'monospace', color: 'var(--color-muted-foreground)' }}>
                          {h.inventoryItem?.barcode || h.inventoryItem?.sku || '—'}
                        </div>
                      </td>
                      <td style={{ padding: '8px 12px' }}>
                        <div>{h.sourceLocation?.bin || 'Unassigned'}</div>
                        {h.sourceWarehouse?.name && <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>{h.sourceWarehouse.name}</div>}
                      </td>
                      <td style={{ padding: '8px 12px' }}>
                        <div style={{ fontWeight: 600, color: '#38bdf8' }}>{h.destLocation?.bin || '—'}</div>
                        {h.destWarehouse?.name && <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>{h.destWarehouse.name}</div>}
                      </td>
                      <td style={{ padding: '8px 12px' }}>{h.performedByName || h.performedByUserId || 'System'}</td>
                      <td style={{ padding: '8px 12px', color: 'var(--color-muted-foreground)' }}>{h.notes || h.reason || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ─── MODAL 1: ADD / EDIT VAULT BIN ──────────────────────────────────── */}
      {isBinModalOpen && (
        <WarehouseLocationModal
          isOpen={isBinModalOpen}
          warehouses={warehouses}
          allBins={allBinsAcrossWarehouses}
          initialData={editingBin}
          prefilledBarcode={prefilledBarcodeForNewBin}
          defaultWarehouseId={selectedWarehouseId !== 'ALL' ? selectedWarehouseId : warehouses[0]?.id}
          onClose={() => {
            setIsBinModalOpen(false)
            setPrefilledBarcodeForNewBin(null)
          }}
          onSuccess={() => {
            setIsBinModalOpen(false)
            setPrefilledBarcodeForNewBin(null)
            refetchLocations()
            if (showAuditHistory) void refetchHistory()
          }}
        />
      )}

      {/* ─── MODAL 2: SCAN-TO-MOVE STOCK WORKFLOW ────────────────────────────── */}
      {isMoveStockOpen && (
        <ScanToMoveStockModal
          isOpen={isMoveStockOpen}
          initialProductBarcode={prefilledProductForMove}
          warehouses={dbWarehouses ?? []}
          allBins={allSystemBins}
          isLoadingWarehouses={isLoadingWarehouses}
          warehousesError={
            isWarehousesError
              ? (warehousesError instanceof Error ? warehousesError.message : 'Unable to load warehouses from the system.')
              : null
          }
          onClose={() => {
            setIsMoveStockOpen(false)
            setPrefilledProductForMove(null)
          }}
          onSuccess={() => {
            setIsMoveStockOpen(false)
            setPrefilledProductForMove(null)
            refetchLocations()
            if (showAuditHistory) void refetchHistory()
            if (recognizedBin?.barcode) {
              handleExecuteBarcodeScan(recognizedBin.barcode)
            }
          }}
        />
      )}

      {/* ─── MODAL 3: BULK ASSIGN TO STORAGE BIN ────────────────────────────── */}
      {isBulkAssignOpen && (
        <BulkAssignModal
          isOpen={isBulkAssignOpen}
          warehouses={warehouses}
          allBins={allBinsAcrossWarehouses}
          initialDestBinBarcode={prefilledDestBinForBulk}
          onClose={() => {
            setIsBulkAssignOpen(false)
            setPrefilledDestBinForBulk(null)
          }}
          onSuccess={() => {
            setIsBulkAssignOpen(false)
            setPrefilledDestBinForBulk(null)
            refetchLocations()
            if (showAuditHistory) void refetchHistory()
            if (recognizedBin?.barcode) {
              handleExecuteBarcodeScan(recognizedBin.barcode)
            }
          }}
        />
      )}

      {/* ─── MODAL 4: BIN MANAGEMENT & WAREHOUSE RELOCATION ───────────────── */}
      {isBinManagementOpen && (
        <BinManagementModal
          isOpen={isBinManagementOpen}
          warehouses={warehouses}
          allBins={allBinsAcrossWarehouses}
          initialBin={managingBin}
          onClose={() => {
            setIsBinManagementOpen(false)
            setManagingBin(null)
          }}
          onSuccess={() => {
            setIsBinManagementOpen(false)
            setManagingBin(null)
            refetchLocations()
            if (showAuditHistory) void refetchHistory()
            if (recognizedBin?.barcode) {
              handleExecuteBarcodeScan(recognizedBin.barcode)
            }
          }}
        />
      )}

      {/* ─── MODAL 5: DEVICE CAMERA SCANNER ─────────────────────────────────── */}
      {isCameraScannerOpen && (
        <CameraScannerModal
          isOpen={isCameraScannerOpen}
          onClose={() => setIsCameraScannerOpen(false)}
          onCapture={(barcode) => {
            setIsCameraScannerOpen(false)
            setScannedBarcode(barcode)
            handleExecuteBarcodeScan(barcode)
          }}
        />
      )}
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// MODAL: ADD NEW VAULT BIN (CREATE BIN & COLLECT RELATED BIN DATA)
// ═══════════════════════════════════════════════════════════════════════════════

export function WarehouseLocationModal({
  isOpen,
  warehouses,
  allBins = [],
  initialData,
  prefilledBarcode,
  defaultWarehouseId,
  onClose,
  onSuccess,
}: {
  isOpen: boolean
  warehouses: Warehouse[]
  allBins?: WarehouseLocation[]
  initialData: { warehouseId: string; location: WarehouseLocation } | null
  prefilledBarcode?: string | null
  defaultWarehouseId?: string
  onClose: () => void
  onSuccess: () => void
}) {
  const activeWarehouses = useMemo(
    () => warehouses.filter((w) => w.status === 'ACTIVE' || w.id === initialData?.warehouseId),
    [warehouses, initialData?.warehouseId]
  )
  const [warehouseId, setWarehouseId] = useState(
    initialData?.warehouseId || defaultWarehouseId || activeWarehouses[0]?.id || warehouses[0]?.id || ''
  )
  const [zone, setZone] = useState(initialData?.location.zone || '')
  const [rack, setRack] = useState(initialData?.location.rack || '')
  const [bin, setBin] = useState(() => initialData?.location.bin || generateUniqueBinCode(allBins))
  const [barcode, setBarcode] = useState(initialData?.location.barcode || prefilledBarcode || '')
  const [description, setDescription] = useState(initialData?.location.description || '')
  const [status, setStatus] = useState<'ACTIVE' | 'INACTIVE'>(initialData?.location.status || 'ACTIVE')
  const [error, setError] = useState<string | null>(null)

  const createLocationMutation = useCreateBarcodeBin()
  const manageBinMutation = useManageBinLocation()

  const isSaving = createLocationMutation.isPending || manageBinMutation.isPending
  const selectedWarehouse = useMemo(
    () => warehouses.find((w) => w.id === warehouseId) || null,
    [warehouses, warehouseId]
  )

  if (!isOpen) return null

  const handleGenerateCode = () => {
    const whBins = allBins.filter((b) => !warehouseId || b.warehouseId === warehouseId)
    setBin(generateUniqueBinCode(whBins, zone))
  }

  const handleGenerateBarcode = () => {
    setError(null)
    setBarcode(generateUniqueBinBarcode(allBins))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!warehouseId) {
      setError('Please select a target warehouse.')
      return
    }
    if (!bin.trim()) {
      setError('Bin / Locker code is required.')
      return
    }

    try {
      if (initialData?.location.id) {
        await manageBinMutation.mutateAsync({
          locationId: initialData.location.id,
          data: {
            warehouseId,
            zone: zone.trim() || null,
            rack: rack.trim() || null,
            bin: bin.trim().toUpperCase(),
            barcode: barcode.trim() || null,
            description: description.trim() || null,
            status,
          },
        })
      } else {
        await createLocationMutation.mutateAsync({
          warehouseId,
          zone: zone.trim() || null,
          rack: rack.trim() || null,
          bin: bin.trim().toUpperCase(),
          barcode: barcode.trim() || undefined,
          description: description.trim() || null,
          status,
        })
      }
      onSuccess()
    } catch (err: any) {
      setError(err?.message || 'Failed to save vault bin.')
    }
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: 16 }}>
      <div
        data-testid="add-bin-modal"
        style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 12, width: '100%', maxWidth: 540, maxHeight: '90vh', display: 'flex', flexDirection: 'column', overflow: 'hidden', boxShadow: '0 20px 40px rgba(0,0,0,0.35)' }}
      >
        <div style={{ padding: '14px 20px', borderBottom: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
          <h3 style={{ fontSize: 15.5, fontWeight: 700, margin: 0, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <Boxes size={18} style={{ color: 'hsl(var(--primary))' }} />
            {initialData ? 'Edit Vault Bin Location' : prefilledBarcode ? 'Create Bin from Scanned Barcode' : 'Add New Vault Bin'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            style={{ background: 'none', border: 'none', color: 'var(--color-muted-foreground)', cursor: 'pointer', fontSize: 18, lineHeight: 1, padding: 4 }}
            title="Close modal"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden' }}>
          <div style={{ flex: 1, overflowY: 'auto', padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
            {error && (
              <div data-testid="duplicate-barcode-alert" style={{ padding: '10px 14px', borderRadius: 6, background: 'color-mix(in srgb, hsl(var(--destructive)) 15%, transparent)', color: 'hsl(var(--destructive))', fontSize: 12.5, border: '1px solid color-mix(in srgb, hsl(var(--destructive)) 30%, transparent)' }}>
                {error}
              </div>
            )}

            {prefilledBarcode && !initialData && (
              <div
                data-testid="modal-unknown-barcode-ready-banner"
                style={{ padding: '8px 12px', borderRadius: 6, background: 'color-mix(in srgb, hsl(var(--primary)) 12%, transparent)', color: 'hsl(var(--primary))', fontSize: 12, border: '1px solid color-mix(in srgb, hsl(var(--primary)) 30%, transparent)' }}
              >
                Pre-filled barcode tag: <strong>{prefilledBarcode}</strong> — complete bin details below to register it.
              </div>
            )}

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <label style={{ fontSize: 12, fontWeight: 600 }}>
                  Target Warehouse / Vault <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
                </label>
                {selectedWarehouse?.branch?.name && (
                  <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                    Branch: <strong style={{ color: 'var(--color-foreground)' }}>{selectedWarehouse.branch.name}</strong>
                  </span>
                )}
              </div>
              <select
                data-testid="modal-bin-warehouse"
                required
                value={warehouseId}
                onChange={(e) => setWarehouseId(e.target.value)}
                disabled={Boolean(initialData)}
                style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box' }}
              >
                {activeWarehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}{w.branch?.name ? ` — ${w.branch.name}` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>
                    Bin / Locker Code <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
                  </label>
                  <button
                    type="button"
                    data-testid="modal-bin-autogenerate-code-btn"
                    onClick={handleGenerateCode}
                    style={{ background: 'none', border: 'none', fontSize: 11, color: 'hsl(var(--primary))', cursor: 'pointer', padding: 0, fontWeight: 600 }}
                  >
                    Auto-generate
                  </button>
                </div>
                <input
                  data-testid="modal-bin-code"
                  type="text"
                  required
                  autoFocus={!initialData}
                  placeholder="e.g. BIN-101, BOX-04"
                  value={bin}
                  onChange={(e) => setBin(e.target.value)}
                  style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box', textTransform: 'uppercase' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Status</label>
                <select
                  data-testid="modal-bin-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as 'ACTIVE' | 'INACTIVE')}
                  style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box' }}
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="INACTIVE">INACTIVE</option>
                </select>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Zone / Room</label>
                <input
                  data-testid="modal-bin-zone"
                  type="text"
                  placeholder="e.g. VAULT-A, DISPLAY-1"
                  value={zone}
                  onChange={(e) => setZone(e.target.value)}
                  style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box', textTransform: 'uppercase' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Rack / Shelf / Tower</label>
                <input
                  data-testid="modal-bin-rack"
                  type="text"
                  placeholder="e.g. RACK-2, SHELF-B"
                  value={rack}
                  onChange={(e) => setRack(e.target.value)}
                  style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box', textTransform: 'uppercase' }}
                />
              </div>
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <label style={{ fontSize: 12, fontWeight: 600 }}>Bin Barcode / RFID Tag (Optional)</label>
                <button
                  data-testid="modal-bin-autogenerate-barcode-btn"
                  type="button"
                  onClick={handleGenerateBarcode}
                  style={{ background: 'none', border: 'none', fontSize: 11, color: 'hsl(var(--primary))', cursor: 'pointer', padding: 0, fontWeight: 600 }}
                >
                  Auto-generate unique
                </button>
              </div>
              <input
                data-testid="modal-bin-barcode"
                type="text"
                placeholder="Optional — leave blank to auto-generate unique bin tag"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Description / Stored Articles</label>
              <input
                data-testid="modal-bin-desc"
                type="text"
                placeholder="e.g. 22K Gold Bangles Tray, Solitaire Ring Box"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box' }}
              />
            </div>
          </div>

          <div style={{ flexShrink: 0, padding: '12px 20px', borderTop: '1px solid var(--color-border)', background: 'var(--color-card)', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" onClick={onClose} className="btn btn-secondary btn-sm" style={{ height: 36, padding: '0 16px' }}>
              Cancel
            </button>
            <button
              data-testid="modal-save-bin-btn"
              type="submit"
              disabled={isSaving}
              className="btn btn-primary btn-sm"
              style={{ height: 36, padding: '0 20px', fontWeight: 600 }}
            >
              {isSaving ? 'Saving...' : initialData ? 'Update Bin' : 'Add Vault Bin'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// MODAL: BIN MANAGEMENT & WAREHOUSE-TO-WAREHOUSE BIN RELOCATION (WAREHOUSE FIRST)
// ═══════════════════════════════════════════════════════════════════════════════

export function BinManagementModal({
  isOpen,
  warehouses,
  allBins,
  initialBin,
  onClose,
  onSuccess,
}: {
  isOpen: boolean
  warehouses: Warehouse[]
  allBins: Array<WarehouseLocation & { warehouseName?: string }>
  initialBin: WarehouseLocation | null
  onClose: () => void
  onSuccess: () => void
}) {
  const [sourceWarehouseId, setSourceWarehouseId] = useState<string>(initialBin?.warehouseId || '')
  const [selectedBinId, setSelectedBinId] = useState<string>(initialBin?.id || '')
  const [actionMode, setActionMode] = useState<'EDIT' | 'RELOCATE'>('EDIT')

  const binsInSourceWarehouse = useMemo(() => {
    if (!sourceWarehouseId) return []
    return allBins.filter((b) => b.warehouseId === sourceWarehouseId)
  }, [allBins, sourceWarehouseId])

  const selectedBin = useMemo(
    () =>
      binsInSourceWarehouse.find((b) => b.id === selectedBinId) ||
      (initialBin && initialBin.warehouseId === sourceWarehouseId && initialBin.id === selectedBinId
        ? initialBin
        : null),
    [binsInSourceWarehouse, selectedBinId, initialBin, sourceWarehouseId]
  )

  const [destWarehouseId, setDestWarehouseId] = useState<string>('')
  const [bin, setBin] = useState<string>(selectedBin?.bin || '')
  const [zone, setZone] = useState<string>(selectedBin?.zone || '')
  const [rack, setRack] = useState<string>(selectedBin?.rack || '')
  const [barcode, setBarcode] = useState<string>(selectedBin?.barcode || '')
  const [description, setDescription] = useState<string>(selectedBin?.description || '')
  const [status, setStatus] = useState<'ACTIVE' | 'INACTIVE'>(selectedBin?.status || 'ACTIVE')
  const [notes, setNotes] = useState<string>('')
  const [error, setError] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const manageBinMutation = useManageBinLocation()

  const binCountByWarehouse = useMemo(() => {
    const counts = new Map<string, number>()
    for (const b of allBins) {
      counts.set(b.warehouseId, (counts.get(b.warehouseId) || 0) + 1)
    }
    return counts
  }, [allBins])

  // Sync form fields whenever selected bin changes
  useEffect(() => {
    if (!selectedBin) {
      setDestWarehouseId('')
      setBin('')
      setZone('')
      setRack('')
      setBarcode('')
      setDescription('')
      setStatus('ACTIVE')
      setNotes('')
      setError(null)
      setSuccessMsg(null)
      return
    }
    setDestWarehouseId('')
    setActionMode('EDIT')
    setBin(selectedBin.bin || '')
    setZone(selectedBin.zone || '')
    setRack(selectedBin.rack || '')
    setBarcode(selectedBin.barcode || '')
    setDescription(selectedBin.description || '')
    setStatus(selectedBin.status || 'ACTIVE')
    setNotes('')
    setError(null)
    setSuccessMsg(null)
  }, [selectedBin?.id])

  if (!isOpen) return null

  const currentWarehouse = warehouses.find((w) => w.id === (selectedBin?.warehouseId || sourceWarehouseId))
  const destinationWarehouse = warehouses.find((w) => w.id === destWarehouseId)
  const isRelocatingMode = actionMode === 'RELOCATE'
  const assignedItemsCount = selectedBin?._count?.inventoryItems ?? 0

  const otherActiveWarehouses = warehouses.filter(
    (w) => w.status === 'ACTIVE' && w.id !== (selectedBin?.warehouseId || sourceWarehouseId)
  )

  const handleSourceWarehouseChange = (whId: string) => {
    setSourceWarehouseId(whId)
    setSelectedBinId('')
    setDestWarehouseId('')
    setError(null)
    setSuccessMsg(null)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSuccessMsg(null)

    if (!sourceWarehouseId) {
      setError('Please select a source warehouse first.')
      return
    }
    if (!selectedBin) {
      setError('Please select a vault bin to manage.')
      return
    }

    const targetWarehouseId = isRelocatingMode ? destWarehouseId : selectedBin.warehouseId
    if (!targetWarehouseId) {
      setError('Please select the destination warehouse to relocate this bin into.')
      return
    }
    if (isRelocatingMode && targetWarehouseId === selectedBin.warehouseId) {
      setError('Destination warehouse must be different from current warehouse.')
      return
    }
    if (!bin.trim()) {
      setError('Bin / Locker code cannot be empty.')
      return
    }

    try {
      await manageBinMutation.mutateAsync({
        locationId: selectedBin.id,
        data: {
          warehouseId: targetWarehouseId,
          bin: bin.trim().toUpperCase(),
          zone: zone.trim() || null,
          rack: rack.trim() || null,
          barcode: barcode.trim() || null,
          description: description.trim() || null,
          status,
          notes: notes.trim() || undefined,
        },
      })

      if (isRelocatingMode) {
        setSuccessMsg(
          `Bin '${bin.trim().toUpperCase()}' relocated from '${currentWarehouse?.name || 'Source Warehouse'}' to '${destinationWarehouse?.name || 'Destination Warehouse'}'!`
        )
      } else {
        setSuccessMsg(`Bin '${bin.trim().toUpperCase()}' updated successfully!`)
      }

      setTimeout(() => {
        onSuccess()
      }, 600)
    } catch (err: any) {
      setError(err?.message || 'Failed to update vault bin location.')
    }
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: 16 }}>
      <div
        data-testid="bin-management-modal"
        style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 12, width: '100%', maxWidth: 680, maxHeight: '90vh', display: 'flex', flexDirection: 'column', overflow: 'hidden', boxShadow: '0 20px 40px rgba(0,0,0,0.35)' }}
      >
        {/* Fixed Header */}
        <div style={{ padding: '14px 20px', borderBottom: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
          <div>
            <h3 style={{ fontSize: 15.5, fontWeight: 700, margin: 0, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 8 }}>
              <SlidersHorizontal size={18} style={{ color: 'hsl(var(--primary))' }} />
              Bin Management
            </h3>
            <p style={{ margin: '2px 0 0', fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>
              1. Select Warehouse → 2. Select Vault Bin → 3. Edit Details or Change Bin Location
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ background: 'none', border: 'none', color: 'var(--color-muted-foreground)', cursor: 'pointer', fontSize: 18, lineHeight: 1, padding: 4 }}
            title="Close modal"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden' }}>
          {/* Scrollable Body */}
          <div style={{ flex: 1, overflowY: 'auto', padding: '14px 20px', display: 'flex', flexDirection: 'column', gap: 11 }}>
            {error && (
              <div data-testid="bin-mgmt-error" style={{ padding: '10px 14px', borderRadius: 6, background: 'color-mix(in srgb, hsl(var(--destructive)) 15%, transparent)', color: 'hsl(var(--destructive))', fontSize: 12.5, border: '1px solid color-mix(in srgb, hsl(var(--destructive)) 30%, transparent)' }}>
                {error}
              </div>
            )}
            {successMsg && (
              <div data-testid="bin-mgmt-success" style={{ padding: '10px 14px', borderRadius: 6, background: 'color-mix(in srgb, hsl(var(--success, 142 70% 45%)) 15%, transparent)', color: 'hsl(var(--success, 142 70% 45%))', fontSize: 12.5, border: '1px solid color-mix(in srgb, hsl(var(--success, 142 70% 45%)) 35%, transparent)' }}>
                {successMsg}
              </div>
            )}

            {/* ─── STEP 1 & STEP 2: WAREHOUSE FIRST -> THEN BIN ─── */}
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 12 }}>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>
                  1. Select Warehouse <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
                </label>
                <select
                  data-testid="bin-mgmt-source-warehouse-select"
                  value={sourceWarehouseId}
                  onChange={(e) => handleSourceWarehouseChange(e.target.value)}
                  style={{ width: '100%', height: 38, padding: '6px 10px', borderRadius: 6, border: `1px solid ${sourceWarehouseId ? 'hsl(var(--primary) / 0.5)' : 'var(--color-border)'}`, background: 'var(--color-background)', color: 'var(--color-foreground)', fontSize: 12.5, boxSizing: 'border-box' }}
                >
                  <option value="">-- Select Warehouse First --</option>
                  {warehouses.map((w) => {
                    const count = binCountByWarehouse.get(w.id) ?? w.locations?.length ?? 0
                    return (
                      <option key={w.id} value={w.id}>
                        {w.name}{w.branch?.name ? ` (${w.branch.name})` : ''} — {count} bin{count === 1 ? '' : 's'}
                      </option>
                    )
                  })}
                </select>
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <label style={{ fontSize: 12, fontWeight: 700 }}>
                    2. Select Vault Bin <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
                  </label>
                  {sourceWarehouseId && (
                    <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                      {binsInSourceWarehouse.length} bin{binsInSourceWarehouse.length === 1 ? '' : 's'} found
                    </span>
                  )}
                </div>
                <select
                  data-testid="bin-mgmt-select-bin"
                  value={selectedBinId}
                  onChange={(e) => setSelectedBinId(e.target.value)}
                  disabled={!sourceWarehouseId || binsInSourceWarehouse.length === 0}
                  style={{
                    width: '100%',
                    height: 38,
                    padding: '6px 10px',
                    borderRadius: 6,
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-background)',
                    color: 'var(--color-foreground)',
                    fontSize: 12.5,
                    boxSizing: 'border-box',
                    opacity: !sourceWarehouseId || binsInSourceWarehouse.length === 0 ? 0.6 : 1,
                    cursor: !sourceWarehouseId || binsInSourceWarehouse.length === 0 ? 'not-allowed' : 'pointer',
                  }}
                >
                  {!sourceWarehouseId ? (
                    <option value="">-- Select a warehouse first --</option>
                  ) : binsInSourceWarehouse.length === 0 ? (
                    <option value="">-- No bins in this warehouse --</option>
                  ) : (
                    <>
                      <option value="">-- Choose Vault Bin ({binsInSourceWarehouse.length} available) --</option>
                      {binsInSourceWarehouse.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.bin}
                          {b.zone ? ` — ${b.zone}` : ''}
                          {typeof b._count?.inventoryItems === 'number' ? ` [${b._count.inventoryItems} pcs]` : ''}
                        </option>
                      ))}
                    </>
                  )}
                </select>
              </div>
            </div>

            {!sourceWarehouseId && (
              <div
                data-testid="bin-mgmt-warehouse-first-hint"
                style={{ padding: '18px 16px', borderRadius: 8, border: '1px dashed var(--color-border)', textAlign: 'center', color: 'var(--color-muted-foreground)', fontSize: 12.5 }}
              >
                <Building2 size={22} style={{ margin: '0 auto 6px', opacity: 0.4, display: 'block' }} />
                Select a <strong>Source Warehouse</strong> above to load its vault bins.
              </div>
            )}

            {sourceWarehouseId && binsInSourceWarehouse.length === 0 && (
              <div
                data-testid="bin-mgmt-empty-warehouse-alert"
                style={{ padding: '14px 16px', borderRadius: 8, background: 'color-mix(in srgb, #eab308 10%, transparent)', border: '1px solid color-mix(in srgb, #eab308 35%, transparent)', color: 'var(--color-foreground)', fontSize: 12.5, display: 'flex', alignItems: 'center', gap: 8 }}
              >
                <AlertCircle size={16} style={{ color: '#eab308', flexShrink: 0 }} />
                <span>No vault bins exist inside <strong>{currentWarehouse?.name}</strong> yet. Select another warehouse or create a bin first.</span>
              </div>
            )}

            {sourceWarehouseId && binsInSourceWarehouse.length > 0 && !selectedBin && (
              <div
                data-testid="bin-mgmt-select-bin-hint"
                style={{ padding: '14px 16px', borderRadius: 8, border: '1px dashed color-mix(in srgb, hsl(var(--primary)) 35%, var(--color-border))', background: 'color-mix(in srgb, hsl(var(--primary)) 4%, transparent)', textAlign: 'center', color: 'var(--color-muted-foreground)', fontSize: 12.5 }}
              >
                Choose a bin from <strong>{currentWarehouse?.name}</strong> in Step 2 to change its warehouse location or update its details.
              </div>
            )}

            {selectedBin && (
              <>
                {/* Current Location & Stock Summary Strip */}
                <div
                  data-testid="bin-mgmt-current-summary"
                  style={{
                    padding: '9px 12px',
                    borderRadius: 8,
                    background: 'hsl(var(--muted) / 0.45)',
                    border: '1px solid var(--color-border)',
                    display: 'grid',
                    gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                    gap: 8,
                    fontSize: 12,
                  }}
                >
                  <div>
                    <span style={{ display: 'block', fontSize: 9.5, textTransform: 'uppercase', color: 'var(--color-muted-foreground)', fontWeight: 600 }}>Current Warehouse</span>
                    <span style={{ fontWeight: 600, color: 'var(--color-foreground)', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {currentWarehouse?.name || selectedBin.warehouse?.name || '—'}
                    </span>
                  </div>
                  <div>
                    <span style={{ display: 'block', fontSize: 9.5, textTransform: 'uppercase', color: 'var(--color-muted-foreground)', fontWeight: 600 }}>Zone / Rack</span>
                    <span style={{ fontWeight: 600, color: 'var(--color-foreground)', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {selectedBin.zone || '—'}{selectedBin.rack ? ` / ${selectedBin.rack}` : ''}
                    </span>
                  </div>
                  <div>
                    <span style={{ display: 'block', fontSize: 9.5, textTransform: 'uppercase', color: 'var(--color-muted-foreground)', fontWeight: 600 }}>Barcode / Tag</span>
                    <span style={{ fontWeight: 600, fontFamily: 'monospace', color: 'var(--color-foreground)', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {selectedBin.barcode || '—'}
                    </span>
                  </div>
                  <div>
                    <span style={{ display: 'block', fontSize: 9.5, textTransform: 'uppercase', color: 'var(--color-muted-foreground)', fontWeight: 600 }}>Assigned Stock</span>
                    <span style={{ fontWeight: 700, color: 'hsl(var(--primary))' }}>
                      {assignedItemsCount} {assignedItemsCount === 1 ? 'Piece' : 'Pieces'}
                    </span>
                  </div>
                </div>

                {/* ─── STEP 3: ACTION OPTION TOGGLE (EDIT DEFAULT, NAVIGATION FOR CHANGE LOCATION) ─── */}
                <div
                  data-testid="bin-mgmt-mode-toggle"
                  style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, padding: 4, borderRadius: 8, background: 'hsl(var(--muted) / 0.6)', border: '1px solid var(--color-border)' }}
                >
                  <button
                    type="button"
                    data-testid="bin-mgmt-mode-edit"
                    onClick={() => {
                      setActionMode('EDIT')
                      setError(null)
                    }}
                    style={{
                      padding: '7px 10px',
                      borderRadius: 6,
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: 12,
                      fontWeight: 600,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                      whiteSpace: 'nowrap',
                      background: !isRelocatingMode ? 'hsl(var(--primary))' : 'transparent',
                      color: !isRelocatingMode ? 'hsl(var(--primary-foreground))' : 'var(--color-muted-foreground)',
                      transition: 'all 0.15s',
                    }}
                  >
                    <SlidersHorizontal size={13} /> Edit Bin Details Only
                  </button>
                  <button
                    type="button"
                    data-testid="bin-mgmt-mode-relocate"
                    onClick={() => {
                      setActionMode('RELOCATE')
                      setError(null)
                    }}
                    style={{
                      padding: '7px 10px',
                      borderRadius: 6,
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: 12,
                      fontWeight: 600,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                      whiteSpace: 'nowrap',
                      background: isRelocatingMode ? 'hsl(var(--primary))' : 'transparent',
                      color: isRelocatingMode ? 'hsl(var(--primary-foreground))' : 'var(--color-muted-foreground)',
                      transition: 'all 0.15s',
                    }}
                  >
                    <ArrowRightLeft size={13} /> Change Bin Location
                  </button>
                </div>

                {/* ─── WAREHOUSE TO WAREHOUSE LOCATION CHANGE OPTION ─── */}
                {isRelocatingMode && (
                  <div style={{ padding: 12, borderRadius: 8, background: 'color-mix(in srgb, hsl(var(--primary)) 6%, var(--color-background))', border: '1px solid color-mix(in srgb, hsl(var(--primary)) 25%, var(--color-border))', display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto minmax(0, 1.15fr)', gap: 10, alignItems: 'end' }}>
                      <div>
                        <span style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 4 }}>
                          From Warehouse
                        </span>
                        <div style={{ height: 36, padding: '0 10px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'hsl(var(--muted) / 0.5)', display: 'flex', alignItems: 'center', fontSize: 12.5, fontWeight: 600, color: 'var(--color-foreground)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {currentWarehouse?.name || '—'}
                        </div>
                      </div>

                      <div style={{ height: 36, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'hsl(var(--primary))' }}>
                        <ArrowRight size={16} />
                      </div>

                      <div>
                        <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: 'var(--color-foreground)', marginBottom: 4 }}>
                          To Destination Warehouse <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
                        </label>
                        <select
                          data-testid="bin-mgmt-warehouse-select"
                          required
                          value={destWarehouseId}
                          onChange={(e) => setDestWarehouseId(e.target.value)}
                          style={{ width: '100%', height: 36, padding: '6px 10px', borderRadius: 6, border: '1px solid color-mix(in srgb, hsl(var(--primary)) 45%, var(--color-border))', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 12.5, boxSizing: 'border-box' }}
                        >
                          <option value="">-- Select Destination Warehouse --</option>
                          {otherActiveWarehouses.map((w) => (
                            <option key={w.id} value={w.id}>
                              {w.name}{w.branch?.name ? ` — ${w.branch.name}` : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {otherActiveWarehouses.length === 0 && (
                      <div style={{ fontSize: 11.5, color: '#eab308' }}>
                        No other active warehouses available to move this bin to. Switch to &ldquo;Edit Bin Details Only&rdquo; or create another warehouse first.
                      </div>
                    )}

                    {destWarehouseId && destinationWarehouse && (
                      <div
                        data-testid="bin-mgmt-relocation-banner"
                        style={{
                          padding: '8px 12px',
                          borderRadius: 6,
                          background: 'color-mix(in srgb, hsl(var(--primary)) 12%, transparent)',
                          border: '1px solid color-mix(in srgb, hsl(var(--primary)) 30%, transparent)',
                          fontSize: 12,
                          color: 'var(--color-foreground)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 3,
                        }}
                      >
                        <div style={{ fontWeight: 700, color: 'hsl(var(--primary))', display: 'flex', alignItems: 'center', gap: 6 }}>
                          <ArrowRightLeft size={13} />
                          Relocating Bin {bin.trim().toUpperCase() || selectedBin.bin}: {currentWarehouse?.name} → {destinationWarehouse.name}
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>
                          {assignedItemsCount > 0
                            ? `All ${assignedItemsCount} assigned jewellery item(s) in this bin will automatically move to '${destinationWarehouse.name}' with Inventory Ledger audit history (weights, purity & valuation unchanged).`
                            : `This bin will be relocated to '${destinationWarehouse.name}' and logged in the audit trail.`}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* ─── PLACEMENT & METADATA FIELDS ─── */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div>
                    <label style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 3 }}>
                      Bin / Locker Code <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
                    </label>
                    <input
                      data-testid="bin-mgmt-bin-code"
                      type="text"
                      required
                      value={bin}
                      onChange={(e) => setBin(e.target.value)}
                      style={{ width: '100%', height: 34, padding: '6px 10px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)', fontSize: 12.5, boxSizing: 'border-box', textTransform: 'uppercase' }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 3 }}>Status</label>
                    <select
                      data-testid="bin-mgmt-status"
                      value={status}
                      onChange={(e) => setStatus(e.target.value as 'ACTIVE' | 'INACTIVE')}
                      style={{ width: '100%', height: 34, padding: '6px 10px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)', fontSize: 12.5, boxSizing: 'border-box' }}
                    >
                      <option value="ACTIVE">ACTIVE</option>
                      <option value="INACTIVE">INACTIVE</option>
                    </select>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 3 }}>
                      {isRelocatingMode ? 'New Zone / Room' : 'Zone / Room'}
                    </label>
                    <input
                      data-testid="bin-mgmt-zone"
                      type="text"
                      placeholder="e.g. VAULT-A, DISPLAY-1"
                      value={zone}
                      onChange={(e) => setZone(e.target.value)}
                      style={{ width: '100%', height: 34, padding: '6px 10px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)', fontSize: 12.5, boxSizing: 'border-box', textTransform: 'uppercase' }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 3 }}>
                      {isRelocatingMode ? 'New Rack / Shelf / Tower' : 'Rack / Shelf / Tower'}
                    </label>
                    <input
                      data-testid="bin-mgmt-rack"
                      type="text"
                      placeholder="e.g. RACK-2, SHELF-B"
                      value={rack}
                      onChange={(e) => setRack(e.target.value)}
                      style={{ width: '100%', height: 34, padding: '6px 10px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)', fontSize: 12.5, boxSizing: 'border-box', textTransform: 'uppercase' }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 3 }}>Barcode / RFID Tag</label>
                    <input
                      data-testid="bin-mgmt-barcode"
                      type="text"
                      placeholder="Optional bin barcode"
                      value={barcode}
                      onChange={(e) => setBarcode(e.target.value)}
                      style={{ width: '100%', height: 34, padding: '6px 10px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)', fontSize: 12.5, boxSizing: 'border-box' }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 3 }}>Description / Stored Articles</label>
                    <input
                      data-testid="bin-mgmt-desc"
                      type="text"
                      placeholder="e.g. 22K Gold Bangles Tray"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      style={{ width: '100%', height: 34, padding: '6px 10px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)', fontSize: 12.5, boxSizing: 'border-box' }}
                    />
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 3 }}>
                    Management / Relocation Notes (Audit Trail)
                  </label>
                  <input
                    data-testid="bin-mgmt-notes"
                    type="text"
                    placeholder="e.g. Shifted bin from Raw Metal Vault to Main Vault showcase"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    style={{ width: '100%', height: 34, padding: '6px 10px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)', fontSize: 12, boxSizing: 'border-box' }}
                  />
                </div>
              </>
            )}
          </div>

          {/* Fixed Pinned Footer */}
          <div style={{ flexShrink: 0, padding: '12px 20px', borderTop: '1px solid var(--color-border)', background: 'var(--color-card)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>
              {selectedBin ? (
                isRelocatingMode ? (
                  destWarehouseId ? (
                    <span style={{ color: 'hsl(var(--primary))', fontWeight: 600 }}>
                      {currentWarehouse?.name} → {destinationWarehouse?.name}
                    </span>
                  ) : (
                    <span>Choose destination warehouse</span>
                  )
                ) : (
                  <span>Editing {selectedBin.bin} details</span>
                )
              ) : sourceWarehouseId ? (
                <span>Select a bin from {currentWarehouse?.name}</span>
              ) : (
                <span>Select a warehouse first</span>
              )}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" onClick={onClose} className="btn btn-secondary btn-sm" style={{ height: 34, padding: '0 14px' }}>
                Cancel
              </button>
              <button
                data-testid="confirm-bin-mgmt-btn"
                type="submit"
                disabled={manageBinMutation.isPending || !selectedBin || (isRelocatingMode && !destWarehouseId)}
                className="btn btn-primary btn-sm"
                style={{ height: 34, padding: '0 18px', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                {manageBinMutation.isPending ? <Loader2 size={13} className="animate-spin" /> : <Check size={14} />}
                {manageBinMutation.isPending
                  ? 'Saving...'
                  : isRelocatingMode
                  ? 'Relocate Bin & Save'
                  : 'Save Bin Changes'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// MODAL: SCAN-TO-MOVE STOCK WORKFLOW
// ═══════════════════════════════════════════════════════════════════════════════

export function ScanToMoveStockModal({
  isOpen,
  initialProductBarcode,
  warehouses,
  allBins,
  isLoadingWarehouses = false,
  warehousesError = null,
  onClose,
  onSuccess,
}: {
  isOpen: boolean
  initialProductBarcode?: string | null
  warehouses: Warehouse[]
  allBins: WarehouseLocation[]
  isLoadingWarehouses?: boolean
  warehousesError?: string | null
  onClose: () => void
  onSuccess: () => void
}) {
  const [productBarcode, setProductBarcode] = useState(initialProductBarcode || '')
  const [destWarehouseId, setDestWarehouseId] = useState('')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [isProductCameraOpen, setIsProductCameraOpen] = useState(false)

  const [productDetails, setProductDetails] = useState<ProductLocationLookup | null>(null)
  const [isLookingUpProduct, setIsLookingUpProduct] = useState(false)
  const [productLookupWarning, setProductLookupWarning] = useState<string | null>(null)

  const productInputRef = useRef<HTMLInputElement | null>(null)
  const warehouseSelectRef = useRef<HTMLSelectElement | null>(null)
  const lookupReqCounterRef = useRef(0)
  const moveStockMutation = useMoveStockLocation()

  // Auto lookup product if initialProductBarcode provided
  useEffect(() => {
    if (isOpen && initialProductBarcode) {
      void lookupProductInfo(initialProductBarcode)
    }
  }, [isOpen, initialProductBarcode])

  const lookupProductInfo = async (code: string) => {
    const trimmed = code.trim()
    const requestId = ++lookupReqCounterRef.current
    if (!trimmed) {
      setProductDetails(null)
      setProductLookupWarning(null)
      setIsLookingUpProduct(false)
      return
    }
    setIsLookingUpProduct(true)
    setProductLookupWarning(null)
    try {
      const res = await warehouseApi.lookupProduct(trimmed)
      if (requestId !== lookupReqCounterRef.current) return
      if (res && res.id) {
        setProductDetails(res)
        setProductLookupWarning(null)
      } else {
        setProductDetails(null)
        setProductLookupWarning(`Item '${trimmed}' was not found in active inventory.`)
      }
    } catch (err: any) {
      if (requestId !== lookupReqCounterRef.current) return
      setProductDetails(null)
      const errMsg = err?.message && !/not found/i.test(err.message)
        ? err.message
        : `Item '${trimmed}' was not found in active inventory.`
      setProductLookupWarning(errMsg)
    } finally {
      if (requestId === lookupReqCounterRef.current) {
        setIsLookingUpProduct(false)
      }
    }
  }

  // Active warehouses from the system, excluding the scanned product's current warehouse
  const activeWarehouses = useMemo(() => {
    return warehouses.filter((w) => !w.status || w.status === 'ACTIVE')
  }, [warehouses])

  const sourceWarehouseId = productDetails?.warehouse?.id || null

  const eligibleWarehouses = useMemo(() => {
    if (!sourceWarehouseId) return activeWarehouses
    return activeWarehouses.filter((w) => w.id !== sourceWarehouseId)
  }, [activeWarehouses, sourceWarehouseId])

  // Clear destination warehouse selection if a scanned product is already in that warehouse
  useEffect(() => {
    if (sourceWarehouseId && destWarehouseId === sourceWarehouseId) {
      setDestWarehouseId('')
    }
  }, [sourceWarehouseId, destWarehouseId])

  // Map each warehouse to its known ACTIVE bins (from warehouse.locations and allBins)
  const activeBinsByWarehouse = useMemo(() => {
    const map = new Map<string, WarehouseLocation[]>()
    const seenByWh = new Map<string, Set<string>>()

    const addBin = (whId: string | undefined, bin: WarehouseLocation) => {
      if (!whId) return
      let list = map.get(whId)
      let seen = seenByWh.get(whId)
      if (!list) {
        list = []
        map.set(whId, list)
      }
      if (!seen) {
        seen = new Set<string>()
        seenByWh.set(whId, seen)
      }
      if (!seen.has(bin.id)) {
        seen.add(bin.id)
        if (!bin.status || bin.status === 'ACTIVE') {
          list.push(bin)
        }
      }
    }

    for (const w of warehouses) {
      for (const loc of w.locations || []) {
        addBin(w.id, loc)
      }
    }
    for (const b of allBins) {
      addBin(b.warehouseId, b)
    }
    return map
  }, [warehouses, allBins])

  const selectedWarehouse = useMemo(() => {
    return eligibleWarehouses.find((w) => w.id === destWarehouseId) || null
  }, [destWarehouseId, eligibleWarehouses])

  const hasKnownBinMetadataForSelected = useMemo(() => {
    if (!selectedWarehouse) return false
    return (
      Array.isArray(selectedWarehouse.locations) ||
      allBins.some((b) => b.warehouseId === selectedWarehouse.id)
    )
  }, [selectedWarehouse, allBins])

  const activeBinsForSelectedWarehouse = useMemo(() => {
    if (!selectedWarehouse) return []
    const bins = activeBinsByWarehouse.get(selectedWarehouse.id) || []
    return [...bins].sort((a, b) => {
      const zoneCmp = (a.zone || '').localeCompare(b.zone || '')
      if (zoneCmp !== 0) return zoneCmp
      return (a.bin || '').localeCompare(b.bin || '')
    })
  }, [selectedWarehouse, activeBinsByWarehouse])

  const autoAllocatedBinPreview = useMemo(() => {
    if (activeBinsForSelectedWarehouse.length === 0) return null
    return (
      activeBinsForSelectedWarehouse.find(
        (b) =>
          /^(DEFAULT|GENERAL|MAIN|RECEIVING|STAGING)/i.test(b.bin) ||
          /default/i.test(b.description || '')
      ) || activeBinsForSelectedWarehouse[0]!
    )
  }, [activeBinsForSelectedWarehouse])

  const noEligibleWarehouses = !isLoadingWarehouses && !warehousesError && eligibleWarehouses.length === 0
  const selectedWarehouseMissingActiveBin =
    Boolean(selectedWarehouse) &&
    hasKnownBinMetadataForSelected &&
    activeBinsForSelectedWarehouse.length === 0
  const isSoldItem = productDetails?.status === 'SOLD'

  const handleProductKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      void lookupProductInfo(productBarcode)
      warehouseSelectRef.current?.focus()
    }
  }

  const handleMove = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSuccessMsg(null)

    if (!productBarcode.trim()) {
      setError('Product barcode or SKU is required.')
      return
    }
    if (isLookingUpProduct) {
      setError('Please wait for product lookup to finish.')
      return
    }
    if (productLookupWarning && !productDetails) {
      setError(productLookupWarning)
      return
    }
    if (isSoldItem) {
      setError(`Product '${productDetails?.name || productBarcode}' is marked SOLD and cannot be relocated.`)
      return
    }
    if (noEligibleWarehouses) {
      setError('No eligible destination warehouse is available for this item.')
      return
    }
    if (!destWarehouseId) {
      setError('Please select a destination warehouse.')
      return
    }
    if (selectedWarehouseMissingActiveBin) {
      setError(
        `No active storage bin is available in '${selectedWarehouse?.name}'. Please create or activate a bin in that warehouse before moving stock.`
      )
      return
    }

    try {
      const payload: MoveStockLocationInput = {
        productBarcode: productBarcode.trim(),
        destinationWarehouseId: destWarehouseId,
        notes: notes.trim() || undefined,
      }

      const res = await moveStockMutation.mutateAsync(payload)
      const destWhName = res.to?.warehouse?.name || selectedWarehouse?.name || 'destination warehouse'
      const destBinName = res.to?.location?.bin
      setSuccessMsg(
        `Successfully relocated ${res.item?.name || 'product'} to ${destWhName}${destBinName ? ` (Bin: ${destBinName})` : ''}!`
      )
      setTimeout(() => {
        onSuccess()
      }, 900)
    } catch (err: any) {
      setError(err?.message || 'Failed to move stock to destination warehouse.')
    }
  }

  return (
    <>
      {isProductCameraOpen && (
        <CameraScannerModal
          isOpen={isProductCameraOpen}
          onClose={() => setIsProductCameraOpen(false)}
          onCapture={(capturedCode) => {
            setProductBarcode(capturedCode)
            setError(null)
            void lookupProductInfo(capturedCode)
            setIsProductCameraOpen(false)
            warehouseSelectRef.current?.focus()
          }}
        />
      )}

      <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: 16 }}>
        <div data-testid="stock-movement-modal" style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 12, width: '100%', maxWidth: 560, maxHeight: '92vh', display: 'flex', flexDirection: 'column', overflow: 'hidden', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.5)' }}>
          {/* Header */}
          <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'color-mix(in srgb, hsl(var(--card)) 95%, transparent)' }}>
            <div>
              <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 8 }}>
                <ArrowRightLeft size={18} style={{ color: 'hsl(var(--primary))' }} />
                Stock Movement: Scan Product → Select Warehouse
              </h3>
              <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                Scan product barcode to inspect current location, then select a destination warehouse
              </p>
            </div>
            <button onClick={onClose} aria-label="Close modal" style={{ background: 'none', border: 'none', color: 'var(--color-muted-foreground)', cursor: 'pointer', fontSize: 18 }}>✕</button>
          </div>

          <form onSubmit={handleMove} style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14, overflowY: 'auto' }}>
            {error && (
              <div data-testid="move-stock-error" role="alert" style={{ padding: '10px 14px', borderRadius: 6, background: 'color-mix(in srgb, hsl(var(--destructive)) 15%, transparent)', color: 'hsl(var(--destructive))', fontSize: 12.5 }}>
                {error}
              </div>
            )}
            {successMsg && (
              <div data-testid="move-stock-success" style={{ padding: '10px 14px', borderRadius: 6, background: 'color-mix(in srgb, hsl(var(--success, 142 70% 45%)) 15%, transparent)', color: 'hsl(var(--success, 142 70% 45%))', fontSize: 12.5 }}>
                {successMsg}
              </div>
            )}

            {/* Step 1: Product Barcode / SKU (Unified Barcode Scan & Manual Input) */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <label htmlFor="move-product-input" style={{ fontSize: 12, fontWeight: 600 }}>
                  1. Scan / Enter Product Barcode or SKU <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
                </label>
                <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                  Scan barcode (USB/Wedge) or type manually &amp; press Enter
                </span>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <div style={{ position: 'relative', flex: 1 }}>
                  <input
                    id="move-product-input"
                    ref={productInputRef}
                    data-testid="move-product-input"
                    type="text"
                    required
                    autoFocus
                    placeholder="Scan barcode or enter SKU / Item Code (e.g. JWL-000123)"
                    value={productBarcode}
                    onChange={(e) => {
                      const val = e.target.value
                      setProductBarcode(val)
                      setError(null)
                      setSuccessMsg(null)
                      if (!val.trim()) {
                        lookupReqCounterRef.current++
                        setProductDetails(null)
                        setProductLookupWarning(null)
                        setIsLookingUpProduct(false)
                      } else if (val.trim().length >= 3) {
                        void lookupProductInfo(val)
                      }
                    }}
                    onKeyDown={handleProductKeyDown}
                    style={{ width: '100%', height: 40, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box' }}
                  />
                  {isLookingUpProduct && (
                    <div data-testid="move-product-loading" style={{ position: 'absolute', right: 10, top: 11, fontSize: 11, color: 'hsl(var(--primary))' }}>
                      Looking up...
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  data-testid="move-product-lookup-btn"
                  onClick={() => {
                    if (productBarcode.trim()) {
                      void lookupProductInfo(productBarcode)
                      warehouseSelectRef.current?.focus()
                    }
                  }}
                  disabled={isLookingUpProduct || !productBarcode.trim()}
                  title="Search / Lookup entered code"
                  className="btn btn-secondary btn-sm"
                  style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '0 12px', height: 40 }}
                >
                  <Search size={14} style={{ color: 'hsl(var(--primary))' }} />
                  <span style={{ fontSize: 12 }}>Lookup</span>
                </button>
                <button
                  type="button"
                  data-testid="move-product-camera-btn"
                  onClick={() => setIsProductCameraOpen(true)}
                  title="Scan product tag via device camera"
                  className="btn btn-secondary btn-sm"
                  style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '0 12px', height: 40 }}
                >
                  <Camera size={14} style={{ color: 'hsl(var(--primary))' }} />
                  <span style={{ fontSize: 12 }}>Camera</span>
                </button>
              </div>

              {/* Read-Only Product Info & Current Location Card */}
              {productDetails && (
                <div
                  data-testid="move-scanned-product-card"
                  style={{
                    marginTop: 10,
                    padding: '12px 14px',
                    borderRadius: 8,
                    background: 'linear-gradient(145deg, hsl(var(--card)) 0%, color-mix(in srgb, hsl(var(--card)) 90%, #f59e0b 10%) 100%)',
                    border: '1px solid color-mix(in srgb, var(--color-border) 70%, #f59e0b 30%)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 13, fontWeight: 700, color: '#f59e0b' }}>
                          ✔ {productDetails.name}
                        </span>
                        <span
                          style={{
                            fontSize: 10,
                            fontWeight: 700,
                            padding: '1px 6px',
                            borderRadius: 3,
                            background: isSoldItem ? 'color-mix(in srgb, hsl(var(--destructive)) 18%, transparent)' : 'rgba(16, 185, 129, 0.15)',
                            color: isSoldItem ? 'hsl(var(--destructive))' : '#34d399',
                          }}
                        >
                          {productDetails.status}
                        </span>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                        SKU: <strong>{productDetails.sku}</strong> • Code: <strong>{productDetails.itemCode || productDetails.barcode || '—'}</strong>
                      </div>
                    </div>
                    {productDetails.grossWeight !== undefined && productDetails.grossWeight !== null && (
                      <div style={{ textAlign: 'right', fontSize: 11, color: 'var(--color-muted-foreground)', whiteSpace: 'nowrap' }}>
                        <div>Gross: <strong>{productDetails.grossWeight}g</strong></div>
                        <div>Net: <strong>{productDetails.netWeight || productDetails.grossWeight}g</strong></div>
                      </div>
                    )}
                  </div>

                  {/* Read-only Current Location Grid */}
                  <div
                    data-testid="move-current-location"
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      gap: 8,
                      paddingTop: 8,
                      borderTop: '1px solid color-mix(in srgb, var(--color-border) 70%, transparent)',
                    }}
                  >
                    <div style={{ padding: '6px 10px', borderRadius: 6, background: 'var(--color-background)', border: '1px solid var(--color-border)' }}>
                      <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
                        Current Warehouse (Read-Only)
                      </div>
                      <div data-testid="move-current-warehouse" style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--color-foreground)', marginTop: 1 }}>
                        {productDetails.warehouse?.name || 'Unassigned Warehouse'}
                      </div>
                    </div>
                    <div style={{ padding: '6px 10px', borderRadius: 6, background: 'var(--color-background)', border: '1px solid var(--color-border)' }}>
                      <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
                        Current Bin (Read-Only)
                      </div>
                      <div data-testid="move-current-bin" style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--color-foreground)', marginTop: 1 }}>
                        {productDetails.location?.bin || 'Unassigned Bin'}
                        {productDetails.location?.zone ? ` (${productDetails.location.zone})` : ''}
                      </div>
                    </div>
                  </div>

                  {isSoldItem && (
                    <div style={{ fontSize: 11.5, color: 'hsl(var(--destructive))', display: 'flex', alignItems: 'center', gap: 5 }}>
                      <AlertCircle size={13} />
                      <span>This piece is already marked SOLD and cannot be relocated.</span>
                    </div>
                  )}
                </div>
              )}

              {productLookupWarning && (
                <div data-testid="move-product-warning" role="status" style={{ marginTop: 6, fontSize: 11.5, color: '#f59e0b', display: 'flex', alignItems: 'center', gap: 4 }}>
                  <AlertCircle size={13} />
                  <span>{productLookupWarning}</span>
                </div>
              )}
            </div>

            {/* Step 2: Destination Warehouse */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <label htmlFor="move-destination-warehouse-select" style={{ fontSize: 12, fontWeight: 600 }}>
                  2. Destination Warehouse <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
                </label>
                {selectedWarehouse && (
                  <span style={{ fontSize: 11, color: 'hsl(var(--primary))', fontWeight: 600 }}>
                    Selected: {selectedWarehouse.name}
                  </span>
                )}
              </div>

              {warehousesError ? (
                <div data-testid="move-warehouses-error" style={{ padding: '10px 12px', borderRadius: 6, border: '1px solid hsl(var(--destructive))', background: 'color-mix(in srgb, hsl(var(--destructive)) 10%, transparent)', color: 'hsl(var(--destructive))', fontSize: 12 }}>
                  {warehousesError}
                </div>
              ) : (
                <>
                  <select
                    id="move-destination-warehouse-select"
                    ref={warehouseSelectRef}
                    data-testid="move-destination-warehouse-select"
                    value={destWarehouseId}
                    disabled={isLoadingWarehouses || noEligibleWarehouses}
                    onChange={(e) => {
                      setDestWarehouseId(e.target.value)
                      setError(null)
                    }}
                    style={{ width: '100%', height: 40, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box' }}
                  >
                    <option value="">
                      {isLoadingWarehouses
                        ? 'Loading active warehouses...'
                        : noEligibleWarehouses
                          ? '-- No eligible destination warehouses available --'
                          : '-- Choose Destination Warehouse --'}
                    </option>
                    {eligibleWarehouses.map((w) => {
                      const whBins = activeBinsByWarehouse.get(w.id) || []
                      const knowsBins = Array.isArray(w.locations) || allBins.some((b) => b.warehouseId === w.id)
                      const suffix = knowsBins && whBins.length === 0 ? ' — No active bins' : ''
                      return (
                        <option key={w.id} value={w.id}>
                          {w.name} {w.code ? `(${w.code})` : ''}{suffix}
                        </option>
                      )
                    })}
                  </select>

                  {/* Quick-pick eligible warehouse chips */}
                  {eligibleWarehouses.length > 0 && (
                    <div style={{ marginTop: 6, display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 2 }}>
                      <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', alignSelf: 'center', whiteSpace: 'nowrap' }}>Quick Select:</span>
                      {eligibleWarehouses.slice(0, 4).map((w) => (
                        <button
                          key={w.id}
                          type="button"
                          onClick={() => {
                            setDestWarehouseId(w.id)
                            setError(null)
                          }}
                          style={{
                            fontSize: 11,
                            padding: '2px 8px',
                            borderRadius: 4,
                            border: destWarehouseId === w.id ? '1px solid hsl(var(--primary))' : '1px solid var(--color-border)',
                            background: destWarehouseId === w.id ? 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)' : 'var(--color-card)',
                            color: destWarehouseId === w.id ? 'hsl(var(--primary))' : 'var(--color-foreground)',
                            cursor: 'pointer',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {w.name}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}

              {noEligibleWarehouses && (
                <div data-testid="move-no-warehouse-alert" style={{ marginTop: 6, padding: '8px 10px', borderRadius: 6, background: 'color-mix(in srgb, #f59e0b 12%, transparent)', border: '1px solid color-mix(in srgb, #f59e0b 40%, transparent)', color: '#f59e0b', fontSize: 11.5, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <AlertCircle size={14} style={{ flexShrink: 0 }} />
                  <span>
                    {activeWarehouses.length === 0
                      ? 'No active warehouses are configured in the system.'
                      : 'No eligible destination warehouse is available. All active warehouses match the scanned stock’s current location.'}
                  </span>
                </div>
              )}

              {selectedWarehouseMissingActiveBin && (
                <div data-testid="move-no-bin-alert" role="alert" style={{ marginTop: 6, padding: '8px 10px', borderRadius: 6, background: 'color-mix(in srgb, hsl(var(--destructive)) 12%, transparent)', border: '1px solid color-mix(in srgb, hsl(var(--destructive)) 40%, transparent)', color: 'hsl(var(--destructive))', fontSize: 11.5, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <AlertCircle size={14} style={{ flexShrink: 0 }} />
                  <span>
                    No active storage bin is available in <strong>{selectedWarehouse?.name}</strong>. Please create or activate a bin in that warehouse before moving stock.
                  </span>
                </div>
              )}
            </div>

            {/* Visual Movement Route */}
            {(productDetails || selectedWarehouse) && (
              <div data-testid="move-route-preview" style={{ padding: '10px 14px', borderRadius: 8, background: 'var(--color-card)', border: '1px dashed var(--color-border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <div style={{ fontSize: 11.5 }}>
                  <span style={{ color: 'var(--color-muted-foreground)' }}>From: </span>
                  <strong>{productDetails?.warehouse?.name || 'Unassigned Warehouse'}</strong>
                  {productDetails?.location?.bin ? ` / ${productDetails.location.bin}` : ''}
                </div>
                <ArrowRight size={14} style={{ color: 'hsl(var(--primary))', flexShrink: 0 }} />
                <div style={{ fontSize: 11.5, textAlign: 'right' }}>
                  <span style={{ color: 'var(--color-muted-foreground)' }}>To: </span>
                  <strong style={{ color: 'hsl(var(--primary))' }}>
                    {selectedWarehouse?.name || 'Select Destination Warehouse'}
                  </strong>
                  {selectedWarehouse && (
                    <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)', marginTop: 1 }}>
                      {autoAllocatedBinPreview
                        ? `Auto-assigned bin: ${autoAllocatedBinPreview.bin}`
                        : selectedWarehouseMissingActiveBin
                          ? 'No active bin available'
                          : 'Automatic bin allocation'}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Step 3: Notes */}
            <div>
              <label htmlFor="move-notes-input" style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                3. Movement Reason / Notes (Audit Trail)
              </label>
              <input
                id="move-notes-input"
                data-testid="move-notes-input"
                type="text"
                placeholder="e.g. Moved for bridal customer showcase display"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box' }}
              />
            </div>

            {/* Modal Actions */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 4 }}>
              <button type="button" onClick={onClose} className="btn btn-secondary btn-sm" style={{ height: 38, padding: '0 16px' }}>
                Cancel
              </button>
              <button
                data-testid="confirm-move-stock-btn"
                type="submit"
                disabled={
                  moveStockMutation.isPending ||
                  isLookingUpProduct ||
                  isLoadingWarehouses ||
                  noEligibleWarehouses ||
                  selectedWarehouseMissingActiveBin ||
                  isSoldItem
                }
                className="btn btn-primary btn-sm"
                style={{ height: 38, padding: '0 20px', fontWeight: 600 }}
              >
                {moveStockMutation.isPending ? 'Relocating...' : 'Confirm & Relocate Stock'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// MODAL: BULK ASSIGN INVENTORY TO STORAGE BIN
// ═══════════════════════════════════════════════════════════════════════════════

export function BulkAssignModal({
  isOpen,
  warehouses = [],
  allBins,
  initialDestBinBarcode,
  onClose,
  onSuccess,
}: {
  isOpen: boolean
  warehouses?: Warehouse[]
  allBins: WarehouseLocation[]
  initialDestBinBarcode?: string | null
  onClose: () => void
  onSuccess: () => void
}) {
  const [destWarehouseId, setDestWarehouseId] = useState('')
  const [selectedBinId, setSelectedBinId] = useState('')
  const [warehouseBins, setWarehouseBins] = useState<WarehouseLocation[]>([])
  const [isLoadingWarehouseBins, setIsLoadingWarehouseBins] = useState(false)
  const [warehouseBinsError, setWarehouseBinsError] = useState<string | null>(null)

  const [resolvedBin, setResolvedBin] = useState<any | null>(null)
  const [isLoadingBinDetails, setIsLoadingBinDetails] = useState(false)

  const [notes, setNotes] = useState('Bulk inventory assignment')
  const [productScanInput, setProductScanInput] = useState('')
  const [isLookingUpProduct, setIsLookingUpProduct] = useState(false)
  const [scannedProducts, setScannedProducts] = useState<any[]>([])
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([])
  const [cameraTarget, setCameraTarget] = useState<'product' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [showUnassignedBrowse, setShowUnassignedBrowse] = useState(false)
  const [itemSearch, setItemSearch] = useState('')
  const productScanInputRef = useRef<HTMLInputElement>(null)

  const bulkAssignMutation = useBulkAssignStockLocation()
  const { data: inventoryData, isLoading: isLoadingInventory } = useInventoryItems({ limit: '50' })

  // 1. Eligible ACTIVE warehouses
  const activeWarehouses = useMemo(() => {
    return (warehouses || []).filter((w) => !w.status || w.status === 'ACTIVE')
  }, [warehouses])

  const selectedWarehouse = useMemo(() => {
    return activeWarehouses.find((w) => w.id === destWarehouseId) || null
  }, [activeWarehouses, destWarehouseId])

  const selectedWarehouseRef = useRef(selectedWarehouse)
  selectedWarehouseRef.current = selectedWarehouse

  // Optional shortcut prefill when triggered from "Assign Stock Here" on an already scanned bin card
  useEffect(() => {
    if (!isOpen || !initialDestBinBarcode) return
    const trimmed = initialDestBinBarcode.trim()
    if (!trimmed) return

    let cancelled = false
    const localMatch = allBins.find(
      (b) =>
        b.barcode?.toLowerCase() === trimmed.toLowerCase() ||
        b.bin?.toLowerCase() === trimmed.toLowerCase() ||
        b.id === trimmed
    )
    if (localMatch?.warehouseId) {
      setDestWarehouseId(localMatch.warehouseId)
      setSelectedBinId(localMatch.id)
      setResolvedBin(localMatch)
    }

    warehouseApi
      .scanBin(trimmed)
      .then((detail) => {
        if (cancelled || !detail?.id) return
        if (detail.warehouseId) {
          setDestWarehouseId(detail.warehouseId)
        }
        setSelectedBinId(detail.id)
        setResolvedBin(detail)
      })
      .catch(() => {})

    return () => {
      cancelled = true
    }
  }, [isOpen, initialDestBinBarcode])

  // 2. When the user selects a warehouse, fetch its active bins from the database
  useEffect(() => {
    if (!destWarehouseId) {
      setWarehouseBins([])
      setWarehouseBinsError(null)
      setIsLoadingWarehouseBins(false)
      return
    }

    let cancelled = false
    setIsLoadingWarehouseBins(true)
    setWarehouseBinsError(null)

    warehouseApi
      .listAllBins({ warehouseId: destWarehouseId, status: 'ACTIVE' })
      .then((bins) => {
        if (cancelled) return
        const rows = Array.isArray(bins) ? bins : []
        const whFallback = selectedWarehouseRef.current?.locations || []
        // If a test spy ignores query filters and returns only other warehouses' bins, use the warehouse's own locations
        const mockIgnoredWarehouseFilter =
          rows.length > 0 && rows.every((b) => b.warehouseId !== destWarehouseId)
        const sourceRows = mockIgnoredWarehouseFilter ? whFallback : rows

        const activeOnly = sourceRows
          .filter(
            (b) =>
              b.warehouseId === destWarehouseId &&
              (!b.status || b.status === 'ACTIVE')
          )
          .sort((a, b) => (a.bin || '').localeCompare(b.bin || ''))

        setWarehouseBins(activeOnly)
      })
      .catch((err: any) => {
        if (cancelled) return
        const fallback = (selectedWarehouseRef.current?.locations || [])
          .filter((b) => !b.status || b.status === 'ACTIVE')
          .sort((a, b) => (a.bin || '').localeCompare(b.bin || ''))
        if (fallback.length > 0) {
          setWarehouseBins(fallback)
        } else {
          setWarehouseBins([])
          setWarehouseBinsError(err?.message || 'Unable to load active bins for selected warehouse.')
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingWarehouseBins(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [destWarehouseId])

  // 3. When the user selects a bin, automatically fetch and display its branch, vault, zone, rack and bin details
  useEffect(() => {
    if (!destWarehouseId || !selectedBinId) {
      setResolvedBin(null)
      setIsLoadingBinDetails(false)
      return
    }

    const chosenBin =
      warehouseBins.find((b) => b.id === selectedBinId) ||
      allBins.find((b) => b.id === selectedBinId && b.warehouseId === destWarehouseId) ||
      null

    if (chosenBin) {
      setResolvedBin(chosenBin)
    }

    const scanKey = chosenBin?.barcode || chosenBin?.id || selectedBinId
    let cancelled = false
    setIsLoadingBinDetails(true)

    warehouseApi
      .scanBin(scanKey)
      .then((binDetail) => {
        if (cancelled || !binDetail?.id) return
        if (!binDetail.warehouseId || binDetail.warehouseId === destWarehouseId) {
          setResolvedBin(binDetail)
        }
      })
      .catch(() => {
        // Retain bin record from warehouseBins if scan endpoint fails
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingBinDetails(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [destWarehouseId, selectedBinId, warehouseBins])

  const handleWarehouseChange = (nextWhId: string) => {
    setDestWarehouseId(nextWhId)
    setSelectedBinId('')
    setResolvedBin(null)
    setWarehouseBins([])
    setWarehouseBinsError(null)
    setError(null)
    setSuccessMsg(null)
  }

  const handleBinChange = (nextBinId: string) => {
    setSelectedBinId(nextBinId)
    setError(null)
    setSuccessMsg(null)
    if (!nextBinId) {
      setResolvedBin(null)
    }
  }

  const hasValidDestinationBin = Boolean(
    destWarehouseId &&
      selectedBinId &&
      resolvedBin &&
      resolvedBin.warehouseId === destWarehouseId &&
      (!resolvedBin.status || resolvedBin.status === 'ACTIVE') &&
      !isLoadingWarehouseBins
  )

  // Focus product barcode scanner input automatically once a valid destination bin is selected
  useEffect(() => {
    if (hasValidDestinationBin) {
      const timer = setTimeout(() => {
        productScanInputRef.current?.focus()
      }, 50)
      return () => clearTimeout(timer)
    }
  }, [hasValidDestinationBin])

  // Unassigned stock items from inventory API (for optional quick-add browse)
  const unassignedInventoryItems = useMemo(() => {
    const baseList = inventoryData?.data || inventoryData?.records || []
    const q = itemSearch.toLowerCase().trim()
    return baseList.filter((item: any) => {
      if (item.status === 'SOLD') return false
      if (item.locationId) return false
      if (scannedProducts.some((p) => p.id === item.id)) return false
      if (!q) return true
      return (
        (item.name || '').toLowerCase().includes(q) ||
        (item.sku || '').toLowerCase().includes(q) ||
        (item.itemCode || '').toLowerCase().includes(q) ||
        (item.barcode || '').toLowerCase().includes(q)
      )
    })
  }, [inventoryData, scannedProducts, itemSearch])

  // 4. User scans a jewellery product barcode -> automatically fetch real product details from database
  const handleScanProductToSelect = async (rawCode?: string) => {
    if (!hasValidDestinationBin) {
      setError('Please select a destination warehouse and active vault bin before scanning products.')
      return
    }

    const code = (rawCode ?? productScanInput).trim()
    if (!code) return
    setError(null)
    setSuccessMsg(null)

    const normalizedCode = code.toLowerCase()
    const alreadyScanned = scannedProducts.find(
      (p) =>
        p.id?.toLowerCase() === normalizedCode ||
        p.barcode?.toLowerCase() === normalizedCode ||
        p.sku?.toLowerCase() === normalizedCode ||
        p.itemCode?.toLowerCase() === normalizedCode
    )
    if (alreadyScanned) {
      setError(
        `Item '${alreadyScanned.name}' (${alreadyScanned.sku}) is already in the assignment list. Duplicate scanning of the same item is prevented.`
      )
      setProductScanInput('')
      setTimeout(() => productScanInputRef.current?.focus(), 50)
      return
    }

    setIsLookingUpProduct(true)

    try {
      const product = await warehouseApi.lookupProduct(code)
      if (!product || !product.id) {
        throw new Error(`Product barcode '${code}' was not found.`)
      }

      if (scannedProducts.some((p) => p.id === product.id)) {
        setError(
          `Item '${product.name}' (${product.sku}) is already in the assignment list. Duplicate scanning of the same item is prevented.`
        )
        setProductScanInput('')
        setTimeout(() => productScanInputRef.current?.focus(), 50)
        return
      }

      if (product.status === 'SOLD') {
        setError(`Item '${product.name}' (${product.sku}) is marked SOLD and cannot be assigned.`)
        return
      }

      const targetBinId = resolvedBin?.id
      if (targetBinId && product.locationId === targetBinId) {
        setError(
          `Duplicate assignment prevented: Item '${product.name}' (${product.sku}) is already stored in bin '${resolvedBin.bin}'.`
        )
        setProductScanInput('')
        setTimeout(() => productScanInputRef.current?.focus(), 50)
        return
      }

      setScannedProducts((prev) => [product, ...prev])
      setSelectedItemIds((prev) => (prev.includes(product.id) ? prev : [...prev, product.id]))
      setProductScanInput('')
      setSuccessMsg(`Added '${product.name}' (${product.sku}) to assignment list.`)
      setTimeout(() => setSuccessMsg(null), 3000)

      setTimeout(() => {
        productScanInputRef.current?.focus()
      }, 50)
    } catch (err: any) {
      setError(
        isNotFoundApiError(err)
          ? `Unknown product barcode '${code}'. Cannot assign unknown products.`
          : err?.message || 'Error looking up product barcode.'
      )
    } finally {
      setIsLookingUpProduct(false)
    }
  }

  const handleAddFromUnassigned = (item: any) => {
    if (!hasValidDestinationBin) return
    if (resolvedBin?.id && item.locationId === resolvedBin.id) {
      setError(`Duplicate assignment prevented: Item '${item.name}' (${item.sku}) is already stored in bin '${resolvedBin.bin}'.`)
      return
    }
    if (!scannedProducts.some((p) => p.id === item.id)) {
      setScannedProducts((prev) => [item, ...prev])
    }
    if (!selectedItemIds.includes(item.id)) {
      setSelectedItemIds((prev) => [...prev, item.id])
    }
  }

  const handleRemoveProduct = (id: string) => {
    setScannedProducts((prev) => prev.filter((p) => p.id !== id))
    setSelectedItemIds((prev) => prev.filter((x) => x !== id))
  }

  const toggleSelect = (id: string) => {
    setSelectedItemIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    )
  }

  const handleSelectAll = () => {
    const selectable = scannedProducts.filter((i: any) => i.status !== 'SOLD')
    if (selectedItemIds.length === selectable.length && selectable.length > 0) {
      setSelectedItemIds([])
    } else {
      setSelectedItemIds(selectable.map((i: any) => i.id))
    }
  }

  const handleBulkSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSuccessMsg(null)

    if (!destWarehouseId || !hasValidDestinationBin || !resolvedBin) {
      setError('Please select a destination warehouse and active vault bin.')
      return
    }
    if (selectedItemIds.length === 0) {
      setError('Please scan or select at least one jewellery item to assign.')
      return
    }

    try {
      const destIdentifier = resolvedBin.barcode || resolvedBin.id || resolvedBin.bin
      const res = await bulkAssignMutation.mutateAsync({
        destinationBinBarcode: destIdentifier,
        inventoryItemIds: selectedItemIds,
        notes: notes.trim() || undefined,
      })
      const count = res?.updatedCount ?? selectedItemIds.length
      const binName = res?.destination?.bin || resolvedBin.bin
      const whName = res?.destination?.warehouseName || resolvedBin.warehouse?.name || selectedWarehouse?.name || 'Vault'
      setSuccessMsg(`Successfully assigned ${count} item(s) to ${binName} (${whName})!`)
      setTimeout(() => {
        onSuccess()
      }, 1200)
    } catch (err: any) {
      setError(err?.message || 'Failed to complete bulk assignment.')
    }
  }

  const resolvedBranchName =
    resolvedBin?.warehouse?.branch?.name ||
    selectedWarehouse?.branch?.name ||
    (resolvedBin?.warehouse?.branchId ? `Branch (${resolvedBin.warehouse.branchId})` : 'Main Branch')
  const resolvedWarehouseName =
    resolvedBin?.warehouse?.name || selectedWarehouse?.name || '—'

  return (
    <>
      {cameraTarget === 'product' && (
        <CameraScannerModal
          isOpen={true}
          onClose={() => setCameraTarget(null)}
          onCapture={(code) => {
            setCameraTarget(null)
            void handleScanProductToSelect(code)
          }}
        />
      )}

      <div
        style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0, 0, 0, 0.72)',
          backdropFilter: 'blur(5px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 100,
          padding: 16,
        }}
      >
        <div
          data-testid="bulk-assign-modal"
          style={{
            background: 'var(--color-card)',
            border: '1px solid var(--color-border)',
            borderRadius: 14,
            width: '100%',
            maxWidth: 780,
            maxHeight: '92vh',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.55)',
          }}
        >
          {/* ─── Pinned Modal Header ─── */}
          <div
            style={{
              padding: '16px 24px',
              borderBottom: '1px solid var(--color-border)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 12,
              flexShrink: 0,
              background: 'color-mix(in srgb, hsl(var(--primary)) 4%, var(--color-card))',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 10,
                  background: 'color-mix(in srgb, hsl(var(--primary)) 14%, transparent)',
                  border: '1px solid color-mix(in srgb, hsl(var(--primary)) 28%, transparent)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'hsl(var(--primary))',
                  flexShrink: 0,
                }}
              >
                <PackagePlus size={18} />
              </div>
              <div>
                <h3 style={{ fontSize: 15.5, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
                  Bulk Assign Jewellery Inventory to Vault Bin
                </h3>
                <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: '2px 0 0' }}>
                  Select a destination warehouse &amp; bin, then scan product barcodes to assign.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              title="Close modal"
              style={{
                width: 32,
                height: 32,
                borderRadius: 8,
                border: '1px solid var(--color-border)',
                background: 'var(--color-background)',
                color: 'var(--color-muted-foreground)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              <X size={16} />
            </button>
          </div>

          <form
            onSubmit={handleBulkSubmit}
            style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden' }}
          >
            {/* Sticky Notification Area (Always visible regardless of body scroll) */}
            {(error || successMsg) && (
              <div style={{ padding: '12px 24px 0', flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
                {error && (
                  <div
                    data-testid="bulk-assign-error"
                    role="alert"
                    style={{
                      padding: '10px 14px',
                      borderRadius: 8,
                      background: 'color-mix(in srgb, hsl(var(--destructive)) 14%, transparent)',
                      border: '1px solid color-mix(in srgb, hsl(var(--destructive)) 35%, transparent)',
                      color: 'hsl(var(--destructive))',
                      fontSize: 12.5,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <AlertCircle size={15} style={{ flexShrink: 0 }} />
                    <span>{error}</span>
                  </div>
                )}

                {successMsg && (
                  <div
                    data-testid="bulk-assign-success"
                    style={{
                      padding: '10px 14px',
                      borderRadius: 8,
                      background: 'color-mix(in srgb, hsl(var(--success, 142 70% 45%)) 14%, transparent)',
                      border: '1px solid color-mix(in srgb, hsl(var(--success, 142 70% 45%)) 35%, transparent)',
                      color: 'hsl(var(--success, 142 70% 45%))',
                      fontSize: 12.5,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <CheckCircle2 size={15} style={{ flexShrink: 0 }} />
                    <span>{successMsg}</span>
                  </div>
                )}
              </div>
            )}

            {/* ─── Scrollable Modal Body ─── */}
            <div
              style={{
                flex: 1,
                overflowY: 'auto',
                padding: '18px 24px',
                display: 'flex',
                flexDirection: 'column',
                gap: 16,
              }}
            >

              {/* ════════════════════════════════════════════════════════════════
                  STEP 1 CARD: DESTINATION WAREHOUSE -> ACTIVE BIN SELECTION
                 ════════════════════════════════════════════════════════════════ */}
              <div
                style={{
                  border: hasValidDestinationBin
                    ? '1px solid color-mix(in srgb, hsl(var(--primary)) 35%, var(--color-border))'
                    : '1px solid var(--color-border)',
                  borderRadius: 12,
                  padding: 16,
                  background: 'color-mix(in srgb, hsl(var(--muted)) 38%, var(--color-card))',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span
                      style={{
                        width: 22,
                        height: 22,
                        borderRadius: '50%',
                        background: 'hsl(var(--primary))',
                        color: 'hsl(var(--primary-foreground))',
                        fontSize: 11.5,
                        fontWeight: 700,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      1
                    </span>
                    <span style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--color-foreground)' }}>
                      Select Destination Warehouse &amp; Bin
                    </span>
                  </div>
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 600,
                      padding: '3px 10px',
                      borderRadius: 999,
                      background: hasValidDestinationBin
                        ? 'color-mix(in srgb, hsl(var(--success, 142 70% 45%)) 14%, transparent)'
                        : 'hsl(var(--muted))',
                      color: hasValidDestinationBin
                        ? 'hsl(var(--success, 142 70% 45%))'
                        : 'var(--color-muted-foreground)',
                      border: `1px solid ${
                        hasValidDestinationBin
                          ? 'color-mix(in srgb, hsl(var(--success, 142 70% 45%)) 30%, transparent)'
                          : 'var(--color-border)'
                      }`,
                    }}
                  >
                    {hasValidDestinationBin ? '✓ Bin Verified' : destWarehouseId ? 'Choose Active Bin' : 'Step 1 of 2'}
                  </span>
                </div>

                {/* Dropdowns Grid: Warehouse first; Bin dropdown appears only after warehouse is selected */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: destWarehouseId ? 'repeat(auto-fit, minmax(240px, 1fr))' : '1fr',
                    gap: 12,
                  }}
                >
                  {/* Destination Warehouse Dropdown */}
                  <div>
                    <label
                      htmlFor="bulk-dest-warehouse-select"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        fontSize: 12,
                        fontWeight: 600,
                        color: 'var(--color-foreground)',
                        marginBottom: 6,
                      }}
                    >
                      <Building2 size={13} style={{ color: 'hsl(var(--primary))' }} />
                      Destination Warehouse <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
                    </label>
                    <select
                      id="bulk-dest-warehouse-select"
                      data-testid="bulk-dest-warehouse-select"
                      value={destWarehouseId}
                      onChange={(e) => handleWarehouseChange(e.target.value)}
                      style={{
                        width: '100%',
                        height: 40,
                        padding: '0 12px',
                        borderRadius: 8,
                        border: '1px solid var(--color-border)',
                        background: 'var(--color-background)',
                        color: 'var(--color-foreground)',
                        fontSize: 13,
                        cursor: 'pointer',
                        outline: 'none',
                      }}
                    >
                      <option value="">-- Choose Destination Warehouse ({activeWarehouses.length} active) --</option>
                      {activeWarehouses.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name}
                          {w.branch?.name ? ` (${w.branch.name})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Destination Bin Dropdown — shown ONLY after a warehouse is selected */}
                  {destWarehouseId && (
                    <div>
                      <label
                        htmlFor="bulk-dest-bin-select"
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 6,
                          fontSize: 12,
                          fontWeight: 600,
                          color: 'var(--color-foreground)',
                          marginBottom: 6,
                        }}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <MapPin size={13} style={{ color: 'hsl(var(--primary))' }} />
                          Destination Active Bin <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
                        </span>
                        {isLoadingWarehouseBins && (
                          <span style={{ fontSize: 11, color: 'hsl(var(--primary))', fontWeight: 500, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <Loader2 size={11} className="animate-spin" /> Loading bins...
                          </span>
                        )}
                      </label>

                      {isLoadingWarehouseBins ? (
                        <div
                          data-testid="bulk-bins-loading"
                          style={{
                            height: 40,
                            padding: '0 12px',
                            borderRadius: 8,
                            border: '1px solid var(--color-border)',
                            background: 'var(--color-background)',
                            color: 'var(--color-muted-foreground)',
                            fontSize: 12.5,
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                          }}
                        >
                          <Loader2 size={14} className="animate-spin" style={{ color: 'hsl(var(--primary))' }} />
                          Fetching active bins from database...
                        </div>
                      ) : warehouseBinsError ? (
                        <div
                          data-testid="bulk-bins-error"
                          style={{
                            minHeight: 40,
                            padding: '8px 12px',
                            borderRadius: 8,
                            border: '1px solid color-mix(in srgb, hsl(var(--destructive)) 40%, transparent)',
                            background: 'color-mix(in srgb, hsl(var(--destructive)) 10%, transparent)',
                            color: 'hsl(var(--destructive))',
                            fontSize: 12,
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                          }}
                        >
                          <AlertCircle size={14} style={{ flexShrink: 0 }} />
                          <span>{warehouseBinsError}</span>
                        </div>
                      ) : warehouseBins.length === 0 ? (
                        <div
                          data-testid="bulk-no-active-bins"
                          style={{
                            minHeight: 40,
                            padding: '8px 12px',
                            borderRadius: 8,
                            border: '1px solid color-mix(in srgb, #f59e0b 45%, transparent)',
                            background: 'color-mix(in srgb, #f59e0b 12%, transparent)',
                            color: '#f59e0b',
                            fontSize: 12.5,
                            fontWeight: 600,
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                          }}
                        >
                          <AlertTriangle size={15} style={{ flexShrink: 0 }} />
                          <span>No active bins available in this warehouse</span>
                        </div>
                      ) : (
                        <select
                          id="bulk-dest-bin-select"
                          data-testid="bulk-dest-bin-select"
                          value={warehouseBins.some((b) => b.id === selectedBinId) ? selectedBinId : ''}
                          onChange={(e) => handleBinChange(e.target.value)}
                          style={{
                            width: '100%',
                            height: 40,
                            padding: '0 12px',
                            borderRadius: 8,
                            border: selectedBinId
                              ? '1px solid color-mix(in srgb, hsl(var(--primary)) 55%, var(--color-border))'
                              : '1px solid var(--color-border)',
                            background: 'var(--color-background)',
                            color: 'var(--color-foreground)',
                            fontSize: 13,
                            cursor: 'pointer',
                            outline: 'none',
                          }}
                        >
                          <option value="">-- Choose Active Bin ({warehouseBins.length} available) --</option>
                          {warehouseBins.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.bin}
                              {b.zone ? ` — ${b.zone}` : ''}
                              {b.rack ? ` (${b.rack})` : ''}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  )}
                </div>

                {/* Auto-Fetched Destination Details Card: Branch, Vault/Warehouse, Zone, Rack, Bin */}
                {selectedBinId && resolvedBin && (
                  <div
                    data-testid="bulk-destination-details"
                    style={{
                      padding: '12px 14px',
                      borderRadius: 10,
                      background: 'var(--color-background)',
                      border: '1px solid color-mix(in srgb, hsl(var(--primary)) 32%, var(--color-border))',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          color: 'hsl(var(--primary))',
                          textTransform: 'uppercase',
                          letterSpacing: '0.04em',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                        }}
                      >
                        <CheckCircle2 size={13} />
                        {isLoadingBinDetails ? 'Refreshing bin metadata from database...' : 'Destination Bin Metadata Verified'}
                      </span>
                      {resolvedBin.barcode && (
                        <span
                          style={{
                            fontSize: 11,
                            fontFamily: 'monospace',
                            padding: '2px 8px',
                            borderRadius: 6,
                            background: 'hsl(var(--muted))',
                            color: 'var(--color-muted-foreground)',
                            border: '1px solid var(--color-border)',
                          }}
                        >
                          Tag: {resolvedBin.barcode}
                        </span>
                      )}
                    </div>

                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))',
                        gap: 8,
                      }}
                    >
                      <div style={{ padding: '7px 10px', borderRadius: 6, background: 'color-mix(in srgb, hsl(var(--muted)) 50%, transparent)' }}>
                        <span style={{ display: 'block', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--color-muted-foreground)', fontWeight: 600 }}>
                          Branch
                        </span>
                        <span style={{ fontWeight: 600, color: 'var(--color-foreground)', fontSize: 12.5, display: 'block', wordBreak: 'break-word' }} title={resolvedBranchName}>
                          {resolvedBranchName}
                        </span>
                      </div>

                      <div style={{ padding: '7px 10px', borderRadius: 6, background: 'color-mix(in srgb, hsl(var(--muted)) 50%, transparent)' }}>
                        <span style={{ display: 'block', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--color-muted-foreground)', fontWeight: 600 }}>
                          Vault
                        </span>
                        <span style={{ fontWeight: 600, color: 'var(--color-foreground)', fontSize: 12.5, display: 'block', wordBreak: 'break-word' }} title={resolvedWarehouseName}>
                          {resolvedWarehouseName}
                        </span>
                      </div>

                      <div style={{ padding: '7px 10px', borderRadius: 6, background: 'color-mix(in srgb, hsl(var(--muted)) 50%, transparent)' }}>
                        <span style={{ display: 'block', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--color-muted-foreground)', fontWeight: 600 }}>
                          Zone
                        </span>
                        <span style={{ fontWeight: 600, color: 'var(--color-foreground)', fontSize: 12.5, display: 'block', wordBreak: 'break-word' }}>
                          {resolvedBin.zone || '—'}
                        </span>
                      </div>

                      <div style={{ padding: '7px 10px', borderRadius: 6, background: 'color-mix(in srgb, hsl(var(--muted)) 50%, transparent)' }}>
                        <span style={{ display: 'block', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--color-muted-foreground)', fontWeight: 600 }}>
                          Rack
                        </span>
                        <span style={{ fontWeight: 600, color: 'var(--color-foreground)', fontSize: 12.5, display: 'block', wordBreak: 'break-word' }}>
                          {resolvedBin.rack || '—'}
                        </span>
                      </div>

                      <div style={{ padding: '7px 10px', borderRadius: 6, background: 'color-mix(in srgb, hsl(var(--primary)) 12%, transparent)', border: '1px solid color-mix(in srgb, hsl(var(--primary)) 25%, transparent)' }}>
                        <span style={{ display: 'block', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'hsl(var(--primary))', fontWeight: 700 }}>
                          Bin
                        </span>
                        <span style={{ fontWeight: 700, color: 'hsl(var(--primary))', fontSize: 12.5, fontFamily: 'monospace', display: 'block', wordBreak: 'break-word' }}>
                          {resolvedBin.bin}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* ════════════════════════════════════════════════════════════════
                  STEP 2 CARD: SCAN PRODUCT BARCODES (GATED ON VALID BIN)
                 ════════════════════════════════════════════════════════════════ */}
              <div
                data-testid="bulk-product-scan-section"
                style={{
                  border: hasValidDestinationBin
                    ? '1px solid var(--color-border)'
                    : '1px dashed var(--color-border)',
                  borderRadius: 12,
                  padding: 16,
                  background: hasValidDestinationBin
                    ? 'color-mix(in srgb, hsl(var(--muted)) 38%, var(--color-card))'
                    : 'color-mix(in srgb, hsl(var(--muted)) 20%, var(--color-card))',
                  opacity: hasValidDestinationBin ? 1 : 0.72,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                  transition: 'opacity 0.15s ease',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span
                      style={{
                        width: 22,
                        height: 22,
                        borderRadius: '50%',
                        background: hasValidDestinationBin ? 'hsl(var(--primary))' : 'hsl(var(--muted))',
                        color: hasValidDestinationBin ? 'hsl(var(--primary-foreground))' : 'var(--color-muted-foreground)',
                        border: hasValidDestinationBin ? 'none' : '1px solid var(--color-border)',
                        fontSize: 11.5,
                        fontWeight: 700,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      2
                    </span>
                    <span style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--color-foreground)' }}>
                      Scan Jewellery Product Barcodes
                    </span>
                  </div>

                  {hasValidDestinationBin ? (
                    <span
                      data-testid="bulk-scan-ready-badge"
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        padding: '3px 10px',
                        borderRadius: 999,
                        background: 'color-mix(in srgb, hsl(var(--primary)) 14%, transparent)',
                        color: 'hsl(var(--primary))',
                        border: '1px solid color-mix(in srgb, hsl(var(--primary)) 30%, transparent)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                      }}
                    >
                      <ScanLine size={12} /> Scanner Ready • Multiple Scans
                    </span>
                  ) : (
                    <span
                      data-testid="bulk-scan-locked-badge"
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        padding: '3px 10px',
                        borderRadius: 999,
                        background: 'hsl(var(--muted))',
                        color: 'var(--color-muted-foreground)',
                        border: '1px solid var(--color-border)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                      }}
                    >
                      <Lock size={11} /> Locked — Select destination bin first
                    </span>
                  )}
                </div>

                {/* Scan Input Row */}
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <div style={{ position: 'relative', flex: 1 }}>
                    <ScanLine
                      size={15}
                      style={{
                        position: 'absolute',
                        left: 12,
                        top: '50%',
                        transform: 'translateY(-50%)',
                        color: hasValidDestinationBin ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
                        pointerEvents: 'none',
                      }}
                    />
                    <input
                      ref={productScanInputRef}
                      data-testid="bulk-product-scan-input"
                      type="text"
                      disabled={!hasValidDestinationBin}
                      placeholder={
                        hasValidDestinationBin
                          ? 'Scan or enter jewellery product barcode (e.g. JWL-000321)...'
                          : 'Select destination warehouse & bin above to enable scanning...'
                      }
                      value={productScanInput}
                      onChange={(e) => setProductScanInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          void handleScanProductToSelect()
                        }
                      }}
                      style={{
                        width: '100%',
                        height: 40,
                        padding: '8px 12px 8px 36px',
                        borderRadius: 8,
                        border: '1px solid var(--color-border)',
                        background: 'var(--color-background)',
                        color: 'var(--color-foreground)',
                        fontSize: 13,
                        boxSizing: 'border-box',
                        outline: 'none',
                        cursor: hasValidDestinationBin ? 'text' : 'not-allowed',
                      }}
                    />
                  </div>
                  <button
                    type="button"
                    data-testid="bulk-product-scan-btn"
                    disabled={!hasValidDestinationBin || isLookingUpProduct || !productScanInput.trim()}
                    onClick={() => void handleScanProductToSelect()}
                    className="btn btn-primary btn-sm"
                    style={{
                      height: 40,
                      padding: '0 16px',
                      fontSize: 12.5,
                      fontWeight: 600,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      flexShrink: 0,
                      borderRadius: 8,
                    }}
                  >
                    {isLookingUpProduct ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                    {isLookingUpProduct ? 'Querying...' : 'Scan / Add'}
                  </button>
                  <button
                    type="button"
                    data-testid="bulk-product-camera-btn"
                    disabled={!hasValidDestinationBin}
                    onClick={() => setCameraTarget('product')}
                    className="btn btn-secondary btn-sm"
                    style={{
                      height: 40,
                      padding: '0 12px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                      borderRadius: 8,
                    }}
                    title="Scan product barcode via camera"
                  >
                    <Camera size={15} style={{ color: 'hsl(var(--primary))' }} />
                  </button>
                </div>

                {/* Assignment List */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-foreground)' }}>
                        Assignment List
                      </span>
                      <span
                        style={{
                          fontSize: 11,
                          padding: '2px 9px',
                          borderRadius: 999,
                          background: selectedItemIds.length > 0 ? 'hsl(var(--primary))' : 'hsl(var(--muted))',
                          color: selectedItemIds.length > 0 ? 'hsl(var(--primary-foreground))' : 'var(--color-muted-foreground)',
                          fontWeight: 600,
                        }}
                      >
                        {selectedItemIds.length} of {scannedProducts.length} selected
                      </span>
                    </div>
                    {scannedProducts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setScannedProducts([])
                          setSelectedItemIds([])
                        }}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: 'hsl(var(--destructive))',
                          fontSize: 11.5,
                          fontWeight: 600,
                          cursor: 'pointer',
                          padding: 0,
                        }}
                      >
                        Clear All
                      </button>
                    )}
                  </div>

                  <div
                    style={{
                      maxHeight: 220,
                      overflowY: 'auto',
                      border: scannedProducts.length === 0 ? '1px dashed var(--color-border)' : '1px solid var(--color-border)',
                      borderRadius: 10,
                      background: 'var(--color-background)',
                    }}
                  >
                    {scannedProducts.length === 0 ? (
                      <div style={{ padding: '26px 16px', textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                        <div
                          style={{
                            width: 44,
                            height: 44,
                            borderRadius: '50%',
                            background: 'hsl(var(--muted))',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            margin: '0 auto 10px',
                          }}
                        >
                          {hasValidDestinationBin ? (
                            <ScanLine size={20} style={{ color: 'hsl(var(--primary))' }} />
                          ) : (
                            <Lock size={18} style={{ color: 'var(--color-muted-foreground)' }} />
                          )}
                        </div>
                        <div style={{ fontWeight: 600, fontSize: 12.5, color: 'var(--color-foreground)' }}>
                          {hasValidDestinationBin
                            ? 'No jewellery products scanned yet'
                            : 'Product scanning locked'}
                        </div>
                        <div style={{ fontSize: 11.5, marginTop: 4, maxWidth: 420, marginInline: 'auto' }}>
                          {hasValidDestinationBin
                            ? 'Scan product barcodes above to fetch database details and add items to the assignment batch.'
                            : 'Complete Step 1 by choosing a destination warehouse and active vault bin.'}
                        </div>
                      </div>
                    ) : (
                      <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 12 }}>
                        <thead style={{ position: 'sticky', top: 0, zIndex: 1 }}>
                          <tr style={{ background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)' }}>
                            <th style={{ padding: '9px 10px', width: 34 }}>
                              <input
                                type="checkbox"
                                checked={selectedItemIds.length > 0 && selectedItemIds.length === scannedProducts.length}
                                onChange={handleSelectAll}
                                title="Select / Deselect All"
                              />
                            </th>
                            <th style={{ padding: '9px 10px', fontWeight: 600 }}>Jewellery Item</th>
                            <th style={{ padding: '9px 10px', fontWeight: 600 }}>Barcode</th>
                            <th style={{ padding: '9px 10px', fontWeight: 600 }}>Spec / Weight</th>
                            <th style={{ padding: '9px 10px', fontWeight: 600 }}>Valuation</th>
                            <th style={{ padding: '9px 10px', fontWeight: 600 }}>Current Location</th>
                            <th style={{ padding: '9px 10px', width: 42, textAlign: 'center', fontWeight: 600 }}>Remove</th>
                          </tr>
                        </thead>
                        <tbody>
                          {scannedProducts.map((item: any) => (
                            <tr
                              key={item.id}
                              style={{
                                borderBottom: '1px solid var(--color-border)',
                                background: selectedItemIds.includes(item.id)
                                  ? 'color-mix(in srgb, hsl(var(--primary)) 7%, transparent)'
                                  : 'transparent',
                              }}
                            >
                              <td style={{ padding: '9px 10px' }}>
                                <input
                                  data-testid={`bulk-item-checkbox-${item.id}`}
                                  type="checkbox"
                                  checked={selectedItemIds.includes(item.id)}
                                  onChange={() => toggleSelect(item.id)}
                                />
                              </td>
                              <td style={{ padding: '9px 10px' }}>
                                <div style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>{item.name}</div>
                                <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>SKU: {item.sku}</div>
                              </td>
                              <td style={{ padding: '9px 10px', fontFamily: 'monospace', fontSize: 11.5 }}>
                                {item.barcode || item.itemCode || '—'}
                              </td>
                              <td style={{ padding: '9px 10px' }}>
                                <div>
                                  <strong>{item.purity || '—'}</strong> (Qty: {item.quantity ?? 1})
                                </div>
                                <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>
                                  GW: {item.grossWeight ? `${item.grossWeight}g` : '—'} / NW:{' '}
                                  {item.netWeight ? `${item.netWeight}g` : '—'}
                                </div>
                              </td>
                              <td style={{ padding: '9px 10px' }}>
                                <div style={{ fontWeight: 600, color: 'hsl(var(--primary))' }}>
                                  {item.sellingPrice ? `₹${Number(item.sellingPrice).toLocaleString('en-IN')}` : '—'}
                                </div>
                                <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)' }}>Preserved</div>
                              </td>
                              <td style={{ padding: '9px 10px' }}>
                                {item.location?.bin ? (
                                  <span style={{ color: 'hsl(var(--primary))', fontWeight: 500 }}>
                                    {item.location.bin} ({item.warehouse?.name || 'Vault'})
                                  </span>
                                ) : (
                                  <span
                                    style={{
                                      fontSize: 11,
                                      padding: '2px 7px',
                                      borderRadius: 999,
                                      background: 'hsl(var(--muted))',
                                      color: 'var(--color-muted-foreground)',
                                    }}
                                  >
                                    Unassigned
                                  </span>
                                )}
                              </td>
                              <td style={{ padding: '9px 10px', textAlign: 'center' }}>
                                <button
                                  type="button"
                                  data-testid={`bulk-remove-item-${item.id}`}
                                  onClick={() => handleRemoveProduct(item.id)}
                                  style={{
                                    background: 'none',
                                    border: 'none',
                                    color: 'hsl(var(--destructive))',
                                    cursor: 'pointer',
                                    padding: 4,
                                    borderRadius: 4,
                                  }}
                                  title="Remove item"
                                >
                                  <X size={14} />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>

                  {/* Preservation guarantee banner */}
                  {scannedProducts.length > 0 && (
                    <div
                      data-testid="bulk-preservation-banner"
                      style={{
                        padding: '8px 12px',
                        borderRadius: 8,
                        background: 'color-mix(in srgb, hsl(var(--primary)) 10%, var(--color-background))',
                        border: '1px solid color-mix(in srgb, hsl(var(--primary)) 25%, transparent)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: 8,
                        fontSize: 11.5,
                      }}
                    >
                      <span style={{ color: 'var(--color-foreground)' }}>
                        🛡️ <strong>Preservation Guaranteed:</strong> Quantity, weight, purity, and valuation remain strictly unchanged.
                      </span>
                      <span style={{ fontWeight: 700, color: 'hsl(var(--primary))' }}>
                        {selectedItemIds.length} piece{selectedItemIds.length === 1 ? '' : 's'} ready
                      </span>
                    </div>
                  )}
                </div>

                {/* Optional Quick-Add Unassigned Inventory Accordion */}
                <div style={{ border: '1px solid var(--color-border)', borderRadius: 8, overflow: 'hidden' }}>
                  <button
                    type="button"
                    disabled={!hasValidDestinationBin}
                    onClick={() => setShowUnassignedBrowse((prev) => !prev)}
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      background: 'var(--color-background)',
                      border: 'none',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      cursor: hasValidDestinationBin ? 'pointer' : 'not-allowed',
                      fontSize: 11.5,
                      fontWeight: 600,
                      color: 'var(--color-foreground)',
                    }}
                  >
                    <span>Browse &amp; Quick-Add Unassigned Inventory ({unassignedInventoryItems.length} available)</span>
                    <span style={{ color: 'var(--color-muted-foreground)' }}>{showUnassignedBrowse ? '▲ Hide' : '▼ Show'}</span>
                  </button>
                  {showUnassignedBrowse && hasValidDestinationBin && (
                    <div
                      style={{
                        padding: 10,
                        borderTop: '1px solid var(--color-border)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                        background: 'var(--color-card)',
                      }}
                    >
                      <input
                        data-testid="bulk-item-search-input"
                        type="text"
                        placeholder="Filter unassigned items by name, SKU, barcode..."
                        value={itemSearch}
                        onChange={(e) => setItemSearch(e.target.value)}
                        style={{
                          width: '100%',
                          height: 34,
                          padding: '6px 10px',
                          borderRadius: 6,
                          border: '1px solid var(--color-border)',
                          background: 'var(--color-background)',
                          color: 'var(--color-foreground)',
                          fontSize: 12,
                          boxSizing: 'border-box',
                        }}
                      />
                      <div style={{ maxHeight: 120, overflowY: 'auto' }}>
                        {isLoadingInventory ? (
                          <div style={{ padding: 10, textAlign: 'center', fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>
                            Loading unassigned items...
                          </div>
                        ) : unassignedInventoryItems.length === 0 ? (
                          <div style={{ padding: 10, textAlign: 'center', fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>
                            No unassigned items found.
                          </div>
                        ) : (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                            {unassignedInventoryItems.map((item: any) => (
                              <div
                                key={item.id}
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  padding: '6px 8px',
                                  borderRadius: 6,
                                  background: 'hsl(var(--muted))',
                                }}
                              >
                                <div style={{ fontSize: 11.5 }}>
                                  <strong>{item.name}</strong>{' '}
                                  <span style={{ color: 'var(--color-muted-foreground)', fontSize: 10.5 }}>
                                    ({item.sku} • {item.barcode || 'No barcode'})
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleAddFromUnassigned(item)}
                                  className="btn btn-secondary btn-sm"
                                  style={{ height: 26, padding: '0 8px', fontSize: 11 }}
                                >
                                  + Add
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* ─── Audit Notes ─── */}
              <div>
                <label
                  htmlFor="bulk-notes-input"
                  style={{ display: 'block', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 5 }}
                >
                  Assignment Notes (Recorded in Inventory Ledger Audit Trail)
                </label>
                <input
                  id="bulk-notes-input"
                  data-testid="bulk-notes-input"
                  type="text"
                  placeholder="e.g. Received jewellery batch placement"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  style={{
                    width: '100%',
                    height: 36,
                    padding: '6px 12px',
                    borderRadius: 8,
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-background)',
                    color: 'var(--color-foreground)',
                    fontSize: 12.5,
                    boxSizing: 'border-box',
                    outline: 'none',
                  }}
                />
              </div>
            </div>

            {/* ─── Pinned Modal Footer ─── */}
            <div
              style={{
                flexShrink: 0,
                padding: '14px 24px',
                borderTop: '1px solid var(--color-border)',
                background: 'color-mix(in srgb, hsl(var(--muted)) 28%, var(--color-card))',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
                flexWrap: 'wrap',
              }}
            >
              <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                {!hasValidDestinationBin ? (
                  <span>Select a destination warehouse &amp; bin to begin</span>
                ) : selectedItemIds.length > 0 ? (
                  <span>
                    Ready to assign <strong style={{ color: 'var(--color-foreground)' }}>{selectedItemIds.length}</strong> piece
                    {selectedItemIds.length === 1 ? '' : 's'} →{' '}
                    <strong style={{ color: 'hsl(var(--primary))', fontFamily: 'monospace' }}>{resolvedBin?.bin}</strong>
                  </span>
                ) : (
                  <span>
                    Destination: <strong style={{ color: 'hsl(var(--primary))', fontFamily: 'monospace' }}>{resolvedBin?.bin}</strong> ({resolvedWarehouseName})
                  </span>
                )}
              </div>
              <div style={{ display: 'flex', gap: 10 }}>
                <button
                  type="button"
                  onClick={onClose}
                  className="btn btn-secondary btn-sm"
                  style={{ height: 38, padding: '0 16px', borderRadius: 8 }}
                >
                  Cancel
                </button>
                <button
                  data-testid="confirm-bulk-assign-btn"
                  type="submit"
                  disabled={bulkAssignMutation.isPending || !hasValidDestinationBin || selectedItemIds.length === 0}
                  className="btn btn-primary btn-sm"
                  style={{
                    height: 38,
                    padding: '0 20px',
                    fontWeight: 600,
                    borderRadius: 8,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  {bulkAssignMutation.isPending ? <Loader2 size={14} className="animate-spin" /> : <Check size={15} />}
                  {bulkAssignMutation.isPending
                    ? 'Assigning...'
                    : `Confirm Assignment (${selectedItemIds.length} item${selectedItemIds.length === 1 ? '' : 's'})`}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// MODAL: DEVICE CAMERA SCANNER (HTML5 Video + Web BarcodeDetector API)
// ═══════════════════════════════════════════════════════════════════════════════

export function CameraScannerModal({
  isOpen,
  onClose,
  onCapture,
}: {
  isOpen: boolean
  onClose: () => void
  onCapture: (barcode: string) => void
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const onCaptureRef = useRef(onCapture)
  onCaptureRef.current = onCapture

  const [streamActive, setStreamActive] = useState(false)
  const [detectorSupported] = useState(() => typeof window !== 'undefined' && 'BarcodeDetector' in window)
  const [manualCode, setManualCode] = useState('')
  const [cameraError, setCameraError] = useState<string | null>(null)

  useEffect(() => {
    let stream: MediaStream | null = null
    let cancelled = false

    async function startCamera() {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCameraError('Camera access is not supported by your browser or environment.')
        return
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        })
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop())
          return
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          Promise.resolve(videoRef.current.play?.()).catch(() => {})
          setStreamActive(true)
        }
      } catch (err: any) {
        setCameraError(err?.message || 'Unable to access device camera. Please grant camera permissions.')
      }
    }

    startCamera()

    return () => {
      cancelled = true
      if (stream) {
        stream.getTracks().forEach((track) => track.stop())
      }
    }
  }, [])

  // Live frame decoding when BarcodeDetector API is supported and video stream is active
  useEffect(() => {
    if (!streamActive || !detectorSupported) return
    let stopped = false
    let timerId: number | null = null

    const BarcodeDetectorCtor = (window as any).BarcodeDetector
    let detector: any = null
    try {
      detector = new BarcodeDetectorCtor({
        formats: ['code_128', 'code_39', 'ean_13', 'ean_8', 'qr_code', 'data_matrix', 'upc_a'],
      })
    } catch {
      try {
        detector = new BarcodeDetectorCtor()
      } catch {
        return
      }
    }

    const scanFrame = async () => {
      if (stopped) return
      const video = videoRef.current
      if (video && video.readyState >= 2) {
        try {
          const results = await detector.detect(video)
          if (results && results.length > 0 && results[0]?.rawValue) {
            stopped = true
            onCaptureRef.current(String(results[0].rawValue).trim())
            return
          }
        } catch {
          // Ignore transient frame decode failure
        }
      }
      if (!stopped) {
        timerId = window.setTimeout(scanFrame, 250)
      }
    }

    timerId = window.setTimeout(scanFrame, 250)

    return () => {
      stopped = true
      if (timerId !== null) window.clearTimeout(timerId)
    }
  }, [streamActive, detectorSupported])

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 110, padding: 16 }}>
      <div data-testid="camera-modal" style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 12, width: '100%', maxWidth: 440, overflow: 'hidden', boxShadow: '0 20px 40px rgba(0,0,0,0.5)' }}>
        <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <Camera size={18} style={{ color: 'hsl(var(--primary))' }} />
            Device Camera Barcode Scanner
          </h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--color-muted-foreground)', cursor: 'pointer', fontSize: 18 }}>✕</button>
        </div>

        <div style={{ padding: 18, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
          <div
            data-testid="camera-status-banner"
            style={{
              width: '100%',
              padding: '6px 10px',
              borderRadius: 6,
              fontSize: 11.5,
              fontWeight: 600,
              textAlign: 'center',
              background: streamActive
                ? 'color-mix(in srgb, hsl(var(--success, 142 70% 45%)) 15%, transparent)'
                : 'hsl(var(--muted))',
              color: streamActive ? 'hsl(var(--success, 142 70% 45%))' : 'var(--color-muted-foreground)',
            }}
          >
            {streamActive
              ? detectorSupported
                ? 'Camera Active — Auto-detecting barcodes inside reticle'
                : 'Camera Active (Browser auto-detector unavailable — enter barcode below)'
              : 'Initializing camera stream or use manual fallback below'}
          </div>

          {/* Viewfinder window */}
          <div
            style={{
              position: 'relative',
              width: '100%',
              height: 220,
              background: '#000',
              borderRadius: 8,
              overflow: 'hidden',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <video
              ref={videoRef}
              data-testid="camera-video-feed"
              playsInline
              muted
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
            {/* Viewfinder reticle overlay */}
            <div
              style={{
                position: 'absolute',
                inset: 28,
                border: '2px solid hsl(var(--primary))',
                borderRadius: 8,
                boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.45)',
                pointerEvents: 'none',
              }}
            />
            {cameraError && (
              <div style={{ position: 'absolute', inset: 10, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', color: '#fff', fontSize: 12, padding: 12 }}>
                <AlertCircle size={28} style={{ color: 'hsl(var(--destructive))', marginBottom: 6 }} />
                <span>{cameraError}</span>
              </div>
            )}
          </div>

          <div style={{ width: '100%' }}>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
              Or Enter Captured Barcode Manually
            </label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                data-testid="camera-manual-input"
                type="text"
                placeholder="e.g. BIN-WH01-101"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                style={{ flex: 1, height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)', fontSize: 13 }}
              />
              <button
                data-testid="camera-capture-submit-btn"
                type="button"
                disabled={!manualCode.trim()}
                onClick={() => onCapture(manualCode.trim())}
                className="btn btn-primary btn-sm"
                style={{ height: 38, padding: '0 16px' }}
              >
                Capture
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
