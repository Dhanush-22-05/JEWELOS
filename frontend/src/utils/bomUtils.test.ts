import { describe, expect, it } from 'vitest'
import {
  generateBomName,
  extractProductNameFromOption,
  getNextBomNameOnProductChange,
} from './bomUtils'

describe('bomUtils - Automatic BOM Name Generation', () => {
  describe('generateBomName', () => {
    it('generates correct BOM name for required examples', () => {
      expect(generateBomName('Diwali Ring')).toBe('BOM - Diwali Ring')
      expect(generateBomName('Gold Necklace')).toBe('BOM - Gold Necklace')
      expect(generateBomName('Gold Bracelet')).toBe('BOM - Gold Bracelet')
    })

    it('trims leading and trailing whitespace from product name', () => {
      expect(generateBomName('  Solitaire Diamond Ring  ')).toBe('BOM - Solitaire Diamond Ring')
    })

    it('returns empty string if product name is null, undefined, or empty', () => {
      expect(generateBomName(null)).toBe('')
      expect(generateBomName(undefined)).toBe('')
      expect(generateBomName('')).toBe('')
      expect(generateBomName('   ')).toBe('')
    })
  })

  describe('extractProductNameFromOption', () => {
    it('extracts product name from em-dash delimited option label', () => {
      expect(extractProductNameFromOption('RNG-001 — Diwali Ring')).toBe('Diwali Ring')
    })

    it('extracts product name from hyphen delimited option label', () => {
      expect(extractProductNameFromOption('NCK-002 - Gold Necklace')).toBe('Gold Necklace')
    })

    it('returns clean label if no SKU prefix delimiter exists', () => {
      expect(extractProductNameFromOption('Gold Bracelet')).toBe('Gold Bracelet')
    })

    it('returns empty string if option label is empty or null', () => {
      expect(extractProductNameFromOption(null)).toBe('')
      expect(extractProductNameFromOption(undefined)).toBe('')
      expect(extractProductNameFromOption('')).toBe('')
    })
  })

  describe('getNextBomNameOnProductChange', () => {
    it('automatically generates BOM name when user has not manually modified the name', () => {
      const result1 = getNextBomNameOnProductChange({
        currentBomName: '',
        isManuallyEdited: false,
        newProductName: 'Diwali Ring',
      })
      expect(result1).toBe('BOM - Diwali Ring')

      // Changing to another product updates automatically
      const result2 = getNextBomNameOnProductChange({
        currentBomName: 'BOM - Diwali Ring',
        isManuallyEdited: false,
        newProductName: 'Gold Necklace',
      })
      expect(result2).toBe('BOM - Gold Necklace')

      // Changing to Gold Bracelet updates automatically
      const result3 = getNextBomNameOnProductChange({
        currentBomName: 'BOM - Gold Necklace',
        isManuallyEdited: false,
        newProductName: 'Gold Bracelet',
      })
      expect(result3).toBe('BOM - Gold Bracelet')
    })

    it('preserves custom BOM name when user has manually modified the name', () => {
      const customName = 'Custom Festive Diwali Ring 22K'

      // Product changes to Gold Necklace, but custom name is preserved
      const result1 = getNextBomNameOnProductChange({
        currentBomName: customName,
        isManuallyEdited: true,
        newProductName: 'Gold Necklace',
      })
      expect(result1).toBe(customName)

      // Product changes to Gold Bracelet, custom name still preserved
      const result2 = getNextBomNameOnProductChange({
        currentBomName: customName,
        isManuallyEdited: true,
        newProductName: 'Gold Bracelet',
      })
      expect(result2).toBe(customName)
    })

    it('returns empty string when clearing product selection if not manually edited', () => {
      const result = getNextBomNameOnProductChange({
        currentBomName: 'BOM - Diwali Ring',
        isManuallyEdited: false,
        newProductName: '',
      })
      expect(result).toBe('')
    })
  })
})

