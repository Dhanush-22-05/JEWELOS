## User Input

> Perform the user's requested comprehensive audit and repair of the existing JewelOS Manufacturing module, described in the attached pasted specification. Workspace: D:\JEWELOS. Maintain React + Node/Express/TypeScript + Prisma + PostgreSQL; do not introduce new architecture/frameworks. Work only on Manufacturing and the minimum directly related integration surfaces (inventory, products, employees, metals, accounting) needed to fix verified manufacturing bugs. Preserve user/business data; never perform production database cleanup or destructive data operations. First inspect the implementation and tests, then implement prioritized fixes directly, with tests. Do not merely produce an audit/plan. Do not create planning markdown files unless explicitly necessary/requested. Keep changes surgical; don't invent unsupported approval/workflow states or migrations without evidence. Validate with focused frontend/backend tests/typecheck. Report concrete audit findings, fixes, files changed, tests/results, and any unimplemented scope/blockers honestly. Stop when you have fixed and validated all concrete issues you can safely establish from code/tests; do not claim the entire aspirational spec is complete if it exceeds verified implementation.

**Project started**: 2026-11-02T07:47:03Z

## Tasks

### Phase: Analysis
- ⏳ t1 [architect] Analyze Manufacturing code paths, integration contracts, and existing tests for concrete defects

### Phase: Test Strategy
- ⏳ t2 [teamlead] Define focused regression-validation scope and evidence criteria [deps: t1]

### Phase: Backend Repair
- ⏳ t3 [backend] Audit and repair verified Manufacturing backend and direct data integrations [deps: t1, t2]

### Phase: Frontend Repair
- ⏳ t4 [frontend] Audit and repair Manufacturing UI and verified backend integration gaps [deps: t3, t2]

### Phase: Smoke Test
- ⏳ t5 [architect] Verify focused build/typecheck and startup where safe [deps: t3, t4]

### Phase: Runtime Validation
- ⏳ t6 [tester] Run focused Manufacturing regression tests and report evidence [deps: t5]

### Phase: Conformance Review
- ⏳ t7 [teamlead] Review test evidence and remaining scope against user constraints [deps: t6, t2]
