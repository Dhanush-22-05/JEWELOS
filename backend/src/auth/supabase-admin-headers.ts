export function isSupportedSupabaseAdminKey(value: string) {
  return value.startsWith('sb_secret_')
    || /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value)
}

export function supabaseAdminHeaders(apiKey: string, includeJsonContentType = false) {
  const headers: Record<string, string> = { apikey: apiKey }
  // New Supabase secret API keys are not JWTs. Send them only as apikey;
  // legacy service_role JWTs still need the Authorization bearer header.
  if (!apiKey.startsWith('sb_secret_')) headers.Authorization = 'Bearer ' + apiKey
  if (includeJsonContentType) headers['Content-Type'] = 'application/json'
  return headers
}
