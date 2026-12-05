import * as XLSX from 'xlsx';
import { parse } from 'csv-parse/sync';

/**
 * Transparently calculates monthly earnings, attendance proration, deductions, and net pay.
 */
export function calculateSalarySlip({
  employee,
  company,
  payMonth = '',
  totalDays = 26,
  presentDays = 26,
  paidLeaveDays = 0,
  overtimeAmount = 0,
  incentiveAmount = 0,
  bonusAmount = 0,
  advanceDeduction = 0,
  otherDeduction = 0,
  remarks = '',
}) {
  const sal = employee.salary || {};
  const workingDays = Math.max(1, Number(totalDays || company?.salaryConfig?.workingDaysPerMonth || 26));
  const payableDays = Math.min(
    workingDays,
    Math.max(0, Number(presentDays || 0) + Number(paidLeaveDays || 0))
  );
  const ratio = payableDays / workingDays;

  const baseBasic = Number(sal.basic || Math.round((sal.monthlyGross || 0) * 0.5));
  const baseHra = Number(sal.hra || Math.round((sal.monthlyGross || 0) * 0.2));
  const baseConveyance = Number(sal.conveyance || Math.round((sal.monthlyGross || 0) * 0.1));
  const baseSpecial = Number(
    sal.specialAllowance || Math.max(0, (sal.monthlyGross || 0) - baseBasic - baseHra - baseConveyance)
  );
  const baseOther = Number(sal.otherAllowance || 0);

  const earnedBasic = Math.round(baseBasic * ratio);
  const earnedHra = Math.round(baseHra * ratio);
  const earnedConveyance = Math.round(baseConveyance * ratio);
  const earnedSpecial = Math.round(baseSpecial * ratio);
  const earnedOther = Math.round(baseOther * ratio);

  const overtime = Math.max(0, Number(overtimeAmount || 0));
  const incentive = Math.max(0, Number(incentiveAmount || 0));
  const bonus = Math.max(0, Number(bonusAmount || 0));

  const grossEarnings =
    earnedBasic + earnedHra + earnedConveyance + earnedSpecial + earnedOther + overtime + incentive + bonus;

  const pfPercent = Number(company?.salaryConfig?.pfPercent || 0);
  const esicPercent = Number(company?.salaryConfig?.esicPercent || 0);

  const pfDeduction = Number(
    sal.pfDeduction > 0 ? sal.pfDeduction : Math.round((earnedBasic * pfPercent) / 100)
  );
  const esicDeduction = Number(
    sal.esicDeduction > 0 ? sal.esicDeduction : Math.round((grossEarnings * esicPercent) / 100)
  );
  const professionalTax = Number(sal.professionalTax || company?.salaryConfig?.professionalTax || 0);
  const tdsDeduction = Number(sal.tdsDeduction || 0);
  const advance = Math.max(0, Number(advanceDeduction || 0));
  const otherDed = Math.max(0, Number(otherDeduction || 0));

  const totalDeductions =
    pfDeduction + esicDeduction + professionalTax + tdsDeduction + advance + otherDed;
  const netPay = Math.max(0, grossEarnings - totalDeductions);

  return {
    payMonth: payMonth || new Date().toISOString().slice(0, 7),
    totalWorkingDays: workingDays,
    presentDays: Number(presentDays || 0),
    paidLeaveDays: Number(paidLeaveDays || 0),
    payableDays,
    lossOfPayDays: Math.max(0, Number((workingDays - payableDays).toFixed(2))),
    attendanceRatio: Number(ratio.toFixed(4)),
    earnings: {
      basic: earnedBasic,
      hra: earnedHra,
      conveyance: earnedConveyance,
      specialAllowance: earnedSpecial,
      otherAllowance: earnedOther,
      overtime,
      incentive,
      bonus,
    },
    deductions: {
      pf: pfDeduction,
      esic: esicDeduction,
      professionalTax,
      tds: tdsDeduction,
      advance,
      other: otherDed,
    },
    grossEarnings,
    totalDeductions,
    netPay,
    currency: company?.salaryConfig?.currencySymbol || 'INR',
    remarks,
  };
}

