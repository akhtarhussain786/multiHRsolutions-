# Multi-Company HR Document Automation Software (MERN + SEO)

Production-grade MERN application built from `Multi_Company_HR_Software_Developer_Requirements`.

## Architecture
- **Backend (`server/`)**: Node.js + Express + MongoDB (Mongoose) + JWT Auth + RBAC (`super_admin` & `company_operator`) + AES-256-GCM Encrypted Backups & Credentials + Puppeteer-Core Chromium PDF Engine + QRCode + Nodemailer + WhatsApp Desktop/Cloud API + CSV/XLSX Attendance Parser.
- **Frontend (`client/`)**: React 19 + Vite + React Router v7 + React Helmet Async (`SeoHead`) + Code-split Lazy Routes + Semantic HTML5 + JSON-LD + Print-Exact Live HTML Preview.
- **SEO & Crawling**:
  - Dynamic `/robots.txt` and `/sitemap.xml` served from Express.
  - JSON-LD `SoftwareApplication` structured data, OpenGraph, Twitter Cards, canonical links, and `manifest.webmanifest`.
  - Server-side `X-Robots-Tag: noindex, nofollow` + `<meta name="robots" content="noindex, nofollow">` automatically injected for `/verify/:token`, `/login`, and `/app/*`.

## Quick Start
1. Install dependencies:
   ```bash
   npm run install:all
   ```
2. Ensure MongoDB is running on `mongodb://127.0.0.1:27017/multicompany_hr` (or set `MONGODB_URI` in `server/.env`).
3. Seed default companies, roles, templates, employees, and demo verification card:
   ```bash
   npm run seed
   ```
4. Build the frontend and run the production server (or run `dev:server` + `dev:client`):
   ```bash
   npm run build
   npm start
   ```

## Seeded Demo Accounts
- **Super Admin (All Companies)**: `admin` / `Admin@2026!`
- **Company Operator (Hotel Siwan Palace only)**: `siwan_ops` / `Operator@2026!`
