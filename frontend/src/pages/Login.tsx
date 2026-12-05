import { useState } from 'react'
import { useNavigate, useLocation, Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Eye, EyeOff, Lock, Mail, Gem, AlertCircle } from 'lucide-react'
import { useAuth } from '@/store/AuthContext'

// ─── Validation schema ────────────────────────────────────────────────────────
const loginSchema = z.object({
  email:    z.string().min(1, 'Email is required').email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required').min(6, 'Password must be at least 6 characters'),
})

type LoginFormData = z.infer<typeof loginSchema>

// ─── API error code → human message ─────────────────────────────────────────
// ─── Forgot Password modal (inline) ──────────────────────────────────────────
function ForgotPasswordModal({ onClose }: { onClose: () => void }) {
  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 100,
      background: 'rgba(0,0,0,0.5)',
      backdropFilter: 'blur(3px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: 16,
    }}>
      <div style={{
        background: 'hsl(var(--card))', borderRadius: 8, padding: '28px 24px',
        width: 400, maxWidth: '100%', border: '1px solid hsl(var(--border))',
        boxShadow: '0 12px 36px rgba(0,0,0,0.25)',
      }}>
        <h3 style={{ margin: '0 0 8px', fontSize: 16, fontWeight: 700, color: 'hsl(var(--foreground))' }}>
          Reset Password
        </h3>
        <p style={{ margin: '0 0 20px', fontSize: 13, lineHeight: 1.6, color: 'hsl(var(--foreground))', opacity: 0.85 }}>
          Email password resets are not configured. Contact an authorized system operator to reset an existing
          Owner account from the backend terminal. The password is entered in a masked prompt, the action is
          audited, and existing sessions are revoked.
        </p>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 4 }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  )
}

