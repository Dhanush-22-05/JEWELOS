# Fine-Weight Artisan Wastage

Reconcile artisan wastage in fine-weight units and route approved recovery through the existing inventory ledger.

## What Happened

In JewelOS task `artisan-wastage-followup`, return quantities, recoverable scrap, and purity conversion had to be reconciled without introducing a second inventory ledger or monetary deduction. Reconciliation was made idempotent on a fully returned issue, with recovery approval and audit evidence kept separate from settlement. Historical records without explicit fine-weight fields remain unknown rather than being inferred from gross weight.

## Takeaway

Use the shared inventory purity conversion for issue, returned material, and recoverable scrap; subtract recoverable scrap once from returned fine weight. Trigger final reconciliation only when the issue is fully returned. Any recovery must be approval-gated and posted to the existing inventory ledger, with no invented monetary rate or settlement deduction.

## History

- 2026-11-04 (JewelOS/artisan-wastage-followup): initial
