import { BadRequestError } from '../common/errors/app-error'

export interface CreateQuotationItemDto {
  productId?: string | undefined
  inventoryItemId?: string | undefined
  description: string
  itemType?: string | undefined
  purity?: string | undefined
  quantity?: number | undefined
  unit?: string | undefined
  grossWeight?: number | undefined
  netWeight?: number | undefined
  fineWeight?: number | undefined
  stoneWeight?: number | undefined
  unitRate?: number | undefined
  makingCharge?: number | undefined
  wastagePercent?: number | undefined
  wastageWeight?: number | undefined
  stoneCharge?: number | undefined
  discountAmount?: number | undefined
  taxRate?: number | undefined
}

export interface CreateQuotationDto {
  companyId: string
  branchId?: string | undefined
  customerId?: string | undefined
  customerName?: string | undefined
  customerPhone?: string | undefined
  validityDate?: string | Date | undefined
  notes?: string | undefined
  items: CreateQuotationItemDto[]
}

export interface CreateSalesOrderItemDto {
  productId?: string | undefined
  inventoryItemId?: string | undefined
  designId?: string | undefined
  cadModelId?: string | undefined
  size?: string | undefined
  customization?: string | undefined
  sku?: string | undefined
  description: string
  itemType?: string | undefined
  productType?: string | undefined
  purity?: string | undefined
  quantity?: number | undefined
  unit?: string | undefined
  grossWeight?: number | undefined
  netWeight?: number | undefined
  fineWeight?: number | undefined
  stoneWeight?: number | undefined
  unitRate?: number | undefined
  makingCharge?: number | undefined
  wastagePercent?: number | undefined
  stoneCharge?: number | undefined
  discountAmount?: number | undefined
  taxRate?: number | undefined
}

export interface CreateSalesOrderDto {
  companyId: string
  branchId?: string | undefined
  customerId: string
  quotationId?: string | undefined
  orderDate?: string | Date | undefined
  expectedDeliveryDate?: string | Date | undefined
  advanceAmount?: number | undefined
  notes?: string | undefined
  items: CreateSalesOrderItemDto[]
}

export type CustomerAdvanceCategory = 'GOLD' | 'SILVER' | 'PLATINUM' | 'DIAMOND' | 'OTHER' | 'NOT_SPECIFIED'

export interface CreateCustomerAdvanceDto {
  companyId: string
  branchId?: string | undefined
  customerId: string
  salesOrderId?: string | undefined
  advanceDate?: string | Date | undefined
  category?: CustomerAdvanceCategory | undefined
  productId?: string | undefined
  itemDescription?: string | undefined
  amount: number
  paymentMode?: string | undefined
  referenceNo?: string | undefined
  notes?: string | undefined
}

export interface UpdateCustomerAdvanceDto {
  category?: CustomerAdvanceCategory | undefined
  productId?: string | null | undefined
  itemDescription?: string | null | undefined
  notes?: string | undefined
}

export interface ApplyCustomerAdvanceDto {
  invoiceId: string
  amount?: number | undefined
}

export interface CreateSalesInvoiceItemDto {
  salesOrderItemId?: string | undefined
  productId?: string | undefined
  inventoryItemId?: string | undefined
  designId?: string | undefined
  diamondId?: string | undefined
  sku?: string | undefined
  barcode?: string | undefined
  name: string
  itemType?: string | undefined
  purity?: string | undefined
  quantity: number
  unit?: string | undefined
  grossWeight?: number | undefined
  netWeight?: number | undefined
  fineWeight?: number | undefined
  stoneWeight?: number | undefined
  unitRate: number
  metalRate?: number | undefined
  metalValue?: number | undefined
  makingCharge?: number | undefined
  makingChargeType?: string | undefined
  wastagePercent?: number | undefined
  wastageWeight?: number | undefined
  stoneCharge?: number | undefined
  diamondValue?: number | undefined
  discountAmount?: number | undefined
  taxRate?: number | undefined
}

export interface CreatePaymentDetailDto {
  paymentMode: string
  amount: number
  referenceNo?: string | undefined
}

export interface CreateSalesInvoiceDto {
  companyId: string
  branchId?: string | undefined
  customerId?: string | undefined
  warehouseId?: string | undefined // Warehouse from which inventory items are issued
  salesOrderId?: string | undefined
  quotationId?: string | undefined
  discountAmount?: number | undefined
  notes?: string | undefined
  items: CreateSalesInvoiceItemDto[]
  payments?: CreatePaymentDetailDto[] | undefined
}

