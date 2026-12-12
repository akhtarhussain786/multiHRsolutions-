import express from 'express';
import { Company } from '../models/Company.js';
import { Employee } from '../models/Employee.js';
import { EmployeeVerificationCard } from '../models/EmployeeVerificationCard.js';
import { JobProfile } from '../models/JobProfile.js';
import { hasCompanyAccess, requireAuth, requireCompanyAccess } from '../middleware/auth.js';
import { uploadImage, uploadSpreadsheet } from '../middleware/upload.js';
import { parseEmployeeImport } from '../utils/salaryCalculator.js';
import { recordAudit } from '../utils/audit.js';

const router = express.Router();

router.get('/import-template', requireAuth, (req, res) => {
  const header =
    'employeeId,fullName,fatherOrGuardianName,residentialAddress,mobile,email,department,designation,monthlyGross,joiningDate,employmentStatus,emergencyContact';
  const sample =
    'EMP-101,Amit Kumar,Rajesh Kumar,"Station Road, Siwan, Bihar",9876543210,amit@company.in,Marketing & Admissions,Marketing Executive / Field Marketing,22000,2026-11-01,active,9876543200';
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="employee-import-template.csv"');
  res.send(`${header}\n${sample}\n`);
});

router.post(
  '/import',
  requireAuth,
  uploadSpreadsheet.single('file'),
  requireCompanyAccess((req) => req.body.companyId || req.query.companyId),
  async (req, res, next) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'CSV or Excel file is required.' });
      }
      const company = await Company.findById(req.companyId);
      if (!company) return res.status(404).json({ error: 'Company not found.' });

      const rows = parseEmployeeImport(req.file.buffer, req.file.originalname);
      const profiles = await JobProfile.find({ companyId: req.companyId });
      const profileByTitle = new Map(profiles.map((p) => [p.title.toLowerCase(), p]));
      const existingIds = new Set(
        (await Employee.find({ companyId: req.companyId }).select('employeeId').lean()).map((e) =>
          e.employeeId.toUpperCase()
        )
      );

      const imported = [];
      const skipped = [];

      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const rowNo = i + 2;
        if (!row.employeeId || !row.fullName || !row.mobile || !row.email) {
          skipped.push({ row: rowNo, employeeId: row.employeeId, reason: 'Missing required fields (employeeId/fullName/mobile/email).' });
          continue;
        }
        if (existingIds.has(row.employeeId)) {
          skipped.push({ row: rowNo, employeeId: row.employeeId, reason: 'Duplicate Employee ID already exists.' });
          continue;
        }

        const matchedProfile = profileByTitle.get((row.designation || '').toLowerCase());
        const gross = Number(row.monthlyGross || 0);
        const basic = row.basic || Math.round(gross * 0.5);
        const hra = row.hra || Math.round(gross * 0.2);
        const conveyance = row.conveyance || Math.round(gross * 0.1);
        const specialAllowance = row.specialAllowance || Math.max(0, gross - basic - hra - conveyance);
        const parsedJoining = row.joiningDate ? new Date(row.joiningDate) : new Date();

        const created = await Employee.create({
          companyId: req.companyId,
          employeeId: row.employeeId,
          fullName: row.fullName,
          fatherOrGuardianName: row.fatherOrGuardianName || 'Not Provided',
          residentialAddress: row.residentialAddress || company.address,
          mobile: row.mobile,
          email: row.email,
          department: row.department || matchedProfile?.department || 'Operations',
          designation: row.designation || matchedProfile?.title || 'Executive',
          jobProfileId: matchedProfile?._id || null,
          salary: { monthlyGross: gross, basic, hra, conveyance, specialAllowance },
          joiningDate: Number.isNaN(parsedJoining.getTime()) ? new Date() : parsedJoining,
          employmentStatus: ['active', 'probation', 'on_leave', 'resigned', 'terminated', 'inactive'].includes(
            row.employmentStatus
          )
            ? row.employmentStatus
            : 'active',
          authorizedSignatory: row.authorizedSignatory || company.assets?.signatoryName || 'Authorized Signatory',
          emergencyContact: row.emergencyContact || '',
          probationMonths: row.probationMonths,
          noticePeriodDays: row.noticePeriodDays,
        });

        existingIds.add(row.employeeId);
        imported.push({ _id: created._id, employeeId: created.employeeId, fullName: created.fullName });
      }

      if (imported.length > 0) {
        await recordAudit({
          companyId: req.companyId,
          user: req.user,
          action: 'EMPLOYEES_BULK_IMPORTED',
          entityType: 'Employee',
          summary: `Bulk imported ${imported.length} employees (${skipped.length} skipped) into ${company.code}.`,
          req,
        });
      }

      res.json({
        totalRows: rows.length,
        importedCount: imported.length,
        skippedCount: skipped.length,
        imported,
        skipped,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/', requireAuth, requireCompanyAccess((req) => req.query.companyId), async (req, res, next) => {
  try {
    const filter = { companyId: req.companyId };
    if (req.query.status) {
      filter.employmentStatus = req.query.status;
    }
    if (req.query.search) {
      const q = String(req.query.search).trim();
      filter.$or = [
        { fullName: { $regex: q, $options: 'i' } },
        { employeeId: { $regex: q, $options: 'i' } },
        { designation: { $regex: q, $options: 'i' } },
        { department: { $regex: q, $options: 'i' } },
        { mobile: { $regex: q, $options: 'i' } },
      ];
    }

    const employees = await Employee.find(filter).sort({ createdAt: -1 });
    res.json({ employees });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const emp = await Employee.findById(req.params.id);
    if (!emp) return res.status(404).json({ error: 'Employee not found.' });
    if (!hasCompanyAccess(req.user, emp.companyId)) {
      return res.status(403).json({ error: 'Access denied for this company employee.' });
    }
    res.json({ employee: emp });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, requireCompanyAccess((req) => req.body.companyId), async (req, res, next) => {
  try {
    const empId = String(req.body.employeeId || '').trim().toUpperCase();
    if (!empId) {
      return res.status(400).json({ error: 'Employee ID is required.' });
    }

    const duplicate = await Employee.findOne({ companyId: req.companyId, employeeId: empId });
    if (duplicate) {
      return res.status(409).json({
        error: `Duplicate Employee ID "${empId}" already exists in this company.`,
      });
    }

    const created = await Employee.create({
      ...req.body,
      companyId: req.companyId,
      employeeId: empId,
      jobProfileId: req.body.jobProfileId || null,
    });

    await recordAudit({
      companyId: req.companyId,
      user: req.user,
      action: 'EMPLOYEE_CREATED',
      entityType: 'Employee',
      entityId: created._id,
      summary: `Created employee ${created.fullName} (${created.employeeId}).`,
      req,
    });

    res.status(201).json({ employee: created });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'Duplicate Employee ID in this company.' });
    }
    next(err);
  }
});

