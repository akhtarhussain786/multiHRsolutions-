import express from 'express';
import { AuditLog } from '../models/AuditLog.js';
import { Company } from '../models/Company.js';
import { JobProfile } from '../models/JobProfile.js';
import { DocumentTemplate } from '../models/DocumentTemplate.js';
import { Employee } from '../models/Employee.js';
import { EmployeeVerificationCard } from '../models/EmployeeVerificationCard.js';
import { IssuedDocument } from '../models/IssuedDocument.js';
import { hasCompanyAccess, requireAuth, requireRole } from '../middleware/auth.js';
import { decryptSecret, encryptSecret } from '../utils/crypto.js';
import { recordAudit } from '../utils/audit.js';

const router = express.Router();

router.get('/audit-logs', requireAuth, async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.companyId) {
      if (!hasCompanyAccess(req.user, req.query.companyId)) {
        return res.status(403).json({ error: 'Access denied.' });
      }
      filter.companyId = req.query.companyId;
    } else if (req.user.role !== 'super_admin') {
      filter.companyId = { $in: req.user.assignedCompanyIds || [] };
    }

    if (req.query.action) {
      filter.action = req.query.action;
    }

    const logs = await AuditLog.find(filter).sort({ createdAt: -1 }).limit(200);
    res.json({ logs });
  } catch (err) {
    next(err);
  }
});

router.post('/export', requireAuth, requireRole('super_admin'), async (req, res, next) => {
  try {
    const passphrase = req.body.passphrase || undefined;
    const [companies, jobProfiles, templates, employees, verificationCards, issuedDocuments, auditLogs] =
      await Promise.all([
        Company.find().lean(),
        JobProfile.find().lean(),
        DocumentTemplate.find().lean(),
        Employee.find().lean(),
        EmployeeVerificationCard.find().lean(),
        IssuedDocument.find().lean(),
        AuditLog.find().sort({ createdAt: -1 }).limit(1000).lean(),
      ]);

    const bundle = {
      format: 'multicompany-hr-backup-v1',
      exportedAt: new Date().toISOString(),
      exportedBy: req.user.username,
      counts: {
        companies: companies.length,
        jobProfiles: jobProfiles.length,
        templates: templates.length,
        employees: employees.length,
        verificationCards: verificationCards.length,
        issuedDocuments: issuedDocuments.length,
      },
      data: {
        companies,
        jobProfiles,
        templates,
        employees,
        verificationCards,
        issuedDocuments,
        auditLogs,
      },
    };

    const encrypted = encryptSecret(JSON.stringify(bundle), passphrase);

    await recordAudit({
      user: req.user,
      action: 'BACKUP_EXPORTED',
      entityType: 'SystemBackup',
      summary: `Exported encrypted backup (${employees.length} employees, ${issuedDocuments.length} issued docs).`,
      req,
    });

    res.json({
      filename: `hr-backup-${new Date().toISOString().slice(0, 10)}.enc.json`,
      encryptedPayload: encrypted,
      counts: bundle.counts,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/restore', requireAuth, requireRole('super_admin'), async (req, res, next) => {
  try {
    const { encryptedPayload, passphrase, mode = 'merge' } = req.body;
    if (!encryptedPayload) {
      return res.status(400).json({ error: 'Encrypted backup payload is required.' });
    }

    let bundle;
    try {
      const jsonStr = decryptSecret(encryptedPayload, passphrase || undefined);
      bundle = JSON.parse(jsonStr);
    } catch {
      return res.status(400).json({ error: 'Failed to decrypt backup. Check passphrase or payload integrity.' });
    }

    if (bundle?.format !== 'multicompany-hr-backup-v1' || !bundle.data) {
      return res.status(400).json({ error: 'Unsupported backup format.' });
    }

    const { companies = [], jobProfiles = [], templates = [], employees = [], verificationCards = [], issuedDocuments = [] } =
      bundle.data;

    if (mode === 'replace') {
      await Promise.all([
        Company.deleteMany({}),
        JobProfile.deleteMany({}),
        DocumentTemplate.deleteMany({}),
        Employee.deleteMany({}),
        EmployeeVerificationCard.deleteMany({}),
        IssuedDocument.deleteMany({}),
      ]);
    }

    const upsertMany = async (Model, docs) => {
      for (const doc of docs) {
        await Model.updateOne({ _id: doc._id }, { $set: doc }, { upsert: true });
      }
    };

    await upsertMany(Company, companies);
    await upsertMany(JobProfile, jobProfiles);
    await upsertMany(DocumentTemplate, templates);
    await upsertMany(Employee, employees);
    await upsertMany(EmployeeVerificationCard, verificationCards);
    await upsertMany(IssuedDocument, issuedDocuments);

    await recordAudit({
      user: req.user,
      action: 'BACKUP_RESTORED',
      entityType: 'SystemBackup',
      summary: `Restored encrypted backup (mode: ${mode}, companies: ${companies.length}, employees: ${employees.length}).`,
      req,
    });

    res.json({
      ok: true,
      restoredCounts: {
        companies: companies.length,
        jobProfiles: jobProfiles.length,
        templates: templates.length,
        employees: employees.length,
        verificationCards: verificationCards.length,
        issuedDocuments: issuedDocuments.length,
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
