# JewelOS Frontend Architecture

The JewelOS frontend is a modern single-page web application and installable Progressive Web App (PWA).

---

## 🛠️ Technology Stack

- **Framework**: React 19 + TypeScript
- **Build Tool**: Vite 8 with HMR and SWC/Oxc tooling
- **Routing**: React Router 7 (`BrowserRouter`)
- **Server State**: TanStack Query 5 (`@tanstack/react-query`)
- **Form Management**: React Hook Form with Zod validation schemas
- **Styling**: Tailwind CSS 4 with custom CSS variables
- **UI Components**: shadcn/ui primitives, Radix UI, Framer Motion
- **Data Tables**: TanStack Table with pagination, sorting, and export
- **Charts & Telemetry**: Recharts
- **Icons**: Lucide React

---

## 🧭 Navigation Architecture

The **left sidebar** (`src/components/layout/Sidebar.tsx`) is the single canonical source of navigation for the entire application:
- Strictly renders the 25 canonical ERP modules in their exact sequence (#1 Dashboard through #25 Developer/System).
- Intra-page horizontal navigation strips have been deprecated and removed. Sub-module navigation is accessed directly through sidebar hierarchy or in-context actions.
- Persistent active-route indicators, collapsible sections, and keyboard-friendly access.

---

## 🔄 Data Fetching & API Client Layer

- API clients reside in `src/api/` (`customerApi.ts`, `inventoryApi.ts`, `hrApi.ts`, etc.).
- Centralized base client (`src/api/client.ts`) attaches JWT authorization headers from `localStorage`.
- TanStack Query hooks manage caching, deduplication, background re-fetching, and optimistic updates.

