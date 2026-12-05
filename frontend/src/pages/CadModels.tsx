import { useState, useEffect, useCallback, useRef } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import {
  Search,
  Plus,
  Filter,
  Download,
  Box,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Clock,
  RefreshCw,
  X,
  Upload,
  ExternalLink,
  Trash2,
  Tag,
  Scale,
} from 'lucide-react'
import { designApi, type CadModel, type Design } from '@/api/designApi'
import { LoadingState } from '@/components/ui/states/LoadingState'

const FILE_FORMATS = ['All', '3DM', 'STL', 'OBJ', 'STEP', 'DXF', 'DWG', 'OTHER']
const STATUSES = ['All', 'PENDING', 'APPROVED', 'REVISED', 'REJECTED']
const SOFTWARES = ['All', 'MatrixGold', 'Rhino 3D', 'JewelCAD', 'Blender', 'ZBrush', 'Other']

export function CadModels() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const initialDesignId = searchParams.get('designId') || ''

  const [cadModels, setCadModels] = useState<CadModel[]>([])
  const [designs, setDesigns] = useState<Design[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Filters
  const [query, setQuery] = useState('')
  const [fileFormatFilter, setFileFormatFilter] = useState('All')
  const [statusFilter, setStatusFilter] = useState('All')
  const [softwareFilter, setSoftwareFilter] = useState('All')
  const [designFilter, setDesignFilter] = useState(initialDesignId)
  const [isFilterOpen, setIsFilterOpen] = useState(false)

  // Modals
  const [isUploadOpen, setIsUploadOpen] = useState(false)
  const [statusModalCad, setStatusModalCad] = useState<CadModel | null>(null)
  const [statusChoice, setStatusChoice] = useState<'APPROVED' | 'REJECTED' | 'REVISED'>('APPROVED')
  const [approvalNotes, setApprovalNotes] = useState('')
  const [updatingStatus, setUpdatingStatus] = useState(false)

  const fetchCadModels = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const params: Record<string, string> = {}
      if (query.trim()) params.query = query.trim()
      if (fileFormatFilter !== 'All') params.fileFormat = fileFormatFilter
      if (statusFilter !== 'All') params.status = statusFilter
      if (softwareFilter !== 'All') params.software = softwareFilter
      if (designFilter) params.designId = designFilter

      const data = await designApi.getCadModels(params)
      setCadModels(data)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load CAD models.')
    } finally {
      setLoading(false)
    }
  }, [query, fileFormatFilter, statusFilter, softwareFilter, designFilter])

  // Fetch designs for dropdown selector
  useEffect(() => {
    designApi.getDesigns().then(setDesigns).catch(() => {})
  }, [])

  useEffect(() => {
    const timeout = setTimeout(() => {
      fetchCadModels()
    }, 250)
    return () => clearTimeout(timeout)
  }, [fetchCadModels])

  const clearFilters = () => {
    setQuery('')
    setFileFormatFilter('All')
    setStatusFilter('All')
    setSoftwareFilter('All')
    setDesignFilter('')
  }

  const hasActiveFilters =
    fileFormatFilter !== 'All' ||
    statusFilter !== 'All' ||
    softwareFilter !== 'All' ||
    designFilter !== '' ||
    query.trim() !== ''

  const handleUpdateStatus = async () => {
    if (!statusModalCad) return
    try {
      setUpdatingStatus(true)
      await designApi.updateCadStatus(statusModalCad.id, {
        status: statusChoice,
        approvalNotes: approvalNotes.trim() || undefined,
      })
      setStatusModalCad(null)
      setApprovalNotes('')
      fetchCadModels()
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Failed to update CAD status.')
    } finally {
      setUpdatingStatus(false)
    }
  }

  const handleDelete = async (cad: CadModel) => {
    if (window.confirm(`Are you sure you want to delete CAD model "${cad.name}" (${cad.cadNumber})? The file will be removed.`)) {
      try {
        await designApi.deleteCadModel(cad.id)
        fetchCadModels()
      } catch (err: unknown) {
        alert(err instanceof Error ? err.message : 'Failed to delete CAD model.')
      }
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      
      {/* Page Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <h1 style={{ fontSize: 20, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>CAD Models</h1>
            <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 12, background: 'hsl(var(--muted))', color: 'var(--color-muted-foreground)', fontWeight: 600 }}>
              {cadModels.length} Models
            </span>
          </div>
          <p style={{ fontSize: 12.5, color: 'var(--color-muted-foreground)', margin: '3px 0 0' }}>
            3D CAD repository, casting CAM files, model revisions, and CAM engineering approvals
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <button
            onClick={() => fetchCadModels()}
            className="btn btn-secondary btn-sm"
            style={{ display: 'flex', gap: 6, alignItems: 'center' }}
            title="Refresh models"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
          <button
            onClick={() => setIsFilterOpen(!isFilterOpen)}
            className={`btn btn-${isFilterOpen || hasActiveFilters ? 'primary' : 'secondary'} btn-sm`}
            style={{ display: 'flex', gap: 6, alignItems: 'center' }}
          >
            <Filter size={13} /> Filter {hasActiveFilters && '•'}
          </button>
          <button
            onClick={() => setIsUploadOpen(true)}
            className="btn btn-primary btn-sm"
            style={{ display: 'flex', gap: 6, alignItems: 'center' }}
          >
            <Plus size={14} /> Upload CAD Model
          </button>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          background: 'var(--color-card)', border: '1px solid var(--color-border)',
          borderRadius: isFilterOpen ? '6px 6px 0 0' : 6, padding: '10px 14px',
          borderBottom: isFilterOpen ? 'none' : '1px solid var(--color-border)',
          gap: 12, flexWrap: 'wrap',
        }}>
          <div style={{ position: 'relative', flex: '1 1 300px', maxWidth: 420 }}>
            <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted-foreground)' }} />
            <input
              type="text"
              placeholder="Search by CAD number, model name, software, or design..."
              value={query}
              onChange={e => setQuery(e.target.value)}
              style={{
                width: '100%', boxSizing: 'border-box',
                padding: '6px 10px 6px 32px', fontSize: 13,
                border: '1px solid var(--color-border)', borderRadius: 4,
                outline: 'none', fontFamily: 'inherit', color: 'var(--color-foreground)',
                background: 'var(--color-card)',
              }}
              onFocus={e => (e.target.style.borderColor = 'hsl(var(--primary))')}
              onBlur={e => (e.target.style.borderColor = 'var(--color-border)')}
            />
          </div>
          <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
            Showing {cadModels.length} CAD model{cadModels.length !== 1 ? 's' : ''}
          </div>
        </div>

        {/* Filter Drawer */}
        {isFilterOpen && (
          <div style={{
            display: 'flex', gap: 14, padding: '12px 14px', flexWrap: 'wrap',
            background: 'var(--color-card)', border: '1px solid var(--color-border)',
            borderTop: '1px solid var(--color-border)', borderRadius: '0 0 6px 6px',
            alignItems: 'center',
          }}>
            {/* File Format */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <label style={{ fontSize: 11.5, fontWeight: 500, color: 'var(--color-foreground)' }}>Format:</label>
              <select
                value={fileFormatFilter}
                onChange={e => setFileFormatFilter(e.target.value)}
                style={{
                  padding: '4px 8px', fontSize: 12, borderRadius: 4, border: '1px solid var(--color-border)',
                  background: 'var(--color-card)', color: 'var(--color-foreground)', outline: 'none', fontFamily: 'inherit',
                }}
              >
                {FILE_FORMATS.map(f => <option key={f} value={f}>{f === 'All' ? 'All Formats' : f}</option>)}
              </select>
            </div>

            {/* Status */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <label style={{ fontSize: 11.5, fontWeight: 500, color: 'var(--color-foreground)' }}>Status:</label>
              <select
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value)}
                style={{
                  padding: '4px 8px', fontSize: 12, borderRadius: 4, border: '1px solid var(--color-border)',
                  background: 'var(--color-card)', color: 'var(--color-foreground)', outline: 'none', fontFamily: 'inherit',
                }}
              >
                {STATUSES.map(s => <option key={s} value={s}>{s === 'All' ? 'All Statuses' : s}</option>)}
              </select>
            </div>

            {/* Software */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <label style={{ fontSize: 11.5, fontWeight: 500, color: 'var(--color-foreground)' }}>Software:</label>
              <select
                value={softwareFilter}
                onChange={e => setSoftwareFilter(e.target.value)}
                style={{
                  padding: '4px 8px', fontSize: 12, borderRadius: 4, border: '1px solid var(--color-border)',
                  background: 'var(--color-card)', color: 'var(--color-foreground)', outline: 'none', fontFamily: 'inherit',
                }}
              >
                {SOFTWARES.map(s => <option key={s} value={s}>{s === 'All' ? 'All Softwares' : s}</option>)}
              </select>
            </div>

            {/* Linked Design */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <label style={{ fontSize: 11.5, fontWeight: 500, color: 'var(--color-foreground)' }}>Design:</label>
              <select
                value={designFilter}
                onChange={e => setDesignFilter(e.target.value)}
                style={{
                  padding: '4px 8px', fontSize: 12, borderRadius: 4, border: '1px solid var(--color-border)',
                  background: 'var(--color-card)', color: 'var(--color-foreground)', outline: 'none', fontFamily: 'inherit',
                  maxWidth: 180,
                }}
              >
                <option value="">All Designs</option>
                {designs.map(d => (
                  <option key={d.id} value={d.id}>{d.designNumber} - {d.name}</option>
                ))}
              </select>
            </div>

            {hasActiveFilters && (
              <button
                onClick={clearFilters}
                style={{
                  marginLeft: 'auto', fontSize: 12, color: 'var(--color-muted-foreground)',
                  background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4,
                }}
              >
                <X size={12} /> Clear Filters
              </button>
            )}
          </div>
        )}
      </div>

      {/* Loading & Error States */}
      {loading && cadModels.length === 0 && (
        <div style={{ padding: '40px 0' }}>
          <LoadingState />
        </div>
      )}

      {error && (
        <div style={{ padding: '16px 20px', borderRadius: 8, background: 'hsla(0,75%,50%,0.12)', border: '1px solid hsla(0,75%,50%,0.3)', color: 'hsl(0,75%,65%)', fontSize: 13 }}>
          {error}
        </div>
      )}

      {/* CAD Models Table / List */}
      {!loading && cadModels.length === 0 ? (
        <div style={{ padding: '60px 20px', textAlign: 'center', color: 'var(--color-muted-foreground)', fontSize: 14, background: 'var(--color-card)', borderRadius: 8, border: '1px dashed var(--color-border)' }}>
          <Box size={36} style={{ margin: '0 auto 12px', opacity: 0.4 }} />
          <div style={{ fontWeight: 600, color: 'var(--color-foreground)', marginBottom: 4 }}>No CAD models found</div>
          <div style={{ fontSize: 12.5 }}>
            {hasActiveFilters ? 'Try adjusting your search criteria or clear filters.' : 'Upload your first 3D CAD model to start casting and manufacturing workflows.'}
          </div>
          <button onClick={() => setIsUploadOpen(true)} className="btn btn-primary btn-sm" style={{ marginTop: 16 }}>
            <Plus size={13} /> Upload CAD Model
          </button>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 16 }}>
          {cadModels.map(cad => {
            const statusColor =
              cad.status === 'APPROVED' ? 'hsl(142,70%,65%)' :
              cad.status === 'REVISED' ? 'hsl(210,100%,65%)' :
              cad.status === 'REJECTED' ? 'hsl(0,75%,65%)' :
              'hsl(45,95%,60%)'

            const statusBg =
              cad.status === 'APPROVED' ? 'hsla(142,60%,45%,0.18)' :
              cad.status === 'REVISED' ? 'hsla(210,100%,50%,0.18)' :
              cad.status === 'REJECTED' ? 'hsla(0,75%,50%,0.18)' :
              'hsla(45,95%,50%,0.18)'

            return (
              <div
                key={cad.id}
                style={{
                  background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8,
                  padding: 16, display: 'flex', flexDirection: 'column', gap: 12, position: 'relative',
                }}
              >
                {/* Header Row: CAD Number + Status */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 7px', borderRadius: 4, background: 'hsl(var(--muted))', color: 'var(--color-foreground)' }}>
                      {cad.cadNumber}
                    </span>
                    <span style={{ fontSize: 11, fontWeight: 600, padding: '1px 6px', borderRadius: 4, background: 'hsla(210,100%,50%,0.15)', color: 'hsl(210,100%,65%)' }}>
                      {cad.version}
                    </span>
                  </div>

                  <button
                    onClick={() => setStatusModalCad(cad)}
                    style={{
                      padding: '3px 8px', borderRadius: 4, fontSize: 10.5, fontWeight: 700,
                      background: statusBg, color: statusColor, border: `1px solid ${statusColor}`,
                      cursor: 'pointer', textTransform: 'uppercase',
                    }}
                    title="Click to change approval status"
                  >
                    {cad.status}
                  </button>
                </div>

                {/* Model Title */}
                <div>
                  <div style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--color-foreground)' }}>
                    {cad.name}
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                    File: <strong>{cad.fileName}</strong> · {(cad.fileSize / 1024 / 1024).toFixed(2)} MB · {cad.fileFormat}
                  </div>
                </div>

                {/* Linked Design Banner */}
                {cad.design ? (
                  <div
                    onClick={() => navigate(`/designs/${cad.design!.id}`)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px',
                      background: 'hsl(var(--muted))', borderRadius: 6, cursor: 'pointer',
                    }}
                    title="View linked jewellery design"
                  >
                    {cad.design.mainImage ? (
                      <img src={cad.design.mainImage} alt={cad.design.name} style={{ width: 34, height: 34, borderRadius: 4, objectFit: 'cover' }} />
                    ) : (
                      <Box size={24} style={{ opacity: 0.5 }} />
                    )}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {cad.design.name}
                      </div>
                      <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>
                        {cad.design.designNumber} · {cad.design.metal}
                      </div>
                    </div>
                    <ExternalLink size={12} color="var(--color-muted-foreground)" />
                  </div>
                ) : (
                  <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', fontStyle: 'italic' }}>
                    Standalone CAD model (not linked to catalog design)
                  </div>
                )}

                {/* Weights & Software */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 11.5, paddingTop: 6, borderTop: '1px dashed var(--color-border)' }}>
                  <div>
                    <span style={{ color: 'var(--color-muted-foreground)' }}>Est. Metal Wt: </span>
                    <strong>{cad.metalWeightEstimate !== null && cad.metalWeightEstimate !== undefined ? `${Number(cad.metalWeightEstimate).toFixed(2)}g` : '—'}</strong>
                  </div>
                  <div>
                    <span style={{ color: 'var(--color-muted-foreground)' }}>Software: </span>
                    <strong>{cad.software || 'Unspecified'}</strong>
                  </div>
                </div>

                {/* Approval Notes */}
                {cad.approvalNotes && (
                  <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', background: 'hsl(var(--muted))', padding: '6px 8px', borderRadius: 4 }}>
                    <strong>Note: </strong>{cad.approvalNotes}
                  </div>
                )}

                {/* Actions Footer */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto', paddingTop: 8 }}>
                  <span style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>
                    Uploaded {new Date(cad.createdAt).toLocaleDateString()}
                  </span>

                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      onClick={() => handleDelete(cad)}
                      className="btn btn-secondary btn-sm"
                      style={{ padding: '6px 8px', color: 'hsl(0, 75%, 65%)' }}
                      title="Delete CAD model"
                    >
                      <Trash2 size={13} />
                    </button>
                    <button
                      onClick={() => designApi.downloadCadFile(cad.id, cad.fileName)}
                      className="btn btn-primary btn-sm"
                      style={{ display: 'flex', gap: 5, alignItems: 'center' }}
                    >
                      <Download size={13} /> Download
                    </button>
                  </div>
                </div>

              </div>
            )
          })}
        </div>
      )}

      {/* Upload CAD Modal */}
      {isUploadOpen && (
        <CadUploadModal
          designs={designs}
          preselectedDesignId={initialDesignId}
          onClose={() => setIsUploadOpen(false)}
          onSuccess={() => {
            setIsUploadOpen(false)
            fetchCadModels()
          }}
        />
      )}

      {/* Approval Status Modal */}
      {statusModalCad && (
        <div
          style={{
            position: 'fixed', inset: 0, zIndex: 600,
            background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(3px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
          onMouseDown={e => e.target === e.currentTarget && setStatusModalCad(null)}
        >
          <div style={{
            background: 'var(--color-card)', borderRadius: 8, width: 440, maxWidth: '95vw',
            padding: 20, display: 'flex', flexDirection: 'column', gap: 16,
            boxShadow: '0 20px 60px rgba(0,0,0,0.3)', border: '1px solid var(--color-border)',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
                Review CAD Model Approval
              </h2>
              <button onClick={() => setStatusModalCad(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)' }}>
                <X size={18} />
              </button>
            </div>

            <div style={{ fontSize: 13, color: 'var(--color-muted-foreground)' }}>
              Model: <strong>{statusModalCad.name}</strong> ({statusModalCad.cadNumber})
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)' }}>Approval Status</label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                <button
                  type="button"
                  onClick={() => setStatusChoice('APPROVED')}
                  style={{
                    padding: '8px 4px', borderRadius: 4, fontSize: 12, fontWeight: 600, cursor: 'pointer',
                    background: statusChoice === 'APPROVED' ? 'hsla(142,60%,45%,0.25)' : 'hsl(var(--muted))',
                    color: statusChoice === 'APPROVED' ? 'hsl(142,70%,65%)' : 'var(--color-foreground)',
                    border: statusChoice === 'APPROVED' ? '1px solid hsl(142,60%,45%)' : '1px solid var(--color-border)',
                  }}
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => setStatusChoice('REVISED')}
                  style={{
                    padding: '8px 4px', borderRadius: 4, fontSize: 12, fontWeight: 600, cursor: 'pointer',
                    background: statusChoice === 'REVISED' ? 'hsla(210,100%,50%,0.25)' : 'hsl(var(--muted))',
                    color: statusChoice === 'REVISED' ? 'hsl(210,100%,65%)' : 'var(--color-foreground)',
                    border: statusChoice === 'REVISED' ? '1px solid hsl(210,100%,50%)' : '1px solid var(--color-border)',
                  }}
                >
                  Revise
                </button>
                <button
                  type="button"
                  onClick={() => setStatusChoice('REJECTED')}
                  style={{
                    padding: '8px 4px', borderRadius: 4, fontSize: 12, fontWeight: 600, cursor: 'pointer',
                    background: statusChoice === 'REJECTED' ? 'hsla(0,75%,50%,0.25)' : 'hsl(var(--muted))',
                    color: statusChoice === 'REJECTED' ? 'hsl(0,75%,65%)' : 'var(--color-foreground)',
                    border: statusChoice === 'REJECTED' ? '1px solid hsl(0,75%,50%)' : '1px solid var(--color-border)',
                  }}
                >
                  Reject
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)' }}>Review Notes</label>
              <textarea
                value={approvalNotes}
                onChange={e => setApprovalNotes(e.target.value)}
                placeholder="e.g. Dimensions verified with casting shrinkage allowance..."
                rows={3}
                style={{
                  width: '100%', boxSizing: 'border-box', padding: '8px 10px', fontSize: 12.5,
                  borderRadius: 4, border: '1px solid var(--color-border)', background: 'var(--color-card)',
                  color: 'var(--color-foreground)', outline: 'none', fontFamily: 'inherit',
                }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
              <button onClick={() => setStatusModalCad(null)} className="btn btn-secondary btn-sm">
                Cancel
              </button>
              <button
                onClick={handleUpdateStatus}
                disabled={updatingStatus}
                className="btn btn-primary btn-sm"
              >
                {updatingStatus ? 'Updating...' : 'Save Decision'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  )
}

function CadUploadModal({
  designs,
  preselectedDesignId,
  onClose,
  onSuccess,
}: {
  designs: Design[]
  preselectedDesignId?: string
  onClose: () => void
  onSuccess: () => void
}) {
  const [file, setFile] = useState<File | null>(null)
  const [name, setName] = useState('')
  const [cadNumber, setCadNumber] = useState('')
  const [version, setVersion] = useState('v1.0')
  const [designId, setDesignId] = useState(preselectedDesignId || '')
  const [software, setSoftware] = useState('MatrixGold')
  const [metalWeightEstimate, setMetalWeightEstimate] = useState('')
  const [diamondWeightEstimate, setDiamondWeightEstimate] = useState('')
  const [description, setDescription] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleFile = (selected: File) => {
    setFile(selected)
    if (!name) {
      const baseName = selected.name.replace(/\.[^/.]+$/, '')
      setName(baseName.replace(/[_-]/g, ' '))
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!file) {
      setError('Please select a 3D CAD file to upload.')
      return
    }
    if (!name.trim()) {
      setError('Please enter a CAD model name.')
      return
    }

    try {
      setSubmitting(true)
      setError(null)

      const formData = new FormData()
      formData.append('file', file)
      formData.append('name', name.trim())
      if (cadNumber.trim()) formData.append('cadNumber', cadNumber.trim())
      formData.append('version', version.trim() || 'v1.0')
      if (designId) formData.append('designId', designId)
      if (software) formData.append('software', software)
      if (metalWeightEstimate) formData.append('metalWeightEstimate', metalWeightEstimate)
      if (diamondWeightEstimate) formData.append('diamondWeightEstimate', diamondWeightEstimate)
      if (description.trim()) formData.append('description', description.trim())

      await designApi.createCadModel(formData)
      onSuccess()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to upload CAD model.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 600,
        background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(3px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}
      onMouseDown={e => e.target === e.currentTarget && onClose()}
    >
      <div
        style={{
          background: 'var(--color-card)', borderRadius: 8, width: 620, maxWidth: '95vw',
          maxHeight: '90vh', display: 'flex', flexDirection: 'column',
          boxShadow: '0 20px 60px rgba(0,0,0,0.3)', border: '1px solid var(--color-border)',
        }}
      >
        <div style={{
          padding: '16px 20px', borderBottom: '1px solid var(--color-border)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0,
        }}>
          <div>
            <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>Upload CAD Model</h2>
            <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--color-muted-foreground)' }}>Upload 3D CAD files (.3dm, .stl, .step, .obj, .dxf)</p>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)' }}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', flex: 1 }}>
          <div style={{ padding: '20px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 16 }}>
            {error && (
              <div style={{ padding: '10px 14px', borderRadius: 6, background: 'hsla(0, 75%, 50%, 0.15)', border: '1px solid hsla(0, 75%, 50%, 0.3)', color: 'hsl(0, 75%, 65%)', fontSize: 12 }}>
                {error}
              </div>
            )}

            {/* File Drag and Drop */}
            <div
              onClick={() => fileInputRef.current?.click()}
              style={{
                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                border: '2px dashed var(--color-border)', borderRadius: 8, padding: '24px 20px',
                background: 'hsl(var(--muted))', gap: 8, cursor: 'pointer',
              }}
            >
              <Upload size={28} color="var(--color-muted-foreground)" />
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-foreground)' }}>
                  {file ? file.name : 'Click to select CAD file'}
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                  {file ? `${(file.size / 1024 / 1024).toFixed(2)} MB` : '3DM, STL, OBJ, STEP, DXF, DWG, IGES (Up to 100MB)'}
                </div>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                style={{ display: 'none' }}
                onChange={e => e.target.files?.[0] && handleFile(e.target.files[0])}
              />
            </div>

            {/* Name & Code */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 12 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <label style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--color-foreground)' }}>CAD Number</label>
                <input
                  type="text"
                  placeholder="Auto-generated"
                  value={cadNumber}
                  onChange={e => setCadNumber(e.target.value)}
                  style={{ padding: '8px 10px', fontSize: 13, border: '1px solid var(--color-border)', borderRadius: 4, background: 'var(--color-card)', color: 'var(--color-foreground)' }}
                />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <label style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--color-foreground)' }}>Model Name *</label>
                <input
                  type="text"
                  placeholder="e.g. Solitaire Ring CAD Final"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  style={{ padding: '8px 10px', fontSize: 13, border: '1px solid var(--color-border)', borderRadius: 4, background: 'var(--color-card)', color: 'var(--color-foreground)' }}
                />
              </div>
            </div>

            {/* Link to Design & Version */}
            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: 12 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <label style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--color-foreground)' }}>Link to Design</label>
                <select
                  value={designId}
                  onChange={e => setDesignId(e.target.value)}
                  style={{ padding: '8px 10px', fontSize: 12.5, border: '1px solid var(--color-border)', borderRadius: 4, background: 'var(--color-card)', color: 'var(--color-foreground)' }}
                >
                  <option value="">None (Standalone CAD)</option>
                  {designs.map(d => (
                    <option key={d.id} value={d.id}>{d.designNumber} - {d.name}</option>
                  ))}
                </select>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <label style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--color-foreground)' }}>Version</label>
                <input
                  type="text"
                  placeholder="v1.0"
                  value={version}
                  onChange={e => setVersion(e.target.value)}
                  style={{ padding: '8px 10px', fontSize: 13, border: '1px solid var(--color-border)', borderRadius: 4, background: 'var(--color-card)', color: 'var(--color-foreground)' }}
                />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <label style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--color-foreground)' }}>Software</label>
                <select
                  value={software}
                  onChange={e => setSoftware(e.target.value)}
                  style={{ padding: '8px 10px', fontSize: 12.5, border: '1px solid var(--color-border)', borderRadius: 4, background: 'var(--color-card)', color: 'var(--color-foreground)' }}
                >
                  {SOFTWARES.filter(s => s !== 'All').map(s => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Estimates */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <label style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--color-foreground)' }}>Est. Metal Wt (g)</label>
                <input
                  type="number"
                  step="0.01"
                  placeholder="0.00"
                  value={metalWeightEstimate}
                  onChange={e => setMetalWeightEstimate(e.target.value)}
                  style={{ padding: '8px 10px', fontSize: 13, border: '1px solid var(--color-border)', borderRadius: 4, background: 'var(--color-card)', color: 'var(--color-foreground)' }}
                />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <label style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--color-foreground)' }}>Est. Diamond Wt (ct)</label>
                <input
                  type="number"
                  step="0.01"
                  placeholder="0.00"
                  value={diamondWeightEstimate}
                  onChange={e => setDiamondWeightEstimate(e.target.value)}
                  style={{ padding: '8px 10px', fontSize: 13, border: '1px solid var(--color-border)', borderRadius: 4, background: 'var(--color-card)', color: 'var(--color-foreground)' }}
                />
              </div>
            </div>

            {/* Description */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <label style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--color-foreground)' }}>Description / CAM Notes</label>
              <textarea
                rows={2}
                placeholder="Tolerance notes, shrinkage allowances, prong heights..."
                value={description}
                onChange={e => setDescription(e.target.value)}
                style={{ padding: '8px 10px', fontSize: 13, border: '1px solid var(--color-border)', borderRadius: 4, background: 'var(--color-card)', color: 'var(--color-foreground)', resize: 'vertical' }}
              />
            </div>

          </div>

          <div style={{
            padding: '14px 20px', borderTop: '1px solid var(--color-border)',
            display: 'flex', justifyContent: 'flex-end', gap: 10, background: 'var(--color-card)', flexShrink: 0,
          }}>
            <button type="button" onClick={onClose} className="btn btn-secondary btn-sm">
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="btn btn-primary btn-sm"
              style={{ display: 'flex', gap: 6, alignItems: 'center' }}
            >
              <Upload size={14} />
              {submitting ? 'Uploading CAD Model...' : 'Upload Model'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

