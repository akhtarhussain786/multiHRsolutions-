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

function getAssetCleanupScript() {
  return `<script>
(function () {
  function med(arr) {
    if (!arr.length) return 0;
    var s = arr.slice().sort(function (a, b) { return a - b; });
    var m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
  }
  function cleanRasterImg(img) {
    try {
      var w = img.naturalWidth || img.width;
      var h = img.naturalHeight || img.height;
      if (!w || !h) return null;
      var scale = Math.min(1, 900 / Math.max(w, h));
      var cw = Math.max(1, Math.round(w * scale));
      var ch = Math.max(1, Math.round(h * scale));
      var c = document.createElement('canvas');
      c.width = cw;
      c.height = ch;
      var ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, cw, ch);
      var imgData = ctx.getImageData(0, 0, cw, ch);
      var d = imgData.data;
      var bR = [], bG = [], bB = [], bTot = 0, bTr = 0;
      function sample(x, y) {
        var idx = (y * cw + x) * 4;
        bTot++;
        if (d[idx + 3] < 32) { bTr++; }
        else { bR.push(d[idx]); bG.push(d[idx + 1]); bB.push(d[idx + 2]); }
      }
      var sx = Math.max(1, Math.floor(cw / 40));
      var sy = Math.max(1, Math.floor(ch / 40));
      for (var x = 0; x < cw; x += sx) { sample(x, 0); sample(x, ch - 1); }
      for (var y = 0; y < ch; y += sy) { sample(0, y); sample(cw - 1, y); }
      var hasAlpha = bTot > 0 && bTr / bTot >= 0.55;
      if (!hasAlpha && bR.length) {
        var bgR = med(bR), bgG = med(bG), bgB = med(bB);
        var bgLum = 0.299 * bgR + 0.587 * bgG + 0.114 * bgB;
        if (bgLum < 75) {
          var fgSum = 0, fgCnt = 0;
          for (var i = 0; i < d.length; i += 4) {
            if (d[i + 3] < 16) continue;
            var dr = d[i] - bgR, dg = d[i + 1] - bgG, db = d[i + 2] - bgB;
            if (Math.sqrt(dr * dr + dg * dg + db * db) > 28) {
              fgSum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
              fgCnt++;
            }
          }
          var lightOnDark = fgCnt > 0 && fgSum / fgCnt > 135;
          for (var i = 0; i < d.length; i += 4) {
            var a = d[i + 3];
            if (a < 16) { d[i + 3] = 0; continue; }
            var r = d[i], g = d[i + 1], b = d[i + 2];
            var dr = r - bgR, dg = g - bgG, db = b - bgB;
            var dist = Math.sqrt(dr * dr + dg * dg + db * db);
            if (dist <= 16) { d[i + 3] = 0; }
            else {
              d[i + 3] = Math.round(a * Math.min(1, (dist - 16) / 26));
              if (lightOnDark) {
                var lum = 0.299 * r + 0.587 * g + 0.114 * b;
                var boost = Math.max(0, Math.min(1, 1 - (lum - 140) / 115));
                d[i] = Math.round(15 + boost * 15);
                d[i + 1] = Math.round(23 + boost * 20);
                d[i + 2] = Math.round(42 + boost * 35);
              }
            }
          }
        } else if (bgLum >= 145) {
          for (var i = 0; i < d.length; i += 4) {
            var a = d[i + 3];
            if (a < 16) { d[i + 3] = 0; continue; }
            var r = d[i], g = d[i + 1], b = d[i + 2];
            var chroma = Math.max(r, g, b) - Math.min(r, g, b);
            var lum = 0.299 * r + 0.587 * g + 0.114 * b;
            var dr = r - bgR, dg = g - bgG, db = b - bgB;
            var dist = Math.sqrt(dr * dr + dg * dg + db * db);
            var neutral = chroma < 18 && lum > bgLum - 42;
            var strength = neutral ? Math.max(0, dist - 26) : Math.max(dist - 14, (bgLum - lum) * 1.1, chroma * 1.35);
            if (strength <= 16) { d[i + 3] = 0; }
            else if (strength < 48) { d[i + 3] = Math.round(a * ((strength - 16) / 32)); }
          }
        } else {
          for (var i = 0; i < d.length; i += 4) {
            var a = d[i + 3];
            if (a < 16) { d[i + 3] = 0; continue; }
            var dr = d[i] - bgR, dg = d[i + 1] - bgG, db = d[i + 2] - bgB;
            var dist = Math.sqrt(dr * dr + dg * dg + db * db);
            if (dist <= 24) { d[i + 3] = 0; }
            else if (dist < 52) { d[i + 3] = Math.round(a * ((dist - 24) / 28)); }
          }
        }
        ctx.putImageData(imgData, 0, 0);
      }
      var minX = cw, minY = ch, maxX = -1, maxY = -1;
      for (var y = 0; y < ch; y++) {
        for (var x = 0; x < cw; x++) {
          if (d[(y * cw + x) * 4 + 3] > 20) {
            if (x < minX) minX = x;
            if (y < minY) minY = y;
            if (x > maxX) maxX = x;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (maxX - minX >= 4 && maxY - minY >= 4) {
        var pad = 3;
        var cx = Math.max(0, minX - pad), cy = Math.max(0, minY - pad);
        var tw = Math.min(cw - cx, maxX - minX + 1 + pad * 2);
        var th = Math.min(ch - cy, maxY - minY + 1 + pad * 2);
        var out = document.createElement('canvas');
        out.width = tw;
        out.height = th;
        out.getContext('2d').drawImage(c, cx, cy, tw, th, 0, 0, tw, th);
        return out.toDataURL('image/png');
      }
      return c.toDataURL('image/png');
    } catch (e) {
      return null;
    }
  }
  var imgs = Array.prototype.slice.call(document.querySelectorAll('img[data-clean-asset]'));
  var cache = Object.create(null);
  window.__assetsCleanReady = Promise.all(imgs.map(function (img) {
    var src = img.getAttribute('src') || '';
    var pathPart = src.toLowerCase().split('?')[0];
    if (!src || src.indexOf('data:image/svg+xml') === 0 || pathPart.slice(-4) === '.svg') return Promise.resolve();
    function applyClean() {
      if (cache[src]) {
        img.removeAttribute('data-clean-asset');
        img.src = cache[src];
        return;
      }
      var cleaned = cleanRasterImg(img);
      if (cleaned) {
        cache[src] = cleaned;
        img.removeAttribute('data-clean-asset');
        img.src = cleaned;
      }
    }
    if (img.complete && img.naturalWidth > 0) {
      applyClean();
      return Promise.resolve();
    }
    return new Promise(function (resolve) {
      img.addEventListener('load', function () { applyClean(); resolve(); }, { once: true });
      img.addEventListener('error', function () { resolve(); }, { once: true });
    });
  }));
})();
</script>`;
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
    position: relative;
    display: flex;
    align-items: center;
    justify-content: flex-start;
    min-height: 76px;
    width: 170px;
  }
  .sign-assets.has-both {
    justify-content: center;
  }
  .stamp-img {
    position: relative;
    z-index: 1;
    max-height: 74px;
    max-width: 110px;
    width: auto;
    height: auto;
    object-fit: contain;
    opacity: 0.82;
    mix-blend-mode: multiply;
  }
  .sign-img {
    position: relative;
    z-index: 2;
    max-height: 46px;
    max-width: 155px;
    width: auto;
    height: auto;
    object-fit: contain;
    mix-blend-mode: multiply;
  }
  .sign-assets.has-both .sign-img {
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    max-height: 44px;
    max-width: 150px;
  }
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
        <div class="sign-assets ${stampSrc && signSrc ? 'has-both' : ''}">
          ${stampSrc ? `<img class="stamp-img" data-clean-asset="stamp" src="${stampSrc}" alt="Company Seal" />` : ''}
          ${signSrc ? `<img class="sign-img" data-clean-asset="signature" src="${signSrc}" alt="Authorized Signature" />` : ''}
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
  ${getAssetCleanupScript()}
