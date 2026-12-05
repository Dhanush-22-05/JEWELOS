/**
 * Gold Rate API — Integrated with /api/v1/metals/rates
 */
import { metalsApi, type MetalRate } from './metalsApi'

// ─── Types ────────────────────────────────────────────────────────────────────

export type KaratType = '24K' | '22K' | '20K' | '18K' | '14K' | 'SILVER' | 'PLATINUM'

export interface GoldRate {
  karat: KaratType
  ratePerGram: number // ₹ per gram (current)
  makingCharge?: number // default making charge ₹/g
  updatedAt: string // ISO
  updatedBy: string
}

export interface GoldRateHistory {
  id: string
  karat: KaratType
  ratePerGram: number
  setAt: string
  setBy: string
  source: 'MANUAL' | 'API' | 'IMPORT'
  note?: string
}

export interface SetGoldRateRequest {
  rates: Array<{
    karat: KaratType
    ratePerGram: number
    makingCharge?: number
    note?: string
  }>
  applyToBranches?: string[] // branch IDs or ['ALL']
}

// ─── Benchmark Fallback Rates ─────────────────────────────────────────────────

export const MOCK_GOLD_RATES: GoldRate[] = [
  { karat: '24K', ratePerGram: 7870, updatedAt: new Date().toISOString(), updatedBy: 'Owner', makingCharge: 50 },
  { karat: '22K', ratePerGram: 7250, updatedAt: new Date().toISOString(), updatedBy: 'Owner', makingCharge: 60 },
  { karat: '20K', ratePerGram: 6600, updatedAt: new Date().toISOString(), updatedBy: 'Owner', makingCharge: 65 },
  { karat: '18K', ratePerGram: 5900, updatedAt: new Date().toISOString(), updatedBy: 'Owner', makingCharge: 70 },
  { karat: '14K', ratePerGram: 4620, updatedAt: new Date().toISOString(), updatedBy: 'Owner', makingCharge: 80 },
  { karat: 'SILVER', ratePerGram: 95, updatedAt: new Date().toISOString(), updatedBy: 'Owner', makingCharge: 20 },
  { karat: 'PLATINUM', ratePerGram: 3450, updatedAt: new Date().toISOString(), updatedBy: 'Owner', makingCharge: 120 },
]

export const MOCK_RATE_HISTORY: GoldRateHistory[] = [
  { id: '1', karat: '22K', ratePerGram: 7250, setAt: new Date().toISOString(), setBy: 'Owner', source: 'MANUAL', note: 'Morning rate update' },
  { id: '2', karat: '22K', ratePerGram: 7180, setAt: new Date(Date.now() - 86400000).toISOString(), setBy: 'Manager', source: 'MANUAL', note: '' },
  { id: '3', karat: '22K', ratePerGram: 7220, setAt: new Date(Date.now() - 172800000).toISOString(), setBy: 'Owner', source: 'MANUAL', note: 'Diwali season rate' },
  { id: '4', karat: '22K', ratePerGram: 7100, setAt: new Date(Date.now() - 259200000).toISOString(), setBy: 'Owner', source: 'MANUAL', note: '' },
  { id: '5', karat: '22K', ratePerGram: 7050, setAt: new Date(Date.now() - 345600000).toISOString(), setBy: 'Manager', source: 'API', note: 'Auto-imported from MCX' },
]

// ─── API Methods ──────────────────────────────────────────────────────────────

export const goldRateApi = {
  getCurrentRates: async (): Promise<GoldRate[]> => {
    try {
      const activeRates = await metalsApi.getRates({ status: 'ACTIVE' })
      if (!Array.isArray(activeRates) || activeRates.length === 0) {
        return MOCK_GOLD_RATES
      }

      const defaultMap: Record<KaratType, GoldRate> = Object.fromEntries(
        MOCK_GOLD_RATES.map((r) => [r.karat, { ...r }])
      ) as Record<KaratType, GoldRate>

      for (const r of activeRates) {
        const purityUpper = (r.purity || '').toUpperCase()
        const metalUpper = (r.metalType || '').toUpperCase()

        let matchedKarat: KaratType | null = null
        if (metalUpper === 'PLATINUM' || purityUpper === 'PLATINUM' || purityUpper === '950') {
          matchedKarat = 'PLATINUM'
        } else if (metalUpper === 'SILVER' || purityUpper === 'SILVER' || purityUpper === '999') {
          matchedKarat = 'SILVER'
        } else if (defaultMap[purityUpper as KaratType]) {
          matchedKarat = purityUpper as KaratType
        }

        if (matchedKarat && defaultMap[matchedKarat]) {
          defaultMap[matchedKarat] = {
            karat: matchedKarat,
            ratePerGram: Number(r.ratePerGram) || defaultMap[matchedKarat].ratePerGram,
            updatedAt: r.effectiveDate || r.createdAt,
            updatedBy: r.source || 'Authorized User',
          }
        }
      }

      return Object.values(defaultMap)
    } catch {
      return MOCK_GOLD_RATES
    }
  },

  getRateHistory: async (karat: KaratType, _days = 7): Promise<GoldRateHistory[]> => {
    try {
      const allRates = await metalsApi.getRates()
      if (!Array.isArray(allRates) || allRates.length === 0) {
        return MOCK_RATE_HISTORY.filter((h) => h.karat === karat)
      }

      const filtered = allRates
        .filter((r) => {
          const p = (r.purity || '').toUpperCase()
          const m = (r.metalType || '').toUpperCase()
          if (karat === 'PLATINUM') return m === 'PLATINUM' || p === '950' || p === 'PLATINUM'
          if (karat === 'SILVER') return m === 'SILVER' || p === 'SILVER' || p === '999'
          return p === karat.toUpperCase()
        })
        .map((r) => ({
          id: r.id,
          karat: (r.metalType === 'PLATINUM' ? 'PLATINUM' : r.metalType === 'SILVER' ? 'SILVER' : (r.purity || '').toUpperCase()) as KaratType,
          ratePerGram: Number(r.ratePerGram),
          setAt: r.effectiveDate || r.createdAt,
          setBy: r.source || 'Authorized User',
          source: (r.source === 'API' || r.source === 'IMPORT' ? r.source : 'MANUAL') as 'MANUAL' | 'API' | 'IMPORT',
          note: r.status ? `Status: ${r.status}` : undefined,
        }))

      return filtered.length > 0 ? filtered : MOCK_RATE_HISTORY.filter((h) => h.karat === karat)
    } catch {
      return MOCK_RATE_HISTORY.filter((h) => h.karat === karat)
    }
  },

  setRates: async (req: SetGoldRateRequest): Promise<{ success: boolean }> => {
    for (const item of req.rates) {
      const metalType =
        item.karat === 'SILVER' ? 'SILVER' :
        item.karat === 'PLATINUM' ? 'PLATINUM' : 'GOLD'
      const purity =
        item.karat === 'SILVER' ? '999' :
        item.karat === 'PLATINUM' ? '950' : item.karat

      await metalsApi.createRate({
        metalType,
        purity,
        ratePerGram: Number(item.ratePerGram),
        source: 'MANUAL',
        autoApprove: true,
      })
    }
    return { success: true }
  },
}