function parseSpreadsheetRows(buffer, filename = '') {
  const lower = filename.toLowerCase();
  let rows = [];

  if (lower.endsWith('.csv')) {
    const text = buffer.toString('utf8');
    rows = parse(text, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    });
  } else {
    const workbook = XLSX.read(buffer, { type: 'buffer' });
    const firstSheet = workbook.SheetNames[0];
    if (!firstSheet) return [];
    rows = XLSX.utils.sheet_to_json(workbook.Sheets[firstSheet], { defval: '' });
  }

  return rows.map((row) => {
    const normalized = {};
    for (const [k, v] of Object.entries(row)) {
      normalized[String(k).trim().toLowerCase().replace(/[^a-z0-9]/g, '')] = v;
    }
    return normalized;
  });
}

/**
 * Parses an exported CSV or Excel sheet from existing attendance software.
 */
export function parseAttendanceExport(buffer, filename = '') {
  return parseSpreadsheetRows(buffer, filename).map((normalized) => ({
    employeeId: String(
      normalized.employeeid || normalized.empid || normalized.empcode || normalized.code || ''
    )
      .trim()
      .toUpperCase(),
    employeeName: String(normalized.employeename || normalized.name || normalized.fullname || '').trim(),
    payMonth: String(normalized.paymonth || normalized.month || '').trim(),
    totalDays: Number(normalized.totaldays || normalized.workingdays || 26) || 26,
    presentDays: Number(normalized.presentdays || normalized.present || normalized.workeddays || 0) || 0,
    paidLeaveDays: Number(normalized.paidleave || normalized.paidleavedays || normalized.leave || 0) || 0,
    overtimeAmount: Number(normalized.overtime || normalized.overtimeamount || 0) || 0,
    incentiveAmount: Number(normalized.incentive || normalized.incentiveamount || 0) || 0,
    bonusAmount: Number(normalized.bonus || normalized.bonusamount || 0) || 0,
    advanceDeduction: Number(normalized.advance || normalized.advancededuction || 0) || 0,
    otherDeduction: Number(normalized.otherdeduction || normalized.deduction || 0) || 0,
    remarks: String(normalized.remarks || normalized.note || '').trim(),
  }));
}

/**
 * Parses a CSV/Excel file for bulk employee master import.
 */
export function parseEmployeeImport(buffer, filename = '') {
  return parseSpreadsheetRows(buffer, filename).map((n) => ({
    employeeId: String(n.employeeid || n.empid || n.empcode || n.code || '').trim().toUpperCase(),
    fullName: String(n.fullname || n.employeename || n.name || '').trim(),
    fatherOrGuardianName: String(n.fatherorguardianname || n.fathername || n.guardianname || '').trim(),
    residentialAddress: String(n.residentialaddress || n.address || '').trim(),
    mobile: String(n.mobile || n.phone || n.contact || '').trim(),
    email: String(n.email || n.emailaddress || '').trim().toLowerCase(),
    department: String(n.department || n.dept || '').trim(),
    designation: String(n.designation || n.role || n.jobprofile || '').trim(),
    monthlyGross: Number(n.monthlygross || n.grosssalary || n.salary || 0) || 0,
    basic: Number(n.basic || 0) || 0,
    hra: Number(n.hra || 0) || 0,
    conveyance: Number(n.conveyance || 0) || 0,
    specialAllowance: Number(n.specialallowance || 0) || 0,
    joiningDate: n.joiningdate || n.doj || '',
    employmentStatus: String(n.employmentstatus || n.status || 'active').trim().toLowerCase() || 'active',
    authorizedSignatory: String(n.authorizedsignatory || n.signatory || '').trim(),
    emergencyContact: String(n.emergencycontact || '').trim(),
    probationMonths: n.probationmonths !== undefined && n.probationmonths !== '' ? Number(n.probationmonths) : 3,
    noticePeriodDays: n.noticeperioddays !== undefined && n.noticeperioddays !== '' ? Number(n.noticeperioddays) : 30,
  }));
}
