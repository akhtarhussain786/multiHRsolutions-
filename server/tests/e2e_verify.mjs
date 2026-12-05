import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '../..');
const testDbDir = path.join(rootDir, '.data', `e2e-mongo-${Date.now()}`);

fs.mkdirSync(testDbDir, { recursive: true });

const mongodPath = 'C:\\Program Files\\MongoDB\\mongodb-win32-x86_64-windows-8.0.4\\bin\\mongod.exe';
const mongoPort = 27019;
process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = `mongodb://127.0.0.1:${mongoPort}/multicompany_hr_e2e`;
process.env.JWT_SECRET = 'e2e_test_jwt_secret_key_for_automated_verification_suite_2026';
process.env.BACKUP_ENCRYPTION_KEY = 'e2e_test_backup_key_for_automated_verification_suite_2026';
process.env.PUBLIC_APP_URL = 'https://verify.example.com';
process.env.PORT = '0';

const mongod = spawn(mongodPath, ['--dbpath', testDbDir, '--port', String(mongoPort), '--bind_ip', '127.0.0.1'], {
  stdio: ['ignore', 'pipe', 'pipe'],
});
mongod.stdout.on('data', (d) => {
  const txt = d.toString();
  if (txt.includes('"s":"E"') || txt.includes('"s":"F"') || txt.includes('Waiting for connections')) {
    console.log('[mongod]', txt.trim().slice(0, 260));
  }
});
mongod.stderr.on('data', (d) => console.error('[mongod stderr]', d.toString().trim()));
mongod.on('exit', (code) => {
  if (code !== null && code !== 0) console.error('[mongod exited]', code);
});

async function waitForMongo() {
  const { default: mongoose } = await import('mongoose');
  let lastErr = null;
  for (let i = 0; i < 20; i++) {
    try {
      await mongoose.connect(process.env.MONGODB_URI, {
        serverSelectionTimeoutMS: 3000,
        directConnection: true,
        family: 4,
      });
      return;
    } catch (e) {
      lastErr = e;
      await new Promise((r) => setTimeout(r, 400));
    }
  }
  throw new Error(`Timed out waiting for temporary mongod: ${lastErr?.message}`);
}

