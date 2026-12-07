process.env.NODE_ENV = 'test';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  decryptSecret,
  encryptSecret,
  generateVerificationToken,
  maskEmail,
  maskIdentifier,
} from '../src/utils/crypto.js';
import { calculateSalarySlip, parseAttendanceExport, parseEmployeeImport } from '../src/utils/salaryCalculator.js';
import { renderDocumentHtml, renderMultiCardSheetHtml } from '../src/utils/templateRenderer.js';

test('AES-256-GCM encryptSecret / decryptSecret round-trip', () => {
  const secret = 'smtp-super-secret-password-2026';
  const encrypted = encryptSecret(secret, 'custom-test-key');
  assert.notEqual(encrypted, secret);
  assert.equal(decryptSecret(encrypted, 'custom-test-key'), secret);
});

test('Verification tokens are unpredictable and public masking hides PII', () => {
  const t1 = generateVerificationToken();
  const t2 = generateVerificationToken();
  assert.notEqual(t1, t2);
  assert.ok(t1.length >= 24);
  assert.equal(maskIdentifier('YGI-EMP-001', 3), 'YG******001');
  assert.equal(maskEmail('rohit.sharma@yatharth.in'), 'ro***@yatharth.in');
});

test('Salary slip calculation & CSV attendance import work transparently', () => {
  const csv = Buffer.from(
    'employeeId,payMonth,totalDays,presentDays,paidLeaveDays,incentiveAmount,advanceDeduction\nYGI-EMP-001,2026-11,26,24,1,1500,500\n'
  );
  const rows = parseAttendanceExport(csv, 'attendance.csv');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].employeeId, 'YGI-EMP-001');
  assert.equal(rows[0].presentDays, 24);

  const slip = calculateSalarySlip({
    employee: {
      salary: {
        monthlyGross: 26000,
        basic: 13000,
        hra: 5200,
        conveyance: 2600,
        specialAllowance: 5200,
        professionalTax: 200,
      },
    },
    company: { salaryConfig: { workingDaysPerMonth: 26 } },
    ...rows[0],
  });

  assert.equal(slip.payableDays, 25);
  assert.equal(slip.lossOfPayDays, 1);
  assert.equal(slip.earnings.basic, 12500);
  assert.equal(slip.earnings.incentive, 1500);
  assert.equal(slip.deductions.advance, 500);
  assert.equal(slip.deductions.professionalTax, 200);
  assert.equal(slip.netPay, slip.grossEarnings - slip.totalDeductions);
});

test('Company A branding and policies never leak into Company B rendered HTML', async () => {
  const companyA = {
    name: 'Company Alpha',
    legalName: 'Company Alpha Pvt Ltd',
    code: 'ALP',
    address: 'Alpha Tower',
    phone: '1111111111',
    email: 'hr@alpha.com',
    theme: { primaryColor: '#112233', accentColor: '#ff9900' },
    assets: { signatoryName: 'Alpha Boss' },
    salaryConfig: { currencySymbol: 'INR' },
  };
  const companyB = {
    name: 'Company Beta',
    legalName: 'Company Beta LLP',
    code: 'BET',
    address: 'Beta Plaza',
    phone: '2222222222',
    email: 'hr@beta.com',
    theme: { primaryColor: '#445566', accentColor: '#00aa88' },
    assets: { signatoryName: 'Beta Boss' },
    salaryConfig: { currencySymbol: 'INR' },
  };
  const employee = {
    employeeId: 'BET-001',
    fullName: 'Anita Devi',
    fatherOrGuardianName: 'Ram Kumar',
    residentialAddress: 'Siwan',
    mobile: '9999999999',
    email: 'anita@beta.com',
    department: 'Front Office',
    designation: 'Receptionist',
    joiningDate: new Date('2026-05-01'),
    salary: { monthlyGross: 18000 },
  };

  const renderedB = await renderDocumentHtml({
    company: companyB,
    documentType: 'offer_letter',
    documentNumber: 'BET/HR/2026/1001',
    employee,
    jobProfile: {
      defaultWorkingHours: '9 AM to 6 PM',
      clauses: [{ title: 'Beta Front Desk Policy', body: 'Beta specific rule' }],
    },
  });

  assert.equal(renderedB.pageFormat, 'A4');
  assert.ok(renderedB.html.includes('Company Beta LLP'));
  assert.ok(renderedB.html.includes('Beta Front Desk Policy'));
  assert.ok(!renderedB.html.includes('Company Alpha'));
});

