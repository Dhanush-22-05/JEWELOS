# JewelOS Backend Documentation

This directory contains technical documentation for the JewelOS backend services, built with Express 5, TypeScript, Prisma ORM, and PostgreSQL 17.

---

## 📑 Contents

1. **[Architecture](architecture/backend-architecture.md)**:
   - Layered service-repository pattern
   - Controller dispatch and response envelopes
   - Error handling and logging middleware
2. **[REST API Specification](api/rest-api-specification.md)**:
   - Standard response envelopes (`createSuccessResponse`, `createErrorResponse`)
   - HTTP status code conventions
   - Summary of `/api/v1/` route modules
3. **[Database & Schema](database/postgresql-prisma-schema.md)**:
   - PostgreSQL physical table models
   - Multi-tenant foreign key hierarchies (`companyId`, `branchId`)
   - Technical identity & removal of business codes
4. **[Testing Guide](testing/backend-testing-guide.md)**:
   - Node test runner & tsx execution
   - Unit tests, mock repositories, and isolated Postgres integration tests
5. **[Security & RBAC](security/rbac-and-tenant-isolation.md)**:
   - Permission action verbs and resource codes
   - `requireAuth` and `requirePermission` middleware
   - Tenant boundary enforcement
6. **[Migrations](migrations/migration-history.md)**:
   - Complete Prisma migration log (17 applied migrations)
   - [Migration Audit (Legacy)](migrations/MIGRATION_AUDIT.md)
   - [Production Cutover Runbook](migrations/CUTOVER_RUNBOOK.md)
7. **[Archive](archive/)**:
   - Historical reports and automated upgrade traces