export interface CreateSalesPaymentDto {
  companyId: string
  branchId?: string | undefined
  customerId: string
  salesInvoiceId?: string | undefined
  paymentMode?: string | undefined
  referenceNo?: string | undefined
  amount: number
  notes?: string | undefined
}

export interface CreateSalesReturnItemDto {
  salesInvoiceItemId?: string | undefined
  inventoryItemId?: string | undefined
  productId?: string | undefined
  quantity: number
  grossWeight?: number | undefined
  netWeight?: number | undefined
  fineWeight?: number | undefined
  unitPrice: number
  condition?: 'RESELLABLE' | 'DAMAGED' | 'IN_REPAIR' | string | undefined
  reason?: string | undefined
}

export interface CreateSalesReturnDto {
  companyId: string
  branchId?: string | undefined
  customerId?: string | undefined
  salesInvoiceId?: string | undefined
  reason: string
  notes?: string | undefined
  items: CreateSalesReturnItemDto[]
}

export interface CreateOldGoldBuybackDto {
  itemDescription: string
  grossWeight: number
  stoneWeight?: number | undefined
  netWeight: number
  purity: string
  fineWeight?: number | undefined
  ratePerGram: number
  meltingDeductionPercent?: number | undefined
  notes?: string | undefined
}

export interface CreateJewelleryExchangeDto {
  companyId: string
  branchId?: string | undefined
  customerId: string
  salesInvoiceId?: string | undefined
  notes?: string | undefined
  oldGoldItems: CreateOldGoldBuybackDto[]
}

export interface CreateDeliveryNoteDto {
  companyId: string
  branchId?: string | undefined
  customerId: string
  salesInvoiceId: string
  salesOrderId?: string | undefined
  status?: string | undefined
  deliveredBy?: string | undefined
  receivedByCustomerName?: string | undefined
  receivedByPhone?: string | undefined
  identityProofRef?: string | undefined
  notes?: string | undefined
}

export interface CreateStandaloneOldGoldReceiptDto {
  companyId: string
  branchId?: string | undefined
  customerId: string
  metalType?: 'GOLD' | 'PLATINUM' | 'SILVER' | 'DIAMOND' | undefined
  itemDescription: string
  grossWeight: number
  stoneWeight?: number | undefined
  netWeight: number
  purity: string
  fineWeight?: number | undefined
  ratePerGram: number
  meltingDeductionPercent?: number | undefined
  paymentStatus?: string | undefined
  notes?: string | undefined
  photos?: string[] | undefined
  warehouseId?: string | undefined
  idempotencyKey?: string | undefined
  buybackNumber?: string | undefined
}

export function normalizeProductMaterialCategory(product: {
  metalType?: string | null
  productType?: string | null
  category?: { name?: string | null } | null
}): string {
  const metalType = (product.metalType || '').toUpperCase().trim()
  const productType = (product.productType || '').toUpperCase().trim()
  const categoryName = (product.category?.name || '').toUpperCase().trim()

  if (metalType === 'DIAMOND' || productType === 'DIAMOND' || categoryName === 'DIAMOND' || categoryName === 'DIAMONDS') {
    return 'DIAMOND'
  }
  if (metalType === 'PLATINUM' || productType === 'PLATINUM' || categoryName === 'PLATINUM') {
    return 'PLATINUM'
  }
  if (metalType === 'SILVER' || productType === 'SILVER_BULLION' || categoryName === 'SILVER') {
    return 'SILVER'
  }
  if (metalType === 'GOLD' || productType === 'GOLD_BULLION' || categoryName === 'GOLD') {
    return 'GOLD'
  }
  if (['GEMSTONE', 'RAW_MATERIAL', 'CONSUMABLE'].includes(productType) || metalType === 'OTHER' || categoryName === 'OTHERS' || categoryName === 'OTHER') {
    return 'OTHER'
  }
  return 'OTHER'
}

export function validateProductCategoryMatch(
  category: string,
  product: { sku: string; name: string; metalType?: string | null; productType?: string | null; category?: { name?: string | null } | null }
): void {
  if (!category || category === 'NOT_SPECIFIED') {
    throw new BadRequestError('A specific material category (Gold, Silver, Platinum, Diamond, or Other) must be selected before linking a catalogue product.')
  }
  const normCat = normalizeProductMaterialCategory(product)
  if (normCat !== category.toUpperCase()) {
    throw new BadRequestError(
      `CATEGORY_PRODUCT_MISMATCH: Selected product '${product.sku} - ${product.name}' (${normCat}) does not match material category '${category}'.`
    )
  }
}

