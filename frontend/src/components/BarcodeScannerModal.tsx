import { useState, useEffect, useRef } from 'react'
import { Camera, X, QrCode, RefreshCw, AlertCircle, CheckCircle2, Sparkles } from 'lucide-react'
import type { TagItem } from '@/api/tagApi'

interface BarcodeScannerModalProps {
  onClose: () => void
  onScan: (barcode: string) => void
  availableTags?: TagItem[]
  submitLabel?: string
}

function playBeep() {
  try {
    const ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(1760, ctx.currentTime)
    gain.gain.setValueAtTime(0.15, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.12)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.12)
  } catch {
    // Audio context unavailable or blocked
  }
}

export function BarcodeScannerModal({ onClose, onScan, availableTags = [], submitLabel = 'Add to Cart' }: BarcodeScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment')
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [manualCode, setManualCode] = useState('')
  const [isDetected, setIsDetected] = useState(false)
  const isScanningRef = useRef(true)

  // Start Camera Stream
  useEffect(() => {
    let currentStream: MediaStream | null = null
    isScanningRef.current = true

    async function initCamera() {
      setCameraError(null)
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          throw new Error('Camera access is not supported by your browser.')
        }

        const s = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode,
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        })
        currentStream = s
        setStream(s)
        if (videoRef.current) {
          videoRef.current.srcObject = s
          await videoRef.current.play().catch(() => {})
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to access camera.'
        console.warn('Camera initialization failed:', msg)
        setCameraError(msg)
      }
    }

    initCamera()

    return () => {
      isScanningRef.current = false
      if (currentStream) {
        currentStream.getTracks().forEach(track => track.stop())
      }
    }
  }, [facingMode])

  // Continuous Barcode Detection loop using native BarcodeDetector API if available
  useEffect(() => {
    let animId: number
    const BarcodeDetectorClass = (window as unknown as { BarcodeDetector?: new (options?: { formats: string[] }) => { detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue: string }>> } }).BarcodeDetector

    if (!BarcodeDetectorClass) {
      return
    }

    let detector: InstanceType<typeof BarcodeDetectorClass> | null = null
    try {
      detector = new BarcodeDetectorClass({
        formats: ['qr_code', 'code_128', 'code_39', 'ean_13', 'ean_8', 'upc_a', 'upc_e', 'data_matrix'],
      })
    } catch {
      detector = null
    }

    async function scanFrame() {
      if (!isScanningRef.current || isDetected) return
      if (videoRef.current && videoRef.current.readyState === videoRef.current.HAVE_ENOUGH_DATA && detector) {
        try {
          const barcodes = await detector.detect(videoRef.current)
          if (barcodes && barcodes.length > 0 && barcodes[0]?.rawValue) {
            const code = barcodes[0].rawValue.trim()
            if (code) {
              setIsDetected(true)
              isScanningRef.current = false
              playBeep()
              onScan(code)
              onClose()
              return
            }
          }
        } catch {
          // Frame read error, continue
        }
      }
      animId = requestAnimationFrame(scanFrame)
    }

    if (stream) {
      animId = requestAnimationFrame(scanFrame)
    }

    return () => {
      cancelAnimationFrame(animId)
    }
  }, [stream, isDetected, onScan, onClose])

  const handleManualSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    const trimmed = manualCode.trim()
    if (!trimmed) return
    playBeep()
    onScan(trimmed)
    onClose()
  }

  const handleQuickTag = (tagNo: string) => {
    playBeep()
    onScan(tagNo)
    onClose()
  }

  const toggleCamera = () => {
    if (stream) {
      stream.getTracks().forEach(track => track.stop())
    }
    setFacingMode(prev => (prev === 'environment' ? 'user' : 'environment'))
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(0,0,0,0.7)',
        backdropFilter: 'blur(4px)',
        padding: 16,
      }}
    >
      <div
        style={{
          background: 'var(--color-card)',
          border: '1px solid var(--color-border)',
          borderRadius: 12,
          width: 540,
          maxWidth: '100%',
          boxShadow: '0 24px 48px rgba(0,0,0,0.4)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '14px 20px',
            background: 'hsl(var(--muted))',
            borderBottom: '1px solid var(--color-border)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Camera size={18} style={{ color: "hsl(var(--primary))" }} />
            <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
              Barcode & QR Scanner
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              color: 'var(--color-muted-foreground)',
              display: 'flex',
              alignItems: 'center',
              padding: 4,
            }}
            aria-label="Close scanner"
          >
            <X size={18} />
          </button>
        </div>

        {/* Viewfinder Area */}
        <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div
            style={{
              position: 'relative',
              width: '100%',
              height: 260,
              background: '#0a0a0c',
              borderRadius: 8,
              overflow: 'hidden',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {stream && !cameraError ? (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            ) : (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 10,
                  color: 'var(--color-muted-foreground)',
                  padding: 20,
                  textAlign: 'center',
                }}
              >
                {cameraError ? (
                  <>
                    <AlertCircle size={32} color="hsl(0,80%,65%)" />
                    <span style={{ fontSize: 13, color: 'hsl(0,80%,65%)' }}>{cameraError}</span>
                    <span style={{ fontSize: 11 }}>You can enter the tag number or use the quick tags below.</span>
                  </>
                ) : (
                  <>
                    <Camera size={32} />
                    <span style={{ fontSize: 13 }}>Initializing camera...</span>
                  </>
                )}
              </div>
            )}

            {/* Target Reticle Overlay */}
            {stream && !cameraError && (
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  border: '28px solid rgba(0,0,0,0.5)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  pointerEvents: 'none',
                }}
              >
                <div
                  style={{
                    width: '100%',
                    height: '100%',
                    border: '2px dashed hsl(var(--primary))',
                    borderRadius: 8,
                    position: 'relative',
                  }}
                >
                  {/* Laser Scanning Animation Bar */}
                  <div
                    style={{
                      position: 'absolute',
                      left: 0,
                      right: 0,
                      height: 2,
                      background: 'hsl(142,70%,65%)',
                      boxShadow: '0 0 10px hsl(142,70%,65%)',
                      animation: 'scanLaser 2s ease-in-out infinite alternate',
                    }}
                  />
                </div>
              </div>
            )}

            {/* Flip Camera Button */}
            {stream && !cameraError && (
              <button
                type="button"
                onClick={toggleCamera}
                style={{
                  position: 'absolute',
                  top: 10,
                  right: 10,
                  background: 'rgba(0,0,0,0.6)',
                  border: '1px solid rgba(255,255,255,0.2)',
                  color: '#fff',
                  borderRadius: 6,
                  padding: '6px 10px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 11,
                }}
              >
                <RefreshCw size={12} /> Flip
              </button>
            )}
          </div>

          <div style={{ textAlign: 'center', fontSize: 12, color: 'var(--color-muted-foreground)' }}>
            Point camera at physical jewellery tag barcode or QR code.
          </div>

          {/* Quick Tag Buttons */}
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--color-muted-foreground)', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Sparkles size={12} style={{ color: "hsl(var(--primary))" }} /> Quick Select Jewellery Tags
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
              {(availableTags.length > 0 ? availableTags.slice(0, 4) : [
                { id: 'T1', tagNumber: 'TAG-10045', category: 'Rings', metal: 'Gold', purity: '18K', price: 42500 },
                { id: 'T2', tagNumber: 'TAG-10047', category: 'Necklaces', metal: 'Gold', purity: '22K', price: 685000 },
                { id: 'T3', tagNumber: 'TAG-10048', category: 'Bangles', metal: 'Gold', purity: '22K', price: 385000 },
                { id: 'T4', tagNumber: 'TAG-10049', category: 'Earrings', metal: 'Gold', purity: '18K', price: 85000 },
              ]).map(t => (
                <button
                  key={t.tagNumber}
                  type="button"
                  data-testid={`quick-tag-${t.tagNumber}`}
                  onClick={() => handleQuickTag(t.tagNumber)}
                  style={{
                    padding: '8px 10px',
                    borderRadius: 6,
                    border: '1px solid var(--color-border)',
                    background: 'hsl(var(--muted))',
                    cursor: 'pointer',
                    textAlign: 'left',
                    color: 'var(--color-foreground)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 2,
                    fontSize: 12,
                  }}
                  onMouseEnter={e => (e.currentTarget.style.borderColor = 'hsl(var(--primary))')}
                  onMouseLeave={e => (e.currentTarget.style.borderColor = 'var(--color-border)')}
                >
                  <span style={{ fontWeight: 700, color: 'hsl(var(--primary))' }}>{t.tagNumber}</span>
                  <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                    {t.category} • ₹{t.price?.toLocaleString('en-IN')}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Manual Entry Fallback */}
          <form onSubmit={handleManualSubmit} style={{ display: 'flex', gap: 8, marginTop: 4 }}>
            <input
              type="text"
              placeholder="Or type Tag No / Barcode (e.g. TAG-10045)"
              value={manualCode}
              onChange={e => setManualCode(e.target.value)}
              style={{
                flex: 1,
                padding: '8px 12px',
                borderRadius: 6,
                border: '1px solid var(--color-border)',
                background: 'var(--color-card)',
                color: 'var(--color-foreground)',
                fontSize: 13,
                outline: 'none',
              }}
              onFocus={e => (e.target.style.borderColor = 'hsl(var(--primary))')}
              onBlur={e => (e.target.style.borderColor = 'var(--color-border)')}
            />
            <button
              type="submit"
              disabled={!manualCode.trim()}
              className="btn btn-primary"
              style={{ padding: '0 16px', fontSize: 13, whiteSpace: 'nowrap' }}
            >
              {submitLabel}
            </button>
          </form>
        </div>
      </div>

      <style>{`
        @keyframes scanLaser {
          0% { top: 0%; opacity: 0.8; }
          100% { top: 100%; opacity: 0.8; }
        }
      `}</style>
    </div>
  )
}
