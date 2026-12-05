import React, { useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { ArrowLeft, Printer, Tag, QrCode, Sparkles, Building2, Layers, CheckCircle2, AlertCircle } from 'lucide-react'
import { ApiError } from '@/api/apiClient'
import { useTag } from '@/api/tagApi'
import { ErrorState } from '@/components/ui/states/ErrorState'
import { LoadingState } from '@/components/ui/states/LoadingState'
import { PrintTagModal } from '@/components/PrintTagModal'
import { AssignHuidModal } from '@/components/AssignHuidModal'

export function TagDetails() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { data: tag, isLoading, isError, error, refetch } = useTag(id)
  const [showPrintModal, setShowPrintModal] = useState(false)
  const [showHuidModal, setShowHuidModal] = useState(false)

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1)
    } else {
      navigate('/tags')
    }
  }

  if (isLoading) return <LoadingState />
  if (isError || !tag) {
    const message =
      error instanceof ApiError && error.status === 404
        ? 'This tag was not found in your authorized company or branch.'
        : 'Unable to load this tag. Please try again.'
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <BackButton onClick={handleBack} />
        <ErrorState message={message} onRetry={refetch} />
      </div>
    )
  }

  const item = tag.inventoryItem
  const product = item?.product

  const fmtWt = (weight: number | string | undefined) =>
    weight !== undefined && weight !== null ? `${Number(weight).toFixed(3)} g` : '0.000 g'
  const fmtPrice = (price: number | string | undefined) =>
    price !== undefined && price !== null ? `₹${Number(price).toLocaleString('en-IN')}` : '₹0'
  const fmtDate = (value: string | undefined) =>
    value
      ? new Date(value).toLocaleString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
      : '—'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Top Header & Actions */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
          <BackButton onClick={handleBack} />
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <h1 style={{ fontSize: 24, fontWeight: 800, margin: 0, color: 'var(--color-foreground)' }}>
                {tag.tagNumber}
              </h1>
              <span
                style={{
                  padding: '2px 8px',
                  borderRadius: 4,
                  fontSize: 11,
                  fontWeight: 700,
                  background: 'color-mix(in srgb, hsl(var(--primary)) 14%, transparent)',
                  color: 'hsl(var(--primary))',
                  border: '1px solid color-mix(in srgb, hsl(var(--primary)) 30%, transparent)',
                }}
              >
                {tag.sku || item?.sku || 'SKU UNASSIGNED'}
              </span>
              <span
                style={{
                  padding: '2px 8px',
                  borderRadius: 4,
                  fontSize: 10.5,
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  background:
                    tag.status === 'IN_STOCK'
                      ? 'color-mix(in srgb, hsl(142, 60%, 45%) 14%, transparent)'
                      : 'hsl(var(--muted))',
                  color: tag.status === 'IN_STOCK' ? 'hsl(142, 70%, 42%)' : 'var(--color-muted-foreground)',
                  border:
                    tag.status === 'IN_STOCK'
                      ? '1px solid color-mix(in srgb, hsl(142, 60%, 45%) 30%, transparent)'
                      : '1px solid var(--color-border)',
                }}
              >
                {tag.status.replaceAll('_', ' ')}
              </span>

              {tag.isPrinted ? (
                <span
                  style={{
                    padding: '2px 8px',
                    borderRadius: 4,
                    fontSize: 10.5,
                    fontWeight: 700,
                    background: '#f0fdf4',
                    color: '#16a34a',
                    border: '1px solid #86efac',
                  }}
                >
                  PRINTED {tag.printCount && tag.printCount > 1 ? `(${tag.printCount}x)` : ''}
                </span>
              ) : (
                <span
                  style={{
                    padding: '2px 8px',
                    borderRadius: 4,
                    fontSize: 10.5,
                    fontWeight: 700,
                    background: '#f8fafc',
                    color: '#64748b',
                    border: '1px solid #cbd5e1',
                  }}
                >
                  UNPRINTED
                </span>
              )}
            </div>

            <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--color-muted-foreground)' }}>
              {product?.name || item?.name || tag.category} · {tag.metal} {tag.purity} · {tag.branch}
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <button
            type="button"
            onClick={() => setShowPrintModal(true)}
            className="btn btn-primary btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}
          >
            <Printer size={15} /> Print Tag Label
          </button>
        </div>
      </div>

      {/* Grid of Details Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
        {/* Card 1: Tag & Hallmark Identification */}
        <Section title="Tag & Hallmark Identification">
          <Row label="Unique Tag Number" value={tag.tagNumber} highlight />
          <Row
            label="BIS Hallmark HUID"
            value={
              tag.huid ? (
                <span
                  style={{
                    fontFamily: 'monospace',
                    fontWeight: 700,
                    fontSize: 13,
                    color: 'hsl(var(--primary))',
                  }}
                >
                  {tag.huid}
                </span>
              ) : (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ color: 'hsl(var(--warning, 45 95% 45%))', fontWeight: 600 }}>
                    HUID Not Generated
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowHuidModal(true)}
                    className="btn btn-secondary btn-xs"
                    style={{ fontSize: 11, padding: '2px 8px' }}
                  >
                    Assign / Generate HUID
                  </button>
                </span>
              )
            }
          />
          <Row label="Item Code" value={item?.itemCode || '—'} />
          <Row label="Barcode Value" value={item?.barcode || tag.tagNumber} />
          <Row label="Catalogue SKU" value={tag.sku || item?.sku || '—'} />
          <Row label="Category" value={item?.category?.name || tag.category} />
          <Row label="Product Name" value={product?.name || item?.name || '—'} />
        </Section>

        {/* Card 2: Actual Weights & Purity */}
        <Section title="Weights & Metal Specifications">
          <Row label="Metal Type" value={tag.metal} />
          <Row label="Purity" value={tag.purity} />
          <Row label="Gross Weight" value={fmtWt(tag.grossWeight)} bold />
          <Row label="Stone Weight" value={fmtWt(item?.stoneWeight || 0)} />
          <Row label="Net Metal Weight" value={fmtWt(tag.netWeight)} bold />
          <Row label="Pure Fine Equivalent (24K)" value={fmtWt(tag.fineWeight)} />
        </Section>

        {/* Card 3: Pricing & Cost Breakdown */}
        <Section title="Pricing & Charges Breakdown">
          <Row label="Selling Price (MRP)" value={fmtPrice(tag.price || item?.sellingPrice)} bold />
          <Row label="Cost Price" value={fmtPrice(item?.costPrice)} />
          <Row label="Making Charge" value={product?.makingCharge ? fmtPrice(product.makingCharge) : 'Standard'} />
          <Row label="Labour Charge" value={product?.labourCharge ? fmtPrice(product.labourCharge) : 'Standard'} />
          <Row label="Wastage %" value={product?.wastagePercent ? `${product.wastagePercent}%` : 'Standard'} />
          <Row label="Applicable GST" value={product?.taxRate ? `${product.taxRate}%` : '3.0%'} />
        </Section>

        {/* Card 4: Location, Branch & Stock Status */}
        <Section title="Branch, Location & Print Audit">
          <Row label="Assigned Branch" value={tag.branch} />
          <Row label="Current Warehouse" value={item?.warehouse?.name || 'Default Vault'} />
          <Row label="Stock Status" value={tag.status.replaceAll('_', ' ')} />
          <Row
            label="Print Status"
            value={tag.isPrinted ? `Printed (${tag.printCount || 1} time${tag.printCount === 1 ? '' : 's'})` : 'Not Printed'}
          />
          <Row label="Last Printed At" value={tag.printedAt ? fmtDate(tag.printedAt) : 'Never'} />
          <Row label="Created Date" value={fmtDate(tag.createdAt)} />
          <Row label="Last Updated" value={fmtDate(tag.updatedAt ?? tag.createdAt)} />
        </Section>
      </div>

      {/* Print Modal */}
      {showPrintModal && (
        <PrintTagModal
          tagId={tag.id}
          preloadedTag={{
            id: tag.id,
            tagNumber: tag.tagNumber,
            huid: tag.huid,
            category: tag.category,
            metal: tag.metal,
            purity: tag.purity,
            grossWeight: tag.grossWeight,
            netWeight: tag.netWeight,
            fineWeight: tag.fineWeight,
            price: tag.price,
            branch: tag.branch,
            status: tag.status,
            isPrinted: Boolean(tag.isPrinted),
            itemCode: item?.itemCode || null,
            sku: tag.sku || item?.sku || null,
            barcode: item?.barcode || tag.tagNumber,
            productName: product?.name || item?.name || tag.category,
            qrPayload: JSON.stringify({
              tagNumber: tag.tagNumber,
              huid: tag.huid,
              price: tag.price,
            }),
            createdAt: tag.createdAt,
          }}
          onClose={() => {
            setShowPrintModal(false)
            refetch()
          }}
        />
      )}

      {/* Assign / Generate HUID Modal */}
      {showHuidModal && (
        <AssignHuidModal
          isOpen={showHuidModal}
          tag={tag}
          onClose={() => setShowHuidModal(false)}
          onSuccess={() => {
            setShowHuidModal(false)
            refetch()
          }}
        />
      )}
    </div>
  )
}

