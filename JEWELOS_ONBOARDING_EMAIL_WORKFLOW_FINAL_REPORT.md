# JewelOS HR — Email Deliverability & Dual Onboarding/Correction Workflow Final Report

**Date:** October 13, 2026  
**Application:** JewelOS Enterprise Jewelry ERP  
**Project Path:** `D:\JEWELOS`  
**Subsystems Audited & Hardened:** Node.js/Express Backend (`D:\JEWELOS\backend`), React/TypeScript Frontend (`D:\JEWELOS\frontend`)  
**Strict Safety Constraint:** `D:\JEWELOS\spring-backend` untouched. No database drops, resets, or data loss.

---

## Executive Summary

This comprehensive audit, hardening, and verification phase successfully resolved critical deliverability and workflow architectural challenges in the JewelOS employee onboarding system:

1. **Email Deliverability & Spam Mitigation**: Identified root causes for Gmail categorizing invitation and OTP emails into Spam (localhost URLs in message bodies, sender header mismatches, missing transactional headers, and SPF/DKIM alignment gaps). Implemented production URL safeguards, transactional message headers, and standardized sender formatting.
2. **Dual-Workflow Architecture (Google Form + JewelOS Candidate Portal)**: Clarified architectural roles. Google Form serves as an external onboarding survey/intake link (single consistent URL), while the internal JewelOS Candidate Portal manages identity OTP verification, secure password creation, bank details, and multi-round document verification.
3. **Multi-Round Document Correction System**: Added database schema fields (`correctionRound`, `googleFormSubmitted`, `googleFormResponseId`, `googleFormSubmittedAt`), backend routes, controllers, services, and frontend workspaces supporting unlimited review-and-correction rounds. Rejection requires mandatory feedback, flags the candidate portal with round-specific instructions, allows targeted re-upload of rejected files only, and transitions to `RESUBMITTED` upon candidate submission.
4. **Verification & Regression Testing**: Executed 214/214 backend unit/integration/E2E tests (`0 failures`), 37/37 frontend unit tests (`0 failures`), and achieved a flawless production build (`tsc -b && vite build`).

---

## 1. Root-Cause Analysis: Gmail Spam Placement & Deliverability Gaps

### 1.1 The Localhost URL Trap
* **Root Cause**: In invitation emails, the generated portal link defaulted to `http://localhost:3000/onboarding/<token>` whenever `PUBLIC_APP_URL` or `APP_BASE_URL` was unset or defaulted to local development URLs.
* **Spam Filter Impact**: Modern spam filters (Google Spam Engine, SpamAssassin, Microsoft Defender) aggressively penalize transactional emails that contain non-routable loopback addresses (`localhost`, `127.0.0.1`, RFC 1918 private IPs) in hyperlink targets or anchors. This triggers high-probability phishing and suspicious-link penalties.
* **Resolution Implemented**:
  * Added `isLocalhostUrl()` detection utility.
  * In `getAppBaseUrl()`, loopback URLs are strictly rejected when `NODE_ENV === 'production'`, falling back to configured public domains (`https://app.jewelos.com`).
  * In `sendEmailInvitation()`, an explicit production safeguard blocks dispatch if the generated candidate link contains `localhost`, returning an immediate diagnostic failure.

### 1.2 Header Alignment & Sender Reputation
* **Root Cause**: Invitation emails previously used inconsistent sender addresses or mismatched `From` vs. authenticated SMTP user.
* **Resolution Implemented**:
  * Standardized `From` header across all email flows: `JewelOS HR <jeweloshr144@gmail.com>`.
  * Configured `replyTo: 'jeweloshr144@gmail.com'`.
  * Added transactional tracking headers to distinguish automated business communications:
    * `X-JewelOS-Onboarding: 'true'`
    * `X-Entity-Ref-ID: <token>`
    * `X-JewelOS-OTP: <type>` (for OTP dispatches)
    * `X-Auto-Response-Suppress: 'All'` (prevents auto-replies / out-of-office loops)

### 1.3 Provider Acceptance vs. Recipient Inbox Placement
* **Crucial Distinction**: An SMTP response code of `250 2.0.0 OK (queued for delivery)` indicates only that the intermediate relay (e.g., Google Mail Transfer Agent) accepted the message envelope. It **does NOT** guarantee recipient inbox placement.
* **Delivery Status Taxonomy**:
  * `SENT`: Confirmed provider acceptance via SMTP `250 OK` or API `200/201`.
  * `FAILED`: Handshake failed, credentials invalid, recipient malformed, or rejected at SMTP stage.
  * `NOT_CONFIGURED`: Sender credentials absent or internal placeholder email (`@jewelos.internal`) detected.
  * *Audit logs explicitly state: "Accepted by SMTP provider (250 OK); delivery to inbox subject to recipient spam filtering and domain reputation."*

