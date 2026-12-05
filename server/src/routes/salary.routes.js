import express from 'express';
import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';
import { Company } from '../models/Company.js';
import { Employee } from '../models/Employee.js';
import { DocumentTemplate } from '../models/DocumentTemplate.js';
import { IssuedDocument } from '../models/IssuedDocument.js';
import { requireAuth, requireCompanyAccess } from '../middleware/auth.js';
import { uploadSpreadsheet } from '../middleware/upload.js';
import { calculateSalarySlip, parseAttendanceExport } from '../utils/salaryCalculator.js';
import { renderDocumentHtml } from '../utils/templateRenderer.js';
import { generatePdfBufferFromHtml } from '../utils/pdfGenerator.js';
import { allocateUniqueDocumentNumber } from './document.routes.js';
import { recordAudit } from '../utils/audit.js';
import { env } from '../config/env.js';

const router = express.Router();

router.get('/attendance-template', requireAuth, requireCompanyAccess((req) => req.query.companyId), async (req, res, next) => {
  try {
    const company = await Company.findById(req.companyId);
    const employees = await Employee.find({ companyId: req.companyId, employmentStatus: { $in: ['active', 'probation'] } })
      .sort({ employeeId: 1 })
      .lean();
    const month = new Date().toISOString().slice(0, 7);
    const workingDays = company?.salaryConfig?.workingDaysPerMonth || 26;
    const header =
      'employeeId,employeeName,payMonth,totalDays,presentDays,paidLeaveDays,overtimeAmount,incentiveAmount,bonusAmount,advanceDeduction,otherDeduction,remarks';
    const lines =
      employees.length > 0
        ? employees.map((e) => `${e.employeeId},"${e.fullName.replace(/"/g, '""')}",${month},${workingDays},${workingDays},0,0,0,0,0,0,Regular payroll`)
        : [`${company?.code || 'EMP'}-001,Sample Employee,${month},${workingDays},${workingDays},0,0,0,0,0,0,Sample`];

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${company?.code || 'HR'}-attendance-template.csv"`);
    res.send(`${header}\n${lines.join('\n')}\n`);
  } catch (err) {
    next(err);
  }
});

