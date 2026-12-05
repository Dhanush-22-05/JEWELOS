/**
 * JewelOS - Metal & Purity Reusable Formatter & Bespoke Metadata Parser
 * 
 * Provides consistent, professional formatting across Product Master tables,
 * Production Orders, and Manufacturing Dossiers without raw JSON or metadata pollution.
 */

export interface ManufacturingReference {
  id?: string
  fileName: string
  fileUrl: string
  fileType: 'IMAGE' | 'VIDEO' | 'DOCUMENT'
  mimeType?: string
  fileSize?: number
  uploadedAt?: string
}

export interface ParsedBespokeMetadata {
  designDescription?: string
  customerRequirements?: string
  specialDesignInstructions?: string
  referenceNotes?: string
  references: ManufacturingReference[]
}

export interface ParsedOrderNotes {
  category?: string
  designName?: string
  metal?: string
  purity?: string
  additionalNotes?: string
  cleanNotes: string
  bespoke: ParsedBespokeMetadata
  hasBespokeDetails: boolean
}

/**
 * Strips raw BESPOKE_METADATA comment blocks, legacy markers, and JSON strings.
 */
export function cleanMetadataSuffix(val?: string | null): string {
  if (!val || typeof val !== 'string') return ''

  let cleaned = val
    // Remove standard HTML comment metadata: <!--BESPOKE_METADATA:{...}-->
    .replace(/<!--\s*BESPOKE_METADATA\s*:[\s\S]*?-->/gi, '')
    // Remove legacy arrow metadata: <-- BESPOKE_METADATA: {...}
    .replace(/<--\s*BESPOKE_METADATA\s*:[\s\S]*?(?:-->|$|\n)/gi, '')
    // Remove bare BESPOKE_METADATA: {...}
    .replace(/BESPOKE_METADATA\s*:\s*\{[\s\S]*?\}/gi, '')
    .trim()

  // Strip trailing arrows, comment markers, dashes and pipes repeatedly
  cleaned = cleaned.replace(/(?:\s*(?:<--|<!--|-->|[-–—|/]))+$/g, '').trim()

  return cleaned
}

/**
 * Normalizes metal type to standard uppercase ('GOLD', 'SILVER', 'PLATINUM').
 * If metal is missing, attempts to infer it from purity or context.
 */
export function normalizeMetalType(metal?: string | null, purityHint?: string | null): 'GOLD' | 'SILVER' | 'PLATINUM' | string {
  const cleanedMetal = cleanMetadataSuffix(metal).toUpperCase()

  if (cleanedMetal.includes('GOLD')) return 'GOLD'
  if (cleanedMetal.includes('SILVER')) return 'SILVER'
  if (cleanedMetal.includes('PLATINUM') || cleanedMetal.includes('PLAT')) return 'PLATINUM'

  // Infer from purity hint if metal is not explicitly given
  if (purityHint) {
    const pUpper = cleanMetadataSuffix(purityHint).toUpperCase()
    if (/\b(24K|22K|20K|18K|14K|10K|9K|916|750|585|875|833|417|375)\b/.test(pUpper)) {
      return 'GOLD'
    }
    if (/\b(925|STERLING)\b/.test(pUpper)) {
      return 'SILVER'
    }
    if (/\b(950)\b/.test(pUpper)) {
      return 'PLATINUM'
    }
  }

  return cleanedMetal || 'GOLD'
}

/**
 * Formats purity to Indian jewellery industry standard representations:
 * - GOLD: 24K (999), 995, 22K (916), 20K (833), 18K (750), 14K (585), 9K (375)
 * - SILVER: 999, 925, 900, 800
 * - PLATINUM: 950, 900
 */
export function formatPurity(purity?: string | null, metalHint?: string | null): string {
  const cleaned = cleanMetadataSuffix(purity)
  if (!cleaned) return ''

  // If purity already contains formatted metal prefix (e.g. "GOLD 22K (916)"), strip the metal name first
  const sanitized = cleaned
    .replace(/^(?:GOLD|SILVER|PLATINUM)\s+/i, '')
    .trim()

  const upper = sanitized.toUpperCase()
  const metal = normalizeMetalType(metalHint, sanitized)

  if (metal === 'GOLD') {
    if (upper.includes('24K') && upper.includes('999')) return '24K (999)'
    if (upper === '24K' || upper === '999') return '24K (999)'
    if (upper === '995' || upper.includes('995')) return '995'
    if (upper.includes('22K') && upper.includes('916')) return '22K (916)'
    if (upper === '22K' || upper === '916' || upper === '22K/916' || upper === '22K / 916') return '22K (916)'
    if (upper.includes('20K') || upper === '833') return '20K (833)'
    if (upper.includes('18K') && upper.includes('750')) return '18K (750)'
    if (upper === '18K' || upper === '750' || upper === '18K/750') return '18K (750)'
    if (upper.includes('14K') && upper.includes('585')) return '14K (585)'
    if (upper === '14K' || upper === '585') return '14K (585)'
    if (upper.includes('10K') || upper === '417') return '10K (417)'
    if (upper.includes('9K') || upper === '375') return '9K (375)'
    if (upper === '875') return '21K (875)'
    return sanitized
  }

  if (metal === 'SILVER') {
    if (upper.includes('925') || upper.includes('STERLING')) return '925'
    if (upper.includes('999') || upper.includes('FINE')) return '999'
    if (upper === '900') return '900'
    if (upper === '800') return '800'
    return sanitized
  }

  if (metal === 'PLATINUM') {
    if (upper.includes('950')) return '950'
    if (upper.includes('900')) return '900'
    return sanitized
  }

  return sanitized
}

