-- Update PurchaseAuditLog branch FK to ON DELETE CASCADE (matching TaxRate) so branch teardown cascades safely
ALTER TABLE "PurchaseAuditLog" DROP CONSTRAINT IF EXISTS "PurchaseAuditLog_branchId_companyId_fkey";
ALTER TABLE "PurchaseAuditLog"
  ADD CONSTRAINT "PurchaseAuditLog_branchId_companyId_fkey"
  FOREIGN KEY ("branchId", "companyId")
  REFERENCES "Branch"("id", "companyId")
  ON DELETE CASCADE ON UPDATE CASCADE;