test('Bulk employee CSV import & A4 multi-card print sheet rendering', async () => {
  const empCsv = Buffer.from(
    'employeeId,fullName,fatherOrGuardianName,residentialAddress,mobile,email,department,designation,monthlyGross,joiningDate\n' +
      'HSP-901,Raju Kumar,Mohan Kumar,Siwan,9876543210,raju@hsp.in,Front Office,Receptionist,18000,2026-11-01\n'
  );
  const parsed = parseEmployeeImport(empCsv, 'employees.csv');
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].employeeId, 'HSP-901');
  assert.equal(parsed[0].monthlyGross, 18000);

  const sheetHtml = await renderMultiCardSheetHtml({
    company: {
      name: 'Hotel Siwan Palace',
      legalName: 'Hotel Siwan Palace Hospitality Pvt. Ltd.',
      code: 'HSP',
      address: 'Siwan',
      phone: '9876544004',
      email: 'hr@hsp.in',
      theme: { primaryColor: '#7c2d12', accentColor: '#ca8a04' },
      assets: {},
    },
    cardType: 'employee_id_card',
    items: [
      {
        employee: { ...parsed[0], joiningDate: new Date('2026-11-01') },
        verificationUrl: 'http://localhost:5000/verify/demo-token-123',
      },
    ],
    side: 'both',
  });
  assert.ok(sheetHtml.includes('a4-sheet'));
  assert.ok(sheetHtml.includes('HSP-901'));
  assert.ok(sheetHtml.includes('(FRONT)'));
  assert.ok(sheetHtml.includes('(BACK)'));
});

test('ID card rendering includes clean signature & seal containers and cleanup script', async () => {
  const rendered = await renderDocumentHtml({
    company: {
      name: 'Test Org',
      legalName: 'Test Org Pvt Ltd',
      code: 'TST',
      address: 'Siwan',
      phone: '+91-9999999999',
      email: 'hr@test.in',
      theme: { primaryColor: '#0f2d52', accentColor: '#d97706' },
      assets: {
        signatureUrl: 'data:image/png;base64,iVBORw0KGgo=',
        stampUrl: 'data:image/png;base64,iVBORw0KGgo=',
      },
    },
    documentType: 'employee_id_card',
    documentNumber: 'TST-ID-1',
    employee: {
      employeeId: 'TST-01',
      fullName: 'Test User',
      fatherOrGuardianName: 'Guardian',
      designation: 'Executive',
      department: 'HR',
      mobile: '9999999999',
      joiningDate: new Date('2026-12-01'),
    },
    verificationUrl: 'https://verify.test.in/verify/token',
  });

  assert.equal(rendered.pageFormat, 'ID_CARD');
  assert.ok(rendered.html.includes('class="id-sign-img" data-clean-asset="signature"'));
  assert.ok(rendered.html.includes('class="id-stamp-img" data-clean-asset="stamp"'));
  assert.ok(rendered.html.includes('sign-seal-stage has-both'));
  assert.ok(rendered.html.includes('window.__assetsCleanReady'));

  const letter = await renderDocumentHtml({
    company: {
      name: 'Test Org',
      legalName: 'Test Org Pvt Ltd',
      code: 'TST',
      address: 'Siwan',
      phone: '+91-9999999999',
      email: 'hr@test.in',
      theme: { primaryColor: '#0f2d52', accentColor: '#d97706' },
      assets: {
        signatureUrl: 'data:image/png;base64,iVBORw0KGgo=',
        stampUrl: 'data:image/png;base64,iVBORw0KGgo=',
      },
    },
    documentType: 'offer_letter',
    documentNumber: 'TST-OFR-1',
    employee: {
      employeeId: 'TST-01',
      fullName: 'Test User',
      fatherOrGuardianName: 'Guardian',
      residentialAddress: 'Siwan',
      designation: 'Executive',
      department: 'HR',
      mobile: '9999999999',
      joiningDate: new Date('2026-12-01'),
      salary: { monthlyGross: 25000 },
    },
  });

  assert.equal(letter.pageFormat, 'A4');
  assert.ok(letter.html.includes('class="sign-assets has-both"'));
});