router.put('/:id', requireAuth, async (req, res, next) => {
  try {
    const emp = await Employee.findById(req.params.id);
    if (!emp) return res.status(404).json({ error: 'Employee not found.' });
    if (!hasCompanyAccess(req.user, emp.companyId)) {
      return res.status(403).json({ error: 'Access denied for this company employee.' });
    }

    if (req.body.employeeId && req.body.employeeId.toUpperCase() !== emp.employeeId) {
      const nextId = req.body.employeeId.trim().toUpperCase();
      const dup = await Employee.findOne({
        companyId: emp.companyId,
        employeeId: nextId,
        _id: { $ne: emp._id },
      });
      if (dup) {
        return res.status(409).json({ error: `Duplicate Employee ID "${nextId}" already exists.` });
      }
      emp.employeeId = nextId;
    }

    const updatable = [
      'fullName',
      'fatherOrGuardianName',
      'residentialAddress',
      'mobile',
      'email',
      'photoUrl',
      'signatureUrl',
      'workLocation',
      'bloodGroup',
      'department',
      'designation',
      'jobProfileId',
      'salary',
      'joiningDate',
      'employmentStatus',
      'authorizedSignatory',
      'dob',
      'emergencyContact',
      'probationMonths',
      'target',
      'incentive',
      'noticePeriodDays',
      'idExpiryDate',
      'notes',
    ];
    for (const key of updatable) {
      if (req.body[key] !== undefined) {
        emp[key] = key === 'jobProfileId' && req.body[key] === '' ? null : req.body[key];
      }
    }

    await emp.save();

    await recordAudit({
      companyId: emp.companyId,
      user: req.user,
      action: 'EMPLOYEE_UPDATED',
      entityType: 'Employee',
      entityId: emp._id,
      summary: `Updated employee ${emp.fullName} (${emp.employeeId}) - status: ${emp.employmentStatus}.`,
      req,
    });

    res.json({ employee: emp });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/:id/photo',
  requireAuth,
  async (req, res, next) => {
    try {
      const emp = await Employee.findById(req.params.id);
      if (!emp) return res.status(404).json({ error: 'Employee not found.' });
      if (!hasCompanyAccess(req.user, emp.companyId)) {
        return res.status(403).json({ error: 'Access denied.' });
      }
      req.employeeDoc = emp;
      req.uploadSubdir = `employees/${emp.companyId}`;
      next();
    } catch (err) {
      next(err);
    }
  },
  uploadImage.single('photo'),
  async (req, res, next) => {
    try {
      if (!req.file) return res.status(400).json({ error: 'No photo uploaded.' });
      const emp = req.employeeDoc;
      const photoUrl = `/uploads/employees/${emp.companyId}/${req.file.filename}`;
      emp.photoUrl = photoUrl;
      await emp.save();

      await recordAudit({
        companyId: emp.companyId,
        user: req.user,
        action: 'EMPLOYEE_PHOTO_UPDATED',
        entityType: 'Employee',
        entityId: emp._id,
        summary: `Updated photo for ${emp.fullName} (${emp.employeeId}).`,
        req,
      });

      res.json({ photoUrl, employee: emp });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:id/signature',
  requireAuth,
  async (req, res, next) => {
    try {
      const emp = await Employee.findById(req.params.id);
      if (!emp) return res.status(404).json({ error: 'Employee not found.' });
      if (!hasCompanyAccess(req.user, emp.companyId)) {
        return res.status(403).json({ error: 'Access denied.' });
      }
      req.employeeDoc = emp;
      req.uploadSubdir = `employees/${emp.companyId}`;
      next();
    } catch (err) {
      next(err);
    }
  },
  uploadImage.single('signature'),
  async (req, res, next) => {
    try {
      if (!req.file) return res.status(400).json({ error: 'No signature uploaded.' });
      const emp = req.employeeDoc;
      const signatureUrl = `/uploads/employees/${emp.companyId}/${req.file.filename}`;
      emp.signatureUrl = signatureUrl;
      await emp.save();

      await recordAudit({
        companyId: emp.companyId,
        user: req.user,
        action: 'EMPLOYEE_SIGNATURE_UPDATED',
        entityType: 'Employee',
        entityId: emp._id,
        summary: `Updated signature for ${emp.fullName} (${emp.employeeId}).`,
        req,
      });

      res.json({ signatureUrl, employee: emp });
    } catch (err) {
      next(err);
    }
  }
);

router.delete('/:id', requireAuth, async (req, res, next) => {
  try {
    const emp = await Employee.findById(req.params.id);
    if (!emp) return res.status(404).json({ error: 'Employee not found.' });
    if (!hasCompanyAccess(req.user, emp.companyId)) {
      return res.status(403).json({ error: 'Access denied for this company employee.' });
    }

    await EmployeeVerificationCard.deleteMany({ employeeObjectId: emp._id });
    await Employee.deleteOne({ _id: emp._id });

    await recordAudit({
      companyId: emp.companyId,
      user: req.user,
      action: 'EMPLOYEE_DELETED',
      entityType: 'Employee',
      entityId: emp._id,
      summary: `Deleted employee ${emp.fullName} (${emp.employeeId}).`,
      req,
    });

    res.json({ deleted: true, id: emp._id });
  } catch (err) {
    next(err);
  }
});

export default router;