/**
 * Reusable Metal & Purity Formatter
 * 
 * Returns clean strings according to JewelOS ERP standards:
 * - "GOLD 22K (916)"
 * - "GOLD 18K (750)"
 * - "SILVER 925"
 * - "PLATINUM 950"
 * - "GOLD – Purity Not Specified" (when purity is missing)
 * 
 * Never displays raw JSON, BESPOKE_METADATA markers, or duplicate metal names.
 */
export function formatMetalAndPurity(metal?: string | null, purity?: string | null): string {
  // 1. Clean metadata suffixes from both fields
  const rawMetal = cleanMetadataSuffix(metal)
  const rawPurity = cleanMetadataSuffix(purity)

  // If both are empty, default to gold purity not specified
  if (!rawMetal && !rawPurity) {
    return 'GOLD – Purity Not Specified'
  }

  // 2. Determine metal type
  const normalizedMetal = normalizeMetalType(rawMetal, rawPurity)

  // 3. Format purity
  const cleanPurity = formatPurity(rawPurity, normalizedMetal)

  // 4. Handle missing purity
  if (!cleanPurity) {
    return `${normalizedMetal} – Purity Not Specified`
  }

  // 5. Avoid duplicate metal names if purity already included the metal
  if (cleanPurity.toUpperCase().startsWith(normalizedMetal)) {
    return cleanPurity
  }

  return `${normalizedMetal} ${cleanPurity}`
}

/**
 * Parses raw notes containing category, design, metal/purity, and BESPOKE_METADATA.
 * Gracefully isolates structured specifications and metadata without showing raw JSON.
 */
export function parseOrderNotes(rawNotes?: string | null): ParsedOrderNotes {
  const emptyResult: ParsedOrderNotes = {
    cleanNotes: '',
    bespoke: { references: [] },
    hasBespokeDetails: false,
  }

  if (!rawNotes || typeof rawNotes !== 'string') {
    return emptyResult
  }

  // 1. Extract and parse Bespoke Metadata JSON
  let bespoke: ParsedBespokeMetadata = { references: [] }
  const metadataRegex = /(?:<!--\s*BESPOKE_METADATA\s*:|<--\s*BESPOKE_METADATA\s*:|BESPOKE_METADATA\s*:\s*)([\s\S]*?)(?:-->|$)/i
  const match = rawNotes.match(metadataRegex)

  if (match && match[1]) {
    try {
      const candidateJson = match[1].trim()
      // Locate opening { and closing }
      const startIdx = candidateJson.indexOf('{')
      const endIdx = candidateJson.lastIndexOf('}')
      if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
        const jsonStr = candidateJson.substring(startIdx, endIdx + 1)
        const parsed = JSON.parse(jsonStr)
        bespoke = {
          designDescription: typeof parsed.designDescription === 'string' && parsed.designDescription.trim() ? parsed.designDescription.trim() : undefined,
          customerRequirements: typeof parsed.customerRequirements === 'string' && parsed.customerRequirements.trim() ? parsed.customerRequirements.trim() : undefined,
          specialDesignInstructions: typeof parsed.specialDesignInstructions === 'string' && parsed.specialDesignInstructions.trim() ? parsed.specialDesignInstructions.trim() : undefined,
          referenceNotes: typeof parsed.referenceNotes === 'string' && parsed.referenceNotes.trim() ? parsed.referenceNotes.trim() : undefined,
          references: Array.isArray(parsed.references)
            ? parsed.references.map((r: any) => ({
                id: r.id,
                fileName: r.fileName || 'attachment',
                fileUrl: r.fileUrl || '',
                fileType: r.fileType === 'VIDEO' ? 'VIDEO' : r.fileType === 'DOCUMENT' ? 'DOCUMENT' : 'IMAGE',
                mimeType: r.mimeType,
                fileSize: typeof r.fileSize === 'number' ? r.fileSize : undefined,
                uploadedAt: r.uploadedAt,
              }))
            : [],
        }
      }
    } catch {
      // Malformed JSON is safely ignored
      bespoke = { references: [] }
    }
  }

  // 2. Clean base notes by stripping all metadata tags
  const cleanBaseNotes = cleanMetadataSuffix(rawNotes)

  // 3. Extract pipe-separated specifications (Category, Design, Metal, Notes)
  const categoryMatch = cleanBaseNotes.match(/Category:\s*([^|\n]+)/i)
  const designMatch = cleanBaseNotes.match(/Design:\s*([^|\n]+)/i)
  const metalMatch = cleanBaseNotes.match(/Metal:\s*([^|\n]+)/i)
  const notesMatch = cleanBaseNotes.match(/Notes:\s*([^|\n]+)/i)

  const category = categoryMatch ? categoryMatch[1].trim() : undefined
  const designName = designMatch ? designMatch[1].trim() : undefined
  const rawMetalSection = metalMatch ? metalMatch[1].trim() : undefined
  const additionalNotes = notesMatch ? notesMatch[1].trim() : undefined

  // Extract metal and purity from "Metal: GOLD 22K (916)" or "Metal: Gold 22K"
  let metal: string | undefined
  let purity: string | undefined

  if (rawMetalSection) {
    const parts = rawMetalSection.split(/\s+/)
    if (parts.length > 0) {
      const firstPart = parts[0].toUpperCase()
      if (['GOLD', 'SILVER', 'PLATINUM'].includes(firstPart)) {
        metal = firstPart
        purity = parts.slice(1).join(' ').trim() || undefined
      } else {
        purity = rawMetalSection
      }
    }
  }

  const hasBespokeDetails = Boolean(
    bespoke.designDescription ||
    bespoke.customerRequirements ||
    bespoke.specialDesignInstructions ||
    bespoke.referenceNotes ||
    (bespoke.references && bespoke.references.length > 0)
  )

  return {
    category,
    designName,
    metal,
    purity,
    additionalNotes,
    cleanNotes: cleanBaseNotes,
    bespoke,
    hasBespokeDetails,
  }
}

