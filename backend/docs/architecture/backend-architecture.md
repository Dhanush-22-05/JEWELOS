# JewelOS Backend Architecture

The JewelOS backend is implemented in Node.js with Express 5 and TypeScript, structured around a clean, domain-driven layered architecture.

---

## 🏛️ Layered Pattern

```mermaid
flowchart TD
  Client["Client Request (PWA / Mobile / API)"]
  Router["Express Router (/api/v1/...)"]
  AuthMiddleware["requireAuth & requirePermission Middleware"]
  Controller["Controller (Input Parsing, DTO Validation)"]
  Service["Service (Business Logic, Math, Invariants)"]
  Repository["Repository (Prisma Data Access)"]
  Postgres[("PostgreSQL 17 Database")]

  Client --> Router
  Router --> AuthMiddleware
  AuthMiddleware --> Controller
  Controller --> Service
  Service --> Repository
  Repository --> Postgres
```

### 1. Controllers (`src/**/*.controller.ts`)
- Parse and validate HTTP inputs.
- Reject malformed data early using custom validators or schemas.
- Invoke the appropriate domain service method.
- Return structured envelopes using `createSuccessResponse(res, data)`.

### 2. Services (`src/**/*.service.ts`)
- Encapsulate all business rules and domain logic.
- Perform high-precision financial and metal math using `Prisma.Decimal`.
- Check status transitions (e.g. order draft -> confirmed -> invoiced).
- Throw typed errors (`AppError`, `NotFoundError`, `BadRequestError`, `ForbiddenError`).

### 3. Repositories (`src/**/*.repository.ts`)
- Interacts exclusively with PostgreSQL via Prisma Client.
- Applies tenant scoping (`companyId`, `branchId`) to all queries.
- Manages database transactions (`prisma.$transaction`) for multi-step mutations.

