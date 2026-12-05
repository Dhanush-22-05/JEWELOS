# Stock Transfers

Stock transfers reuse the `StockTransfer`, `StockTransferItem`, `InventoryItem`, `StockBalance`, `InventoryLedger`, and `SecurityAuditEvent` models. There is no draft state in the current business workflow; a request enters `REQUESTED` and requires approval.

## Lifecycle

| State | Meaning | Allowed next states |
| --- | --- | --- |
| `REQUESTED` | Items are reserved at source and unavailable for sale. | `APPROVED`, `REJECTED`, `CANCELLED` |
| `APPROVED` | Approved and ready for dispatch; reservations remain at source. | `TRANSFERRED`, `CANCELLED` |
| `TRANSFERRED` | Dispatched/in transit; source on-hand is reduced and items remain unavailable. | `RECEIVED` |
| `RECEIVED` | Received at destination and available there. | Terminal |
| `REJECTED` | Request rejected; source reservations are released. | Terminal |
| `CANCELLED` | Pre-dispatch request cancelled; source reservations are released. | Terminal |

Dispatch is required before receipt. Rejection is limited to `REQUESTED`; cancellation is limited to pre-dispatch states and requires a reason. Completed or in-transit transfers cannot be cancelled through this workflow; corrections require a separate authorized inventory adjustment/reversal rather than rewriting ledger history.

## Inventory accounting

Requesting a transfer conditionally changes eligible source items from `IN_STOCK` to `RESERVED` and moves quantity from `quantityAvailable` to `quantityReserved`. Approval does not change inventory. Dispatch conditionally changes items to `TRANSFERRED`, removes reserved quantity and source on-hand/weight, and creates an immutable `TRANSFER_OUT` ledger event. Receipt changes the item warehouse/branch/location to the destination, returns it to `IN_STOCK`, adds destination balance, and creates `TRANSFER_IN`. Each transition and reasoned rejection/cancellation is recorded in `SecurityAuditEvent` in the same database transaction.

All mutations validate tenant, warehouse, location, status, and quantity in a serializable database transaction. Branch-scoped users must be authorized for the relevant source/destination branch; dispatch is source-scoped and receipt is destination-scoped.

## Notifications

Expected-arrival dates and overdue metrics are supported. The repository has no scheduled overdue-transfer worker or transfer notification integration, so overdue alerts are shown in the dashboard/list only; automated notifications are not sent.