import React, { useRef, useState } from 'react'
import { X, Printer, Copy, Check, QrCode, Tag, ChevronLeft, ChevronRight, Layers } from 'lucide-react'
import {
  usePrintableTag,
  useRecordTagPrinted,
  useRecordTagsPrintedBatch,
  tagApi,
  type PrintableTagDto,
} from '@/api/tagApi'
import { toast } from 'sonner'

interface PrintTagModalProps {
  tagId?: string
  tagIds?: string[]
  preloadedTag?: Partial<PrintableTagDto>
  preloadedTags?: Partial<PrintableTagDto>[]
  onClose: () => void
}

export function PrintTagModal({
  tagId,
  tagIds,
  preloadedTag,
  preloadedTags,
  onClose,
}: PrintTagModalProps) {
  // Support single or multiple tags
  const resolvedIds = tagIds && tagIds.length > 0 ? tagIds : tagId ? [tagId] : []
  const [currentIndex, setCurrentIndex] = useState(0)
  const [copied, setCopied] = useState(false)
  const [batchTags, setBatchTags] = useState<PrintableTagDto[]>(
    preloadedTags ? (preloadedTags as PrintableTagDto[]) : []
  )
  const [isFetchingBatch, setIsFetchingBatch] = useState(false)

  // Single tag query
  const { data: fetchedSingle, isLoading: isSingleLoading } = usePrintableTag(
    resolvedIds.length === 1 ? resolvedIds[0] : undefined
  )

  const recordSingleMutation = useRecordTagPrinted()
  const recordBatchMutation = useRecordTagsPrintedBatch()

  // Load batch tags if multiple IDs and not preloaded
  React.useEffect(() => {
    if (resolvedIds.length > 1 && batchTags.length === 0) {
      setIsFetchingBatch(true)
      tagApi
        .getPrintableTagsBatch(resolvedIds)
        .then(tags => setBatchTags(tags))
        .catch(err => toast.error('Failed to load printable tags: ' + err.message))
        .finally(() => setIsFetchingBatch(false))
    }
  }, [resolvedIds, batchTags.length])

  // Current active tag in preview
  const currentTag: Partial<PrintableTagDto> | undefined =
    resolvedIds.length > 1
      ? batchTags[currentIndex] || (preloadedTags ? preloadedTags[currentIndex] : undefined)
      : fetchedSingle || preloadedTag

  const totalCount = resolvedIds.length > 1 ? resolvedIds.length : currentTag ? 1 : 0

  const handleCopy = () => {
    if (currentTag?.tagNumber) {
      navigator.clipboard.writeText(currentTag.tagNumber)
      setCopied(true)
      toast.success('Tag number copied to clipboard')
      setTimeout(() => setCopied(false), 2000)
    }
  }

  const handlePrint = async () => {
    try {
      if (resolvedIds.length > 1) {
        await recordBatchMutation.mutateAsync(resolvedIds)
      } else if (currentTag?.id) {
        await recordSingleMutation.mutateAsync(currentTag.id)
      }
      toast.success(`Print recorded for ${totalCount} tag label${totalCount === 1 ? '' : 's'}.`)
    } catch {
      // Fallback: still open print dialog
    }
    window.print()
  }

  const fmt = (n?: number) => (n !== undefined ? '₹' + Number(n).toLocaleString('en-IN') : '—')
  const fmtWt = (n?: number) => (n !== undefined ? Number(n).toFixed(3) + 'g' : '—')

  const isLoading = (resolvedIds.length === 1 && isSingleLoading && !preloadedTag) || isFetchingBatch

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(0, 0, 0, 0.6)',
        backdropFilter: 'blur(3px)',
      }}
      onClick={e => e.target === e.currentTarget && onClose()}
    >
      <div
        style={{
          background: 'var(--color-card, #ffffff)',
          color: 'var(--color-foreground, #0f172a)',
          border: '1px solid var(--color-border, #e2e8f0)',
          borderRadius: 12,
          width: 560,
          maxWidth: '96vw',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 20px 50px rgba(0,0,0,0.3)',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid var(--color-border, #e2e8f0)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 8,
                background: 'color-mix(in srgb, hsl(var(--primary)) 16%, transparent)',
                color: 'hsl(var(--primary))',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Tag size={18} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
                {totalCount > 1 ? `Print Jewellery Tags (${totalCount})` : 'Jewellery Tag & Label'}
              </h3>
              <p style={{ margin: 0, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                {totalCount > 1
                  ? `Sequential barcode label batch preview (${currentIndex + 1} of ${totalCount})`
                  : 'Physical barcode and hallmark tag preview'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              color: 'var(--color-muted-foreground)',
              padding: 4,
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Content Body */}
        <div style={{ padding: 20, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
          {isLoading ? (
            <div style={{ textAlign: 'center', padding: 50, color: 'var(--color-muted-foreground)', fontSize: 13 }}>
              Loading tag details and barcode preview...
            </div>
          ) : !currentTag ? (
            <div style={{ textAlign: 'center', padding: 50, color: 'var(--color-muted-foreground)', fontSize: 13 }}>
              Tag details could not be found.
            </div>
          ) : (
            <>
              {/* Batch Navigation Controls if multiple */}
              {totalCount > 1 && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    background: 'hsl(var(--muted))',
                    borderRadius: 6,
                    padding: '8px 12px',
                    fontSize: 12,
                  }}
                >
                  <span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>
                    Previewing Tag {currentIndex + 1} of {totalCount} ({currentTag.tagNumber})
                  </span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      disabled={currentIndex === 0}
                      onClick={() => setCurrentIndex(i => Math.max(0, i - 1))}
                      style={{
                        padding: '4px 8px',
                        borderRadius: 4,
                        border: '1px solid var(--color-border)',
                        background: 'var(--color-card)',
                        cursor: currentIndex === 0 ? 'not-allowed' : 'pointer',
                        opacity: currentIndex === 0 ? 0.5 : 1,
                      }}
                    >
                      <ChevronLeft size={14} />
                    </button>
                    <button
                      type="button"
                      disabled={currentIndex === totalCount - 1}
                      onClick={() => setCurrentIndex(i => Math.min(totalCount - 1, i + 1))}
                      style={{
                        padding: '4px 8px',
                        borderRadius: 4,
                        border: '1px solid var(--color-border)',
                        background: 'var(--color-card)',
                        cursor: currentIndex === totalCount - 1 ? 'not-allowed' : 'pointer',
                        opacity: currentIndex === totalCount - 1 ? 0.5 : 1,
                      }}
                    >
                      <ChevronRight size={14} />
                    </button>
                  </div>
                </div>
              )}

              {/* Physical Jewellery Label Card (Compact 50mm x 20mm styling) */}
              <div
                className="jewellery-printable-tag"
                style={{
                  background: '#ffffff',
                  color: '#0f172a',
                  border: '2px dashed #cbd5e1',
                  borderRadius: 10,
                  padding: '16px 20px',
                  boxShadow: '0 4px 16px rgba(0,0,0,0.06)',
                  fontFamily: 'system-ui, -apple-system, sans-serif',
                }}
              >
                {/* Brand & Branch header */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    borderBottom: '1.5px solid #e2e8f0',
                    paddingBottom: 8,
                    marginBottom: 10,
                  }}
                >
                  <div>
                    <span style={{ fontSize: 14, fontWeight: 900, letterSpacing: '0.08em', color: '#b45309' }}>
                      JEWELOS
                    </span>
                    <span style={{ fontSize: 10, marginLeft: 8, color: '#64748b', fontWeight: 600 }}>
                      {currentTag.branch || 'Main Branch'}
                    </span>
                  </div>
                  <div
                    style={{
                      background: currentTag.isPrinted ? '#f0fdf4' : '#f1f5f9',
                      border: currentTag.isPrinted ? '1px solid #86efac' : '1px solid #cbd5e1',
                      padding: '2px 8px',
                      borderRadius: 4,
                      fontSize: 10,
                      fontWeight: 700,
                      color: currentTag.isPrinted ? '#15803d' : '#334155',
                    }}
                  >
                    {currentTag.isPrinted ? `PRINTED (${currentTag.printCount || 1}x)` : 'UNPRINTED'}
                  </div>
                </div>

                {/* Primary Tag & HUID Bar */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: 12,
                  }}
                >
                  <div>
                    <div style={{ fontSize: 9.5, textTransform: 'uppercase', color: '#64748b', fontWeight: 700 }}>
                      Tag Number
                    </div>
                    <div style={{ fontSize: 18, fontWeight: 900, color: '#0f172a', letterSpacing: '0.04em' }}>
                      {currentTag.tagNumber}
                    </div>
                  </div>

                  {currentTag.huid ? (
                    <div
                      style={{
                        background: '#eff6ff',
                        border: '1.5px solid #3b82f6',
                        borderRadius: 6,
                        padding: '4px 10px',
                        textAlign: 'right',
                      }}
                    >
                      <div style={{ fontSize: 9, fontWeight: 800, color: '#1d4ed8', letterSpacing: '0.05em' }}>
                        BIS HALLMARK
                      </div>
                      <div style={{ fontSize: 13, fontWeight: 900, color: '#1e3a8a', letterSpacing: '0.08em' }}>
                        HUID: {currentTag.huid}
                      </div>
                    </div>
                  ) : (
                    <div style={{ fontSize: 10, color: '#94a3b8', fontStyle: 'italic' }}>No HUID</div>
                  )}
                </div>

                {/* Product Name & SKU */}
                <div style={{ marginBottom: 10 }}>
                  <div style={{ fontSize: 13, fontWeight: 800, color: '#1e293b' }}>
                    {currentTag.productName || currentTag.category || 'Fine Jewellery'}
                  </div>
                  <div style={{ fontSize: 10.5, color: '#64748b', fontWeight: 600 }}>
                    SKU: {currentTag.sku || '—'} {currentTag.itemCode ? `| Code: ${currentTag.itemCode}` : ''}
                  </div>
                </div>

                {/* 3-Column Specifications Grid */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr 1fr',
                    gap: 8,
                    background: '#f8fafc',
                    padding: '8px 10px',
                    borderRadius: 6,
                    marginBottom: 12,
                    border: '1px solid #e2e8f0',
                  }}
                >
                  <div>
                    <div style={{ fontSize: 9.5, color: '#64748b', fontWeight: 700 }}>SPEC / PURITY</div>
                    <div style={{ fontSize: 12, fontWeight: 800, color: '#0f172a' }}>
                      {currentTag.metal} {currentTag.purity}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: 9.5, color: '#64748b', fontWeight: 700 }}>GROSS / NET</div>
                    <div style={{ fontSize: 12, fontWeight: 800, color: '#0f172a' }}>
                      {fmtWt(currentTag.grossWeight)} / {fmtWt(currentTag.netWeight)}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: 9.5, color: '#64748b', fontWeight: 700 }}>MRP / PRICE</div>
                    <div style={{ fontSize: 13, fontWeight: 900, color: '#b45309' }}>
                      {fmt(currentTag.price)}
                    </div>
                  </div>
                </div>

                {/* Barcode & Simulated QR Strip */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingTop: 8,
                    borderTop: '1px dashed #cbd5e1',
                  }}
                >
                  <div style={{ flex: 1, marginRight: 16 }}>
                    {/* Simulated Code 128 Barcode bars */}
                    <div
                      style={{
                        height: 28,
                        background:
                          'repeating-linear-gradient(90deg, #000 0px, #000 2px, #fff 2px, #fff 4px, #000 4px, #000 5px, #fff 5px, #fff 8px, #000 8px, #000 11px, #fff 11px, #fff 12px, #000 12px, #000 15px, #fff 15px, #fff 16px, #000 16px, #000 18px)',
                        borderRadius: 2,
                        marginBottom: 3,
                      }}
                    />
                    <div
                      style={{
                        fontSize: 9.5,
                        fontFamily: 'monospace',
                        textAlign: 'center',
                        color: '#475569',
                        letterSpacing: '0.12em',
                      }}
                    >
                      *{currentTag.barcode || currentTag.tagNumber}*
                    </div>
                  </div>

                  <div
                    style={{
                      width: 44,
                      height: 44,
                      background: '#f1f5f9',
                      borderRadius: 4,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      border: '1px solid #cbd5e1',
                    }}
                  >
                    <QrCode size={28} color="#0f172a" />
                    <span style={{ fontSize: 7, fontWeight: 700, color: '#64748b' }}>QR SCAN</span>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer Actions */}
        <div
          style={{
            padding: '12px 20px',
            borderTop: '1px solid var(--color-border, #e2e8f0)',
            background: 'hsl(var(--muted))',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              onClick={handleCopy}
              className="btn btn-secondary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}
            >
              {copied ? <Check size={14} color="#16a34a" /> : <Copy size={14} />}
              {copied ? 'Copied' : 'Copy Tag #'}
            </button>
          </div>

          <div style={{ display: 'flex', gap: 10 }}>
            <button
              type="button"
              onClick={onClose}
              className="btn btn-secondary btn-sm"
              style={{ padding: '6px 14px' }}
            >
              Close
            </button>
            <button
              type="button"
              onClick={handlePrint}
              disabled={!currentTag}
              className="btn btn-primary btn-sm"
              style={{
                padding: '6px 18px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontWeight: 600,
              }}
            >
              <Printer size={15} />
              {totalCount > 1 ? `Print All ${totalCount} Labels` : 'Print Label'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
