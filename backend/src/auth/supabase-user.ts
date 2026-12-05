export interface SupabaseAuthUser {
  id: string
  email: string
  emailConfirmed: boolean
}

export async function verifySupabaseAccessToken(accessToken: string): Promise<SupabaseAuthUser | null> {
  const url = process.env.SUPABASE_URL
  const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY
  if (!url || !publishableKey) return null

  const response = await fetch(`${url.replace(/\/$/, '')}/auth/v1/user`, {
    headers: { apikey: publishableKey, Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(8000),
  })
  if (!response.ok) return null
  const body = await response.json() as { id?: unknown; email?: unknown; email_confirmed_at?: unknown }
  if (typeof body.id !== 'string' || typeof body.email !== 'string') return null
  return {
    id: body.id,
    email: body.email.trim().toLowerCase(),
    emailConfirmed: typeof body.email_confirmed_at === 'string' && body.email_confirmed_at.length > 0,
  }
}
