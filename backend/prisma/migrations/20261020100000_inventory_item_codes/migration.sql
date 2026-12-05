CREATE TABLE "InventoryItemCodeCounter" (
  "companyId" TEXT NOT NULL,
  "prefix" TEXT NOT NULL,
  "lastValue" INTEGER NOT NULL DEFAULT 0,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "InventoryItemCodeCounter_pkey" PRIMARY KEY ("companyId", "prefix"),
  CONSTRAINT "InventoryItemCodeCounter_companyId_fkey"
    FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "InventoryItemCodeReservation" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "itemCode" TEXT NOT NULL,
  "prefix" TEXT NOT NULL,
  "reservedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "consumedAt" TIMESTAMP(3),
  CONSTRAINT "InventoryItemCodeReservation_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "InventoryItemCodeReservation_companyId_fkey"
    FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "InventoryItemCodeReservation_companyId_itemCode_key"
  ON "InventoryItemCodeReservation"("companyId", "itemCode");
CREATE INDEX "InventoryItemCodeReservation_companyId_consumedAt_idx"
  ON "InventoryItemCodeReservation"("companyId", "consumedAt");

CREATE UNIQUE INDEX "InventoryItem_companyId_itemCode_key"
  ON "InventoryItem"("companyId", "itemCode");

INSERT INTO "InventoryItemCodeCounter" ("companyId", "prefix", "lastValue", "updatedAt")
SELECT "companyId", prefix, MAX(suffix)::INTEGER, CURRENT_TIMESTAMP
FROM (
  SELECT "companyId", "itemCode", split_part("itemCode", '-', 1) AS prefix,
         substring("itemCode" from '[0-9]+$') AS suffix
  FROM "InventoryItem"
  WHERE "itemCode" ~ '^(JWL|RNG|NKL|BGL|CHN|EAR|BRC|PND|ANK|MGS|NSP|TOR|CNI|GBL|SBL|PBL|DMD|GEM|RMT|CNS|OTH)-[0-9]{6,}$'
) existing
GROUP BY "companyId", prefix;
