# JewelOS Project-Wide Security Principles

---

## 🛡️ Foundational Security Tenets

### 1. Default-Deny Authorization
- Permissions are never inferred or defaulted to allow.
- Every API endpoint that handles business data requires both authentication (`requireAuth`) and fine-grained permission evaluation (`requirePermission`).

### 2. Strict Tenant Isolation
- Every relational query is scoped by the caller's authorized `companyId` and `branchId`.
- An operator belonging to Company A cannot read, query, or mutate records belonging to Company B, returning HTTP 403 or 404.

### 3. Protection of Financial & Personal Identifiers
- Passwords are hash-verified using bcrypt with appropriate salt rounds.
- Sensitive government identifiers (PAN, Aadhaar) are masked in general directory and list queries.
- Secret API keys are restricted to the `apikey` header and cryptographically validated.

### 4. Immutable Auditability
- Core operations (stock movements, security events, employee status changes, role updates) write irreversible append-only ledger entries.
- Stock movements are recorded in `InventoryLedger` with movement numbers, quantities, fine weights, and performer user IDs.