### 1.4 Production Domain Authentication (SPF, DKIM, DMARC Guidance)
When transitioning from the `@gmail.com` relay to a custom corporate sending domain (e.g., `@jewelos.com`):
* **SPF (Sender Policy Framework)**: Add TXT record on sending domain:  
  `v=spf1 include:_spf.google.com ~all` (or include your ESP provider, e.g., `include:sendgrid.net`).
* **DKIM (DomainKeys Identified Mail)**: Generate a 2048-bit DKIM key pair via Google Workspace Admin Console or DNS provider, publishing the public key at `<selector>._domainkey.jewelos.com`.
* **DMARC (Domain-based Message Authentication, Reporting, and Conformance)**: Add TXT record at `_dmarc.jewelos.com`:  
  `v=DMARC1; p=quarantine; rua=mailto:dmarc-reports@jewelos.com; pct=100; adkim=r; aspf=r`.

---

## 2. Dual-Workflow Architecture: Google Form vs. JewelOS Portal

| Capability / Attribute | External Google Form | JewelOS Candidate Portal |
| :--- | :--- | :--- |
| **Primary Purpose** | Candidate general intake / background survey | Identity verification, document collection, bank account setup |
| **Authentication** | None (public link) or Google account sign-in | Cryptographic token-based URL (`/onboarding/:token`), Email/Phone OTP |
| **Document Upload Verification** | File attachments in Drive (no automated review) | Structured upload for 6 required docs with strict size/MIME validation |
| **Correction / Re-upload Flow** | **LACKS per-candidate access control or re-upload locking** | **Native multi-round correction engine** with document-level feedback |
| **Data Security & Encryption** | Stored in Google Workspace Drive / Sheet | Stored in private storage, database AES encryption for bank numbers |
| **Submission State Tracking** | Tracked via `googleFormSubmitted`, `googleFormResponseId` | Tracked via `EmployeeOnboarding.status` (`SUBMITTED`, `VERIFIED`, etc.) |

### Why Google Form Link Must Remain Static
Google Form URLs do not support dynamic generation per candidate or programmatic version control without custom Google Workspace Apps Script setups. JewelOS therefore preserves a single immutable `EMPLOYEE_GOOGLE_FORM_URL` across all invitation dispatches and correction rounds.

### Independence of Verification State
* Candidate upload in the JewelOS Portal is **NOT** treated as proof of Google Form submission.
* Submission of the Google Form is **NOT** treated as proof of document upload or verification.
* Both are tracked and displayed independently in the HR Workspace.

---

## 3. Multi-Round Document Correction Architecture

### 3.1 Lifecycle State Machine

```
[ONBOARDING_INVITED] 
       │ (Candidate enters portal)
       ▼
[CONTACT_VERIFIED] 
       │ (Documents uploaded, bank details entered)
       ▼
[SUBMITTED] 
       │ (HR Manager Review)
       ├──────────────────────────────────────────────┐
       │ (All 6 Docs Approved)                        │ (>= 1 Doc Rejected with Reason)
       ▼                                              ▼
[VERIFIED]                                    [CORRECTION_REQUIRED] (Round N+1)
       │ (HR clicks Hire)                             │ (Candidate portal reopened)
       ▼                                              ▼
    [HIRED]                                   [CORRECTIONS_IN_PROGRESS]
                                                      │ (All rejected docs replaced)
                                                      ▼
                                                [RESUBMITTED] (Editing locked, awaiting HR)
                                                      │
                                                      └──> (Back to HR Review)
```

### 3.2 Database Schema Additions (Additive & Safe)
Migration: `20261013221000_add_onboarding_google_form_and_correction_round`
* `EmployeeOnboarding.googleFormSubmitted` (`Boolean`, default: `false`)
* `EmployeeOnboarding.googleFormResponseId` (`String?`)
* `EmployeeOnboarding.googleFormSubmittedAt` (`DateTime?`)
* `EmployeeOnboarding.correctionRound` (`Int`, default: `0`)
* `OnboardingDocument.correctionRound` (`Int?`, default: `0`)
* Index: `@@index([companyId, googleFormSubmitted])`

