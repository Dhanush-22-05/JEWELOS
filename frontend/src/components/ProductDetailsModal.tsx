import React, { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  X,
  Edit2,
  Tag,
  Layers,
  Sparkles,
  Gem,
  Package,
  Calendar,
  ShieldCheck,
  Percent,
  Coins,
  PackagePlus,
  Trash2,
  AlertTriangle,
  Scale,
  ShoppingBag,
} from 'lucide-react'
import { productApi, type Product, type ProductUsage } from '@/api/productApi'
import { toast } from 'sonner'
import {
  formatPurity,
  normalizeMetalType,
  cleanMetadataSuffix,
} from '@/utils/metalPurity'

interface Props {
  product: Product | null
  onClose: () => void
  onEdit: (product: Product) => void
  onInwardStock?: (product: Product) => void
  onDeleteSuccess?: () => void
}

export function ProductDetailsModal({ product, onClose, onEdit, onInwardStock, onDeleteSuccess }: Props) {
  const queryClient = useQueryClient()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const { data: usage, isLoading: usageLoading } = useQuery<ProductUsage>({
    queryKey: ['product-usage', product?.id],
    queryFn: () => productApi.getProductUsage(product!.id),
    enabled: Boolean(product?.id),
    staleTime: 5000,
  })

  if (!product) return null

  const gross = Number(product.grossWeight || 0).toFixed(3)
  const net = Number(product.netWeight || 0).toFixed(3)
  const fine = Number(product.fineWeight || 0).toFixed(3)
  const stone = Number(product.stoneWeight || 0).toFixed(3)
  const cost = Number(product.costPrice || 0)
  const price = Number(product.sellingPrice || 0)
  const making = Number(product.makingCharge || 0)
  const labour = Number(product.labourCharge || 0)
  const wastage = Number(product.wastagePercent || 0)
  const tax = Number(product.taxRate ?? 3.0)

  const isStudded = Boolean(
    Number(product.diamondCarat) > 0 ||
    product.diamondCut ||
    product.diamondColor ||
    product.diamondClarity ||
    product.diamondShape ||
    product.gemstoneType ||
    product.certificateNumber
  )

  const linkedItemCount = product._count?.inventoryItems ?? 0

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
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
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
            background: 'hsl(var(--muted) / 0.35)',
            flexShrink: 0,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 36,
                height: 36,
                borderRadius: 8,
                background: 'hsl(var(--primary) / 0.15)',
                color: 'hsl(var(--primary))',
              }}
            >
              <Tag size={18} />
            </span>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <h2 style={{ fontSize: 17, fontWeight: 700, margin: 0 }}>{product.name}</h2>
                <span
                  className={`badge ${
                    product.status === 'ACTIVE'
                      ? 'badge-active'
                      : product.status === 'DISCONTINUED'
                      ? 'badge-danger'
                      : 'badge-inactive'
                  }`}
                  style={{ fontSize: 11 }}
                >
                  {product.status}
                </span>
              </div>
              <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--color-muted-foreground)' }}>
                SKU: <strong style={{ color: 'hsl(var(--primary))' }}>{product.sku}</strong>
                {product.barcode && product.barcode !== product.sku && ` • Barcode: ${product.barcode}`}
                {product.category?.name && ` • Category: ${product.category.name}`}
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              onClick={() => {
                onClose()
                onEdit(product)
              }}
              className="btn btn-primary btn-sm"
              style={{ display: 'flex', alignItems: 'center', gap: 6 }}
            >
              <Edit2 size={13} /> Edit Product
            </button>
            <button
              onClick={onClose}
              style={{
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                color: 'var(--color-muted-foreground)',
                padding: 6,
              }}
              aria-label="Close"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div style={{ padding: '20px 22px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Step 1: Basic & Identity */}
          <SectionCard title="1. Basic & Identity Specifications" icon={<Tag size={15} />}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }}>
              <DataField label="Product SKU" value={product.sku} highlight />
              <DataField label="Product Name" value={product.name} />
              <DataField label="Category" value={product.category?.name || 'Uncategorized'} />
              <DataField label="Product Type" value={product.productType || 'JEWELLERY'} />
              <DataField label="Metal Type" value={normalizeMetalType(product.metalType, product.purity)} />
              <DataField label="Purity" value={formatPurity(product.purity, product.metalType) || '22K (916)'} />
              <DataField label="Collection" value={product.collection || '—'} />
              <DataField label="Brand" value={product.brand || '—'} />
              <DataField label="Unit" value={product.unit || 'PIECE'} />
              <DataField label="HSN / SAC" value={product.hsnCode || '7113'} />
              <DataField label="Status" value={product.status} />
              <DataField
                label="Registered Date"
                value={product.createdAt ? new Date(product.createdAt).toLocaleDateString() : '—'}
              />
            </div>
            {product.description && (
              <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--color-border)' }}>
                <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>
                  Description:
                </span>
                <p style={{ margin: '2px 0 0', fontSize: 13, lineHeight: 1.4 }}>{cleanMetadataSuffix(product.description)}</p>
              </div>
            )}
          </SectionCard>

          {/* Step 2: Weights & Metal */}
          <SectionCard title="2. Reference Weights & Metal Purity" icon={<Layers size={15} />}>
            <div
              style={{
                padding: '8px 12px',
                borderRadius: 6,
                background: 'hsl(var(--muted) / 0.3)',
                border: '1px solid var(--color-border)',
                marginBottom: 12,
                fontSize: 12,
                color: 'var(--color-muted-foreground)',
              }}
            >
              ℹ️ <strong>Catalogue Reference Specifications:</strong> These are baseline product definitions. Physical
              inventory pieces received hold individual measured scale weights and serial tags.
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }}>
              <DataField label="Reference Gross Weight" value={`${gross} g`} highlight />
              <DataField label="Reference Stone Weight" value={`${stone} g`} />
              <DataField label="Reference Net Weight" value={`${net} g`} highlight />
              <DataField label="Reference Fine Weight (24K)" value={`${fine} g`} />
            </div>
          </SectionCard>

          {/* Step 3: Charges, Pricing & Taxes */}
          <SectionCard title="3. Commercial Charges & Tax Policies" icon={<Sparkles size={15} />}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }}>
              <DataField
                label="Making Charge Type"
                value={
                  product.makingChargeType === 'PERCENTAGE'
                    ? 'Percentage (%)'
                    : product.makingChargeType === 'FIXED'
                    ? 'Fixed (₹)'
                    : 'Per Gram (₹/g)'
                }
              />
              <DataField
                label="Making Charge Rate"
                value={
                  product.makingChargeType === 'PERCENTAGE'
                    ? `${making}%`
                    : `₹${making.toLocaleString('en-IN')}`
                }
              />
              <DataField label="Wastage Allowance" value={wastage > 0 ? `${wastage}%` : '0%'} />
              <DataField label="Labour / Artisan Charge" value={labour > 0 ? `₹${labour.toLocaleString('en-IN')}` : '₹0'} />
              <DataField label="Applicable GST" value={`${tax}%`} />
              <DataField label="HSN Code" value={product.hsnCode || '7113'} />
              <DataField
                label="Reference Cost Price"
                value={cost > 0 ? `₹${cost.toLocaleString('en-IN')}` : '—'}
              />
              <DataField
                label="Reference Selling Price"
                value={price > 0 ? `₹${price.toLocaleString('en-IN')}` : '—'}
                highlight
              />
            </div>
          </SectionCard>

          {/* Step 4: Diamond & Gemstone */}
          <SectionCard title="4. Diamond & Gemstone Specifications" icon={<Gem size={15} />}>
            {isStudded ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }}>
                <DataField
                  label="Diamond Carat"
                  value={product.diamondCarat ? `${Number(product.diamondCarat).toFixed(3)} cts` : '—'}
                  highlight
                />
                <DataField label="Diamond Shape" value={product.diamondShape || '—'} />
                <DataField label="Diamond Cut" value={product.diamondCut || '—'} />
                <DataField label="Diamond Color" value={product.diamondColor || '—'} />
                <DataField label="Diamond Clarity" value={product.diamondClarity || '—'} />
                <DataField label="Gemstone Type" value={product.gemstoneType || '—'} />
                <DataField label="Certificate Number" value={product.certificateNumber || '—'} />
                <DataField label="Certificate Issuer" value={product.certificateIssuer || '—'} />
              </div>
            ) : (
              <div
                style={{
                  padding: '12px 16px',
                  borderRadius: 6,
                  background: 'hsl(var(--muted) / 0.25)',
                  border: '1px solid var(--color-border)',
                  fontSize: 12.5,
                  color: 'var(--color-muted-foreground)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <ShieldCheck size={16} style={{ color: 'hsl(var(--primary))' }} />
                <span>Plain Precious Metal Product — No diamonds or gemstones specified for this SKU.</span>
              </div>
            )}
          </SectionCard>

          {/* Inventory Association & Stock Usage */}
          <SectionCard title="Associated Inventory Stock & Lifecycle Audit" icon={<Package size={15} />}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div>
                  <p style={{ margin: 0, fontSize: 13, fontWeight: 500 }}>
                    Active Stock Linkage: <strong>{usage?.inStockCount ?? linkedItemCount}</strong> physical inventory item(s) currently in vault.
                  </p>
                  <p style={{ margin: '3px 0 0', fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                    Each physical inventory item retains its own measured gross/net weight, unique tag number, hallmark
                    HUID, and branch location.
                  </p>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <span
                    style={{
                      padding: '4px 10px',
                      borderRadius: 6,
                      fontSize: 12,
                      fontWeight: 600,
                      background: (usage?.inStockCount ?? linkedItemCount) > 0 ? 'rgba(34, 197, 94, 0.15)' : 'hsl(var(--muted))',
                      color: (usage?.inStockCount ?? linkedItemCount) > 0 ? '#22c55e' : 'inherit',
                    }}
                  >
                    {usage?.inStockCount ?? linkedItemCount} In Stock
                  </span>
                  <span
                    style={{
                      padding: '4px 10px',
                      borderRadius: 6,
                      fontSize: 12,
                      fontWeight: 600,
                      background: (usage?.soldCount ?? 0) > 0 ? 'rgba(56, 189, 248, 0.15)' : 'hsl(var(--muted))',
                      color: (usage?.soldCount ?? 0) > 0 ? '#38bdf8' : 'inherit',
                    }}
                  >
                    {usage?.soldCount ?? 0} Sold
                  </span>
                </div>
              </div>

              {/* Usage Metrics Breakdown */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(4, 1fr)',
                  gap: 10,
                  padding: '10px 12px',
                  borderRadius: 6,
                  background: 'hsl(var(--muted) / 0.25)',
                  border: '1px solid var(--color-border)',
                }}
              >
                <div>
                  <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', display: 'block' }}>VAULT GROSS WT</span>
                  <span style={{ fontSize: 13, fontWeight: 600 }}>{Number(usage?.totalGrossWeightInStock || 0).toFixed(3)}g</span>
                </div>
                <div>
                  <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', display: 'block' }}>VAULT NET WT</span>
                  <span style={{ fontSize: 13, fontWeight: 600 }}>{Number(usage?.totalNetWeightInStock || 0).toFixed(3)}g</span>
                </div>
                <div>
                  <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', display: 'block' }}>TOTAL UNITS INWARDED</span>
                  <span style={{ fontSize: 13, fontWeight: 600 }}>{usage?.inventoryItemsCount ?? linkedItemCount} pcs</span>
                </div>
                <div>
                  <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', display: 'block' }}>AUDIT INTEGRITY</span>
                  <span style={{ fontSize: 13, fontWeight: 600, color: '#22c55e' }}>Protected</span>
                </div>
              </div>
            </div>
          </SectionCard>
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '12px 22px',
            borderTop: '1px solid var(--color-border, #e5e7eb)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            background: 'hsl(var(--muted) / 0.2)',
            flexShrink: 0,
          }}
        >
          <div>
            {confirmDelete ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 12.5, color: '#ef4444', fontWeight: 500 }}>
                  Permanently delete this product definition?
                </span>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={async () => {
                    setDeleting(true)
                    try {
                      await productApi.deleteProduct(product.id)
                      toast.success(`Product ${product.sku} deleted successfully`)
                      queryClient.invalidateQueries({ queryKey: ['products'] })
                      onDeleteSuccess?.()
                      onClose()
                    } catch (err: any) {
                      toast.error(err?.message || 'Failed to delete product')
                    } finally {
                      setDeleting(false)
                    }
                  }}
                  className="btn btn-sm"
                  style={{ background: '#ef4444', color: '#fff', border: 'none', padding: '4px 10px' }}
                >
                  {deleting ? 'Deleting...' : 'Yes, Delete'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="btn btn-secondary btn-sm"
                  style={{ padding: '4px 10px' }}
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={Boolean(usage?.isReferencedInTransactions || (usage?.inStockCount || 0) > 0)}
                title={
                  usage?.isReferencedInTransactions || (usage?.inStockCount || 0) > 0
                    ? 'Cannot delete: active stock or past transaction history exists.'
                    : 'Delete unused product from master catalogue'
                }
                onClick={() => setConfirmDelete(true)}
                style={{
                  background: 'none',
                  border: 'none',
                  cursor: usage?.isReferencedInTransactions || (usage?.inStockCount || 0) > 0 ? 'not-allowed' : 'pointer',
                  color: usage?.isReferencedInTransactions || (usage?.inStockCount || 0) > 0 ? 'var(--color-muted-foreground)' : '#ef4444',
                  fontSize: 12.5,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  opacity: usage?.isReferencedInTransactions || (usage?.inStockCount || 0) > 0 ? 0.5 : 1,
                }}
              >
                <Trash2 size={14} />
                <span>Delete Master Product</span>
              </button>
            )}
          </div>

          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <button onClick={onClose} className="btn btn-secondary btn-sm" style={{ padding: '6px 16px' }}>
              Close
            </button>

            {onInwardStock && (
              <button
                onClick={() => {
                  onInwardStock(product)
                  onClose()
                }}
                className="btn btn-primary btn-sm"
                style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 16px', background: '#eab308', borderColor: '#eab308', color: '#000' }}
              >
                <PackagePlus size={14} />
                + Inward Stock for this Design
              </button>
            )}

            <button
              onClick={() => {
                onEdit(product)
                onClose()
              }}
              className="btn btn-secondary btn-sm"
              style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 16px' }}
            >
              <Edit2 size={14} />
              Edit Definition
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function SectionCard({
  title,
  icon,
  children,
}: {
  title: string
  icon: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <div
      style={{
        border: '1px solid var(--color-border, #e5e7eb)',
        borderRadius: 8,
        padding: '14px 16px',
        background: 'var(--color-card, #ffffff)',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          marginBottom: 12,
          color: 'hsl(var(--primary))',
          fontWeight: 600,
          fontSize: 13.5,
        }}
      >
        {icon}
        <span>{title}</span>
      </div>
      {children}
    </div>
  )
}

function DataField({
  label,
  value,
  highlight,
}: {
  label: string
  value: React.ReactNode
  highlight?: boolean
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
        {label}
      </span>
      <span
        style={{
          fontSize: 13,
          fontWeight: highlight ? 600 : 500,
          color: highlight ? 'hsl(var(--primary))' : 'inherit',
        }}
      >
        {value || '—'}
      </span>
    </div>
  )
}

