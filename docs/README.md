# JewelOS — System Documentation Index

Welcome to the central documentation repository for JewelOS ERP.

This folder contains shared, architectural, and project-wide documentation. Specific documentation for frontend and backend subsystems is separated into their respective project folders to avoid mixing.

---

## 🗂️ Documentation Areas

### 1. Project-Wide & Architecture (`/docs`)
- **[System Architecture](architecture/system-architecture.md)**: High-level overview of the 3-tier architecture, data flow, and runtime stack.
- **[Canonical Module Order](architecture/modules-canonical-order.md)**: The authoritative 25-module hierarchy, sidebar navigation order, and sub-routes.
- **[Business Requirements](requirements/business-requirements.md)**: Domain-specific requirements for jewelry ERP (metals, diamonds, karigars, compliance).
- **[Roadmap & Milestones](roadmap/erp-roadmap.md)**: Development phases, current status, and forward-looking capabilities.
- **[Security Principles](security/project-security-principles.md)**: Tenant isolation, authentication, authorization, and auditability.
- **[Project Reports](project-reports/)**:
  - [Project Analysis Report](project-reports/PROJECT_ANALYSIS_REPORT.md): Comprehensive system analysis.
  - [Business-Code Removal Audit](project-reports/business-code-removal-audit.md): Complete audit and proof of business code removal.

---

### 2. Subsystem Documentation

| Subsystem | Documentation Path | Description |
|---|---|---|
| **Frontend** | [../../frontend/docs/README.md](../../frontend/docs/README.md) | React 19, Vite, Tailwind, UI Design System, Vitest testing, PWA deployment |
| **Backend** | [../../backend/docs/README.md](../../backend/docs/README.md) | Express 5, Prisma, PostgreSQL schema, REST API specification, RBAC, migrations |

---

## 📐 Canonical Navigation Standard

In JewelOS, the **left sidebar** is the exclusive and canonical navigation source across all pages. Upper/horizontal intra-page module tabs have been eliminated in favor of a cohesive, accessible sidebar navigation experience.