// ─── Main Login Page ──────────────────────────────────────────────────────────
export function Login() {
  const { login } = useAuth()
  const navigate  = useNavigate()
  const location  = useLocation()
  const from      = (location.state as { from?: { pathname: string } })?.from?.pathname

  const [showPw,       setShowPw]      = useState(false)
  const [apiError,     setApiError]    = useState('')
  const [showForgot,   setShowForgot]  = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  })

  const onSubmit = async (data: LoginFormData) => {
    setApiError('')
    try {
      const redirectTo = await login(data)
      navigate(from ?? redirectTo, { replace: true })
    } catch (err: unknown) {
      setApiError(err instanceof Error ? err.message : 'Unable to sign in. Check your credentials and try again.')
    }
  }

  return (
    <>
      {showForgot && <ForgotPasswordModal onClose={() => setShowForgot(false)} />}

      <div className="login-container">

        {/* ── Left panel — feature brief (hidden on mobile/tablet, 50% on desktop) ── */}
        <div className="login-left-panel">
          <div style={{
            display: 'inline-flex', alignSelf: 'flex-start', alignItems: 'center', gap: 6,
            background: 'hsla(38, 75%, 50%, 0.15)',
            border: '1px solid hsla(38, 75%, 55%, 0.35)',
            borderRadius: 4, padding: '4px 10px',
            fontSize: 11, fontWeight: 600,
            color: 'hsl(38, 85%, 65%)', letterSpacing: '0.06em', textTransform: 'uppercase' as const,
          }}>
            <Gem size={12} /> Premium ERP
          </div>

          <div>
            <h2 style={{ fontSize: 28, fontWeight: 700, color: 'hsl(210, 20%, 98%)', lineHeight: 1.35, margin: '0 0 14px' }}>
              Built for Indian<br />
              <span style={{ color: 'hsl(38, 85%, 60%)' }}>Jewellers.</span>
            </h2>
            <p style={{ fontSize: 13, color: 'hsl(215, 20%, 82%)', lineHeight: 1.75, margin: 0 }}>
              Manage inventory, karigar accounts, HUID tags, POS billing, and GST reporting — all from one platform.
            </p>

            <div style={{ marginTop: 32, display: 'flex', flexDirection: 'column', gap: 18 }}>
              {[
                { icon: '🏷️', title: 'HUID Tag Management',  desc: 'Track every piece from tagging to sale' },
                { icon: '⚡', title: 'Fast POS Billing',     desc: 'Invoice in seconds via barcode scan'    },
                { icon: '🔩', title: 'Karigar Hisab',        desc: 'Material issue, receipt & fine balance' },
                { icon: '📊', title: 'GST & Reporting',      desc: 'GSTR-1, GSTR-3B export-ready'          },
              ].map(f => (
                <div key={f.title} style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
                  <span style={{ fontSize: 20, lineHeight: 1 }}>{f.icon}</span>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 600, color: 'hsl(210, 20%, 98%)' }}>{f.title}</div>
                    <div style={{ fontSize: 12, color: 'hsl(215, 20%, 80%)', marginTop: 3, lineHeight: 1.5 }}>{f.desc}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <p style={{ fontSize: 12, color: 'hsl(215, 15%, 70%)', margin: 0 }}>
            © 2026 JewelOS · Secure · Auditable
          </p>
        </div>

        {/* ── Right panel — form (100% on mobile/tablet, 50% on desktop) ────── */}
        <div className="login-right-panel">
          <div className="login-form-wrapper">

            {/* Brand */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 32 }}>
              <div style={{
                height: 36, width: 36, borderRadius: 6,
                background: 'hsl(var(--primary))',
                color: 'hsl(var(--primary-foreground))',
                display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                boxShadow: '0 2px 8px color-mix(in srgb, hsl(var(--primary)) 30%, transparent)',
              }}>
                <Gem size={18} />
              </div>
              <div>
                <div style={{ fontSize: 16, fontWeight: 700, color: 'hsl(var(--foreground))', lineHeight: 1.2 }}>JewelOS</div>
                <div style={{ fontSize: 12, color: 'hsl(var(--muted-foreground))' }}>Jewellery ERP Platform</div>
              </div>
            </div>

            <div style={{ marginBottom: 22 }}>
              <h1 style={{ fontSize: 20, fontWeight: 700, margin: 0, color: 'hsl(var(--foreground))' }}>Sign in</h1>
              <p style={{ fontSize: 13, color: 'hsl(var(--muted-foreground))', margin: '4px 0 0' }}>
                Enter your credentials to access your showroom
              </p>
            </div>

            {/* API-level error banner */}
            {apiError && (
              <div className="login-error-banner">
                <AlertCircle size={16} style={{ marginTop: 1, flexShrink: 0 }} />
                <span>{apiError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>

              {/* Email field */}
              <div>
                <label className="form-label" htmlFor="email">
                  Email address <span className="required">*</span>
                </label>
                <div style={{ position: 'relative' }}>
                  <Mail size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'hsl(var(--muted-foreground))', pointerEvents: 'none' }} />
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    autoFocus
                    placeholder="admin@jewelos.com"
                    className={`form-input${errors.email ? ' error' : ''}`}
                    style={{ paddingLeft: 34 }}
                    {...register('email')}
                  />
                </div>
                {errors.email && <p className="form-error">{errors.email.message}</p>}
              </div>

              {/* Password field */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                  <label className="form-label" htmlFor="password" style={{ marginBottom: 0 }}>
                    Password <span className="required">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowForgot(true)}
                    style={{ background: 'none', border: 'none', padding: 0, fontSize: 12, fontWeight: 600, color: 'hsl(var(--primary))', cursor: 'pointer', fontFamily: 'inherit' }}
                  >
                    Forgot password?
                  </button>
                </div>
                <div style={{ position: 'relative' }}>
                  <Lock size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'hsl(var(--muted-foreground))', pointerEvents: 'none' }} />
                  <input
                    id="password"
                    type={showPw ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    className={`form-input${errors.password ? ' error' : ''}`}
                    style={{ paddingLeft: 34, paddingRight: 36 }}
                    {...register('password')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw(!showPw)}
                    style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'hsl(var(--muted-foreground))', display: 'flex' }}
                    tabIndex={-1}
                    aria-label={showPw ? 'Hide password' : 'Show password'}
                  >
                    {showPw ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
                {errors.password && <p className="form-error">{errors.password.message}</p>}
              </div>

              {/* Submit */}
              <button
                type="submit"
                className="btn btn-primary btn-lg"
                disabled={isSubmitting}
                style={{ width: '100%', marginTop: 8, justifyContent: 'center', fontSize: 13.5, fontWeight: 600 }}
              >
                {isSubmitting ? (
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <SpinnerIcon />
                    Signing in…
                  </span>
                ) : 'Sign In'}
              </button>
            </form>

          </div>
        </div>

      </div>
    </>
  )
}

function SpinnerIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" style={{ animation: 'spin 0.8s linear infinite' }}>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" strokeDasharray="40" strokeDashoffset="15" strokeLinecap="round" />
    </svg>
  )
}