### 3.3 Rejection & Correction Enforcement
* **Mandatory Rejection Reason**: Calling `verifyDocument` with `action: 'REJECT'` strictly requires a non-empty `rejectionReason`. Attempting to reject without a reason throws `BadRequestError (400)`.
* **Version Stamping**: When a rejected document is re-uploaded:
  * Previous document is marked `isLatest: false` and retained for audit history.
  * New document is created with `version: prevVersion + 1`, `correctionRound: record.correctionRound`, and status `PENDING_VERIFICATION`.
* **Preservation of Approved Files**: Documents previously marked `APPROVED` are retained as `APPROVED` with `isLatest: true`. The candidate is never forced to re-upload already verified documents.
* **Resubmission Barrier**: `submitCorrections` validates that **no document remains in `REJECTED` state** and that all 6 required document types are present as `isLatest: true`. If any rejected document is missing, it throws `BadRequestError`.
* **State Locking**: Calling `submitCorrections` transitions status to `RESUBMITTED`. The candidate portal locks document editing and displays a status banner: *"Corrections Resubmitted — Awaiting HR Review"*.

---

## 4. API Endpoints Reference

### Candidate Endpoints (`/api/v1/onboarding`)
* `GET /api/v1/onboarding/:token` — Retrieve candidate onboarding profile, document status, Google Form link, and current correction round.
* `POST /api/v1/onboarding/:token/send-email-otp` — Request 6-digit email OTP (rate-limited, 60s cooldown).
* `POST /api/v1/onboarding/:token/verify-email-otp` — Verify email OTP.
* `POST /api/v1/onboarding/:token/send-phone-otp` — Request 6-digit phone OTP.
* `POST /api/v1/onboarding/:token/verify-phone-otp` — Verify phone OTP.
* `PUT /api/v1/onboarding/:token/profile` — Update candidate profile & set portal password.
* `POST /api/v1/onboarding/:token/documents` — Upload or replace verification document (enforces size & MIME limits).
* `PUT /api/v1/onboarding/:token/bank-details` — Save bank account details (AES masked in responses).
* `POST /api/v1/onboarding/:token/submit` — Initial submission for HR review.
* `POST /api/v1/onboarding/:token/submit-corrections` — Submit corrections after re-uploading rejected documents.
* `POST /api/v1/onboarding/:token/google-form-response` — Candidate self-reports completion of Google Form survey.

### HR Management Endpoints (`/api/v1/employees/onboarding`)
* `GET /api/v1/employees/onboarding` — List all onboarding records with filtering and search.
* `GET /api/v1/employees/onboarding/:id` — Get full onboarding dossier including documents, bank details, and audit history.
* `POST /api/v1/employees/onboarding/:id/send-invite` — Dispatch invitation via Email and Twilio WhatsApp Sandbox.
* `POST /api/v1/employees/onboarding/:id/resend-invite` — Resend invitation with regenerated token (30s cooldown).
* `POST /api/v1/employees/onboarding/:id/documents/:docId/verify` — Approve or reject document with mandatory rejection reason.
* `POST /api/v1/employees/onboarding/:id/google-form-response` — HR manually records Google Form submission and response ID.
* `POST /api/v1/employees/onboarding/:id/verify` — Mark entire onboarding as fully verified (requires all 6 docs approved, email & phone verified).
* `POST /api/v1/employees/onboarding/:id/hire` — Convert verified candidate to active employee.
* `DELETE /api/v1/employees/onboarding/:id` — Delete rejected candidate record and cascade audit records.

---

## 5. Automated Verification Results

### 5.1 Backend Test Suite (Node.js Test Runner)
```text
Command: npm test (in D:\JEWELOS\backend)
Result: SUCCESS (Exit Code: 0)

Total Tests Run: 214
Total Passed: 214
Total Failed: 0
Duration: 16.28s

Highlights:
✔ Database schema migrations applied cleanly (22 migrations).
✔ DG. recordGoogleFormResponse idempotently records submission with responseId and timestamp.
✔ DH. Multi-round correction workflow increments correctionRound, handles doc replacement, enforces re-upload, and transitions to RESUBMITTED.
✔ DI. Production safeguards reject invitation emails with localhost URLs when NODE_ENV is production.
✔ All OTP security tests passed (rate limits, cooldowns, single-use validation, failure rollbacks).
✔ Twilio WhatsApp Sandbox tests passed (TRIAL_NOT_CONFIGURED, SANDBOX_RECIPIENT_REQUIRED, paid safeguards).
```

