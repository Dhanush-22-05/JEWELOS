# JewelOS RBAC & Tenant Isolation

---

## 🔐 Role-Based Access Control (RBAC)

JewelOS uses a granular permission matrix defined in `backend/src/auth/permissions.ts`.

### 1. Action Verbs
- `READ`: View records within tenant scope.
- `WRITE`: Create or modify existing records.
- `DELETE`: Deactivate or remove records.
- `APPROVE`: Authorize workflows (leave, purchase orders, BOMs, discounts).
- `REJECT`: Deny pending approvals.
- `TRANSFER`: Initiate inter-branch or inter-warehouse stock movements.
- `ADJUST`: Modify stock quantities or metal balances with documented reasons.
- `SETTLE`: Perform financial transactions or karigar wage reconciliations.
- `EXPORT`: Download reports or CSV data.
- `IMPORT`: Batch ingest records.
- `ADMIN`: Manage system configuration, roles, and branch assignments.

### 2. Standard Roles
- **OWNER**: Global organizational tenant permissions across all branches.
- **ADMIN**: Branch-wide administrative privileges.
- **MANAGER**: Operational oversight and approvals.
- **CASHIER**: Billing, POS, and customer intake.
- **KARIGAR**: Workshop artisan tracking.

---

## 🛡️ Middleware Implementation

### `requireAuth` (`src/middleware/require-auth.ts`)
1. Extracts Bearer token from `Authorization` header.
2. Validates cryptographic signature using `JWT_SECRET`.
3. Verifies token expiration (`exp`) and token version (`tokenVersion`) against database.
4. Attaches `req.user` payload with user ID, email, active company ID, and active branch ID.

### `requirePermission` (`src/middleware/authorization.ts`)
1. Intercepts incoming request.
2. Evaluates the caller's active memberships and role permissions.
3. If the requested permission (e.g. `departments:write`) is not granted, immediately halts execution with **HTTP 403 Forbidden**.
4. Enforces that company and branch parameters in request parameters, query, or body match the authorized tenant boundary.

