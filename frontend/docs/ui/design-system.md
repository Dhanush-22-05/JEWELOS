# JewelOS UI & Design System Guide

---

## 🎨 Theme & Typography

- **Font Families**: Inter for primary interface text; Outfit for display headlines and metrics.
- **Color Palettes**:
  - Primary / Jewelry Gold: Deep rich amber and golden accents.
  - Surface Backgrounds: High-contrast neutral dark slate and pure light mode palettes.
  - Semantic Colors: Emerald green (success/active), Crimson red (critical/error), Amber (warnings/pending).

---

## 👁️ Text Visibility & Contrast Standards

In accordance with JewelOS accessibility guidelines:
- Secondary and metadata text must maintain a minimum WCAG AA contrast ratio of **4.5:1** against backgrounds.
- Avoid muted gray-on-gray styling in data tables, form placeholders, badges, or sidebar items.
- Active states must feature high-visibility indicator accents and solid background contrasts.

---

## 🧩 Component Primitives

JewelOS utilizes reusable primitives based on shadcn/ui:
- **DataTable** (`src/components/ui/DataTable.tsx`): Generic filterable, paginated, and exportable grid.
- **Forms**: Controlled via `react-hook-form` with inline error messaging.
- **Modals / Dialogs**: Trapped focus, keyboard escape support, portal rendering.
- **Badges**: Status indicators (Active, Inactive, Pending, Approved, Reimbursed).