### 5.2 Frontend Test Suite (Vitest)
```text
Command: npx vitest run (in D:\JEWELOS\frontend)
Result: SUCCESS (Exit Code: 0)

Test Files: 8 passed (8)
Total Tests: 37 passed (37)
Total Failed: 0
Duration: 14.85s

Highlights:
✔ onboardingUtils.test.ts: 21/21 tests passed (email masking, phone formatting, Google Form URL validation).
✔ Onboarding.test.tsx: 4/4 tests passed.
✔ DataTable, CustomerProfile, TagDetails: All tests passed.
```

### 5.3 Frontend Typecheck & Production Build
```text
Commands: npx tsc -b && vite build (in D:\JEWELOS\frontend)
Result: SUCCESS (Exit Code: 0)

Modules Transformed: 2962 modules
Build Duration: 2.75s
PWA Precache: 65 entries generated
Output Chunks: dist/index.html, dist/assets/index-DwwEScld.js, dist/assets/index-DGSOt5ga.css
No TypeScript compiler errors.
```

---

## 6. Verification Status Checklist

| # | Checklist Item | Status | Verification Detail |
| :---: | :--- | :---: | :--- |
| **1** | Gmail SMTP Authentication & Credential Masking | `PASS` | Safe diagnostics run, passwords and tokens masked; no secrets printed or committed. |
| **2** | Email Deliverability & Anti-Spam Headers | `PASS` | `From` and `Reply-To` aligned; `X-JewelOS-Onboarding`, `X-Entity-Ref-ID`, and `X-Auto-Response-Suppress` headers added. |
| **3** | Localhost Link Prevention in Production | `PASS` | Verified by automated test `DI`; production dispatches containing loopback URLs are rejected. |
| **4** | Google Form URL Validation & Single Link Integrity | `PASS` | Strictly validates HTTPS; identical `EMPLOYEE_GOOGLE_FORM_URL` used across all rounds without creating multiple forms. |
| **5** | Independent Google Form Tracking | `PASS` | Verified by automated test `DG`; `googleFormSubmitted`, `googleFormResponseId`, and `googleFormSubmittedAt` stored and displayed independently. |
| **6** | Candidate Multi-Round Corrections Engine | `PASS` | Verified by automated test `DH`; rejection sets `CORRECTION_REQUIRED`, increments round, and allows targeted re-upload. |
| **7** | Rejection Reason Mandatory Enforcement | `PASS` | Verified by automated test `AD`; rejecting without explanation returns `BadRequestError (400)`. |
| **8** | Document Version History & Non-destructive Replacement | `PASS` | Previous files preserved with `isLatest: false`, `version: N`; approved documents preserved without forced re-upload. |
| **9** | Corrections Resubmission State (`RESUBMITTED`) | `PASS` | Candidate submits corrections via `POST /api/v1/onboarding/:token/submit-corrections`, locking edits until HR review. |
| **10** | Hiring Gate Enforcement | `PASS` | "Mark as Fully Verified" and "Hire Employee" remain strictly disabled until all 6 documents are `APPROVED` and contact is verified. |
| **11** | Twilio WhatsApp Free Sandbox Integration | `PASS` | Development safeguards ensure only sandbox numbers (`+14155238886`) and authorized recipients receive test messages; no paid APIs added. |
| **12** | Local PostgreSQL Database Integrity | `PASS` | All 22 migrations applied additively; no tables dropped, truncated, or data lost. |
| **13** | Backend & Frontend Test Regression | `PASS` | 214 backend tests + 37 frontend tests passed with zero errors; clean production build. |
| **14** | `spring-backend` Integrity | `PASS` | Strict isolation preserved; zero files modified in `D:\JEWELOS\spring-backend`. |

---

## 7. Recommended Next Actions for Deployment

1. **Production Domain Setup**:
   - Set `PUBLIC_APP_URL=https://app.jewelos.com` (or your company domain) in production `.env`.
   - Configure SPF, DKIM, and DMARC DNS records on your sending domain as documented in Section 1.4.
2. **Google Form Webhook (Optional)**:
   - To automate real-time Google Form completion tracking, attach a Google Apps Script trigger on form submission that calls `POST /api/v1/onboarding/google-form/webhook` with the candidate's email and response ID.
3. **Twilio Production Upgrade (When Ready)**:
   - When moving beyond free Sandbox testing, submit WhatsApp Business profile verification and approved templates in the Twilio Console before setting `TWILIO_SANDBOX_STRICT=false`.

