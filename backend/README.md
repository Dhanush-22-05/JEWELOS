# JewelOS Backend (Express 5 + TypeScript + Prisma)

The JewelOS backend is an enterprise-grade RESTful API server implemented with Node.js, Express 5, TypeScript, Prisma ORM, and PostgreSQL. It enforces multi-tenant isolation, role-based access control (RBAC), fine metal weight calculations, and audit logging.

---

## 🏗️ Architecture Overview

The backend follows a layered service-repository pattern:
- **Routes / Controllers** (`src/**/*.routes.ts`, `src/**/*.controller.ts`): HTTP request parsing, status responses, permission gates.
- **Services** (`src/**/*.service.ts`): Business workflows, fine weight calculations, status transition guards, validation.
- **Repositories** (`src/**/*.repository.ts`): Data access layers interacting with PostgreSQL via Prisma Client.
- **Middleware** (`src/middleware/`): Authentication (`requireAuth`), Authorization (`requirePermission`), rate limiting, error handling.

---

## 🚀 Getting Started

### Prerequisites
- Node.js 20+
- PostgreSQL 17 running on `127.0.0.1:5432` with database `jewelos`

### Environment Configuration
Create or review `.env`:
```env
PORT=3000
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/jewelos?schema=public
JWT_SECRET=your-32-byte-secret-key-here
```

### Installation & Run
```bash
npm install
npx prisma generate
npm run dev
```

### Testing & Validation
```bash
npm run typecheck    # TypeScript strict check (tsc --noEmit)
npm test             # Run test suite (tsx --test src/**/*.test.ts)
npx prisma validate  # Validate schema
```

---

## 📚 Backend Documentation

All backend documentation is located in [docs/](docs/README.md):
- [Architecture](docs/architecture/backend-architecture.md): Service-repository pattern, middleware stack.
- [REST API Specification](docs/api/rest-api-specification.md): Envelopes, endpoints, error codes.
- [Database & Schema](docs/database/postgresql-prisma-schema.md): PostgreSQL schema, multi-tenancy, technical IDs.
- [Testing Guide](docs/testing/backend-testing-guide.md): Unit and integration testing patterns.
- [RBAC & Security](docs/security/rbac-and-tenant-isolation.md): Permissions, tenant scopes.
- [Migration History](docs/migrations/migration-history.md): Prisma migrations log.
- [Migration Audit](docs/migrations/MIGRATION_AUDIT.md): Legacy migration audit report.
- [Cutover Runbook](docs/migrations/CUTOVER_RUNBOOK.md): Production cutover runbook.

