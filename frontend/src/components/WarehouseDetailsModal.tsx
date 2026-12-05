import React, { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import {
  X,
  Warehouse as WarehouseIcon,
  Building2,
  MapPin,
  CheckCircle2,
  XCircle,
  Layers,
  Scale,
  IndianRupee,
  ExternalLink,
  Filter,
  ShieldCheck,
  FileText,
  Boxes,
} from 'lucide-react'
import { warehouseApi, type Warehouse } from '@/api/warehouseApi'

export interface WarehouseQuickViewTarget {
  id?: string | null
  name: string
  branchName?: string | null
}

interface WarehouseDetailsModalProps {
  target: WarehouseQuickViewTarget | null
  matchingItemsCount?: number
  matchingGrossWeight?: number
  matchingValuation?: number
  onClose: () => void
  onFilterByWarehouse?: (warehouseName: string) => void
}

export function WarehouseDetailsModal({
  target,
  matchingItemsCount = 0,
  matchingGrossWeight = 0,
  matchingValuation = 0,
  onClose,
  onFilterByWarehouse,
}: WarehouseDetailsModalProps) {
  const navigate = useNavigate()

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  const { data: fetchedWarehouse, isLoading } = useQuery<Warehouse | null>({
    queryKey: ['warehouse-details', target?.id, target?.name],
    queryFn: async () => {
      if (!target) return null
      if (target.id) {
        try {
          return await warehouseApi.getById(target.id)
        } catch {
          // Fall through to search in list
        }
      }
      try {
        const all = await warehouseApi.list()
        const found = all.find(
          (w) =>
            (target.id && w.id === target.id) ||
            w.name.toLowerCase().trim() === target.name.toLowerCase().trim()
        )
        return found || null
      } catch {
        return null
      }
    },
    enabled: Boolean(target?.name),
    staleTime: 30_000,
  })

  if (!target) return null

  const displayWarehouseName = fetchedWarehouse?.name || target.name
  const displayCode = fetchedWarehouse?.code || 'VAULT'
  const displayBranch = fetchedWarehouse?.branch?.name || target.branchName || 'Assigned Branch'
  const displayStatus = fetchedWarehouse?.status || 'ACTIVE'
  const displayCity = fetchedWarehouse?.city
    ? `${fetchedWarehouse.city}${fetchedWarehouse.state ? `, ${fetchedWarehouse.state}` : ''}`
    : 'Registered Facility'
  const displayAddress = fetchedWarehouse?.address || 'Secure Store Vault / Facility Safe Room'
  const displayDescription =
    fetchedWarehouse?.description ||
    'High-security jewellery vault for secure holding, verified inventory items, and hallmarked stock.'

  const totalRegisteredItems =
    fetchedWarehouse?._count?.inventoryItems ?? matchingItemsCount
  const binsCount = fetchedWarehouse?.locations?.length || 0

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="warehouse-details-title"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        background: 'rgba(0, 0, 0, 0.65)',
        backdropFilter: 'blur(3px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        style={{
          background: 'var(--color-card, #131722)',
          color: 'var(--color-foreground, #f3f4f6)',
          borderRadius: 12,
          width: 580,
          maxWidth: '96vw',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 20px 60px rgba(0, 0, 0, 0.45)',
          border: '1px solid var(--color-border, #2a2e39)',
          overflow: 'hidden',
          animation: 'fadeInModal 0.15s ease-out',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid var(--color-border, #2a2e39)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'hsl(var(--muted) / 0.35)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 8,
                background: 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)',
                color: 'hsl(var(--primary))',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: '1px solid color-mix(in srgb, hsl(var(--primary)) 30%, transparent)',
              }}
            >
              <WarehouseIcon size={20} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <h2
                  id="warehouse-details-title"
                  style={{ fontSize: 17, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}
                >
                  {displayWarehouseName}
                </h2>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    padding: '2px 7px',
                    borderRadius: 4,
                    background: 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)',
                    color: 'hsl(var(--primary))',
                    letterSpacing: '0.04em',
                  }}
                >
                  {displayCode}
                </span>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: '2px 8px',
                    borderRadius: 12,
                    fontSize: 11,
                    fontWeight: 600,
                    background:
                      displayStatus === 'ACTIVE'
                        ? 'color-mix(in srgb, hsl(var(--success, 142 70% 45%)) 15%, transparent)'
                        : 'hsl(var(--muted))',
                    color:
                      displayStatus === 'ACTIVE'
                        ? 'hsl(var(--success, 142 70% 45%))'
                        : 'var(--color-muted-foreground)',
                  }}
                >
                  {displayStatus === 'ACTIVE' ? <CheckCircle2 size={11} /> : <XCircle size={11} />}
                  {displayStatus}
                </span>
              </div>
              <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: '2px 0 0' }}>
                Store & Vault Facility Profile
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="warehouse-modal-close"
            onClick={onClose}
            aria-label="Close warehouse details"
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--color-muted-foreground)',
              cursor: 'pointer',
              padding: 6,
              borderRadius: 6,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
            onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--color-foreground)')}
            onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--color-muted-foreground)')}
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Body */}
        <div style={{ padding: '20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
          {isLoading && (
            <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', padding: '6px 0' }}>
              Fetching latest warehouse data…
            </div>
          )}

          {/* Location & Organization Grid */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
              gap: 12,
            }}
          >
            <div
              style={{
                background: 'hsl(var(--muted) / 0.4)',
                border: '1px solid var(--color-border)',
                borderRadius: 8,
                padding: '12px 14px',
              }}
            >
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  color: 'var(--color-muted-foreground)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                }}
              >
                <Building2 size={13} style={{ color: 'hsl(var(--primary))' }} /> Assigned Branch / Showroom
              </div>
              <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-foreground)', marginTop: 4 }}>
                {displayBranch}
              </div>
            </div>

            <div
              style={{
                background: 'hsl(var(--muted) / 0.4)',
                border: '1px solid var(--color-border)',
                borderRadius: 8,
                padding: '12px 14px',
              }}
            >
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  color: 'var(--color-muted-foreground)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                }}
              >
                <MapPin size={13} style={{ color: 'hsl(var(--primary))' }} /> City & State
              </div>
              <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-foreground)', marginTop: 4 }}>
                {displayCity}
              </div>
            </div>
          </div>

          {/* Address & Specific Floor */}
          <div
            style={{
              background: 'hsl(var(--muted) / 0.3)',
              border: '1px solid var(--color-border)',
              borderRadius: 8,
              padding: '12px 14px',
            }}
          >
            <div
              style={{
                fontSize: 11,
                fontWeight: 600,
                color: 'var(--color-muted-foreground)',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
              }}
            >
              <Layers size={13} style={{ color: 'hsl(var(--primary))' }} /> Address / Specific Floor
            </div>
            <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--color-foreground)', marginTop: 4 }}>
              {displayAddress}
            </div>
          </div>

          {/* Description & Security Notes */}
          <div
            style={{
              background: 'hsl(var(--muted) / 0.3)',
              border: '1px solid var(--color-border)',
              borderRadius: 8,
              padding: '12px 14px',
            }}
          >
            <div
              style={{
                fontSize: 11,
                fontWeight: 600,
                color: 'var(--color-muted-foreground)',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
              }}
            >
              <ShieldCheck size={13} style={{ color: 'hsl(var(--primary))' }} /> Security Clearance & Notes
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--color-muted-foreground)', marginTop: 4, lineHeight: 1.5 }}>
              {displayDescription}
            </div>
          </div>

          {/* Live Inventory Snapshot for this Warehouse */}
          <div>
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: 'var(--color-muted-foreground)',
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                marginBottom: 8,
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <Boxes size={13} /> Stock & Capacity Metrics
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
                gap: 10,
              }}
            >
              <div
                style={{
                  background: 'var(--color-card)',
                  border: '1px solid var(--color-border)',
                  borderRadius: 8,
                  padding: '10px 12px',
                  borderTop: '2px solid hsl(var(--primary))',
                }}
              >
                <div style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>
                  Total Items
                </div>
                <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--color-foreground)', marginTop: 2 }}>
                  {totalRegisteredItems}
                </div>
                <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)', marginTop: 1 }}>
                  Registered stock
                </div>
              </div>

              <div
                style={{
                  background: 'var(--color-card)',
                  border: '1px solid var(--color-border)',
                  borderRadius: 8,
                  padding: '10px 12px',
                  borderTop: '2px solid hsl(217, 65%, 50%)',
                }}
              >
                <div style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>
                  Report Weight
                </div>
                <div style={{ fontSize: 18, fontWeight: 800, color: 'hsl(217, 65%, 50%)', marginTop: 2 }}>
                  {matchingGrossWeight.toFixed(3)}g
                </div>
                <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)', marginTop: 1 }}>
                  Gross position
                </div>
              </div>

              <div
                style={{
                  background: 'var(--color-card)',
                  border: '1px solid var(--color-border)',
                  borderRadius: 8,
                  padding: '10px 12px',
                  borderTop: '2px solid hsl(142, 60%, 45%)',
                }}
              >
                <div style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>
                  Report Value
                </div>
                <div style={{ fontSize: 16, fontWeight: 800, color: 'hsl(142, 60%, 45%)', marginTop: 2 }}>
                  ₹{matchingValuation.toLocaleString('en-IN')}
                </div>
                <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)', marginTop: 1 }}>
                  Selling value
                </div>
              </div>

              <div
                style={{
                  background: 'var(--color-card)',
                  border: '1px solid var(--color-border)',
                  borderRadius: 8,
                  padding: '10px 12px',
                  borderTop: '2px solid hsl(262, 50%, 52%)',
                }}
              >
                <div style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>
                  Vault Bins
                </div>
                <div style={{ fontSize: 18, fontWeight: 800, color: 'hsl(262, 50%, 52%)', marginTop: 2 }}>
                  {binsCount}
                </div>
                <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)', marginTop: 1 }}>
                  Locations
                </div>
              </div>
            </div>
          </div>

          {/* Bins List if available */}
          {fetchedWarehouse?.locations && fetchedWarehouse.locations.length > 0 && (
            <div
              style={{
                background: 'hsl(var(--muted) / 0.25)',
                border: '1px solid var(--color-border)',
                borderRadius: 8,
                padding: '12px 14px',
              }}
            >
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  color: 'var(--color-muted-foreground)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                  marginBottom: 8,
                }}
              >
                Configured Storage Bins ({fetchedWarehouse.locations.length})
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {fetchedWarehouse.locations.slice(0, 10).map((loc) => (
                  <span
                    key={loc.id}
                    style={{
                      fontSize: 11,
                      padding: '2px 8px',
                      borderRadius: 4,
                      background: 'color-mix(in srgb, hsl(var(--primary)) 12%, transparent)',
                      color: 'hsl(var(--primary))',
                      fontWeight: 600,
                    }}
                  >
                    {loc.zone ? `${loc.zone}-` : ''}
                    {loc.rack ? `${loc.rack}-` : ''}
                    {loc.bin}
                  </span>
                ))}
                {fetchedWarehouse.locations.length > 10 && (
                  <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', alignSelf: 'center' }}>
                    +{fetchedWarehouse.locations.length - 10} more
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div
          style={{
            padding: '12px 20px',
            borderTop: '1px solid var(--color-border, #2a2e39)',
            background: 'hsl(var(--muted) / 0.35)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          {onFilterByWarehouse && (
            <button
              type="button"
              data-testid="filter-by-warehouse-btn"
              onClick={() => onFilterByWarehouse(displayWarehouseName)}
              className="btn btn-secondary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 34, fontSize: 12 }}
            >
              <Filter size={13} />
              Filter Stock for this Warehouse
            </button>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginLeft: 'auto' }}>
            <button
              type="button"
              data-testid="open-warehouse-management-btn"
              onClick={() => {
                onClose()
                navigate('/warehouses')
              }}
              className="btn btn-secondary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 34, fontSize: 12 }}
            >
              <ExternalLink size={13} />
              Manage Warehouses
            </button>
            <button
              type="button"
              data-testid="close-warehouse-modal-btn"
              onClick={onClose}
              className="btn btn-primary btn-sm"
              style={{ height: 34, padding: '0 18px', fontSize: 12 }}
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
