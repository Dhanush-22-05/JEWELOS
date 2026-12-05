WITH wastage_fine_weights AS (
  SELECT
    wastage."id",
    issue."fineWeight" AS "issueFineWeight",
    COALESCE(SUM(movement."fineWeight" - movement."recoverableScrapFineWeight")
      FILTER (WHERE movement."movementType" = 'RETURN'), 0) AS "returnedFineWeight",
    COALESCE(SUM(movement."recoverableScrapFineWeight")
      FILTER (WHERE movement."movementType" = 'RETURN'), 0) AS "recoverableScrapFineWeight",
    wastage."allowableLossWeight",
    wastage."expectedMaterialWeight"
  FROM "ArtisanWastageRecord" AS wastage
  JOIN "KarigarMaterialMovement" AS issue
    ON issue."id" = wastage."issueMovementId"
  LEFT JOIN "KarigarMaterialMovement" AS movement
    ON movement."issueMovementId" = issue."id"
   AND movement."movementType" = 'RETURN'
  WHERE wastage."issueFineWeight" IS NULL
  GROUP BY wastage."id", issue."fineWeight"
)
UPDATE "ArtisanWastageRecord" AS wastage
SET
  "issueFineWeight" = computed."issueFineWeight",
  "returnedFineWeight" = computed."returnedFineWeight",
  "recoverableScrapFineWeight" = computed."recoverableScrapFineWeight",
  "actualLossFineWeight" = GREATEST(
    computed."issueFineWeight" - computed."returnedFineWeight" - computed."recoverableScrapFineWeight",
    0
  ),
  "allowableLossFineWeight" = GREATEST(
    computed."allowableLossWeight" * computed."issueFineWeight"
      / NULLIF(computed."expectedMaterialWeight", 0),
    0
  ),
  "excessLossFineWeight" = GREATEST(
    computed."issueFineWeight" - computed."returnedFineWeight" - computed."recoverableScrapFineWeight"
      - computed."allowableLossWeight" * computed."issueFineWeight"
      / NULLIF(computed."expectedMaterialWeight", 0),
    0
  ),
  "approvalStatus" = CASE
    WHEN wastage."approvalStatus" = 'APPROVED'
      AND computed."issueFineWeight" - computed."returnedFineWeight" - computed."recoverableScrapFineWeight"
        - computed."allowableLossWeight" * computed."issueFineWeight"
        / NULLIF(computed."expectedMaterialWeight", 0) > 0
    THEN 'RECOVERY_REQUIRED'
    ELSE wastage."approvalStatus"
  END
FROM wastage_fine_weights AS computed
WHERE wastage."id" = computed."id";
