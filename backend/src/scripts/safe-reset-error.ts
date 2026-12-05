export class SafeResetError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SafeResetError'
  }
}
