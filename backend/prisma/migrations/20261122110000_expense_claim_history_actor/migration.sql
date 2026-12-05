ALTER TABLE "ExpenseClaimHistory"
  ADD CONSTRAINT "ExpenseClaimHistory_actorUserId_fkey"
  FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