try {
  await waitForMongo();
  console.log('[E2E] Temporary MongoDB started.');

  const { runSeed } = await import('../src/seed/seedData.js');
  await runSeed({ closeConnection: false });

  const { createApp } = await import('../src/app.js');
  const { closePdfBrowser } = await import('../src/utils/pdfGenerator.js');
  const { disconnectDB } = await import('../src/config/db.js');

  const app = createApp();
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  console.log(`[E2E] Express server listening on ${baseUrl}`);

  try {
    // 1. SEO Routes Check
    const robotsRes = await fetch(`${baseUrl}/robots.txt`);
    assert.equal(robotsRes.status, 200);
    const robotsTxt = await robotsRes.text();
    assert.ok(robotsTxt.includes('Disallow: /verify'));
    assert.ok(robotsTxt.includes('Sitemap:'));

    const sitemapRes = await fetch(`${baseUrl}/sitemap.xml`);
    assert.equal(sitemapRes.status, 200);
    const sitemapXml = await sitemapRes.text();
    assert.ok(sitemapXml.includes('<urlset'));
    assert.ok(sitemapXml.includes('yatharth-group-of-institution'));

    const landingRes = await fetch(`${baseUrl}/`);
    assert.equal(landingRes.status, 200);
    const landingHtml = await landingRes.text();
    assert.ok(landingHtml.includes('<meta name="robots" content="index, follow" />'));

    const verifyPageRes = await fetch(`${baseUrl}/verify/demo-token`);
    assert.equal(verifyPageRes.status, 200);
    assert.equal(verifyPageRes.headers.get('x-robots-tag'), 'noindex, nofollow');

    // 2. Super Admin Login
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'admin', password: 'Admin@2026!' }),
    });
    assert.equal(loginRes.status, 200);
    const { token: adminToken } = await loginRes.json();

    // 3. Company Operator Isolation Check (siwan_ops -> Hotel Siwan Palace only)
    const opLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'siwan_ops', password: 'Operator@2026!' }),
    });
    const { token: opToken } = await opLoginRes.json();
    const opCompaniesRes = await fetch(`${baseUrl}/api/companies`, {
      headers: { Authorization: `Bearer ${opToken}` },
    });
    const opCompaniesData = await opCompaniesRes.json();
    assert.equal(opCompaniesData.companies.length, 1);
    assert.equal(opCompaniesData.companies[0].code, 'HSP');

    // 4. Super Admin gets all 4 seeded companies
    const compRes = await fetch(`${baseUrl}/api/companies`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const { companies } = await compRes.json();
    assert.equal(companies.length, 4);
    const ygi = companies.find((c) => c.code === 'YGI');
    const hsp = companies.find((c) => c.code === 'HSP');

    // Operator cannot access YGI employees
    const forbiddenEmp = await fetch(`${baseUrl}/api/employees?companyId=${ygi._id}`, {
      headers: { Authorization: `Bearer ${opToken}` },
    });
    assert.equal(forbiddenEmp.status, 403);

    // 5. Fetch YGI employee & issue Offer Letter + ID Card PDF (Chromium)
    const empRes = await fetch(`${baseUrl}/api/employees?companyId=${ygi._id}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const { employees } = await empRes.json();
    assert.ok(employees.length >= 1);
    const emp = employees[0];

    // Cross-company block: cannot issue HSP document for YGI employee
    const crossCompanyRes = await fetch(`${baseUrl}/api/documents/issue`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        companyId: hsp._id,
        documentType: 'offer_letter',
        employeeId: emp._id,
      }),
    });
    assert.equal(crossCompanyRes.status, 404);

    // Issue Offer Letter PDF
    const issueOfferRes = await fetch(`${baseUrl}/api/documents/issue`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        companyId: ygi._id,
        documentType: 'offer_letter',
        employeeId: emp._id,
      }),
    });
    assert.equal(issueOfferRes.status, 201);
    const issuedOffer = await issueOfferRes.json();
    assert.ok(issuedOffer.document.documentNumber.startsWith('YGI/HR/2026/'));

    // Download PDF and verify %PDF- header
    const pdfRes = await fetch(`${baseUrl}/api/documents/${issuedOffer.document._id}/pdf?logDownload=true`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(pdfRes.status, 200);
    const pdfBuf = Buffer.from(await pdfRes.arrayBuffer());
    assert.equal(pdfBuf.subarray(0, 5).toString('utf8'), '%PDF-');

    // Reissue without overwriting original
    const reissueRes = await fetch(`${baseUrl}/api/documents/${issuedOffer.document._id}/reissue`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ reason: 'E2E correction test', overrides: { designation: 'Senior Marketing Executive' } }),
    });
    assert.equal(reissueRes.status, 201);
    const reissued = await reissueRes.json();
    assert.equal(reissued.document.versionNumber, 2);
    assert.equal(reissued.document.reissueOfDocumentId, issuedOffer.document._id);

    // 6. Issue ID Card + Verify Public QR + Deactivate ID Card + Re-verify live status
    const issueIdRes = await fetch(`${baseUrl}/api/documents/issue`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        companyId: ygi._id,
        documentType: 'employee_id_card',
        employeeId: emp._id,
      }),
    });
    assert.equal(issueIdRes.status, 201);
    const issuedCardData = await issueIdRes.json();
    const qrToken = issuedCardData.verificationCard.verificationToken;

    const pubVerify1 = await fetch(`${baseUrl}/api/verification/public/${qrToken}`);
    assert.equal(pubVerify1.status, 200);
    const v1 = await pubVerify1.json();
    assert.equal(v1.verified, true);
    assert.equal(v1.status, 'ACTIVE');
    assert.ok(v1.employee.maskedEmployeeId.includes('*'));

    // Deactivate ID card
    const blockRes = await fetch(`${baseUrl}/api/verification/${issuedCardData.verificationCard._id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ status: 'INACTIVE', reason: 'E2E deactivation check' }),
    });
    assert.equal(blockRes.status, 200);

    // Same printed token immediately returns INACTIVE
    const pubVerify2 = await fetch(`${baseUrl}/api/verification/public/${qrToken}`);
    const v2 = await pubVerify2.json();
    assert.equal(v2.verified, false);
    assert.equal(v2.status, 'INACTIVE');

    // Forged/unknown token blocked
    const forgedRes = await fetch(`${baseUrl}/api/verification/public/forged-fake-token-123456`);
    assert.equal(forgedRes.status, 404);

    // 7. Encrypted Backup Export & Restore
    const backupRes = await fetch(`${baseUrl}/api/backups/export`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ passphrase: 'e2e-backup-password' }),
    });
    assert.equal(backupRes.status, 200);
    const backupData = await backupRes.json();
    assert.ok(backupData.encryptedPayload.includes(':'));

    const restoreRes = await fetch(`${baseUrl}/api/backups/restore`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        encryptedPayload: backupData.encryptedPayload,
        passphrase: 'e2e-backup-password',
        mode: 'merge',
      }),
    });
    assert.equal(restoreRes.status, 200);

    console.log('[E2E] ALL E2E ACCEPTANCE CHECKS PASSED!');
  } finally {
    server.close();
    await closePdfBrowser();
    await disconnectDB();
  }
} catch (err) {
  console.error('[E2E] FAILED:', err);
  process.exitCode = 1;
} finally {
  await new Promise((resolve) => {
    mongod.once('close', resolve);
    mongod.kill();
    setTimeout(resolve, 2500);
  });
  try {
    fs.rmSync(testDbDir, { recursive: true, force: true });
  } catch {
    // Windows may hold diagnostic lock briefly
  }
}
