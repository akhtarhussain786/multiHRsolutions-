# Hostinger Production Deployment Guide

This application is production-ready for **Hostinger** using either **Hostinger VPS (Recommended)** or **Hostinger Node.js Web Hosting + MongoDB Atlas**.

---

## Option A: Hostinger KVM VPS (Recommended — Full PDF Chromium + PM2 + Free SSL)

### 1. Point Your Domain
In Hostinger **DNS / Nameservers**:
- Add an `A` record for `@` (or subdomain `hr`) pointing to your **Hostinger VPS IPv4 address**.

### 2. Upload or Clone Project on VPS
SSH into your Hostinger VPS (`ssh root@<VPS_IP>`):
```bash
git clone <your-repo-url> /var/www/multicompany-hr
cd /var/www/multicompany-hr
```

### 3. Run the One-Shot Production Setup Script
Replace `hr.yourdomain.com` with your live domain and pass your MongoDB Atlas URI (or local MongoDB URI):
```bash
sudo bash deploy/setup-hostinger-vps.sh hr.yourdomain.com "mongodb+srv://<user>:<pass>@<cluster>.mongodb.net/multicompany_hr?retryWrites=true&w=majority"
```
This script automatically:
- Installs Node.js 22 LTS, Chromium (for print-exact PDF generation), Nginx, and PM2.
- Generates cryptographically random 64-char `JWT_SECRET` and `BACKUP_ENCRYPTION_KEY` in `server/.env`.
- Installs dependencies, builds the production React bundle (`client/dist`), and seeds MongoDB idempotently.
- Starts the backend with PM2 (`ecosystem.config.cjs`) and configures Nginx reverse proxy (`deploy/nginx-hostinger.conf`).

### 4. Enable Free HTTPS SSL (Required for QR Verification)
```bash
sudo apt-get install -y certbot python3-certbot-nginx
sudo certbot --nginx -d hr.yourdomain.com
```

---

## Option B: Hostinger Docker Deployment (VPS Docker Manager / EasyPanel)

1. Copy `server/.env.example` to `server/.env` and set your live domain (`https://hr.yourdomain.com`) + strong secrets.
2. Run:
   ```bash
   docker compose up -d --build
   docker compose exec app node src/seed/seedData.js
   ```
   *(Includes MongoDB 8.0 + Node 22 + Chromium + persistent volumes for `uploads/` and `storage/pdfs/`.)*

---

## Option C: Hostinger Node.js Web Hosting + MongoDB Atlas

If using Hostinger's managed Node.js hPanel (without root VPS access):
1. Create a free/paid **MongoDB Atlas** cluster and whitelist `0.0.0.0/0` (or Hostinger outbound IP).
2. In Hostinger **Node.js Setup**:
   - **Node Version**: `22.x`
   - **Build Command**: `npm run build:hostinger`
   - **Start Command**: `npm start`
3. Add these **Environment Variables** in hPanel (matching `server/.env.example`):
   - `NODE_ENV=production`
   - `PORT=5000` *(or Hostinger assigned port)*
   - `MONGODB_URI=mongodb+srv://...`
   - `JWT_SECRET=<64-char random hex>`
   - `BACKUP_ENCRYPTION_KEY=<64-char random hex>`
   - `PUBLIC_APP_URL=https://hr.yourdomain.com`
   - `CLIENT_ORIGIN=https://hr.yourdomain.com`
   - `CORS_ORIGINS=https://hr.yourdomain.com,https://www.hr.yourdomain.com`
4. Run `npm run seed` once via SSH/Terminal to create initial companies, roles, templates, and admin accounts.

---

## Post-Deploy Security Checklist
1. Log in as `admin` (`Admin@2026!`) and **immediately change the password** under **Settings & Backups → Change Password**.
2. Update `Company Setup` → **Verification Domain** to `https://hr.yourdomain.com` (and upload real logos, stamps, and signatures).
3. Verify `/api/health`, `/robots.txt`, `/sitemap.xml`, and a live `/verify/<token>` QR scan over HTTPS.