</body>
</html>`;
}

function getIdCardCss({ primary, accent }) {
  return `
  .card-sheet {
    width: 54mm;
    height: 85.6mm;
    position: relative;
    overflow: hidden;
    border: 0.25mm solid #cbd5e1;
    background: #ffffff;
    display: flex;
    flex-direction: column;
  }
  .wave-svg {
    position: absolute;
    left: 0;
    width: 100%;
    pointer-events: none;
    z-index: 1;
  }
  .front-wave-top { top: 0; height: 22mm; }
  .front-wave-bottom { bottom: 0; height: 15.5mm; }
  .front-top-brand {
    position: relative;
    z-index: 2;
    display: flex;
    align-items: center;
    gap: 1.8mm;
    padding: 2.3mm 3.2mm 0;
    color: #ffffff;
    min-height: 11.5mm;
  }
  .brand-badge {
    width: 7.4mm;
    height: 7.4mm;
    border-radius: 1.6mm;
    background: #ffffff;
    padding: 0.45mm;
    object-fit: contain;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 6pt;
    font-weight: 800;
    color: ${primary};
  }
  .brand-divider {
    width: 0.28mm;
    height: 7.2mm;
    background: rgba(255, 255, 255, 0.72);
    flex-shrink: 0;
  }
  .brand-text-wrap {
    min-width: 0;
    flex: 1;
  }
  .front-company {
    font-size: 6pt;
    font-weight: 800;
    line-height: 1.12;
  }
  .front-tagline {
    font-size: 3.9pt;
    font-style: italic;
    color: #e2e8f0;
    line-height: 1.15;
    margin-top: 0.35mm;
  }
  .photo-ring {
    position: relative;
    z-index: 3;
    width: 21mm;
    height: 21mm;
    margin: 0.9mm auto 0;
    border-radius: 50%;
    border: 0.85mm solid ${accent};
    background: #ffffff;
    overflow: hidden;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 0.8mm 2.2mm rgba(15, 23, 42, 0.16);
    flex-shrink: 0;
  }
  .emp-photo {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 6pt;
    color: #64748b;
    background: #f8fafc;
  }
  .role-pill {
    position: relative;
    z-index: 2;
    margin: 2mm auto 0;
    background: ${primary};
    color: #ffffff;
    font-size: 6.2pt;
    font-weight: 800;
    letter-spacing: 0.35px;
    text-transform: uppercase;
    padding: 0.95mm 4.2mm;
    border-radius: 999px;
    max-width: 47mm;
    text-align: center;
    line-height: 1.15;
  }
  .emp-name-big {
    position: relative;
    z-index: 2;
    text-align: center;
    font-size: 8.5pt;
    font-weight: 800;
    color: ${primary};
    text-transform: uppercase;
    letter-spacing: 0.25px;
    margin-top: 1.2mm;
    padding: 0 3mm;
    line-height: 1.15;
  }
  .name-accent-line {
    width: 34mm;
    height: 0.32mm;
    background: ${accent};
    margin: 0.9mm auto 1.9mm;
    opacity: 0.85;
  }
  .front-info-list {
    position: relative;
    z-index: 2;
    padding: 0 3.8mm;
    display: grid;
    gap: 1.3mm;
  }
  .front-info-row {
    display: flex;
    align-items: center;
    gap: 1.3mm;
    font-size: 5.15pt;
    line-height: 1.2;
    color: #0f172a;
  }
  .info-ico {
    width: 3.3mm;
    height: 3.3mm;
    border-radius: 50%;
    background: ${primary};
    color: #ffffff;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  .info-ico svg {
    width: 1.9mm;
    height: 1.9mm;
  }
  .info-lbl {
    width: 13.5mm;
    font-weight: 700;
    color: #1e293b;
    flex-shrink: 0;
    white-space: nowrap;
  }
  .info-colon {
    font-weight: 700;
    color: #334155;
    flex-shrink: 0;
  }
  .info-val {
    font-weight: 600;
    color: #0f172a;
    min-width: 0;
    flex: 1;
    word-break: break-word;
  }
  .front-brand-bottom {
    position: relative;
    z-index: 2;
    margin-top: auto;
    height: 13.8mm;
    display: flex;
    align-items: center;
    gap: 1.8mm;
    padding: 3.3mm 3.2mm 1.2mm;
    color: #ffffff;
  }
  .front-brand-bottom .brand-badge {
    width: 6.6mm;
    height: 6.6mm;
  }
  .front-brand-bottom .brand-divider {
    height: 6.4mm;
  }
  .front-brand-bottom .front-company {
    font-size: 5.4pt;
  }
  .front-brand-bottom .front-tagline {
    font-size: 3.7pt;
  }

  /* Back Side */
  .back-wave-top { top: 0; height: 17.5mm; }
  .back-wave-bottom { bottom: 0; height: 7.5mm; }
  .back-inner {
    position: relative;
    z-index: 2;
    height: 100%;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 1.8mm 3.2mm 0.9mm;
  }
  .back-top-brand {
    display: flex;
    align-items: center;
    gap: 1.8mm;
    color: #ffffff;
    min-height: 10mm;
    padding-top: 0.1mm;
  }
  .back-top-brand .brand-badge {
    width: 6.6mm;
    height: 6.6mm;
  }
  .back-top-brand .brand-divider {
    height: 6.4mm;
  }
  .terms-section {
    text-align: center;
    margin-top: 0.4mm;
  }
  .section-pill {
    display: inline-block;
    background: ${primary};
    color: #ffffff;
    font-size: 5.3pt;
    font-weight: 800;
    padding: 0.6mm 3.8mm;
    border-radius: 999px;
    letter-spacing: 0.2px;
  }
  .tc-list {
    margin-top: 0.9mm;
    display: grid;
    gap: 0.6mm;
    text-align: left;
    padding: 0 0.8mm;
  }
  .tc-item {
    display: flex;
    align-items: flex-start;
    gap: 1.2mm;
    font-size: 4.45pt;
    line-height: 1.22;
    color: #1e293b;
  }
  .tc-num {
    width: 2.7mm;
    height: 2.7mm;
    border-radius: 50%;
    background: ${primary};
    color: #ffffff;
    font-size: 3.9pt;
    font-weight: 800;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    margin-top: 0.1mm;
  }
  .qr-section {
    display: flex;
    flex-direction: column;
    align-items: center;
    margin-top: 0.3mm;
  }
  .qr-box {
    width: 15.5mm;
    height: 15.5mm;
    border: 0.6mm solid ${accent};
    border-radius: 1.6mm;
    padding: 0.55mm;
    background: #ffffff;
    text-align: center;
  }
  .qr-box img { width: 100%; height: 100%; object-fit: contain; display: block; }
  .verify-pill {
    background: ${primary};
    color: #ffffff;
    font-size: 4.8pt;
    font-weight: 800;
    padding: 0.5mm 3.2mm;
    border-radius: 999px;
    margin-top: 0.55mm;
  }
  .back-cyan-rule {
    height: 0.28mm;
    background: ${accent};
    opacity: 0.75;
    margin: 0.45mm 0;
  }
  .back-mid-split {
    display: flex;
    align-items: stretch;
    gap: 1.8mm;
  }
  .back-contact-list {
    flex: 1;
    min-width: 0;
    border-right: 0.25mm solid ${primary};
    padding-right: 1.6mm;
    display: grid;
    gap: 0.6mm;
    font-size: 4.35pt;
    line-height: 1.22;
    color: #0f172a;
  }
  .back-contact-item {
    display: flex;
    align-items: flex-start;
    gap: 1mm;
  }
  .back-contact-item svg {
    width: 2.2mm;
    height: 2.2mm;
    flex-shrink: 0;
    margin-top: 0.12mm;
    color: ${primary};
  }
  .back-contact-item span {
    min-width: 0;
    word-break: break-word;
  }
  .back-sign-seal-box {
    width: 19mm;
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: flex-end;
    text-align: center;
  }
  .sign-seal-stage {
    position: relative;
    width: 18.5mm;
    height: 11mm;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .id-stamp-img {
    position: relative;
    z-index: 1;
    max-height: 10.5mm;
    max-width: 18mm;
    width: auto;
    height: auto;
    object-fit: contain;
    display: block;
    mix-blend-mode: multiply;
    opacity: 0.82;
  }
  .id-sign-img {
    position: relative;
    z-index: 2;
    max-height: 6.8mm;
    max-width: 18mm;
    width: auto;
    height: auto;
    object-fit: contain;
    display: block;
    mix-blend-mode: multiply;
  }
  .sign-seal-stage.has-both .id-sign-img {
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    max-height: 6.5mm;
    max-width: 18mm;
  }
  .back-sign-label {
    border-top: 0.2mm solid #334155;
    padding-top: 0.4mm;
    margin-top: 0.35mm;
    width: 100%;
    font-size: 4pt;
    font-weight: 700;
    color: #0f172a;
    line-height: 1.15;
  }
  .back-sign-dept {
    font-size: 3.7pt;
    font-weight: 600;
    color: #334155;
  }
  .emergency-row {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 1.4mm;
    margin-top: 0.4mm;
    margin-bottom: 1.8mm;
  }
  .emergency-ico {
    width: 3.3mm;
    height: 3.3mm;
    color: #dc2626;
    flex-shrink: 0;
  }
  .emergency-lbl {
    font-size: 4.4pt;
    font-weight: 800;
    color: #dc2626;
    line-height: 1.1;
  }
  .emergency-num {
    font-size: 4.9pt;
    font-weight: 800;
    color: #0f172a;
    line-height: 1.15;
  }
  .back-valid-bar {
    text-align: center;
    color: #ffffff;
    font-size: 4.9pt;
    font-weight: 700;
    padding-top: 1.2mm;
    padding-bottom: 0.3mm;
    letter-spacing: 0.2px;
  }`;
}

function renderIdCardSides({ company, employee, overrides = {}, template, qrDataUrl }) {
  const primary = escapeHtml(company.theme?.primaryColor || '#071d49');
  const accent = escapeHtml(company.theme?.accentColor || '#00b4e6');
  const logoSrc = resolveAssetToDataUri(company.assets?.logoUrl);
  const photoSrc = resolveAssetToDataUri(employee.photoUrl);
  const signSrc = resolveAssetToDataUri(company.assets?.signatureUrl);
  const stampSrc = resolveAssetToDataUri(company.assets?.stampUrl);
  const validity = overrides.idExpiryDate || employee.idExpiryDate;
  const customInstructions = (template?.cardLayout?.backInstructions || '').trim();
  const termsPoints = customInstructions
    ? customInstructions
        .split(/\r?\n|(?<=\.)\s+/)
        .map((s) => interpolatePlaceholders(s.trim(), { company, employee }))
        .filter(Boolean)
        .slice(0, 3)
    : [
        `This card is the property of ${escapeHtml(company.legalName).replace(/\.+$/, '')}.`,
        'It must be returned if found or on leaving the company.',
        'Misuse of this card is a punishable offence.',
      ];
  while (termsPoints.length < 3 && !customInstructions) {
    termsPoints.push('Scan the QR code to verify current employment status online.');
  }

  const frontHtml = `
  <div class="card-sheet">
    <svg class="wave-svg front-wave-top" viewBox="0 0 216 88" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0,78 C46,72 64,46 108,46 C152,46 170,72 216,78 L216,86 C168,80 150,56 108,56 C66,56 48,80 0,86 Z" fill="${accent}" />
      <path d="M0,0 L216,0 L216,74 C170,66 150,42 108,42 C66,42 46,66 0,74 Z" fill="${primary}" />
    </svg>

    <div class="front-top-brand">
      ${
        logoSrc
          ? `<img class="brand-badge" src="${logoSrc}" alt="Logo" />`
          : `<div class="brand-badge">${escapeHtml(company.code || 'HR')}</div>`
      }
      <div class="brand-divider"></div>
      <div class="brand-text-wrap">
        <div class="front-company">${escapeHtml(company.legalName)}</div>
        ${company.tagline ? `<div class="front-tagline">${escapeHtml(company.tagline)}</div>` : ''}
      </div>
    </div>

    <div class="photo-ring">
      ${
        photoSrc
          ? `<img class="emp-photo" src="${photoSrc}" alt="Employee Photo" />`
          : `<div class="emp-photo">NO PHOTO</div>`
      }
    </div>

    <div class="role-pill">${escapeHtml(overrides.designation || employee.designation)}</div>
    <div class="emp-name-big">${escapeHtml(overrides.fullName || employee.fullName)}</div>
    <div class="name-accent-line"></div>

    <div class="front-info-list">
      <div class="front-info-row">
        <span class="info-ico"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M20 6h-4V4c0-1.1-.9-2-2-2h-4c-1.1 0-2 .9-2 2v2H4c-1.1 0-2 .9-2 2v11c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zm-10-2h4v2h-4V4z"/></svg></span>
        <span class="info-lbl">Department</span>
        <span class="info-colon">:</span>
        <span class="info-val">${escapeHtml(overrides.department || employee.department)}</span>
      </div>
      <div class="front-info-row">
        <span class="info-ico"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zM9 8c1.66 0 3 1.34 3 3s-1.34 3-3 3-3-1.34-3-3 1.34-3 3-3zm5 8H4v-1c0-1.66 3.33-2.5 5-2.5s5 .84 5 2.5v1zm6-3h-5v-2h5v2zm0-4h-5V7h5v2z"/></svg></span>
        <span class="info-lbl">ID Number</span>
        <span class="info-colon">:</span>
        <span class="info-val">${escapeHtml(employee.employeeId)}</span>
      </div>
      <div class="front-info-row">
        <span class="info-ico"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M19 4h-1V2h-2v2H8V2H6v2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 16H5V10h14v10zm0-12H5V6h14v2z"/></svg></span>
        <span class="info-lbl">Working Since</span>
        <span class="info-colon">:</span>
        <span class="info-val">${escapeHtml(formatDate(employee.joiningDate))}</span>
      </div>
    </div>

    <svg class="wave-svg front-wave-bottom" viewBox="0 0 216 62" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0,62 L0,24 Q108,-6 216,24 L216,62 Z" fill="${accent}" />
      <path d="M0,62 L0,29 Q108,0 216,29 L216,62 Z" fill="${primary}" />
    </svg>

    <div class="front-brand-bottom">
      ${
        logoSrc
          ? `<img class="brand-badge" src="${logoSrc}" alt="Logo" />`
          : `<div class="brand-badge">${escapeHtml(company.code || 'HR')}</div>`
      }
      <div class="brand-divider"></div>
      <div class="brand-text-wrap">
        <div class="front-company">${escapeHtml(company.legalName)}</div>
        ${company.tagline ? `<div class="front-tagline">${escapeHtml(company.tagline)}</div>` : ''}
      </div>
    </div>
  </div>`;

  const backHtml = `
  <div class="card-sheet">
    <svg class="wave-svg back-wave-top" viewBox="0 0 216 70" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0,0 L216,0 L216,38 C176,42 126,64 0,68 Z" fill="${accent}" />
      <path d="M0,0 L216,0 L216,32 C174,36 124,57 0,61 Z" fill="${primary}" />
    </svg>

    <svg class="wave-svg back-wave-bottom" viewBox="0 0 216 30" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0,6 Q108,0 216,8 L216,30 L0,30 Z" fill="${accent}" />
      <path d="M0,10 Q108,4 216,12 L216,30 L0,30 Z" fill="${primary}" />
    </svg>

    <div class="back-inner">
      <div class="back-top-brand">
        ${
          logoSrc
            ? `<img class="brand-badge" src="${logoSrc}" alt="Logo" />`
            : `<div class="brand-badge">${escapeHtml(company.code || 'HR')}</div>`
        }
        <div class="brand-divider"></div>
        <div class="brand-text-wrap">
          <div class="front-company">${escapeHtml(company.legalName)}</div>
          ${company.tagline ? `<div class="front-tagline">${escapeHtml(company.tagline)}</div>` : ''}
        </div>
      </div>

      <div class="terms-section">
        <span class="section-pill">Terms &amp; Conditions</span>
        <div class="tc-list">
          ${termsPoints
            .map(
              (pt, idx) => `
            <div class="tc-item">
              <span class="tc-num">${idx + 1}</span>
              <span>${pt}</span>
            </div>`
            )
            .join('')}
        </div>
      </div>

      <div class="qr-section">
        <div class="qr-box">
          <img src="${qrDataUrl}" alt="Verification QR" />
        </div>
        <span class="verify-pill">Employee Verification</span>
      </div>

      <div class="back-cyan-rule"></div>

      <div class="back-mid-split">
        <div class="back-contact-list">
          <div class="back-contact-item">
            <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/></svg>
            <span>${escapeHtml(company.address)}</span>
          </div>
          <div class="back-contact-item">
            <svg viewBox="0 0 24 24" fill="currentColor"><path d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4-8 5-8-5V6l8 5 8-5v2z"/></svg>
            <span>${escapeHtml(company.email)}</span>
          </div>
          <div class="back-contact-item">
            <svg viewBox="0 0 24 24" fill="currentColor"><path d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.01-.24c1.12.37 2.33.57 3.58.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1C10.61 21 3 13.39 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.46.57 3.58a1 1 0 0 1-.24 1.01l-2.21 2.2z"/></svg>
            <span>${escapeHtml(company.phone)}</span>
          </div>
          ${
            company.website
              ? `<div class="back-contact-item">
                   <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm6.93 6h-3.17a15.3 15.3 0 0 0-1.38-3.56A8.03 8.03 0 0 1 18.93 8zM12 4.04c.83 1.2 1.48 2.53 1.91 3.96h-3.82c.43-1.43 1.08-2.76 1.91-3.96zM4.26 14C4.1 13.36 4 12.69 4 12s.1-1.36.26-2h3.38c-.08.66-.14 1.32-.14 2s.06 1.34.14 2H4.26zm.81 2h3.17c.32 1.25.78 2.45 1.38 3.56A8.03 8.03 0 0 1 5.07 16zm3.17-8H5.07a8.03 8.03 0 0 1 4.55-3.56A15.3 15.3 0 0 0 8.24 8zM12 19.96c-.83-1.2-1.48-2.53-1.91-3.96h3.82c-.43 1.43-1.08 2.76-1.91 3.96zM14.34 14H9.66c-.09-.66-.16-1.32-.16-2s.07-1.34.16-2h4.68c.09.66.16 1.32.16 2s-.07 1.34-.16 2zm.04 5.56c.6-1.11 1.06-2.31 1.38-3.56h3.17a8.03 8.03 0 0 1-4.55 3.56zM16.36 14c.08-.66.14-1.32.14-2s-.06-1.34-.14-2h3.38c.16.64.26 1.31.26 2s-.1 1.36-.26 2h-3.38z"/></svg>
                   <span>${escapeHtml(company.website)}</span>
                 </div>`
              : ''
          }
        </div>

        <div class="back-sign-seal-box">
          ${
            stampSrc || signSrc
              ? `<div class="sign-seal-stage ${stampSrc && signSrc ? 'has-both' : ''}">
                   ${stampSrc ? `<img class="id-stamp-img" data-clean-asset="stamp" src="${stampSrc}" alt="Official Seal" />` : ''}
                   ${signSrc ? `<img class="id-sign-img" data-clean-asset="signature" src="${signSrc}" alt="Authorized Signature" />` : ''}
                 </div>`
              : ''
          }
          <div class="back-sign-label">Authorized Signatory</div>
          <div class="back-sign-dept">${escapeHtml(company.assets?.signatoryDesignation || 'HR Department')}</div>
        </div>
      </div>

      <div class="emergency-row">
        <svg class="emergency-ico" viewBox="0 0 24 24" fill="currentColor"><path d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.01-.24c1.12.37 2.33.57 3.58.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1C10.61 21 3 13.39 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.46.57 3.58a1 1 0 0 1-.24 1.01l-2.21 2.2z"/></svg>
        <div>
          <div class="emergency-lbl">Emergency Contact</div>
          <div class="emergency-num">${escapeHtml(employee.emergencyContact || employee.mobile)}</div>
        </div>
      </div>

      <div class="back-valid-bar">
        ${validity ? `Valid Till : ${escapeHtml(formatDate(validity))}` : `ID : ${escapeHtml(employee.employeeId)}`}
      </div>
    </div>
  </div>`;

  return { frontHtml, backHtml };
}

function buildIdCardHtml(params) {
  const primary = escapeHtml(params.company.theme?.primaryColor || '#0f2d52');
  const accent = escapeHtml(params.company.theme?.accentColor || '#14b8a6');
  const { frontHtml, backHtml } = renderIdCardSides(params);

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<style>
  @page { size: 54mm 85.6mm; margin: 0; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: 'Segoe UI', Arial, sans-serif; background: #ffffff; color: #0f172a; }
  @media screen {
    body {
      padding: 18px;
      display: flex;
      flex-direction: row;
      flex-wrap: wrap;
      justify-content: center;
      align-items: flex-start;
      gap: 18px;
      background: #f8fafc;
    }
    .card-sheet { box-shadow: 0 4px 16px rgba(15, 23, 42, 0.16); border-radius: 3mm; }
  }
  .card-sheet { page-break-after: always; }
  .card-sheet:last-child { page-break-after: auto; }
  ${getIdCardCss({ primary, accent })}
</style>
</head>
<body>${frontHtml}${backHtml}${getAssetCleanupScript()}</body>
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
<body>${frontHtml}${backHtml}${getAssetCleanupScript()}</body>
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
  const perPage = isId ? 6 : 8;
  for (const group of chunk(renderedSides, perPage)) {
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
    grid-template-columns: repeat(${isId ? 3 : 2}, auto);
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
<body>${pages.join('')}${getAssetCleanupScript()}</body>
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
