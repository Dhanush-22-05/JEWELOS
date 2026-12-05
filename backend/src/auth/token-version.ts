export function isTokenVersionCurrent(tokenVersion: unknown, currentVersion: number): boolean {
  if (tokenVersion === undefined) return currentVersion === 0
  return typeof tokenVersion === 'number'
    && Number.isSafeInteger(tokenVersion)
    && tokenVersion >= 0
    && tokenVersion === currentVersion
}
