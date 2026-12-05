# JewelOS REST API Specification

---

## 📬 Standard Response Envelopes

All JewelOS API responses adhere to a consistent JSON structure.

### Success Envelope
```json
{
  "status": "success",
  "data": { ... },
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 100
  }
}
```

### Error Envelope
```json
{
  "status": "error",
  "message": "Resource not found or inaccessible in current tenant context",
  "code": "NOT_FOUND",
  "details": null
}
```

---

## 🚦 Common HTTP Status Codes

- `200 OK`: Request succeeded.
- `201 Created`: Resource created successfully.
- `400 Bad Request`: Validation failure or domain rule violation.
- `401 Unauthorized`: Missing, expired, or invalid JWT Bearer token.
- `403 Forbidden`: Authenticated user lacks required permission or tenant scope.
- `404 Not Found`: Entity does not exist within the tenant scope.
- `409 Conflict`: Unique constraint violation or state transition conflict.
- `500 Internal Server Error`: Unhandled application exception.

---

## 🌐 Core API Routes (`/api/v1`)

| Module | Route Prefix | Description |
|---|---|---|
| **Auth** | `/api/v1/auth` | Login, current user `/me`, session token refresh |
| **HR** | `/api/v1/departments`, `/api/v1/designations`, `/api/v1/employees`, `/api/v1/hr/*` | Department, designation, employee lifecycle, attendance, payroll |
| **CRM** | `/api/v1/customers` | Customer CRUD and profile directory |
| **Sales** | `/api/v1/sales` | Quotations, sales orders, invoices |
| **Inventory** | `/api/v1/inventory` | Receipts, issues, transfers, adjustments, SKU lookups |
| **Metals** | `/api/v1/metals` | Gold rates, purity masters, metal ledger |
| **Stones** | `/api/v1/stones` | Diamond 4Cs, certifications, pricing calculation |
| **Manufacturing**| `/api/v1/manufacturing`| Bill of materials (BOM), production orders |
| **Purchases** | `/api/v1/purchases` | Vendor purchase orders and receipts |
| **Suppliers** | `/api/v1/suppliers` | Supplier master management |
| **Warehouses** | `/api/v1/warehouses` | Storage locations, vaults, bins |
| **Settings** | `/api/v1/settings` | Company settings, daily gold rates |

