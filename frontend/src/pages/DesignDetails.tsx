import { useState, useEffect, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  Edit2,
  Image as ImageIcon,
  Box,
  Layers,
  Download,
  Calendar,
  CheckCircle,
  Clock,
  Sparkles,
  ExternalLink,
  Trash2,
  FileText,
} from 'lucide-react'
import { designApi, type Design, type CadModel } from '@/api/designApi'
import { DesignForm } from '@/components/DesignForm'
import { LoadingState } from '@/components/ui/states/LoadingState'

const TABS = ['Specifications', 'CAD Models', 'Seasonal Collections', 'Manufacturing & Sales']

export function DesignDetails() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()

  useEffect(() => {
    if (id === 'cad' || id === 'cad-models') {
      navigate('/designs/cad', { replace: true })
    } else if (id === 'collections' || id === 'seasonal-collections') {
      navigate('/designs/collections', { replace: true })
    }
  }, [id, navigate])

  const [activeTab, setActiveTab] = useState('Specifications')
  const [design, setDesign] = useState<Design | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedImage, setSelectedImage] = useState<string | null>(null)
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [downloadingCad, setDownloadingCad] = useState(false)

  const fetchDesign = useCallback(async () => {
    if (!id || id === 'cad' || id === 'collections' || id === 'cad-models' || id === 'seasonal-collections') return
    try {
      setLoading(true)
      setError(null)
      const data = await designApi.getDesignById(id)
      setDesign(data)
      setSelectedImage(data.mainImage || (data.gallery && data.gallery[0]) || null)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load design.')
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    fetchDesign()
  }, [fetchDesign])

  const handleBack = () => {
    navigate('/designs')
  }

  const handleExportCad = async () => {
    if (!design) return
    const cad = design.cadModels?.[0]
    if (cad) {
      try {
        setDownloadingCad(true)
        await designApi.downloadCadFile(cad.id, cad.fileName)
      } catch (err: unknown) {
        alert(err instanceof Error ? err.message : 'Failed to download CAD file.')
      } finally {
        setDownloadingCad(false)
      }
    } else {
      // Navigate to CAD models page with preselected design
      navigate(`/designs/cad?designId=${design.id}`)
    }
  }

  const handleToggleStatus = async () => {
    if (!design) return
    const nextStatus = design.status === 'ACTIVE' ? 'ARCHIVED' : 'ACTIVE'
    if (window.confirm(`Are you sure you want to mark this design as ${nextStatus}?`)) {
      try {
        const updated = await designApi.updateDesign(design.id, { status: nextStatus })
        setDesign(updated)
      } catch (err: unknown) {
        alert(err instanceof Error ? err.message : 'Failed to update status.')
      }
    }
  }

  const handleDelete = async () => {
    if (!design) return
    if (window.confirm(`Are you sure you want to remove design "${design.name}"? If linked to orders, it will be archived.`)) {
      try {
        await designApi.deleteDesign(design.id)
        navigate('/designs')
      } catch (err: unknown) {
        alert(err instanceof Error ? err.message : 'Failed to delete design.')
      }
    }
  }

  if (loading) {
    return (
      <div style={{ padding: '60px 0' }}>
        <LoadingState />
      </div>
    )
  }

  if (error || !design) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <button onClick={handleBack} className="btn btn-secondary btn-sm" style={{ width: 'fit-content', display: 'flex', gap: 6, alignItems: 'center' }}>
          <ArrowLeft size={14} /> Back to Catalog
        </button>
        <div style={{ padding: 24, background: 'var(--color-card)', borderRadius: 8, border: '1px solid var(--color-border)', textAlign: 'center' }}>
          <div style={{ fontSize: 16, fontWeight: 600, color: 'hsl(0, 75%, 65%)', marginBottom: 8 }}>Design Not Found</div>
          <p style={{ fontSize: 13, color: 'var(--color-muted-foreground)', margin: 0 }}>{error || `No design exists with ID ${id}`}</p>
        </div>
      </div>
    )
  }

  const galleryList = Array.from(new Set([
    ...(design.mainImage ? [design.mainImage] : []),
    ...(design.gallery || []),
  ]))

  const cadList: CadModel[] = design.cadModels || []
  const colList = design.collectionDesigns || []

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      
      {/* Top Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button
            type="button"
            onClick={handleBack}
            className="btn btn-secondary btn-sm"
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 8 }}
            title="Back to Catalog"
          >
            <ArrowLeft size={16} />
          </button>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>{design.name}</h1>
              <span style={{
                padding: '2px 8px', borderRadius: 4, fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase',
                background: design.status === 'ACTIVE' ? 'hsla(142,60%,45%,0.2)' : design.status === 'DEVELOPMENT' ? 'hsla(262,60%,50%,0.2)' : 'hsla(220,14%,25%,0.6)',
                color: design.status === 'ACTIVE' ? 'hsl(142,70%,65%)' : design.status === 'DEVELOPMENT' ? 'hsl(262,75%,75%)' : 'hsl(215,15%,75%)',
                border: `1px solid ${design.status === 'ACTIVE' ? 'hsla(142,60%,45%,0.4)' : design.status === 'DEVELOPMENT' ? 'hsla(262,60%,50%,0.4)' : 'hsla(220,14%,30%,0.6)'}`,
              }}>
                {design.status}
              </span>
            </div>
            <div style={{ display: 'flex', gap: 12, marginTop: 4, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
              <span>Code: <strong>{design.designNumber}</strong></span>
              <span>•</span>
              <span>Category: <strong>{design.category}</strong></span>
              <span>•</span>
              <span>Metal: <strong>{design.metal} ({design.purity})</strong></span>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button
            onClick={handleExportCad}
            disabled={downloadingCad}
            className="btn btn-secondary btn-sm"
            style={{ display: 'flex', gap: 6, alignItems: 'center' }}
          >
            <Download size={14} />
            {downloadingCad ? 'Downloading...' : cadList.length > 0 ? 'Export CAD' : 'Link CAD Model'}
          </button>
          <button
            onClick={handleToggleStatus}
            className="btn btn-secondary btn-sm"
            style={{ display: 'flex', gap: 6, alignItems: 'center' }}
          >
            {design.status === 'ACTIVE' ? 'Archive' : 'Activate'}
          </button>
          <button
            onClick={() => setIsEditOpen(true)}
            className="btn btn-primary btn-sm"
            style={{ display: 'flex', gap: 6, alignItems: 'center' }}
          >
            <Edit2 size={13} /> Edit Design
          </button>
          <button
            onClick={handleDelete}
            className="btn btn-secondary btn-sm"
            style={{ color: 'hsl(0, 75%, 65%)', display: 'flex', alignItems: 'center', padding: 8 }}
            title="Delete Design"
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>

      {/* Main Split Layout: Media Viewer + Info Tabs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(320px, 420px) 1fr', gap: 24, alignItems: 'start' }}>
        
        {/* Left: Media Gallery */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{
            width: '100%', aspectRatio: '1/1', background: 'var(--color-card)',
            border: '1px solid var(--color-border)', borderRadius: 8, overflow: 'hidden',
            display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative',
          }}>
            {selectedImage ? (
              <img src={selectedImage} alt={design.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, color: 'var(--color-muted-foreground)' }}>
                <ImageIcon size={56} opacity={0.3} />
                <span style={{ fontSize: 12 }}>No image available</span>
              </div>
            )}
          </div>

          {/* Thumbnails */}
          {galleryList.length > 1 && (
            <div style={{ display: 'flex', gap: 10, overflowX: 'auto', paddingBottom: 4 }}>
              {galleryList.map((imgUrl, i) => (
                <div
                  key={i}
                  onClick={() => setSelectedImage(imgUrl)}
                  style={{
                    width: 64, height: 64, borderRadius: 6, overflow: 'hidden', cursor: 'pointer', flexShrink: 0,
                    border: selectedImage === imgUrl ? '2px solid hsl(var(--primary))' : '1px solid var(--color-border)',
                  }}
                >
                  <img src={imgUrl} alt={`Angle ${i + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                </div>
              ))}
            </div>
          )}

          {/* Quick Stats Card */}
          <div style={{ padding: 14, background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
              Design Estimates
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, fontSize: 13 }}>
              <div>
                <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', display: 'block' }}>Expected Gross Wt</span>
                <strong>{Number(design.expectedGrossWeight || 0).toFixed(3)} g</strong>
              </div>
              <div>
                <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', display: 'block' }}>Expected Net Wt</span>
                <strong>{Number(design.expectedNetWeight || 0).toFixed(3)} g</strong>
              </div>
              <div>
                <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', display: 'block' }}>Making Charge</span>
                <strong>₹{Number(design.laborChargePerGram || 0).toFixed(2)}</strong>
              </div>
              <div>
                <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', display: 'block' }}>Charge Type</span>
                <strong>{design.makingChargeType.replace('_', ' ')}</strong>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Tabbed Content Area */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          
          {/* Tabs bar */}
          <div style={{ display: 'flex', borderBottom: '1px solid var(--color-border)', gap: 16 }}>
            {TABS.map(tab => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                style={{
                  background: 'none', border: 'none', padding: '10px 4px', fontSize: 13, fontWeight: activeTab === tab ? 600 : 500,
                  color: activeTab === tab ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
                  borderBottom: activeTab === tab ? '2px solid hsl(var(--primary))' : '2px solid transparent',
                  cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6,
                }}
              >
                {tab}
                {tab === 'CAD Models' && cadList.length > 0 && (
                  <span style={{ fontSize: 10, padding: '1px 5px', borderRadius: 10, background: 'hsla(210,100%,50%,0.2)', color: 'hsl(210,100%,65%)' }}>
                    {cadList.length}
                  </span>
                )}
                {tab === 'Seasonal Collections' && colList.length > 0 && (
                  <span style={{ fontSize: 10, padding: '1px 5px', borderRadius: 10, background: 'hsla(340,100%,50%,0.2)', color: 'hsl(340,100%,65%)' }}>
                    {colList.length}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* TAB 1: Specifications */}
          {activeTab === 'Specifications' && (
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 20, display: 'flex', flexDirection: 'column', gap: 20 }}>
              <div>
                <h3 style={{ fontSize: 14, fontWeight: 700, margin: '0 0 12px', color: 'var(--color-foreground)' }}>General Information</h3>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, fontSize: 13 }}>
                  <div>
                    <span style={{ color: 'var(--color-muted-foreground)', fontSize: 11.5, display: 'block' }}>Design Code</span>
                    <strong>{design.designNumber}</strong>
                  </div>
                  <div>
                    <span style={{ color: 'var(--color-muted-foreground)', fontSize: 11.5, display: 'block' }}>Category</span>
                    <strong>{design.category}</strong>
                  </div>
                  <div>
                    <span style={{ color: 'var(--color-muted-foreground)', fontSize: 11.5, display: 'block' }}>Precious Metal</span>
                    <strong>{design.metal}</strong>
                  </div>
                  <div>
                    <span style={{ color: 'var(--color-muted-foreground)', fontSize: 11.5, display: 'block' }}>Purity</span>
                    <strong>{design.purity}</strong>
                  </div>
                  <div>
                    <span style={{ color: 'var(--color-muted-foreground)', fontSize: 11.5, display: 'block' }}>Design Style / Motif</span>
                    <strong>{design.style || 'Standard / Unspecified'}</strong>
                  </div>
                  <div>
                    <span style={{ color: 'var(--color-muted-foreground)', fontSize: 11.5, display: 'block' }}>Added To Catalog</span>
                    <strong>{new Date(design.createdAt).toLocaleDateString()}</strong>
                  </div>
                </div>
              </div>

              {design.description && (
                <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: 16 }}>
                  <h3 style={{ fontSize: 14, fontWeight: 700, margin: '0 0 8px', color: 'var(--color-foreground)' }}>Design Description</h3>
                  <p style={{ fontSize: 13, color: 'var(--color-foreground)', lineHeight: 1.6, margin: 0, whiteSpace: 'pre-wrap' }}>
                    {design.description}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: CAD Models */}
          {activeTab === 'CAD Models' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 13, color: 'var(--color-muted-foreground)' }}>
                  3D CAD models, version histories, and casting files associated with this design
                </span>
                <button
                  onClick={() => navigate(`/designs/cad?designId=${design.id}`)}
                  className="btn btn-primary btn-sm"
                  style={{ display: 'flex', gap: 6, alignItems: 'center' }}
                >
                  <Box size={13} /> Upload New CAD
                </button>
              </div>

              {cadList.length === 0 ? (
                <div style={{ padding: 40, textAlign: 'center', background: 'var(--color-card)', borderRadius: 8, border: '1px dashed var(--color-border)' }}>
                  <Box size={32} style={{ margin: '0 auto 8px', opacity: 0.4 }} />
                  <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-foreground)' }}>No CAD files uploaded yet</div>
                  <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                    Upload 3DM, STL, OBJ, or STEP files to enable 3D casting and CAM production.
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {cadList.map(cad => (
                    <div
                      key={cad.id}
                      style={{
                        padding: 14, background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8,
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <div style={{ padding: 10, borderRadius: 6, background: 'hsl(var(--muted))', color: 'hsl(var(--primary))' }}>
                          <Box size={20} />
                        </div>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <strong style={{ fontSize: 13.5, color: 'var(--color-foreground)' }}>{cad.name}</strong>
                            <span style={{ fontSize: 10, fontWeight: 700, padding: '1px 5px', borderRadius: 3, background: 'hsl(var(--muted))' }}>
                              {cad.version}
                            </span>
                            <span style={{ fontSize: 10, fontWeight: 700, padding: '1px 5px', borderRadius: 3, background: 'hsla(210,100%,50%,0.15)', color: 'hsl(210,100%,65%)' }}>
                              {cad.fileFormat}
                            </span>
                          </div>
                          <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginTop: 3 }}>
                            {cad.fileName} · {(cad.fileSize / 1024 / 1024).toFixed(2)} MB · Software: {cad.software || 'N/A'}
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <button
                          onClick={() => designApi.downloadCadFile(cad.id, cad.fileName)}
                          className="btn btn-secondary btn-sm"
                          style={{ display: 'flex', gap: 6, alignItems: 'center' }}
                        >
                          <Download size={13} /> Download
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: Seasonal Collections */}
          {activeTab === 'Seasonal Collections' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 13, color: 'var(--color-muted-foreground)' }}>
                  Campaigns and seasonal collections featuring this design
                </span>
                <button
                  onClick={() => navigate('/designs/collections')}
                  className="btn btn-secondary btn-sm"
                  style={{ display: 'flex', gap: 6, alignItems: 'center' }}
                >
                  <ExternalLink size={13} /> View Collections Hub
                </button>
              </div>

              {colList.length === 0 ? (
                <div style={{ padding: 40, textAlign: 'center', background: 'var(--color-card)', borderRadius: 8, border: '1px dashed var(--color-border)' }}>
                  <Layers size={32} style={{ margin: '0 auto 8px', opacity: 0.4 }} />
                  <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-foreground)' }}>Not assigned to any collections</div>
                  <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                    Add this design to a Seasonal Collection from the Seasonal Collections manager.
                  </div>
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 12 }}>
                  {colList.map(item => (
                    <div
                      key={item.id}
                      onClick={() => navigate(`/designs/collections`)}
                      style={{
                        padding: 14, background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8,
                        cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 8,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 6px', borderRadius: 4, background: 'hsla(340,100%,50%,0.15)', color: 'hsl(340,100%,65%)' }}>
                          {item.collection.season} {item.collection.year}
                        </span>
                        <span style={{ fontSize: 10, color: 'var(--color-muted-foreground)' }}>{item.collection.code}</span>
                      </div>
                      <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--color-foreground)' }}>
                        {item.collection.name}
                      </div>
                      {item.isFeatured && (
                        <span style={{ fontSize: 10.5, color: 'hsl(45, 95%, 55%)', display: 'flex', alignItems: 'center', gap: 4 }}>
                          <Sparkles size={11} /> Featured Design
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: Manufacturing & Sales */}
          {activeTab === 'Manufacturing & Sales' && (
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 20, display: 'flex', flexDirection: 'column', gap: 20 }}>
              <div>
                <h3 style={{ fontSize: 14, fontWeight: 700, margin: '0 0 10px', color: 'var(--color-foreground)' }}>
                  Linked Products & Sales SKUs
                </h3>
                {design.products && design.products.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {design.products.map(p => (
                      <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 12px', background: 'hsl(var(--muted))', borderRadius: 4, fontSize: 12.5 }}>
                        <span><strong>{p.sku}</strong> — {p.name}</span>
                        <span>₹{Number(p.sellingPrice).toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p style={{ fontSize: 12.5, color: 'var(--color-muted-foreground)', margin: 0 }}>
                    No finished inventory products currently reference this design master.
                  </p>
                )}
              </div>

              <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: 16 }}>
                <h3 style={{ fontSize: 14, fontWeight: 700, margin: '0 0 10px', color: 'var(--color-foreground)' }}>
                  Linked Bills of Materials (BOM)
                </h3>
                {design.boms && design.boms.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {design.boms.map(b => (
                      <div key={b.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 12px', background: 'hsl(var(--muted))', borderRadius: 4, fontSize: 12.5 }}>
                        <span><strong>{b.bomNumber}</strong> — {b.name} (v{b.version})</span>
                        <span style={{ color: b.isActive ? 'hsl(142,70%,65%)' : 'inherit' }}>{b.isActive ? 'ACTIVE' : 'INACTIVE'}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p style={{ fontSize: 12.5, color: 'var(--color-muted-foreground)', margin: 0 }}>
                    No manufacturing BOMs currently reference this design master.
                  </p>
                )}
              </div>
            </div>
          )}

        </div>
      </div>

      {/* Edit Form Modal */}
      {isEditOpen && (
        <DesignForm
          initialData={design}
          onClose={() => setIsEditOpen(false)}
          onSuccess={(updated) => {
            setDesign(updated)
            setSelectedImage(updated.mainImage || (updated.gallery && updated.gallery[0]) || null)
            setIsEditOpen(false)
          }}
        />
      )}

    </div>
  )
}