function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-label="Back to tags"
      style={{
        background: 'var(--color-card)',
        border: '1px solid var(--color-border)',
        borderRadius: 6,
        padding: 8,
        cursor: 'pointer',
        color: 'var(--color-muted-foreground)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <ArrowLeft size={16} />
    </button>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div
      style={{
        background: 'var(--color-card)',
        border: '1px solid var(--color-border)',
        borderRadius: 8,
        padding: '16px 18px',
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
      }}
    >
      <h2 style={{ fontSize: 13.5, fontWeight: 700, margin: 0, color: 'var(--color-foreground)', borderBottom: '1px solid var(--color-border)', paddingBottom: 8 }}>
        {title}
      </h2>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>{children}</div>
    </div>
  )
}

function Row({
  label,
  value,
  bold,
  highlight,
}: {
  label: string
  value: React.ReactNode
  bold?: boolean
  highlight?: boolean
}) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13, gap: 12 }}>
      <span style={{ color: 'var(--color-muted-foreground)', fontSize: 12.5 }}>{label}</span>
      <span
        style={{
          fontWeight: bold ? 700 : highlight ? 800 : 500,
          color: highlight ? 'hsl(var(--primary))' : 'var(--color-foreground)',
          textAlign: 'right',
        }}
      >
        {value}
      </span>
    </div>
  )
}