router.post('/calculate', requireAuth, requireCompanyAccess((req) => req.body.companyId), async (req, res, next) => {
  try {
    const company = await Company.findById(req.companyId);
    const employee = await Employee.findOne({ _id: req.body.employeeId, companyId: req.companyId });
    if (!company || !employee) {
      return res.status(404).json({ error: 'Company or employee not found.' });
    }

    const calculation = calculateSalarySlip({
      employee: employee.toObject(),
      company: company.toObject(),
      ...req.body,
    });
    res.json({ calculation });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/import-attendance',
  requireAuth,
  uploadSpreadsheet.single('file'),
  requireCompanyAccess((req) => req.body.companyId || req.query.companyId),
  async (req, res, next) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'Attendance CSV or Excel file is required.' });
      }
      const company = await Company.findById(req.companyId);
      if (!company) return res.status(404).json({ error: 'Company not found.' });

      const parsedRows = parseAttendanceExport(req.file.buffer, req.file.originalname);
      const employees = await Employee.find({ companyId: req.companyId });
      const empByCode = new Map(employees.map((e) => [e.employeeId.toUpperCase(), e]));

      const matched = [];
      const unmatched = [];

      for (const row of parsedRows) {
        const emp = empByCode.get(row.employeeId);
        if (!emp) {
          unmatched.push(row);
          continue;
        }
        const calc = calculateSalarySlip({
          employee: emp.toObject(),
          company: company.toObject(),
          ...row,
        });
        matched.push({
          employee: {
            _id: emp._id,
            employeeId: emp.employeeId,
            fullName: emp.fullName,
            designation: emp.designation,
          },
          attendanceRow: row,
          calculation: calc,
        });
      }

      res.json({
        totalRows: parsedRows.length,
        matchedCount: matched.length,
        unmatchedCount: unmatched.length,
        matched,
        unmatched,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post('/bulk-generate-zip', requireAuth, requireCompanyAccess((req) => req.body.companyId), async (req, res, next) => {
  try {
    const { rows = [] } = req.body;
    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ error: 'At least one matched attendance row is required.' });
    }

    const company = await Company.findById(req.companyId);
    if (!company) return res.status(404).json({ error: 'Company not found.' });

    const template = await DocumentTemplate.findOne({
      companyId: company._id,
      documentType: 'salary_slip',
      jobProfileId: null,
      isActive: true,
    });

    if (!fs.existsSync(env.generatedPdfDir)) {
      fs.mkdirSync(env.generatedPdfDir, { recursive: true });
    }

    const zip = new JSZip();
    const issuedNumbers = [];

    for (const item of rows) {
      const empId = item.employeeId || item.employee?._id;
      const emp = await Employee.findOne({
        companyId: company._id,
        ...(item.employee?._id ? { _id: item.employee._id } : { employeeId: String(empId || '').toUpperCase() }),
      });
      if (!emp) continue;

      const att = item.attendanceRow || item;
      const salarySlip = calculateSalarySlip({
        employee: emp.toObject(),
        company: company.toObject(),
        ...att,
      });
      const documentNumber = await allocateUniqueDocumentNumber(company);
      const issueDate = new Date();
      const { html, pageFormat } = await renderDocumentHtml({
        company: company.toObject(),
        documentType: 'salary_slip',
        documentNumber,
        issueDate,
        employee: emp.toObject(),
        template: template?.toObject() || null,
        salarySlip,
      });

      const pdfBuffer = await generatePdfBufferFromHtml(html, pageFormat);
      const safeFilename = `${company.code}-${documentNumber.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;
      fs.writeFileSync(path.join(env.generatedPdfDir, safeFilename), pdfBuffer);

      await IssuedDocument.create({
        companyId: company._id,
        employeeObjectId: emp._id,
        documentType: 'salary_slip',
        documentNumber,
        templateId: template?._id || null,
        templateVersion: template?.version || 1,
        issueDate,
        issuedBy: req.user._id,
        issuedByUsername: req.user.username,
        versionNumber: 1,
        status: 'issued',
        snapshot: {
          company: {
            _id: company._id,
            name: company.name,
            legalName: company.legalName,
            code: company.code,
            address: company.address,
            phone: company.phone,
            email: company.email,
            website: company.website,
            theme: company.theme,
            assets: company.assets,
          },
          employee: {
            _id: emp._id,
            employeeId: emp.employeeId,
            fullName: emp.fullName,
            designation: emp.designation,
            department: emp.department,
            mobile: emp.mobile,
            email: emp.email,
          },
          salarySlip,
          renderedHtml: html,
          pageFormat,
        },
        pdfFilename: safeFilename,
      });

      const zipEntryName = `${emp.employeeId}_${emp.fullName.replace(/[^a-zA-Z0-9]+/g, '_')}_${salarySlip.payMonth}.pdf`;
      zip.file(zipEntryName, pdfBuffer);
      issuedNumbers.push(documentNumber);
    }

    if (issuedNumbers.length === 0) {
      return res.status(400).json({ error: 'No matching employees found for bulk generation.' });
    }

    await recordAudit({
      companyId: company._id,
      user: req.user,
      action: 'BULK_SALARY_SLIPS_ISSUED',
      entityType: 'IssuedDocument',
      summary: `Bulk issued ${issuedNumbers.length} salary slips (${issuedNumbers[0]} .. ${issuedNumbers[issuedNumbers.length - 1]}).`,
      req,
    });

    const zipBuffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
    const monthLabel = rows[0]?.attendanceRow?.payMonth || rows[0]?.payMonth || new Date().toISOString().slice(0, 7);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${company.code}-Salary-Slips-${monthLabel}.zip"`);
    res.send(zipBuffer);
  } catch (err) {
    next(err);
  }
});

export default router;
