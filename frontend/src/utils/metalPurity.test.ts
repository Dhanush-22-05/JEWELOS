import { describe, it, expect } from 'vitest'
import {
  formatMetalAndPurity,
  formatPurity,
  normalizeMetalType,
  cleanMetadataSuffix,
  parseOrderNotes,
} from './metalPurity'

describe('Metal & Purity Formatter and Bespoke Parser', () => {
  describe('formatMetalAndPurity', () => {
    it('formats standard Gold purities correctly', () => {
      expect(formatMetalAndPurity('GOLD', '22K (916)')).toBe('GOLD 22K (916)')
      expect(formatMetalAndPurity('GOLD', '22K')).toBe('GOLD 22K (916)')
      expect(formatMetalAndPurity('GOLD', '916')).toBe('GOLD 22K (916)')
      expect(formatMetalAndPurity('GOLD', '18K (750)')).toBe('GOLD 18K (750)')
      expect(formatMetalAndPurity('GOLD', '18K')).toBe('GOLD 18K (750)')
      expect(formatMetalAndPurity('GOLD', '750')).toBe('GOLD 18K (750)')
      expect(formatMetalAndPurity('GOLD', '24K (999)')).toBe('GOLD 24K (999)')
      expect(formatMetalAndPurity('GOLD', '999')).toBe('GOLD 24K (999)')
      expect(formatMetalAndPurity('GOLD', '995')).toBe('GOLD 995')
      expect(formatMetalAndPurity('GOLD', '14K (585)')).toBe('GOLD 14K (585)')
      expect(formatMetalAndPurity('GOLD', '585')).toBe('GOLD 14K (585)')
      expect(formatMetalAndPurity('GOLD', '875')).toBe('GOLD 21K (875)')
    })

    it('formats Silver purities correctly', () => {
      expect(formatMetalAndPurity('SILVER', '925')).toBe('SILVER 925')
      expect(formatMetalAndPurity('SILVER', '999')).toBe('SILVER 999')
      expect(formatMetalAndPurity('SILVER', '900')).toBe('SILVER 900')
      expect(formatMetalAndPurity('SILVER', '925 Sterling Silver')).toBe('SILVER 925')
    })

    it('formats Platinum purities correctly', () => {
      expect(formatMetalAndPurity('PLATINUM', '950')).toBe('PLATINUM 950')
      expect(formatMetalAndPurity('PLATINUM', '900')).toBe('PLATINUM 900')
    })

    it('handles records with missing purity', () => {
      expect(formatMetalAndPurity('GOLD', null)).toBe('GOLD – Purity Not Specified')
      expect(formatMetalAndPurity('GOLD', '')).toBe('GOLD – Purity Not Specified')
      expect(formatMetalAndPurity('SILVER', null)).toBe('SILVER – Purity Not Specified')
      expect(formatMetalAndPurity('PLATINUM', undefined)).toBe('PLATINUM – Purity Not Specified')
      expect(formatMetalAndPurity(null, null)).toBe('GOLD – Purity Not Specified')
    })

    it('safely ignores BESPOKE_METADATA suffixes and never renders JSON', () => {
      const contaminatedPurity = '22K (916) <-- BESPOKE_METADATA: {"designDescription":"Handcrafted","customerRequirements":"urgent"}'
      expect(formatMetalAndPurity('GOLD', contaminatedPurity)).toBe('GOLD 22K (916)')

      const contaminatedHtmlComment = 'GOLD 22K (916)\n<!--BESPOKE_METADATA:{"designDescription":"Sample"}-->'
      expect(formatMetalAndPurity('GOLD', contaminatedHtmlComment)).toBe('GOLD 22K (916)')
    })

    it('avoids displaying duplicate metal names', () => {
      expect(formatMetalAndPurity('GOLD', 'GOLD 22K (916)')).toBe('GOLD 22K (916)')
      expect(formatMetalAndPurity('SILVER', 'SILVER 925')).toBe('SILVER 925')
      expect(formatMetalAndPurity('PLATINUM', 'PLATINUM 950')).toBe('PLATINUM 950')
    })

    it('infers metal type when metal is unspecified but purity is known', () => {
      expect(formatMetalAndPurity(null, '22K')).toBe('GOLD 22K (916)')
      expect(formatMetalAndPurity(undefined, '925')).toBe('SILVER 925')
      expect(formatMetalAndPurity(null, '950')).toBe('PLATINUM 950')
    })
  })

  describe('cleanMetadataSuffix', () => {
    it('removes HTML comment metadata blocks', () => {
      const input = 'Base specifications\n<!--BESPOKE_METADATA:{"designDescription":"test"}-->'
      expect(cleanMetadataSuffix(input)).toBe('Base specifications')
    })

    it('removes legacy arrow metadata blocks', () => {
      const input = 'Metal: GOLD 22K (916) <-- BESPOKE_METADATA: {"customerRequirements":"fast"}'
      expect(cleanMetadataSuffix(input)).toBe('Metal: GOLD 22K (916)')
    })

    it('cleans dangling pipes and comment delimiters', () => {
      expect(cleanMetadataSuffix('Category: Ring | Design: Band | <--')).toBe('Category: Ring | Design: Band')
    })
  })

  describe('parseOrderNotes', () => {
    it('parses structured production order notes and extracts bespoke metadata', () => {
      const rawNotes = `Category: Necklace | Design: 22K Royal Antique Temple Choker | Metal: GOLD 22K (916)
<!--BESPOKE_METADATA:{"designDescription":"Handcrafted Lakshmi temple choker with uncut rubies","customerRequirements":"14.5 inches with adjustable chain","specialDesignInstructions":"Antique matte finish","referenceNotes":"Approved via video","references":[{"id":"ref_1","fileName":"choker-design-sample.jpg","fileUrl":"/uploads/ref_1.jpg","fileType":"IMAGE","fileSize":150000},{"id":"ref_2","fileName":"dhanush-intro.mp4","fileUrl":"/uploads/intro.mp4","fileType":"VIDEO","fileSize":5500000}]}-->`

      const parsed = parseOrderNotes(rawNotes)
      expect(parsed.category).toBe('Necklace')
      expect(parsed.designName).toBe('22K Royal Antique Temple Choker')
      expect(parsed.metal).toBe('GOLD')
      expect(parsed.purity).toBe('22K (916)')
      expect(parsed.hasBespokeDetails).toBe(true)
      expect(parsed.bespoke.designDescription).toBe('Handcrafted Lakshmi temple choker with uncut rubies')
      expect(parsed.bespoke.customerRequirements).toBe('14.5 inches with adjustable chain')
      expect(parsed.bespoke.specialDesignInstructions).toBe('Antique matte finish')
      expect(parsed.bespoke.referenceNotes).toBe('Approved via video')
      expect(parsed.bespoke.references).toHaveLength(2)
      expect(parsed.bespoke.references[0].fileName).toBe('choker-design-sample.jpg')
      expect(parsed.bespoke.references[0].fileType).toBe('IMAGE')
      expect(parsed.bespoke.references[1].fileName).toBe('dhanush-intro.mp4')
      expect(parsed.bespoke.references[1].fileType).toBe('VIDEO')
      expect(parsed.cleanNotes).not.toContain('BESPOKE_METADATA')
      expect(parsed.cleanNotes).not.toContain('{')
    })

    it('handles legacy arrow metadata formatted notes', () => {
      const legacyNotes = `Category: Ring | Design: Solitaire Band | Metal: GOLD 18K <-- BESPOKE_METADATA: {"designDescription":"Classic solitaire"}`
      const parsed = parseOrderNotes(legacyNotes)
      expect(parsed.category).toBe('Ring')
      expect(parsed.designName).toBe('Solitaire Band')
      expect(parsed.metal).toBe('GOLD')
      expect(parsed.purity).toBe('18K')
      expect(parsed.bespoke.designDescription).toBe('Classic solitaire')
      expect(parsed.cleanNotes).not.toContain('BESPOKE_METADATA')
    })

    it('handles malformed JSON gracefully without throwing', () => {
      const corruptedNotes = `Category: Bangle | Design: Antique Kada | Metal: GOLD 22K
<!--BESPOKE_METADATA:{corrupted json string here-->`

      const parsed = parseOrderNotes(corruptedNotes)
      expect(parsed.category).toBe('Bangle')
      expect(parsed.designName).toBe('Antique Kada')
      expect(parsed.bespoke.references).toEqual([])
      expect(parsed.cleanNotes).toBe('Category: Bangle | Design: Antique Kada | Metal: GOLD 22K')
    })

    it('handles empty or null notes', () => {
      const parsedNull = parseOrderNotes(null)
      expect(parsedNull.cleanNotes).toBe('')
      expect(parsedNull.hasBespokeDetails).toBe(false)
      expect(parsedNull.bespoke.references).toEqual([])

      const parsedEmpty = parseOrderNotes('')
      expect(parsedEmpty.cleanNotes).toBe('')
    })

    it('handles plain notes without structured pipes or bespoke metadata', () => {
      const plainNotes = 'Custom bridal order for wedding anniversary'
      const parsed = parseOrderNotes(plainNotes)
      expect(parsed.category).toBeUndefined()
      expect(parsed.cleanNotes).toBe('Custom bridal order for wedding anniversary')
      expect(parsed.hasBespokeDetails).toBe(false)
    })
  })
})

