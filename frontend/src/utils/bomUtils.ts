/**
 * BOM Utility Functions for Automatic Name Generation and State Management
 */

/**
 * Generates an automatic BOM Name based on the selected finished jewellery product.
 * Example:
 * - Diwali Ring -> BOM - Diwali Ring
 * - Gold Necklace -> BOM - Gold Necklace
 * - Gold Bracelet -> BOM - Gold Bracelet
 */
export function generateBomName(productName?: string | null): string {
  if (!productName || !productName.trim()) return ''
  return `BOM - ${productName.trim()}`
}

/**
 * Extracts the product name from an option label formatted as "SKU — Name" or "SKU - Name".
 */
export function extractProductNameFromOption(optionLabel?: string | null): string {
  if (!optionLabel || !optionLabel.trim()) return ''
  const trimmed = optionLabel.trim()
  const delimiter = trimmed.includes('—')
    ? '—'
    : trimmed.includes('–')
      ? '–'
      : trimmed.includes(' - ')
        ? ' - '
        : null
  if (delimiter) {
    const parts = trimmed.split(delimiter)
    return parts.slice(1).join(delimiter).trim()
  }
  return trimmed
}

/**
 * Determines whether the BOM name should be auto-updated when a product changes.
 * Returns the new BOM name if auto-update is appropriate, or the current custom name if user manually modified it.
 */
export function getNextBomNameOnProductChange({
  currentBomName,
  isManuallyEdited,
  newProductName,
}: {
  currentBomName: string
  isManuallyEdited: boolean
  newProductName?: string | null
}): string {
  if (isManuallyEdited) {
    return currentBomName
  }
  return generateBomName(newProductName)
}

