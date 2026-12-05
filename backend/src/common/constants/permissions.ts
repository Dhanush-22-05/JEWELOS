export const ActionVerbs = {
  VIEW: 'VIEW',
  CREATE: 'CREATE',
  UPDATE: 'UPDATE',
  DELETE: 'DELETE',
  APPROVE: 'APPROVE',
  EXPORT: 'EXPORT',
  PRINT: 'PRINT',
  CANCEL: 'CANCEL',
  POST: 'POST',
  TRANSFER: 'TRANSFER',
  ADJUST: 'ADJUST',
} as const

export type ActionVerb = typeof ActionVerbs[keyof typeof ActionVerbs]

export const StandardPermissions = {
  // Users & Auth
  USERS_VIEW: 'users:view',
  USERS_CREATE: 'users:create',
  USERS_UPDATE: 'users:update',
  USERS_DELETE: 'users:delete',
  USERS_APPROVE: 'users:approve',

  // Companies & Branches
  COMPANIES_VIEW: 'companies:view',
  COMPANIES_UPDATE: 'companies:update',
  BRANCHES_VIEW: 'branches:view',
  BRANCHES_CREATE: 'branches:create',
  BRANCHES_UPDATE: 'branches:update',

  // Settings
  SETTINGS_VIEW: 'settings:view',
  SETTINGS_UPDATE: 'settings:update',

  // Customers
  CUSTOMERS_VIEW: 'customers:view',
  CUSTOMERS_CREATE: 'customers:create',
  CUSTOMERS_UPDATE: 'customers:update',
  CUSTOMERS_DELETE: 'customers:delete',
  CUSTOMERS_EXPORT: 'customers:export',

  // CRM offers and campaigns
  CAMPAIGNS_READ: 'campaigns:read',
  CAMPAIGNS_CREATE: 'campaigns:create',
  CAMPAIGNS_SEND: 'campaigns:send',
  CAMPAIGNS_EXPORT: 'campaigns:export',
  MARKETING_READ: 'marketing:read',
  MARKETING_MANAGE: 'marketing:manage',

  // Inventory & Tags
  INVENTORY_VIEW: 'inventory:view',
  INVENTORY_CREATE: 'inventory:create',
  INVENTORY_UPDATE: 'inventory:update',
  INVENTORY_DELETE: 'inventory:delete',
  INVENTORY_TRANSFER: 'inventory:transfer',
  INVENTORY_ADJUST: 'inventory:adjust',
  INVENTORY_APPROVE: 'inventory:approve',
  INVENTORY_EXPORT: 'inventory:export',
  INVENTORY_PRINT: 'inventory:print',

  // Gold & Precious Metals
  GOLD_VIEW: 'gold:view',
  GOLD_CREATE: 'gold:create',
  GOLD_UPDATE: 'gold:update',
  GOLD_ADJUST: 'gold:adjust',
  GOLD_TRANSFER: 'gold:transfer',

  // Metals & Rates (Phase 6)
  METALS_VIEW: 'metals:view',
  METALS_CREATE: 'metals:create',
  METALS_UPDATE: 'metals:update',
  METALS_DELETE: 'metals:delete',
  METALS_APPROVE: 'metals:approve',
  METALS_ISSUE: 'metals:issue',
  METALS_RECEIPT: 'metals:receipt',
  METALS_TRANSFER: 'metals:transfer',
  METALS_MELT: 'metals:melt',
  METALS_REFINE: 'metals:refine',
  METALS_ADJUST: 'metals:adjust',
  METALS_EXPORT: 'metals:export',
  METALS_PRINT: 'metals:print',

  METAL_RATES_VIEW: 'metal_rates:view',
  METAL_RATES_CREATE: 'metal_rates:create',
  METAL_RATES_UPDATE: 'metal_rates:update',
  METAL_RATES_APPROVE: 'metal_rates:approve',

  // Diamonds & Gemstones
  DIAMONDS_VIEW: 'diamonds:view',
  DIAMONDS_CREATE: 'diamonds:create',
  DIAMONDS_UPDATE: 'diamonds:update',
  DIAMONDS_TRANSFER: 'diamonds:transfer',
  DIAMONDS_DELETE: 'diamonds:delete',
  DIAMONDS_APPROVE: 'diamonds:approve',
  DIAMONDS_ISSUE: 'diamonds:issue',
  DIAMONDS_RETURN: 'diamonds:return',
  DIAMONDS_PRICING: 'diamonds:pricing',
  DIAMONDS_RECEIPT: 'diamonds:receipt',
  DIAMONDS_EXPORT: 'diamonds:export',
  DIAMONDS_PRINT: 'diamonds:print',
  DIAMONDS_MANAGE: 'diamonds:manage',

  GEMSTONES_VIEW: 'gemstones:view',
  GEMSTONES_CREATE: 'gemstones:create',
  GEMSTONES_UPDATE: 'gemstones:update',
  GEMSTONES_DELETE: 'gemstones:delete',
  GEMSTONES_APPROVE: 'gemstones:approve',
  GEMSTONES_ISSUE: 'gemstones:issue',
  GEMSTONES_TRANSFER: 'gemstones:transfer',
  GEMSTONES_RETURN: 'gemstones:return',
  GEMSTONES_PRICING: 'gemstones:pricing',
  GEMSTONES_RECEIPT: 'gemstones:receipt',
  GEMSTONES_EXPORT: 'gemstones:export',
  GEMSTONES_PRINT: 'gemstones:print',
  GEMSTONES_MANAGE: 'gemstones:manage',

  // Sales & POS
  SALES_VIEW: 'sales:view',
  SALES_CREATE: 'sales:create',
  SALES_UPDATE: 'sales:update',
  SALES_DELETE: 'sales:delete',
  SALES_CANCEL: 'sales:cancel',
  SALES_APPROVE: 'sales:approve',
  SALES_PRINT: 'sales:print',
  SALES_POST: 'sales:post',
  SALES_RETURN: 'sales:return',
  SALES_EXCHANGE: 'sales:exchange',
  SALES_PAYMENT: 'sales:payment',
  SALES_EXPORT: 'sales:export',

  // Purchases
  PURCHASES_VIEW: 'purchases:view',
  PURCHASES_CREATE: 'purchases:create',
  PURCHASES_UPDATE: 'purchases:update',
  PURCHASES_APPROVE: 'purchases:approve',
  PURCHASES_POST: 'purchases:post',

  // Manufacturing & Karigar
  MANUFACTURING_VIEW: 'manufacturing:view',
  MANUFACTURING_CREATE: 'manufacturing:create',
  MANUFACTURING_UPDATE: 'manufacturing:update',
  MANUFACTURING_APPROVE: 'manufacturing:approve',
  MANUFACTURING_POST: 'manufacturing:post',
  MANUFACTURING_DELETE: 'manufacturing:delete',
  MANUFACTURING_CANCEL: 'manufacturing:cancel',
  BOM_VIEW: 'bom:view',
  BOM_CREATE: 'bom:create',
  BOM_UPDATE: 'bom:update',
  BOM_DELETE: 'bom:delete',
  JOB_CARD_VIEW: 'job_card:view',
  JOB_CARD_CREATE: 'job_card:create',
  JOB_CARD_UPDATE: 'job_card:update',
  WORK_ORDER_VIEW: 'work_order:view',
  WORK_ORDER_CREATE: 'work_order:create',
  WORK_ORDER_UPDATE: 'work_order:update',
  PRODUCTION_ISSUE: 'production:issue',
  PRODUCTION_RETURN: 'production:return',
  PRODUCTION_OUTPUT: 'production:output',
  KARIGAR_VIEW: 'karigar:view',
  KARIGAR_CREATE: 'karigar:create',
  KARIGAR_UPDATE: 'karigar:update',
  KARIGAR_DELETE: 'karigar:delete',
  KARIGAR_MATERIAL_ISSUE: 'karigar:material_issue',
  KARIGAR_MATERIAL_RETURN: 'karigar:material_return',
  KARIGAR_SETTLEMENT: 'karigar:settlement',
  KARIGAR_PAYMENT: 'karigar:payment',
  KARIGAR_WASTAGE_APPROVE: 'karigar:wastage_approve',

  // Approvals & Authorization
  APPROVALS_VIEW: 'approvals:view',
  APPROVALS_CREATE: 'approvals:create',
  APPROVALS_APPROVE: 'approvals:approve',
  APPROVALS_REJECT: 'approvals:reject',

  // Accounting
  ACCOUNTING_VIEW: 'accounting:view',
  ACCOUNTING_CREATE: 'accounting:create',
  ACCOUNTING_UPDATE: 'accounting:update',
  ACCOUNTING_POST: 'accounting:post',
  ACCOUNTING_CANCEL: 'accounting:cancel',
  ACCOUNTING_EXPORT: 'accounting:export',

  // Audit & Security
  AUDIT_VIEW: 'audit:view',
  AUDIT_EXPORT: 'audit:export',
  SECURITY_VIEW: 'security:view',
  SECURITY_UPDATE: 'security:update',

  // Quality Control (QC)
  QC_VIEW: 'qc:view',
  QC_CREATE: 'qc:create',
  QC_UPDATE: 'qc:update',
  QC_DELETE: 'qc:delete',
  QC_CALIBRATE: 'qc:calibrate',
  // Human Resources
  HR_VIEW: 'hr:view',
  HR_CREATE: 'hr:create',
  HR_UPDATE: 'hr:update',
  HR_DELETE: 'hr:delete',
  HR_APPROVE: 'hr:approve',
  HR_EXPENSE_APPROVE: 'hr:expense_approve',
  HR_EXPENSE_REIMBURSE: 'hr:expense_reimburse',
  HR_PAYROLL_PROCESS: 'hr:payroll_process',
  HR_EXPORT: 'hr:export',

  // Design & CAD
  DESIGNS_VIEW: 'designs:view',
  DESIGNS_CREATE: 'designs:create',
  DESIGNS_UPDATE: 'designs:update',
  DESIGNS_DELETE: 'designs:delete',
  CAD_VIEW: 'cad:view',
  CAD_CREATE: 'cad:create',
  CAD_UPDATE: 'cad:update',
  CAD_DELETE: 'cad:delete',
  CAD_APPROVE: 'cad:approve',
  COLLECTIONS_VIEW: 'collections:view',
  COLLECTIONS_CREATE: 'collections:create',
  COLLECTIONS_UPDATE: 'collections:update',
  COLLECTIONS_DELETE: 'collections:delete',

  // Legacy Compatibility Constants
  LEGACY_CUSTOMERS_READ: 'CUSTOMERS_READ',
  LEGACY_TAGS_READ: 'TAGS_READ',
  LEGACY_WRITE: 'WRITE',
  LEGACY_DELETE: 'DELETE',
  LEGACY_OWNER: 'OWNER',
} as const
