import type { Prisma, Tag, InventoryItem, Product } from '@prisma/client'

export type TagRecord = Tag

export interface TagWithDetails extends Tag {
  inventoryItem?: (InventoryItem & {
    product?: Product | null
    category?: { id: string; name: string } | null
    warehouse?: { id: string; name: string } | null
    branch?: { id: string; name: string } | null
    design?: { id: string; designNumber: string; name: string } | null
    cadModel?: { id: string; cadNumber: string; name: string; version: string } | null
  }) | null
}

export interface ListTagsQuery {
  page?: number | undefined
  limit?: number | undefined
  search?: string | undefined
  q?: string | undefined
  branchId?: string | undefined
  category?: string | undefined
  metal?: string | undefined
  purity?: string | undefined
  status?: string | undefined
  isPrinted?: boolean | undefined
  startDate?: string | undefined
  endDate?: string | undefined
  sortBy?: 'createdAt' | 'tagNumber' | 'price' | 'grossWeight' | undefined
  sortOrder?: 'asc' | 'desc' | undefined
}

export interface GenerateTagInput {
  inventoryItemId: string
  huid?: string | undefined
  tagNumber?: string | undefined
  prefix?: string | undefined
}

export interface GenerateBatchTagsInput {
  items: GenerateTagInput[]
  prefix?: string | undefined
}

export interface AssignHuidInput {
  huid?: string | null | undefined
  mode?: 'ASSIGN_OFFICIAL' | 'GENERATE_INTERNAL' | undefined
}

export interface TagsSummaryDto {
  total: number
  active: number
  untagged: number
  printed: number
  unprinted: number
  sold: number
  cancelled: number
  today: number
}

export interface RecordPrintInput {
  tagIds: string[]
}

export interface PrintableTagDto {
  id: string
  tagNumber: string
  huid: string | null
  category: string
  metal: string
  purity: string
  grossWeight: number
  netWeight: number
  fineWeight: number
  stoneWeight: number
  price: number
  makingCharge: number
  branch: string
  warehouseName: string | null
  status: string
  isPrinted: boolean
  printedAt: string | null
  printCount: number
  itemCode: string | null
  sku: string | null
  barcode: string | null
  productName: string | null
  qrPayload: string
  createdAt: string
}

export interface ResolvedTagItem {
  matchedBy: 'tag' | 'inventoryItem' | 'diamond'
  tag: TagWithDetails | null
  inventoryItem: (InventoryItem & {
    product?: Product | null
  }) | null
  diamond?: any | null
  isEligibleForSale: boolean
  ineligibilityReason?: string
}
