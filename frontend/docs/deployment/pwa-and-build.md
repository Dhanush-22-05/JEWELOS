# JewelOS Frontend Build & PWA Deployment Guide

---

## 🏗️ Production Build Pipeline

The frontend build is executed via:
```bash
npm run build
```
This runs:
1. `tsc -b`: Validates all project references and TypeScript types strictly.
2. `vite build`: Compiles, minifies, treeshakes, and generates optimized chunks in `frontend/dist/`.
3. `vite-plugin-pwa`: Generates the Workbox service worker (`dist/sw.js`) and precaches runtime assets.

---

## 📱 Progressive Web App (PWA) Capabilities

- **Service Worker**: Configured via Workbox in `generateSW` mode.
- **Precached Assets**: Static HTML, CSS, JavaScript bundles, SVG icons, and web fonts.
- **Web App Manifest** (`public/manifest.webmanifest`):
  - Standalone display mode.
  - Custom branding, app name ("JewelOS ERP"), and high-resolution icons.
  - Mobile install prompts on Android Chrome, Windows Edge, and iOS Safari.
- **Offline Reliability**: Graceful offline fallback states for critical UI shells and cached catalogue data.

