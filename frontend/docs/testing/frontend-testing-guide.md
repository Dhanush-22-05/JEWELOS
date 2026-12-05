# JewelOS Frontend Testing Guide

---

## 🧪 Testing Framework

- **Test Runner**: Vitest (`v4.1.11`)
- **Environment**: jsdom with `@testing-library/react` and `@testing-library/jest-dom`
- **Execution Command**:
  ```bash
  npm test
  ```

---

## 📁 Test Structure & Coverage

All frontend unit and integration tests reside alongside code or in dedicated test directories:
1. `src/tests/useDebounce.test.ts`: Hook timing, debounce triggers, and cancellation.
2. `src/api/customerApi.test.ts`: Customer API client calls, serialization without business codes.
3. `src/api/tagApi.test.ts`: Tag API integration tests.
4. `src/components/ui/DataTable.test.tsx`: Filtering, sorting, and CSV export.
5. `src/pages/TagDetails.test.tsx`: Tag detail view rendering and mutation state.
6. `src/pages/CustomerProfile.test.tsx`: Customer profile view and data display.
7. `src/pages/Onboarding.test.tsx`: Role verification, tenant branch resolution, and form submissions.

---

## 🔍 Best Practices

- Always test with realistic response shapes adhering to the backend standard envelope `{ status: 'success', data: ... }`.
- Verify absence of obsolete business codes (`customerNo`, `employeeCode`, etc.) in form renders and mock payloads.
- Test user interactions via `@testing-library/user-event` rather than low-level `fireEvent`.

