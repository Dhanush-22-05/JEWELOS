# JewelOS — Production Cutover Runbook

**Status:** READY FOR CONTROLLED CUTOVER
**Prepared:** 2026-10-05
**Rule:** No production SQL, no credential exposure, no schema changes, no server starts.

---

## Legend

- 🔴 MANUAL — you must perform this step (Supabase dashboard, server terminal, CDN panel)
- 🟢 LOCAL — safe to run in a local shell without touching production
- 🛑 ABORT — stop immediately if this condition is true; do not continue

---

## ABORT CONDITIONS

| ID | Stop if … |
|----|-----------|
| A1 | No confirmed, restorable production backup exists before §2 |
| A2 | Any read-only query in §3 returns unexpected results (missing table, wrong column type, missing role) |
| A3 | `prisma migrate status` shows an unapproved migration applied to production |
| A4 | Spring Boot does not start cleanly against the production DB URL |
| A5 | Any smoke-test step in §5 returns an unexpected HTTP status or data error |
| A6 | The §2b dry-run shows `WRITE`/`DELETE` in `Permission` with different descriptions than expected |
| A7 | Express is unreachable at its current URL before the frontend URL is changed |
| A8 | Any production table or column expected by Spring JPA entities is missing or has the wrong type |

---

## §1 — Pre-Cutover Backup Requirement

> 🔴 MANUAL

1. Open Supabase dashboard → **Database → Backups**.
2. Confirm a full logical backup taken within the last 24 hours is listed and downloadable.
3. Optionally trigger a manual backup and wait for completion.
4. Record the backup timestamp in your ops log.

🛑 **ABORT A1** if no confirmed backup exists.

---

## §2 — Read-Only Supabase Verification Queries

> 🔴 MANUAL — run in Supabase SQL editor; these are SELECT-only queries

```sql
-- 1. Confirm all 14 required tables exist (expect 14 rows)
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_name IN (
    'User','Company','Branch','Role','Permission','RolePermission',
    'UserCompanyMembership','UserBranchMembership','Customer','Tag',
    'SecurityAuditEvent','OnboardingInvite','OnboardingApplication',
    'OnboardingRateLimitWindow'
  )
ORDER BY table_name;

-- 2. Confirm Customer columns exist
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'Customer'
ORDER BY ordinal_position;

-- 3. Confirm OWNER, ADMIN, MANAGER roles exist (expect 3 rows)
SELECT code FROM "Role" WHERE code IN ('OWNER', 'ADMIN', 'MANAGER');

-- 4. Confirm customers:read permission exists (expect 1 row)
SELECT code FROM "Permission" WHERE code = 'customers:read';

-- 5. Dry-run: preview what the customer-permission migration would insert
SELECT r.code AS role_code, p.code AS perm_code
FROM "Role" r
CROSS JOIN (VALUES ('WRITE'), ('DELETE')) AS p(code)
WHERE r.code IN ('OWNER', 'ADMIN')
  AND NOT EXISTS (
    SELECT 1 FROM "RolePermission" rp
    WHERE rp."roleId" = r.id AND rp."permissionCode" = p.code
  );
-- If 0 rows: migration was already applied (idempotent re-run is safe).
-- If 4 rows: migration not yet applied; safe to apply.

-- 6. Confirm WRITE/DELETE codes do not already exist with different descriptions
SELECT code, description FROM "Permission" WHERE code IN ('WRITE', 'DELETE');
```

🛑 **ABORT A2** if table count is not 14, required roles are missing, or column types differ.
🛑 **ABORT A6** if WRITE/DELETE exist with descriptions different from those in the migration file.

---

## §3 — Customer-Permission Migration File to Review

> 🟢 LOCAL — inspect this file; do not apply until §2 queries pass

**File:** `backend/prisma/migrations/20261004200500_customer_mutation_permissions/migration.sql`

**What it does (data-only, no DDL):**
- Inserts `WRITE` and `DELETE` rows into `Permission` — `ON CONFLICT DO NOTHING` (idempotent).
- Inserts `RolePermission` rows linking OWNER and ADMIN to those codes — `ON CONFLICT DO NOTHING` (idempotent).
- Does NOT alter any table schema, RLS policy, or database-level GRANT/REVOKE.
- Does NOT change any User, session, or membership rows.

**To apply:**
> 🔴 MANUAL — paste file contents into Supabase SQL editor and run.
> OR use `npx prisma migrate deploy` with `DATABASE_URL` set only for that command (never commit or log the URL).

**Rollback SQL (prepare before applying; run in a transaction):**

```sql
BEGIN;
DELETE FROM "RolePermission"
WHERE "permissionCode" IN ('WRITE', 'DELETE')
  AND "roleId" IN (SELECT id FROM "Role" WHERE code IN ('OWNER', 'ADMIN'));
DELETE FROM "Permission" WHERE code IN ('WRITE', 'DELETE');
COMMIT;

-- Verify:
SELECT COUNT(*) FROM "Permission" WHERE code IN ('WRITE', 'DELETE');       -- expect 0
SELECT COUNT(*) FROM "RolePermission" WHERE "permissionCode" IN ('WRITE', 'DELETE'); -- expect 0
```

---

## §4 — Spring Boot Local Pre-Deployment Test

> 🟢 LOCAL — run against isolated local test DB, not production

```powershell
cmd /c "set JAVA_HOME=C:\Program Files\Java\jdk-25.0.2&& set PATH=C:\Program Files\Java\jdk-25.0.2\bin;%PATH%&& set ONBOARDING_TEST_DATABASE_URL=<local-test-url>&& cd spring-backend\jewelos-backend && .\mvnw.cmd test -q"
# Expect: 102 tests, 0 failures, 0 errors, 0 skipped
```

