# JewelOS — Enterprise Jewelry ERP

JewelOS is a comprehensive, production-grade enterprise resource planning (ERP) platform designed specifically for the jewelry industry, including retail showrooms, bullion management, manufacturing workshops (karigars), gemstone tracking, multi-branch operations, and compliance.

---

## 🏛️ Repository Layout

```
D:\JEWELOS\
├── docs\                     # Shared & project-wide documentation
│   ├── architecture\         # High-level architecture & canonical module order
│   ├── requirements\         # Business domain specifications
│   ├── roadmap\              # Project status and implementation roadmap
│   ├── project-reports\      # Audits, verification reports & executive summaries
│   └── security\             # Project-wide security principles
├── frontend\                 # Modern React 19 + TypeScript + Vite + Tailwind PWA
│   ├── docs\                 # Frontend-specific documentation
│   │   ├── architecture\     # Component architecture, routing & navigation
│   │   ├── ui\               # Design system, shadcn/ui & accessibility
│   │   ├── testing\          # Vitest & Testing Library guides
│   │   └── deployment\       # Vite build, PWA manifest & service worker
│   └── src\                  # React application source code
├── backend\                  # Express 5 + TypeScript + Prisma + PostgreSQL
│   ├── docs\                 # Backend-specific documentation
│   │   ├── architecture\     # Service-repository pattern & middleware
│   │   ├── api\              # REST API contracts & standard envelopes
│   │   ├── database\         # PostgreSQL schema & entity relationships
│   │   ├── testing\          # Test runner, E2E suites & assertions
│   │   ├── security\         # RBAC, tenant isolation & rate limiting
│   │   ├── migrations\       # Prisma migrations, cutover & audit logs
│   │   └── archive\          # Historical reports & legacy logs
│   ├── prisma\               # Schema and migration history
│   └── src\                  # Express backend application source code
```

---

## 🧭 Canonical Navigation & ERP Modules

JewelOS strictly enforces a 25-module canonical hierarchy. The **left sidebar** is the single source of truth for navigation across all pages:

1. **Dashboard** (`/dashboard`)
2. **Human Resources** (`/hr`)
3. **CRM & Customers** (`/crm`)
4. **Sales** (`/sales`)
5. **Inventory** (`/inventory`)
6. **Gold & Precious Metals** (`/metals`)
7. **Diamond & Gemstones** (`/stones`)
8. **Manufacturing** (`/manufacturing`)
9. **Karigar / Artisan** (`/karigars`)
10. **Design & CAD** (`/designs`)
11. **Repair & Service** (`/repairs`)
12. **Purchase** (`/purchases`)
13. **Suppliers** (`/suppliers`)
14. **Stores & Warehouses** (`/stores`)
15. **Accounts & Finance** (`/accounting`)
16. **Billing & POS** (`/pos`)
17. **Marketing** (`/marketing`)
18. **Logistics & Delivery** (`/logistics`)
19. **Quality Control** (`/qc`)
20. **Reports & Analytics** (`/reports`)
21. **Branch Management** (`/branches`)
22. **Notifications** (`/notifications`)
23. **Administration** (`/admin`)
24. **Settings** (`/settings`)
25. **Developer / System** (`/system`)

---

## 🚀 Quick Start

### 1. Backend (Node.js + Express + Prisma)
```bash
cd backend
npm install
npx prisma generate
npm run dev
```
- Server starts on `http://127.0.0.1:3000`
- Health check: `http://127.0.0.1:3000/health`
- Database health: `http://127.0.0.1:3000/health/db`

### 2. Frontend (React 19 + Vite)
```bash
cd frontend
npm install
npm run dev
```
- App runs on `http://localhost:5173`

---

## 📚 Documentation Index

- **Shared / Project-Wide**: [docs/README.md](docs/README.md)
  - [System Architecture](docs/architecture/system-architecture.md)
  - [Canonical Modules](docs/architecture/modules-canonical-order.md)
  - [Project Analysis Report](docs/project-reports/PROJECT_ANALYSIS_REPORT.md)
- **Frontend Documentation**: [frontend/docs/README.md](frontend/docs/README.md)
  - [Frontend Architecture](frontend/docs/architecture/frontend-architecture.md)
  - [Design System & UI](frontend/docs/ui/design-system.md)
  - [Testing Guide](frontend/docs/testing/frontend-testing-guide.md)
  - [PWA & Deployment](frontend/docs/deployment/pwa-and-build.md)
- **Backend Documentation**: [backend/docs/README.md](backend/docs/README.md)
  - [Backend Architecture](backend/docs/architecture/backend-architecture.md)
  - [REST API Specification](backend/docs/api/rest-api-specification.md)
  - [Database & Schema](backend/docs/database/postgresql-prisma-schema.md)
  - [RBAC & Tenant Isolation](backend/docs/security/rbac-and-tenant-isolation.md)
  - [Migration History](backend/docs/migrations/migration-history.md)

