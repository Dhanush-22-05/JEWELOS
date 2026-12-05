import { useState, useEffect } from 'react'
import { useSearchParams, useNavigate, Link } from 'react-router-dom'
import {
  ShieldCheck,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Building2,
  ArrowRight,
  Sparkles,
} from 'lucide-react'
import { toast } from 'sonner'
import { branchApi, type VerifySetupTokenResponse } from '@/api/branchApi'
import { LoadingState } from '@/components/ui/states/LoadingState'

export function SetupPassword() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const token = searchParams.get('token') || ''

  const [verifying, setVerifying] = useState(true)
  const [tokenData, setTokenData] = useState<VerifySetupTokenResponse | null>(null)
  const [verifyError, setVerifyError] = useState<string | null>(null)

  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isSuccess, setIsSuccess] = useState(false)

  useEffect(() => {
    if (!token) {
      setVerifying(false)
      setVerifyError('No invitation token found in link. Please use the complete link provided by your administrator.')
      return
    }

    let isMounted = true
    branchApi
      .verifySetupToken(token)
      .then((res) => {
        if (!isMounted) return
        setTokenData(res)
        setVerifying(false)
      })
      .catch((err) => {
        if (!isMounted) return
        setVerifying(false)
        const msg = err?.response?.data?.message || err?.message || 'This setup link is invalid or has expired.'
        setVerifyError(msg)
      })

    return () => {
      isMounted = false
    }
  }, [token])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (password.length < 12) {
      toast.error('Password must be at least 12 characters long.')
      return
    }

    if (password !== confirmPassword) {
      toast.error('Passwords do not match.')
      return
    }

    setIsSubmitting(true)
    try {
      await branchApi.submitSetupPassword({
        token,
        password,
        confirmPassword,
      })
      setIsSuccess(true)
      toast.success('Account setup complete! You can now sign in.')
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to set password. Please try again.'
      toast.error(msg)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        background: 'linear-gradient(135deg, hsl(var(--background)) 0%, color-mix(in srgb, hsl(var(--primary)) 8%, hsl(var(--background))) 100%)',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 460,
          background: 'var(--color-card)',
          border: '1px solid var(--color-border)',
          borderRadius: 12,
          padding: 32,
          boxShadow: '0 20px 40px -15px rgba(0, 0, 0, 0.3)',
        }}
      >
        {/* Brand header */}
        <div style={{ textAlign: 'center', marginBottom: 28 }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 52,
              height: 52,
              borderRadius: 12,
              background: 'color-mix(in srgb, hsl(var(--primary)) 14%, transparent)',
              color: 'hsl(var(--primary))',
              marginBottom: 12,
            }}
          >
            <Sparkles size={26} />
          </div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em' }}>
            JewelOS Account Setup
          </h1>
          <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--color-muted-foreground)' }}>
            Configure your credentials to access your showroom branch
          </p>
        </div>

        {verifying ? (
          <div style={{ padding: '40px 0', textAlign: 'center' }}>
            <LoadingState />
            <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 12 }}>
              Verifying your invitation token...
            </p>
          </div>
        ) : verifyError ? (
          <div style={{ textAlign: 'center' }}>
            <div
              style={{
                padding: 16,
                borderRadius: 8,
                background: 'color-mix(in srgb, #ef4444 12%, transparent)',
                border: '1px solid color-mix(in srgb, #ef4444 30%, transparent)',
                color: '#ef4444',
                fontSize: 13,
                marginBottom: 20,
                display: 'flex',
                alignItems: 'flex-start',
                gap: 12,
                textAlign: 'left',
              }}
            >
              <AlertCircle size={20} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <div style={{ fontWeight: 600 }}>Invitation Link Unavailable</div>
                <div style={{ fontSize: 12, marginTop: 4, color: 'var(--color-foreground)' }}>
                  {verifyError}
                </div>
              </div>
            </div>

            <Link
              to="/login"
              className="btn btn-secondary"
              style={{ width: '100%', justifyContent: 'center' }}
            >
              Back to Sign In
            </Link>
          </div>
        ) : isSuccess ? (
          <div style={{ textAlign: 'center' }}>
            <div
              style={{
                width: 60,
                height: 60,
                borderRadius: 30,
                background: 'color-mix(in srgb, #22c55e 14%, transparent)',
                color: '#22c55e',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 16,
              }}
            >
              <CheckCircle2 size={32} />
            </div>
            <h2 style={{ fontSize: 18, fontWeight: 700, margin: '0 0 8px' }}>
              Account Successfully Activated!
            </h2>
            <p style={{ fontSize: 13, color: 'var(--color-muted-foreground)', margin: '0 0 24px' }}>
              Your password has been securely saved. You can now sign in with your email{' '}
              <strong>{tokenData?.email}</strong>.
            </p>

            <button
              onClick={() => navigate('/login')}
              className="btn btn-primary"
              style={{ width: '100%', justifyContent: 'center', padding: '10px 16px', fontSize: 14 }}
            >
              Sign In to JewelOS <ArrowRight size={16} />
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            {/* User Details Badge */}
            <div
              style={{
                padding: '12px 14px',
                borderRadius: 8,
                background: 'var(--color-muted)',
                border: '1px solid var(--color-border)',
                marginBottom: 20,
                fontSize: 12,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>{tokenData?.name}</div>
                  <div style={{ color: 'var(--color-muted-foreground)', fontSize: 11 }}>{tokenData?.email}</div>
                </div>
                <span
                  style={{
                    padding: '2px 8px',
                    borderRadius: 4,
                    fontSize: 11,
                    fontWeight: 600,
                    background: 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)',
                    color: 'hsl(var(--primary))',
                  }}
                >
                  {tokenData?.role}
                </span>
              </div>

              {tokenData?.branches && tokenData.branches.length > 0 && (
                <div
                  style={{
                    marginTop: 8,
                    paddingTop: 8,
                    borderTop: '1px dashed var(--color-border)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    color: 'var(--color-muted-foreground)',
                    fontSize: 11,
                  }}
                >
                  <Building2 size={12} style={{ color: 'hsl(var(--primary))' }} />
                  <span>Assigned Branch:</span>
                  <strong style={{ color: 'var(--color-foreground)' }}>
                    {tokenData.branches[0]?.branchName}
                  </strong>
                </div>
              )}
            </div>

            {/* Password input */}
            <div style={{ marginBottom: 16 }}>
              <label
                style={{
                  display: 'block',
                  fontSize: 12,
                  fontWeight: 600,
                  marginBottom: 6,
                }}
              >
                Create New Password
              </label>
              <div style={{ position: 'relative' }}>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 12 characters"
                  className="input"
                  style={{
                    width: '100%',
                    paddingRight: 40,
                    fontSize: 13,
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  style={{
                    position: 'absolute',
                    right: 8,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    color: 'var(--color-muted-foreground)',
                    cursor: 'pointer',
                    padding: 4,
                  }}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
                Must be at least 12 characters with letters, numbers, or symbols.
              </div>
            </div>

            {/* Confirm Password input */}
            <div style={{ marginBottom: 24 }}>
              <label
                style={{
                  display: 'block',
                  fontSize: 12,
                  fontWeight: 600,
                  marginBottom: 6,
                }}
              >
                Confirm Password
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-type your password"
                className="input"
                style={{
                  width: '100%',
                  fontSize: 13,
                }}
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting || password.length < 12 || password !== confirmPassword}
              className="btn btn-primary"
              style={{
                width: '100%',
                justifyContent: 'center',
                padding: '10px 16px',
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              {isSubmitting ? (
                'Configuring Credentials...'
              ) : (
                <>
                  <Lock size={15} /> Set Password & Activate Account
                </>
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}

