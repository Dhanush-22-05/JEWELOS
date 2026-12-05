export function validateResetPassword(password: string, confirmation: string): string | null {
  if ([...password].length < 12) return 'Use a password with at least 12 characters.'
  if (!/\S/.test(password)) return 'Password cannot consist only of whitespace.'
  if (Buffer.byteLength(password, 'utf8') > 72) return 'Password must be no more than 72 UTF-8 bytes.'
  if (password !== confirmation) return 'The passwords do not match.'
  return null
}