🛑 **ABORT** if any test fails before proceeding to production deployment.

---

## §5 — Spring Boot Smoke-Test Steps (Production Instance)

> 🔴 MANUAL — run after deploying Spring Boot to production, BEFORE switching frontend traffic
> Replace `<SPRING_URL>` with the production Spring Boot base URL (e.g. `https://api.example.com/api/v1`)

```powershell
# Step 1 — Login (enter credentials interactively; do not hard-code password)
$body = '{"email":"<owner-email>","password":"<password>"}'
$r = Invoke-RestMethod -Uri "<SPRING_URL>/auth/login" -Method POST `
     -Body $body -ContentType "application/json"
$token = $r.token
# Expect: token present; user object shows role OWNER

# Step 2 — Session restore
Invoke-RestMethod -Uri "<SPRING_URL>/auth/me" -Method GET `
     -Headers @{Authorization="Bearer $token"}
# Expect: 200, same user object

# Step 3 — Customer list
Invoke-RestMethod -Uri "<SPRING_URL>/customers" -Method GET `
     -Headers @{Authorization="Bearer $token"}
# Expect: 200, JSON array

# Step 4 — Tag list
Invoke-RestMethod -Uri "<SPRING_URL>/tags" -Method GET `
     -Headers @{Authorization="Bearer $token"}
# Expect: 200, JSON array
```

🛑 **ABORT A4/A5** on any unexpected status, startup exception, or data error.

---

## §6 — Frontend VITE_API_BASE_URL Change

> 🔴 MANUAL — do NOT change until §5 smoke tests pass

**Current value (Express):**
```
frontend/.env  →  VITE_API_BASE_URL=http://localhost:3000/api/v1
```

**Change required for cutover** — set in your deployment environment variable (CI/CD secret or hosting-platform config; **never commit** this value):

```
VITE_API_BASE_URL=https://<spring-boot-production-host>/api/v1
```

**Then rebuild and redeploy the frontend:**

```powershell
npm run build --prefix frontend
# Deploy the contents of frontend/dist to your static host
```

**Rollback:** revert the environment variable to the Express URL, rebuild, and redeploy. Express resumes serving traffic immediately.

---

## §7 — Notification Provider Configuration

The Supabase Auth admin API is required **only** for these two workflows:

| Workflow | Endpoint | Provider required |
|----------|----------|-------------------|
| Invite creation | `POST /api/v1/onboarding/invites` | Yes |
| Application approval | `POST /api/v1/onboarding/applications/:id/approve` | Yes |
| All other workflows (login, customers, tags, scanner, corrections, reviewer reads) | — | **No** |

> 🔴 MANUAL — inject into the Spring Boot production process environment; never in source files or committed config

```
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<service-role-key>
```

If onboarding is inactive at cutover time, provider configuration may be deferred. Invite and approval endpoints return HTTP 503 until configured; all other endpoints remain fully functional.

---

## §8 — Rollback Procedure

> 🔴 MANUAL — trigger if any ABORT condition fires after frontend traffic switches to Spring Boot

1. **Revert the frontend API target** to the Express URL, rebuild, and redeploy:
   ```
   VITE_API_BASE_URL=http://<express-production-host>/api/v1
   npm run build --prefix frontend
   # Redeploy frontend/dist
   ```
   Express resumes serving all traffic immediately.

2. **Do NOT revert the permission migration** unless customer mutations are also broken in Express. The migration is data-only; Express reads the same `Permission`/`RolePermission` tables. Execute §3 rollback SQL only if the permission codes themselves are causing a problem.

3. **Do NOT stop Spring Boot** until Express is confirmed serving traffic correctly.

4. Record the rollback reason in your ops log before further investigation.

---

## §9 — Post-Cutover Smoke Tests

> 🔴 MANUAL — run immediately after switching frontend to Spring Boot

Execute in order. Roll back at the first failure.

| # | Action | Expected result |
|---|--------|-----------------|
| 1 | Open app in browser | Page loads, no blank screen |
| 2 | Login with OWNER credentials | Token issued, dashboard loads |
| 3 | Refresh browser (session restore) | Still logged in, no 401 |
| 4 | Navigate to Customers | List loads from API, real data shown |
| 5 | Create a test customer | HTTP 201, customer appears in list |
| 6 | Update the test customer | HTTP 200, changes reflected |
| 7 | Deactivate the test customer | HTTP 200, customer marked inactive |
| 8 | Navigate to Tags | Tag list loads |
| 9 | Navigate to Scanner | Tag lookup returns a result |
| 10 | Login as MANAGER, attempt customer create | HTTP 403, permission error shown in UI |
| 11 | Logout | Session cleared, redirected to login |

If steps 5–7 return 403: the customer-permission migration (§3) was not applied or not yet active. Apply it and re-test.

---

## Remaining Limitations (Not Blockers for Controlled Cutover)

| Item | Action required before full decommission of Express |
|------|-----------------------------------------------------|
| No Supabase-compatible full backup restored locally | Operator verifies production schema via §2 queries |
| Provider-backed invite/approval not tested in production | Configure env vars in §7 and re-test onboarding |
| Pending Prisma migrations on production (status unknown) | Run `prisma migrate status` and review before `migrate deploy` |
| ERP prototype pages (mock-only, no schema) | Implement only after approved contracts and schema |
| Node operator CLI scripts (owner seeding, password reset) | Retain Express or port scripts separately |

---

*Production database: unchanged. Frontend API origin: unchanged. Express: running and available for rollback.*
