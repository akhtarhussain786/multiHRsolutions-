import QRCode from 'qrcode';
import fs from 'fs';
import path from 'path';
import { env } from '../config/env.js';

export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDate(dateVal) {
  if (!dateVal) return 'N/A';
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return String(dateVal);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatCurrency(num, currency = 'INR') {
  const n = Number(num || 0);
  if (currency === 'INR') {
    return `₹${n.toLocaleString('en-IN')}`;
  }
  return `${currency} ${n.toLocaleString('en-US')}`;
}

/**
 * Resolves a local /uploads/... path to a base64 data URI so Puppeteer PDF rendering
 * never fails on relative URLs or network restrictions.
 */
export function resolveAssetToDataUri(urlOrDataUri) {
  if (!urlOrDataUri) return '';
  if (urlOrDataUri.startsWith('data:')) return urlOrDataUri;
  if (urlOrDataUri.startsWith('/uploads/')) {
    const filePath = path.join(env.uploadsDir, urlOrDataUri.replace('/uploads/', ''));
    if (fs.existsSync(filePath)) {
      const ext = path.extname(filePath).toLowerCase();
      const mime =
        ext === '.svg'
          ? 'image/svg+xml'
          : ext === '.jpg' || ext === '.jpeg'
          ? 'image/jpeg'
          : ext === '.webp'
          ? 'image/webp'
          : 'image/png';
      const buf = fs.readFileSync(filePath);
      return `data:${mime};base64,${buf.toString('base64')}`;
    }
  }
  return urlOrDataUri;
}

export function interpolatePlaceholders(templateStr, context) {
  if (!templateStr) return '';
  return String(templateStr).replace(/\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/g, (_, keyPath) => {
    const parts = keyPath.split('.');
    let cur = context;
    for (const p of parts) {
      if (cur && Object.prototype.hasOwnProperty.call(cur, p)) {
        cur = cur[p];
      } else {
        cur = '';
        break;
      }
    }
    return escapeHtml(cur ?? '');
  });
}

const DOC_TITLES = {
  offer_letter: 'OFFER LETTER',
  appointment_letter: 'APPOINTMENT LETTER',
  salary_slip: 'SALARY SLIP',
  employee_id_card: 'EMPLOYEE IDENTITY CARD',
  visiting_card: 'BUSINESS VISITING CARD',
  experience_letter: 'EXPERIENCE CERTIFICATE',
  relieving_letter: 'RELIEVING LETTER',
  termination_letter: 'TERMINATION NOTICE',
};

export async function generateQrDataUrl(url, qrSettings = {}) {
  return QRCode.toDataURL(url, {
    width: Number(qrSettings.size || 180),
    margin: 1,
    errorCorrectionLevel: qrSettings.errorCorrectionLevel || 'M',
    color: {
      dark: qrSettings.foreground || '#0f172a',
      light: qrSettings.background || '#ffffff',
    },
  });
}

function buildLetterheadShell({ company, title, documentNumber, issueDate, bodyHtml }) {
  const primary = escapeHtml(company.theme?.primaryColor || '#0f2d52');
  const accent = escapeHtml(company.theme?.accentColor || '#d97706');
  const logoSrc = resolveAssetToDataUri(company.assets?.logoUrl);
  const bgSrc = resolveAssetToDataUri(company.assets?.letterheadBgUrl);
  const stampSrc = resolveAssetToDataUri(company.assets?.stampUrl);
  const signSrc = resolveAssetToDataUri(company.assets?.signatureUrl);

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<style>
  @page { size: A4; margin: 14mm 15mm 16mm 15mm; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: 'Segoe UI', Arial, Helvetica, sans-serif;
    color: #1e293b;
    font-size: 11pt;
    line-height: 1.52;
    background: #ffffff;
  }
  @media screen {
    body {
      padding: 14mm 15mm 16mm 15mm;
    }
  }
  .page {
    position: relative;
    min-height: 262mm;
    display: flex;
    flex-direction: column;
    ${bgSrc ? `background-image: url('${bgSrc}'); background-size: cover; background-position: center;` : ''}
  }
  .header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 16px;
    border-bottom: 3px solid ${primary};
    padding-bottom: 12px;
    margin-bottom: 14px;
  }
  .brand-left {
    display: flex;
    align-items: center;
    gap: 12px;
    flex: 1;
    min-width: 0;
  }
  .brand-logo {
    width: 62px;
    height: 62px;
    object-fit: contain;
    border-radius: 6px;
    flex-shrink: 0;
  }
  .company-legal {
    font-size: 14.5pt;
    font-weight: 800;
    color: ${primary};
    letter-spacing: 0.2px;
    line-height: 1.2;
    margin: 0;
  }
  .company-tagline {
    font-size: 8.5pt;
    color: ${accent};
    font-weight: 600;
    margin: 2px 0 4px 0;
  }
  .company-contact {
    font-size: 8.1pt;
    color: #475569;
    line-height: 1.35;
  }
  .doc-meta-box {
    flex-shrink: 0;
    min-width: 175px;
    text-align: right;
    font-size: 8.3pt;
    line-height: 1.45;
    color: #334155;
    background: #f8fafc;
    border: 1px solid #cbd5e1;
    border-left: 4px solid ${accent};
    padding: 7px 10px;
    border-radius: 4px;
    white-space: nowrap;
  }
  .doc-title-banner {
    text-align: center;
    margin: 8px 0 14px 0;
    padding: 6px 12px;
    background: ${primary};
    color: #ffffff;
    font-size: 11.5pt;
    font-weight: 700;
    letter-spacing: 1.4px;
    border-radius: 3px;
  }
  .content { flex: 1; }
  .content p {
    margin: 0 0 10px 0;
    text-align: justify;
    text-justify: inter-word;
    word-break: break-word;
  }
  .content p.salutation {
    text-align: left;
    margin-bottom: 8px;
  }
  .content p.subject-line {
    text-align: left;
    color: ${primary};
    font-size: 10.4pt;
    margin: 4px 0 10px 0;
  }
  .info-grid {
    width: 100%;
    border-collapse: collapse;
    margin: 10px 0 14px 0;
    font-size: 9.4pt;
    table-layout: fixed;
  }
  .info-grid td {
    padding: 6px 8px;
    border: 1px solid #cbd5e1;
    word-wrap: break-word;
  }
  .info-grid td.label {
    width: 21%;
    background: #f1f5f9;
    font-weight: 600;
    color: #0f172a;
  }
  .clauses-box {
    margin-top: 12px;
    padding: 10px 14px;
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    border-radius: 4px;
  }
  .clauses-box h4 {
    margin: 0 0 8px 0;
    color: ${primary};
    font-size: 10.4pt;
    text-transform: uppercase;
    letter-spacing: 0.4px;
  }
  .clause-item {
    margin-bottom: 8px;
    font-size: 9.7pt;
    text-align: justify;
    text-justify: inter-word;
  }
  .clause-title { font-weight: 700; color: #0f172a; }
  .sign-row {
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    margin-top: 28px;
    padding-top: 12px;
  }
  .sign-block {
    text-align: left;
    min-width: 210px;
  }
  .sign-assets {
    display: flex;
    align-items: center;
    gap: 14px;
    min-height: 58px;
  }
  .sign-img { max-height: 52px; max-width: 145px; object-fit: contain; }
  .stamp-img { max-height: 60px; max-width: 68px; object-fit: contain; opacity: 0.9; }
  .sign-line { border-top: 1px solid #334155; padding-top: 4px; margin-top: 4px; font-size: 9.2pt; }
  .footer {
    margin-top: 18px;
    border-top: 1.5px solid #cbd5e1;
    padding-top: 6px;
    font-size: 8pt;
    color: #64748b;
    display: flex;
    justify-content: space-between;
  }
  table.salary-table {
    width: 100%;
    border-collapse: collapse;
    margin: 12px 0;
    font-size: 9.8pt;
  }
  table.salary-table th {
    background: ${primary};
    color: #fff;
    padding: 7px 10px;
    text-align: left;
  }
  table.salary-table td {
    border: 1px solid #cbd5e1;
    padding: 6px 10px;
  }
  .text-right { text-align: right; }
  .net-pay-box {
    margin: 12px 0;
    padding: 12px 16px;
    background: #ecfdf5;
    border: 1.5px solid #10b981;
    border-radius: 6px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 11.5pt;
    font-weight: 700;
    color: #065f46;
  }
</style>
</head>
<body>
  <div class="page">
    <div class="header">
      <div class="brand-left">
        ${logoSrc ? `<img class="brand-logo" src="${logoSrc}" alt="Company Logo" />` : ''}
        <div>
          <h1 class="company-legal">${escapeHtml(company.legalName)}</h1>
          ${company.tagline ? `<div class="company-tagline">${escapeHtml(company.tagline)}</div>` : ''}
          <div class="company-contact">
            ${escapeHtml(company.address)}<br/>
            Tel: ${escapeHtml(company.phone)} | Email: ${escapeHtml(company.email)}${company.website ? ` | Web: ${escapeHtml(company.website)}` : ''}
          </div>
        </div>
      </div>
      <div class="doc-meta-box">
        <div><strong>Ref No:</strong> ${escapeHtml(documentNumber)}</div>
        <div><strong>Issue Date:</strong> ${escapeHtml(formatDate(issueDate))}</div>
        <div><strong>Entity Code:</strong> ${escapeHtml(company.code)}</div>
      </div>
    </div>

    <div class="doc-title-banner">${escapeHtml(title)}</div>
    <div class="content">${bodyHtml}</div>

    <div class="sign-row">
      <div class="sign-block">
        <div class="sign-assets">
          ${signSrc ? `<img class="sign-img" src="${signSrc}" alt="Authorized Signature" />` : ''}
          ${stampSrc ? `<img class="stamp-img" src="${stampSrc}" alt="Company Seal" />` : ''}
        </div>
        <div class="sign-line">
          <strong>${escapeHtml(company.assets?.signatoryName || 'Authorized Signatory')}</strong><br/>
          ${escapeHtml(company.assets?.signatoryDesignation || 'HR / Management')}<br/>
          For ${escapeHtml(company.legalName)}
        </div>
      </div>
      <div class="sign-block" style="text-align:right;">
        <div class="sign-assets" style="justify-content:flex-end;"></div>
        <div class="sign-line" style="text-align:center;">
          Employee / Recipient Acceptance Signature &amp; Date
        </div>
      </div>
    </div>

    <div class="footer">
      <span>${escapeHtml(company.assets?.footerText || `${company.legalName} - Confidential HR Record`)}</span>
      <span>Doc ID: ${escapeHtml(documentNumber)}</span>
    </div>
  </div>
</body>
</html>`;
}

function getIdCardCss({ primary, accent }) {
  return `
  .card-sheet {
    width: 85.6mm;
    height: 54mm;
    position: relative;
    overflow: hidden;
    border: 0.3mm solid #cbd5e1;
    background: #ffffff;
  }
  .front-top {
    background: ${primary};
    color: #ffffff;
    padding: 3mm 4mm;
    display: flex;
    align-items: center;
    gap: 2.5mm;
    border-bottom: 1.2mm solid ${accent};
  }
  .front-top img {
    width: 8.5mm;
    height: 8.5mm;
    object-fit: contain;
    background: #fff;
    border-radius: 1.5mm;
    padding: 0.6mm;
  }
  .front-company { font-size: 7.4pt; font-weight: 800; line-height: 1.15; }
  .front-sub { font-size: 5.5pt; opacity: 0.9; }
  .front-body {
    display: flex;
    padding: 3mm 4mm;
    gap: 3.5mm;
    align-items: flex-start;
  }
  .emp-photo {
    width: 21mm;
    height: 25mm;
    border-radius: 2mm;
    border: 0.4mm solid ${primary};
    object-fit: cover;
    background: #f1f5f9;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 6pt;
    color: #64748b;
    flex-shrink: 0;
  }
  .emp-info { flex: 1; font-size: 6.8pt; line-height: 1.35; }
  .emp-name { font-size: 8.8pt; font-weight: 800; color: ${primary}; margin-bottom: 0.8mm; }
  .emp-role { font-size: 7.2pt; font-weight: 700; color: ${accent}; margin-bottom: 1.5mm; }
  .front-footer {
    position: absolute;
    bottom: 2mm;
    left: 4mm;
    right: 4mm;
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    font-size: 5.5pt;
    color: #475569;
  }
  .back-wrap {
    padding: 3.5mm 4.2mm;
    height: 100%;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    background: linear-gradient(180deg, #f8fafc 0%, #ffffff 100%);
  }
  .back-grid { display: flex; gap: 3.5mm; align-items: center; }
  .qr-box {
    width: 24mm;
    height: 24mm;
    border: 0.35mm solid #cbd5e1;
    border-radius: 1.5mm;
    padding: 1mm;
    background: #fff;
    flex-shrink: 0;
    text-align: center;
  }
  .qr-box img { width: 100%; height: 100%; object-fit: contain; }
  .back-details { font-size: 6pt; line-height: 1.38; color: #334155; text-align: justify; text-justify: inter-word; }
  .back-strip {
    background: ${primary};
    color: #fff;
    font-size: 5.6pt;
    padding: 1.5mm 3mm;
    border-radius: 1mm;
    text-align: center;
  }`;
}

function renderIdCardSides({ company, employee, overrides = {}, template, qrDataUrl, verificationUrl }) {
  const primary = escapeHtml(company.theme?.primaryColor || '#0f2d52');
  const accent = escapeHtml(company.theme?.accentColor || '#d97706');
  const logoSrc = resolveAssetToDataUri(company.assets?.logoUrl);
  const photoSrc = resolveAssetToDataUri(employee.photoUrl);
  const signSrc = resolveAssetToDataUri(company.assets?.signatureUrl);
  const stampSrc = resolveAssetToDataUri(company.assets?.stampUrl);
  const validity = overrides.idExpiryDate || employee.idExpiryDate;
  const backInstructions = interpolatePlaceholders(
    template?.cardLayout?.backInstructions ||
      'This card is the property of {{company.legalName}}. Scan the QR code to verify current employment and ID status online.',
    { company, employee }
  );

  const frontHtml = `
  <div class="card-sheet">
    <div class="front-top">
      ${logoSrc ? `<img src="${logoSrc}" alt="Logo" />` : ''}
      <div>
        <div class="front-company">${escapeHtml(company.legalName)}</div>
        <div class="front-sub">EMPLOYEE IDENTITY CARD</div>
      </div>
    </div>
    <div class="front-body">
      ${
        photoSrc
          ? `<img class="emp-photo" src="${photoSrc}" alt="Employee Photo" />`
          : `<div class="emp-photo">NO PHOTO</div>`
      }
      <div class="emp-info">
        <div class="emp-name">${escapeHtml(overrides.fullName || employee.fullName)}</div>
        <div class="emp-role">${escapeHtml(overrides.designation || employee.designation)}</div>
        <div><strong>Emp ID:</strong> ${escapeHtml(employee.employeeId)}</div>
        <div><strong>Dept:</strong> ${escapeHtml(overrides.department || employee.department)}</div>
        <div><strong>Joined:</strong> ${escapeHtml(formatDate(employee.joiningDate))}</div>
        ${validity ? `<div><strong>Valid Upto:</strong> ${escapeHtml(formatDate(validity))}</div>` : ''}
      </div>
    </div>
    <div class="front-footer">
      <div>${escapeHtml(company.phone)}</div>
      <div style="text-align:right;">
        ${signSrc ? `<img src="${signSrc}" style="height:5.5mm; display:block; margin-left:auto;" />` : ''}
        <span>Authorized Signatory</span>
      </div>
    </div>
  </div>`;

  const backHtml = `
  <div class="card-sheet">
    <div class="back-wrap">
      <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:0.4mm solid ${accent}; padding-bottom:1.5mm;">
        <strong style="font-size:7pt; color:${primary};">ONLINE QR VERIFICATION</strong>
        <span style="font-size:5.5pt; color:#64748b;">ID: ${escapeHtml(employee.employeeId)}</span>
      </div>
      <div class="back-grid">
        <div class="qr-box">
          <img src="${qrDataUrl}" alt="Verification QR" />
        </div>
        <div class="back-details">
          <div><strong>Father/Guardian:</strong> ${escapeHtml(employee.fatherOrGuardianName)}</div>
          <div><strong>Emergency:</strong> ${escapeHtml(employee.emergencyContact || employee.mobile)}</div>
          <div><strong>Office:</strong> ${escapeHtml(company.address)}</div>
          <div style="margin-top:1mm; color:#475569;">${backInstructions}</div>
        </div>
      </div>
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <span style="font-size:5pt; color:#64748b; max-width:58mm; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
          Verify: ${escapeHtml(verificationUrl)}
        </span>
        ${stampSrc ? `<img src="${stampSrc}" style="height:7mm; object-fit:contain;" />` : ''}
      </div>
      <div class="back-strip">${escapeHtml(company.email)}${company.website ? ` | ${escapeHtml(company.website)}` : ''}</div>
    </div>
  </div>`;

  return { frontHtml, backHtml };
}

function buildIdCardHtml(params) {
  const primary = escapeHtml(params.company.theme?.primaryColor || '#0f2d52');
  const accent = escapeHtml(params.company.theme?.accentColor || '#d97706');
  const { frontHtml, backHtml } = renderIdCardSides(params);

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<style>
  @page { size: 85.6mm 54mm; margin: 0; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: 'Segoe UI', Arial, sans-serif; background: #ffffff; color: #0f172a; }
  @media screen {
    body {
      padding: 18px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 16px;
      background: #f8fafc;
    }
    .card-sheet { box-shadow: 0 4px 14px rgba(15, 23, 42, 0.14); border-radius: 3mm; }
  }
  .card-sheet { page-break-after: always; }
  .card-sheet:last-child { page-break-after: auto; }
  ${getIdCardCss({ primary, accent })}
</style>
</head>
<body>${frontHtml}${backHtml}</body>
</html>`;
}

function getVisitingCardCss({ primary, accent }) {
  return `
  .vcard {
    width: 90mm;
    height: 54mm;
    position: relative;
    overflow: hidden;
    border: 0.3mm solid #cbd5e1;
    background: #ffffff;
  }
  .v-front { display: flex; height: 100%; }
  .v-stripe { width: 5mm; background: linear-gradient(180deg, ${primary} 0%, ${accent} 100%); }
  .v-content {
    flex: 1;
    padding: 5mm 6mm;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .v-top { display: flex; justify-content: space-between; align-items: flex-start; }
  .v-logo { height: 11mm; max-width: 24mm; object-fit: contain; }
  .v-name { font-size: 11.5pt; font-weight: 800; color: ${primary}; margin: 0; }
  .v-role { font-size: 8pt; font-weight: 600; color: ${accent}; margin-top: 0.8mm; }
  .v-contact { font-size: 7pt; color: #334155; line-height: 1.5; border-top: 0.3mm solid #e2e8f0; padding-top: 2.5mm; }
  .v-back {
    height: 100%;
    background: ${primary};
    color: #ffffff;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    padding: 6mm;
  }`;
}

function renderVisitingCardSides({ company, employee, overrides = {} }) {
  const accent = escapeHtml(company.theme?.accentColor || '#d97706');
  const logoSrc = resolveAssetToDataUri(company.assets?.logoUrl);

  const frontHtml = `
  <div class="vcard">
    <div class="v-front">
      <div class="v-stripe"></div>
      <div class="v-content">
        <div class="v-top">
          <div>
            <h2 class="v-name">${escapeHtml(overrides.fullName || employee.fullName)}</h2>
            <div class="v-role">${escapeHtml(overrides.designation || employee.designation)} | ${escapeHtml(
    overrides.department || employee.department
  )}</div>
          </div>
          ${logoSrc ? `<img class="v-logo" src="${logoSrc}" alt="Logo" />` : ''}
        </div>
        <div class="v-contact">
          <div><strong>Phone:</strong> ${escapeHtml(overrides.mobile || employee.mobile)}</div>
          <div><strong>Email:</strong> ${escapeHtml(overrides.email || employee.email)}</div>
          <div><strong>Company:</strong> ${escapeHtml(company.legalName)}</div>
          <div><strong>Office:</strong> ${escapeHtml(company.address)}</div>
          ${company.website ? `<div><strong>Web:</strong> ${escapeHtml(company.website)}</div>` : ''}
        </div>
      </div>
    </div>
  </div>`;

  const backHtml = `
  <div class="vcard">
    <div class="v-back">
      ${logoSrc ? `<img src="${logoSrc}" style="height:14mm; background:#fff; padding:1.5mm; border-radius:2mm; margin-bottom:3mm;" />` : ''}
      <div style="font-size:11pt; font-weight:800; letter-spacing:0.6px;">${escapeHtml(company.legalName)}</div>
      ${company.tagline ? `<div style="font-size:7.5pt; color:${accent}; margin-top:1.5mm;">${escapeHtml(company.tagline)}</div>` : ''}
      <div style="font-size:7pt; opacity:0.88; margin-top:3mm;">${escapeHtml(company.address)}</div>
      <div style="font-size:7pt; opacity:0.88; margin-top:1mm;">${escapeHtml(company.phone)} • ${escapeHtml(company.email)}</div>
    </div>
  </div>`;

  return { frontHtml, backHtml };
}

function buildVisitingCardHtml(params) {
  const primary = escapeHtml(params.company.theme?.primaryColor || '#0f2d52');
  const accent = escapeHtml(params.company.theme?.accentColor || '#d97706');
  const { frontHtml, backHtml } = renderVisitingCardSides(params);

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<style>
  @page { size: 90mm 54mm; margin: 0; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: 'Segoe UI', Arial, sans-serif; background: #fff; color: #0f172a; }
  @media screen {
    body {
      padding: 18px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 16px;
      background: #f8fafc;
    }
    .vcard { box-shadow: 0 4px 14px rgba(15, 23, 42, 0.14); border-radius: 3mm; }
  }
  .vcard { page-break-after: always; }
  .vcard:last-child { page-break-after: auto; }
  ${getVisitingCardCss({ primary, accent })}
</style>
</head>
<body>${frontHtml}${backHtml}</body>
</html>`;
}

/**
 * Generates an A4 print-sheet (8 cards per page, 2x4 grid) for bulk ID Card or Visiting Card printing.
 */
export async function renderMultiCardSheetHtml({ company, cardType, items, template = null, side = 'both' }) {
  const primary = escapeHtml(company.theme?.primaryColor || '#0f2d52');
  const accent = escapeHtml(company.theme?.accentColor || '#d97706');
  const isId = cardType === 'employee_id_card';

  const renderedSides = [];
  for (const item of items) {
    if (isId) {
      const qrDataUrl = await generateQrDataUrl(item.verificationUrl || 'PREVIEW-UNISSUED', company.qrSettings);
      renderedSides.push(
        renderIdCardSides({
          company,
          employee: item.employee,
          template,
          qrDataUrl,
          verificationUrl: item.verificationUrl,
        })
      );
    } else {
      renderedSides.push(renderVisitingCardSides({ company, employee: item.employee }));
    }
  }

  const chunk = (arr, size) => {
    const out = [];
    for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
    return out;
  };

  const pages = [];
  for (const group of chunk(renderedSides, 8)) {
    if (side === 'front' || side === 'both') {
      pages.push(`
        <div class="a4-sheet">
          <div class="sheet-caption">${escapeHtml(company.legalName)} — ${isId ? 'Employee ID Cards' : 'Visiting Cards'} (FRONT)</div>
          <div class="cards-grid">${group.map((g) => `<div class="cell">${g.frontHtml}</div>`).join('')}</div>
        </div>`);
    }
    if (side === 'back' || side === 'both') {
      pages.push(`
        <div class="a4-sheet">
          <div class="sheet-caption">${escapeHtml(company.legalName)} — ${isId ? 'Employee ID Cards' : 'Visiting Cards'} (BACK)</div>
          <div class="cards-grid">${group.map((g) => `<div class="cell">${g.backHtml}</div>`).join('')}</div>
        </div>`);
    }
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<style>
  @page { size: A4; margin: 8mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: 'Segoe UI', Arial, sans-serif; background: #fff; color: #0f172a; }
  .a4-sheet {
    width: 194mm;
    margin: 0 auto;
    page-break-after: always;
    padding: 4mm 0;
  }
  .a4-sheet:last-child { page-break-after: auto; }
  .sheet-caption {
    font-size: 8.5pt;
    font-weight: 700;
    color: #475569;
    text-align: center;
    margin-bottom: 5mm;
    text-transform: uppercase;
    letter-spacing: 0.6px;
  }
  .cards-grid {
    display: grid;
    grid-template-columns: repeat(2, auto);
    justify-content: center;
    gap: 5mm 6mm;
  }
  .cell {
    border: 0.25mm dashed #94a3b8;
    padding: 1mm;
    border-radius: 1mm;
  }
  ${isId ? getIdCardCss({ primary, accent }) : getVisitingCardCss({ primary, accent })}
</style>
</head>
<body>${pages.join('')}</body>
</html>`;
}

/**
 * Main renderer: produces exact HTML + page format for preview and Puppeteer PDF output.
 */
export async function renderDocumentHtml({
  company,
  documentType,
  documentNumber,
  issueDate = new Date(),
  employee,
  jobProfile = null,
  template = null,
  overrides = {},
  salarySlip = null,
  verificationUrl = '',
}) {
  if (documentType === 'employee_id_card') {
    const qrDataUrl = await generateQrDataUrl(verificationUrl || 'PREVIEW-UNISSUED', company.qrSettings);
    const html = buildIdCardHtml({ company, employee, overrides, template, qrDataUrl, verificationUrl });
    return { html, pageFormat: 'ID_CARD' };
  }

  if (documentType === 'visiting_card') {
    const html = buildVisitingCardHtml({ company, employee, overrides });
    return { html, pageFormat: 'VISITING_CARD' };
  }

  const mergedEmployee = {
    ...employee,
    fullName: overrides.fullName || employee.fullName,
    designation: overrides.designation || employee.designation,
    department: overrides.department || employee.department,
    joiningDate: overrides.joiningDate || employee.joiningDate,
    mobile: overrides.mobile || employee.mobile,
    email: overrides.email || employee.email,
    residentialAddress: overrides.residentialAddress || employee.residentialAddress,
    monthlyGross: overrides.monthlyGross ?? employee.salary?.monthlyGross ?? 0,
    workingHours: overrides.workingHours || jobProfile?.defaultWorkingHours || '10:00 AM to 6:30 PM',
    probationMonths: overrides.probationMonths ?? employee.probationMonths ?? jobProfile?.defaultProbationMonths ?? 3,
    noticePeriodDays: overrides.noticePeriodDays ?? employee.noticePeriodDays ?? jobProfile?.defaultNoticePeriodDays ?? 30,
    leaveRules: overrides.leaveRules || jobProfile?.defaultLeaveRules || '',
    target: overrides.target || employee.target || jobProfile?.defaultTargets || '',
    incentive: overrides.incentive || employee.incentive || jobProfile?.defaultPayStructure?.incentiveRule || '',
  };

  const context = {
    company,
    employee: {
      ...mergedEmployee,
      joiningDateFormatted: formatDate(mergedEmployee.joiningDate),
      monthlyGrossFormatted: formatCurrency(mergedEmployee.monthlyGross, company.salaryConfig?.currencySymbol),
    },
    document: {
      number: documentNumber,
      title: DOC_TITLES[documentType] || 'HR DOCUMENT',
      issueDateFormatted: formatDate(issueDate),
    },
  };

  let bodyHtml = '';

  if (documentType === 'salary_slip' && salarySlip) {
    const cur = salarySlip.currency || 'INR';
    bodyHtml = `
      <table class="info-grid">
        <tr>
          <td class="label">Employee Name</td><td>${escapeHtml(mergedEmployee.fullName)}</td>
          <td class="label">Employee ID</td><td>${escapeHtml(employee.employeeId)}</td>
        </tr>
        <tr>
          <td class="label">Designation</td><td>${escapeHtml(mergedEmployee.designation)}</td>
          <td class="label">Department</td><td>${escapeHtml(mergedEmployee.department)}</td>
        </tr>
        <tr>
          <td class="label">Pay Period</td><td><strong>${escapeHtml(salarySlip.payMonth)}</strong></td>
          <td class="label">Date of Joining</td><td>${escapeHtml(formatDate(mergedEmployee.joiningDate))}</td>
        </tr>
        <tr>
          <td class="label">Working Days</td><td>${salarySlip.totalWorkingDays}</td>
          <td class="label">Attendance Summary</td><td><strong>${salarySlip.presentDays}</strong> Present &bull; <strong>${salarySlip.paidLeaveDays}</strong> Paid Leave &bull; <strong>${salarySlip.lossOfPayDays}</strong> LOP</td>
        </tr>
      </table>

      <table class="salary-table">
        <thead>
          <tr>
            <th>Earnings</th>
            <th class="text-right">Amount</th>
            <th>Deductions</th>
            <th class="text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Basic Salary</td><td class="text-right">${formatCurrency(salarySlip.earnings.basic, cur)}</td>
            <td>Provident Fund (PF)</td><td class="text-right">${formatCurrency(salarySlip.deductions.pf, cur)}</td>
          </tr>
          <tr>
            <td>House Rent Allowance (HRA)</td><td class="text-right">${formatCurrency(salarySlip.earnings.hra, cur)}</td>
            <td>ESIC</td><td class="text-right">${formatCurrency(salarySlip.deductions.esic, cur)}</td>
          </tr>
          <tr>
            <td>Conveyance Allowance</td><td class="text-right">${formatCurrency(salarySlip.earnings.conveyance, cur)}</td>
            <td>Professional Tax</td><td class="text-right">${formatCurrency(salarySlip.deductions.professionalTax, cur)}</td>
          </tr>
          <tr>
            <td>Special &amp; Other Allowance</td><td class="text-right">${formatCurrency(salarySlip.earnings.specialAllowance + salarySlip.earnings.otherAllowance, cur)}</td>
            <td>TDS</td><td class="text-right">${formatCurrency(salarySlip.deductions.tds, cur)}</td>
          </tr>
          <tr>
            <td>Overtime / Incentive / Bonus</td><td class="text-right">${formatCurrency(salarySlip.earnings.overtime + salarySlip.earnings.incentive + salarySlip.earnings.bonus, cur)}</td>
            <td>Advance / Other Deductions</td><td class="text-right">${formatCurrency(salarySlip.deductions.advance + salarySlip.deductions.other, cur)}</td>
          </tr>
          <tr style="font-weight:700; background:#f8fafc;">
            <td>Total Gross Earnings</td><td class="text-right">${formatCurrency(salarySlip.grossEarnings, cur)}</td>
            <td>Total Deductions</td><td class="text-right">${formatCurrency(salarySlip.totalDeductions, cur)}</td>
          </tr>
        </tbody>
      </table>

      <div class="net-pay-box">
        <span>NET PAYABLE SALARY (Payable Days: ${salarySlip.payableDays}/${salarySlip.totalWorkingDays})</span>
        <span>${formatCurrency(salarySlip.netPay, cur)}</span>
      </div>
      ${salarySlip.remarks ? `<p><strong>Payroll Remarks:</strong> ${escapeHtml(salarySlip.remarks)}</p>` : ''}
    `;
  } else {
    const subject = template?.subjectLine
      ? interpolatePlaceholders(template.subjectLine, context)
      : '';
    const salutation = interpolatePlaceholders(template?.salutation || 'Dear {{employee.fullName}},', context);
    const intro = interpolatePlaceholders(template?.introParagraph || '', context);
    const body = interpolatePlaceholders(template?.bodyTemplate || '', context).replace(/\n/g, '<br/>');
    const addendum = overrides.customBody
      ? interpolatePlaceholders(overrides.customBody, context).replace(/\n/g, '<br/>')
      : '';
    const closing = interpolatePlaceholders(template?.closingParagraph || '', context);
    const clausesList = overrides.clauses || jobProfile?.clauses || [];

    bodyHtml = `
      <table class="info-grid">
        <tr>
          <td class="label">Employee / Candidate</td><td><strong>${escapeHtml(mergedEmployee.fullName)}</strong></td>
          <td class="label">Employee ID</td><td>${escapeHtml(employee.employeeId)}</td>
        </tr>
        <tr>
          <td class="label">Father / Guardian</td><td>${escapeHtml(employee.fatherOrGuardianName)}</td>
          <td class="label">Designation / Dept</td><td>${escapeHtml(mergedEmployee.designation)} (${escapeHtml(mergedEmployee.department)})</td>
        </tr>
        <tr>
          <td class="label">Joining Date</td><td>${escapeHtml(formatDate(mergedEmployee.joiningDate))}</td>
          <td class="label">Monthly Gross Pay</td><td><strong>${escapeHtml(formatCurrency(mergedEmployee.monthlyGross, company.salaryConfig?.currencySymbol))}</strong></td>
        </tr>
        <tr>
          <td class="label">Address</td><td colspan="3">${escapeHtml(mergedEmployee.residentialAddress)}</td>
        </tr>
        ${
          documentType === 'appointment_letter' || documentType === 'offer_letter'
            ? `<tr>
                 <td class="label">Working Hours</td><td>${escapeHtml(mergedEmployee.workingHours)}</td>
                 <td class="label">Probation / Notice</td><td>${mergedEmployee.probationMonths} Months / ${mergedEmployee.noticePeriodDays} Days</td>
               </tr>`
            : ''
        }
      </table>

      ${subject ? `<p class="subject-line"><strong>Subject:</strong> ${subject}</p>` : ''}
      <p class="salutation"><strong>${salutation}</strong></p>
      ${intro ? `<p>${intro}</p>` : ''}
      ${body ? `<p>${body}</p>` : ''}
      ${addendum ? `<p><strong>Additional Terms / Note:</strong> ${addendum}</p>` : ''}

      ${
        clausesList.length > 0 && (documentType === 'offer_letter' || documentType === 'appointment_letter')
          ? `<div class="clauses-box">
               <h4>Role-Specific Terms, Targets &amp; Policy Clauses (${escapeHtml(mergedEmployee.designation)})</h4>
               ${clausesList
                 .map(
                   (c, idx) =>
                     `<div class="clause-item"><span class="clause-title">${idx + 1}. ${escapeHtml(c.title)}:</span> ${escapeHtml(c.body)}</div>`
                 )
                 .join('')}
               ${mergedEmployee.target ? `<div class="clause-item"><span class="clause-title">Assigned Target:</span> ${escapeHtml(mergedEmployee.target)}</div>` : ''}
               ${mergedEmployee.incentive ? `<div class="clause-item"><span class="clause-title">Incentive Rule:</span> ${escapeHtml(mergedEmployee.incentive)}</div>` : ''}
               ${mergedEmployee.leaveRules ? `<div class="clause-item"><span class="clause-title">Leave Policy:</span> ${escapeHtml(mergedEmployee.leaveRules)}</div>` : ''}
             </div>`
          : ''
      }

      ${closing ? `<p style="margin-top:12px;">${closing}</p>` : ''}
    `;
  }

  const html = buildLetterheadShell({
    company,
    title: DOC_TITLES[documentType] || 'HR DOCUMENT',
    documentNumber,
    issueDate,
    bodyHtml,
  });

  return { html, pageFormat: 'A4' };
}
