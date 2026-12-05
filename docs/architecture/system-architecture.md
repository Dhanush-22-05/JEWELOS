# JewelOS System Architecture

JewelOS is structured as a decoupled, multi-tenant enterprise system designed for high reliability, strict tenant isolation, and responsive retail operations.

---

## 🏛️ 3-Tier Layered Architecture

```mermaid
flowchart TD
  subgraph Presentation ["Presentation Layer (Frontend)"]
    PWA["PWA Client (React 19 + Vite)"]
    Router["React Router 7"]
    TanStack["TanStack Query & State"]
    Tailwind["Tailwind CSS + shadcn/ui"]
  end

  subgraph API ["Application Layer (Backend)"]
    Express["Express 5 REST API (:3000)"]
    AuthGate["Auth & RBAC Middleware"]
    Services["Domain Services (HR, Sales, Metals, etc.)"]
    Repos["Prisma Repositories"]
  end

  subgraph Persistence ["Persistence Layer (Database)"]
    Prisma["Prisma ORM"]
    Postgres[("PostgreSQL 17 Relational DB")]
  end

  PWA --> Router
  Router --> TanStack
  TanStack -->|REST JSON + Bearer JWT| Express
  Express --> AuthGate
  AuthGate --> Services
  Services --> Repos
  Repos --> Prisma
  Prisma --> Postgres
```

---

## 🏢 Multi-Tenant Data Isolation

JewelOS uses a row-level tenant isolation model within a unified PostgreSQL database:
1. **Company Scope**: Every operational record belongs to a `companyId`.
2. **Branch Scope**: Every inventory item, transaction, and localized master record belongs to a `branchId`.
3. **Tenant Resolution**: The user's active company and branch memberships are resolved upon login and embedded into the authenticated session token.
4. **Middleware Enforcement**: The `requireAuth` and `requirePermission` middlewares guarantee that cross-tenant queries cannot read or write data outside the authorized tenant boundary.

---

## 🔑 Technical Identity Architecture

JewelOS enforces pure technical identity:
- Records use database-generated primary keys (`CUID`/`UUID`) for internal references and relational integrity.
- **Human/Business Codes Eliminated**: Obsolete secondary business codes (such as `employeeCode`, `customerNo`, `supplierCode`, `productCode`, `warehouseCode`) have been removed from the application and database.
- Users interact directly with meaningful names, phone numbers, email addresses, and dates.
- Barcode/QR physical scanning utilizes the industry-standard **Stock Keeping Unit (SKU)**.