/**
 * Returns the numeric purity fraction (0.0 to 1.0) based on metal type and purity string.
 * Follows standard Indian jewellery purity ratios (e.g. 22K (916) = 0.916, 24K = 0.999).
 */
export function getPurityFactor(purity?: string | null, metalHint?: string | null): number {
  if (!purity) return 0.916
  const clean = cleanMetadataSuffix(purity).toUpperCase()
  const metal = normalizeMetalType(metalHint, clean)

  if (metal === 'SILVER') {
    if (clean.includes('999') || clean.includes('FINE')) return 0.999
    if (clean.includes('925') || clean.includes('STERLING')) return 0.925
    if (clean.includes('900')) return 0.900
    if (clean.includes('800')) return 0.800
    const num = parseFloat(clean.replace(/[^0-9.]/g, ''))
    if (num > 100) return num / 1000
    if (num > 0 && num <= 1) return num
    return 0.925
  }

  if (metal === 'PLATINUM') {
    if (clean.includes('950')) return 0.950
    if (clean.includes('900')) return 0.900
    const num = parseFloat(clean.replace(/[^0-9.]/g, ''))
    if (num > 100) return num / 1000
    return 0.950
  }

  // GOLD
  if (clean.includes('24K') || clean.includes('999')) return 0.999
  if (clean.includes('995')) return 0.995
  if (clean.includes('22K') || clean.includes('916')) return 0.916
  if (clean.includes('21K') || clean.includes('875')) return 0.875
  if (clean.includes('20K') || clean.includes('833')) return 0.833
  if (clean.includes('18K') || clean.includes('750')) return 0.750
  if (clean.includes('14K') || clean.includes('585')) return 0.585
  if (clean.includes('10K') || clean.includes('417')) return 0.417
  if (clean.includes('9K') || clean.includes('375')) return 0.375

  const matchPpt = clean.match(/\b(999|995|916|875|833|750|585|417|375)\b/)
  if (matchPpt) return parseInt(matchPpt[1], 10) / 1000

  const matchKarat = clean.match(/(\d+(?:\.\d+)?)\s*K\b/i)
  if (matchKarat) {
    const k = parseFloat(matchKarat[1])
    return Number((k / 24).toFixed(4))
  }

  return 0.916
}

/**
 * Calculates fine weight in grams based on net weight, metal type, and purity.
 */
export function calculateFineWeight(netWeight: number, purity?: string | null, metal?: string | null): number {
  const wt = Math.max(0, Number(netWeight) || 0)
  const factor = getPurityFactor(purity, metal)
  return Number((wt * factor).toFixed(3))
}

