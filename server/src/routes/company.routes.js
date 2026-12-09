import express from 'express';
import { Company } from '../models/Company.js';
import { Employee } from '../models/Employee.js';
import { EmployeeVerificationCard } from '../models/EmployeeVerificationCard.js';
import { JobProfile } from '../models/JobProfile.js';
import { DocumentTemplate } from '../models/DocumentTemplate.js';
import { IssuedDocument } from '../models/IssuedDocument.js';
import { User } from '../models/User.js';
import { hasCompanyAccess, requireAuth, requireRole } from '../middleware/auth.js';
import { uploadImage } from '../middleware/upload.js';
import { encryptSecret } from '../utils/crypto.js';
import { recordAudit } from '../utils/audit.js';

const router = express.Router();

function sanitizeCompanyForResponse(companyDoc) {
  const obj = companyDoc.toObject ? companyDoc.toObject() : { ...companyDoc };
  if (obj.emailConfig) {
    obj.emailConfig = {
      ...obj.emailConfig,
      hasPassword: Boolean(obj.emailConfig.encryptedPass),
      encryptedPass: undefined,
    };
  }
  if (obj.whatsappConfig) {
    obj.whatsappConfig = {
      ...obj.whatsappConfig,
      hasAccessToken: Boolean(obj.whatsappConfig.encryptedAccessToken),
      encryptedAccessToken: undefined,
    };
  }
  return obj;
}

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.includeArchived !== 'true') {
      filter.status = { $ne: 'archived' };
    }
    if (req.user.role !== 'super_admin') {
      filter._id = { $in: req.user.assignedCompanyIds || [] };
    }
    const companies = await Company.find(filter).sort({ name: 1 });
    res.json({ companies: companies.map(sanitizeCompanyForResponse) });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    if (!hasCompanyAccess(req.user, req.params.id)) {
      return res.status(403).json({ error: 'Access denied for this company.' });
    }
    const company = await Company.findById(req.params.id);
    if (!company) return res.status(404).json({ error: 'Company not found.' });
    res.json({ company: sanitizeCompanyForResponse(company) });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, requireRole('super_admin'), async (req, res, next) => {
  try {
    const body = req.body;
    const slug = (body.slug || body.name || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    const created = await Company.create({
      name: body.name,
      legalName: body.legalName || body.name,
      slug,
      code: String(body.code || '').toUpperCase(),
      businessCategory: body.businessCategory || 'General Enterprise',
      tagline: body.tagline || '',
      address: body.address,
      phone: body.phone,
      email: body.email,
      website: body.website || '',
      numberingPrefix: String(body.numberingPrefix || `${body.code}/HR/2026/`).toUpperCase(),
      nextSequenceNumber: Number(body.nextSequenceNumber || 1001),
      verificationDomain: body.verificationDomain || '',
      theme: body.theme || {},
      assets: body.assets || {},
      qrSettings: body.qrSettings || {},
      securityPreferences: body.securityPreferences || {},
      salaryConfig: body.salaryConfig || {},
    });

    await recordAudit({
      companyId: created._id,
      user: req.user,
      action: 'COMPANY_CREATED',
      entityType: 'Company',
      entityId: created._id,
      summary: `Created company profile ${created.legalName} (${created.code}).`,
      req,
    });

    res.status(201).json({ company: sanitizeCompanyForResponse(created) });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'Company code or slug already exists.' });
    }
    next(err);
  }
});

router.put('/:id', requireAuth, async (req, res, next) => {
  try {
    if (!hasCompanyAccess(req.user, req.params.id)) {
      return res.status(403).json({ error: 'Access denied for this company.' });
    }
    const company = await Company.findById(req.params.id);
    if (!company) return res.status(404).json({ error: 'Company not found.' });

    const allowedFields = [
      'name',
      'legalName',
      'businessCategory',
      'tagline',
      'address',
      'phone',
      'email',
      'website',
      'numberingPrefix',
      'verificationDomain',
      'status',
    ];
    for (const key of allowedFields) {
      if (req.body[key] !== undefined) {
        company[key] = req.body[key];
      }
    }
    if (
      req.body.nextSequenceNumber !== undefined &&
      Number(req.body.nextSequenceNumber) > Number(company.nextSequenceNumber || 0)
    ) {
      company.nextSequenceNumber = Number(req.body.nextSequenceNumber);
    }

    if (req.body.assets) {
      company.assets = { ...company.assets.toObject(), ...req.body.assets };
    }
    if (req.body.theme) {
      company.theme = { ...company.theme.toObject(), ...req.body.theme };
    }
    if (req.body.qrSettings) {
      company.qrSettings = { ...company.qrSettings.toObject(), ...req.body.qrSettings };
    }
    if (req.body.securityPreferences) {
      company.securityPreferences = {
        ...company.securityPreferences.toObject(),
        ...req.body.securityPreferences,
      };
    }
    if (req.body.salaryConfig) {
      company.salaryConfig = { ...company.salaryConfig.toObject(), ...req.body.salaryConfig };
    }

    if (req.body.emailConfig) {
      const incomingEmail = { ...req.body.emailConfig };
      const plainPassword = incomingEmail.password;
      delete incomingEmail.password;
      delete incomingEmail.hasPassword;
      delete incomingEmail.encryptedPass;
      company.emailConfig = { ...company.emailConfig.toObject(), ...incomingEmail };
      if (plainPassword) {
        company.emailConfig.encryptedPass = encryptSecret(plainPassword);
      }
    }

    if (req.body.whatsappConfig) {
      const incomingWa = { ...req.body.whatsappConfig };
      const plainToken = incomingWa.accessToken;
      delete incomingWa.accessToken;
      delete incomingWa.hasAccessToken;
      delete incomingWa.encryptedAccessToken;
      company.whatsappConfig = { ...company.whatsappConfig.toObject(), ...incomingWa };
      if (plainToken) {
        company.whatsappConfig.encryptedAccessToken = encryptSecret(plainToken);
      }
    }

    await company.save();

    await recordAudit({
      companyId: company._id,
      user: req.user,
      action: 'COMPANY_UPDATED',
      entityType: 'Company',
      entityId: company._id,
      summary: `Updated company setup for ${company.legalName} (status: ${company.status}).`,
      req,
    });

    res.json({ company: sanitizeCompanyForResponse(company) });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/:id/assets/:assetField',
  requireAuth,
  (req, res, next) => {
    if (!hasCompanyAccess(req.user, req.params.id)) {
      return res.status(403).json({ error: 'Access denied for this company.' });
    }
    req.uploadSubdir = `companies/${req.params.id}`;
    next();
  },
  uploadImage.single('file'),
  async (req, res, next) => {
    try {
      const allowed = new Set(['logoUrl', 'letterheadBgUrl', 'headerImageUrl', 'stampUrl', 'signatureUrl']);
      if (!allowed.has(req.params.assetField)) {
        return res.status(400).json({ error: 'Invalid asset field.' });
      }
      if (!req.file) {
        return res.status(400).json({ error: 'No image file uploaded.' });
      }
      const company = await Company.findById(req.params.id);
      if (!company) return res.status(404).json({ error: 'Company not found.' });

      const publicPath = `/uploads/companies/${req.params.id}/${req.file.filename}`;
      company.assets[req.params.assetField] = publicPath;
      await company.save();

      await recordAudit({
        companyId: company._id,
        user: req.user,
        action: 'COMPANY_ASSET_UPLOADED',
        entityType: 'Company',
        entityId: company._id,
        summary: `Uploaded ${req.params.assetField} for ${company.name}.`,
        req,
      });

      res.json({ assetUrl: publicPath, company: sanitizeCompanyForResponse(company) });
    } catch (err) {
      next(err);
    }
  }
);

router.delete('/:id', requireAuth, requireRole('super_admin'), async (req, res, next) => {
  try {
    const totalCompanies = await Company.countDocuments();
    if (totalCompanies <= 1) {
      return res.status(400).json({ error: 'Cannot delete the only remaining company.' });
    }

    const company = await Company.findById(req.params.id);
    if (!company) return res.status(404).json({ error: 'Company not found.' });

    await Promise.all([
      EmployeeVerificationCard.deleteMany({ companyId: company._id }),
      Employee.deleteMany({ companyId: company._id }),
      JobProfile.deleteMany({ companyId: company._id }),
      DocumentTemplate.deleteMany({ companyId: company._id }),
      IssuedDocument.deleteMany({ companyId: company._id }),
      User.updateMany({}, { $pull: { assignedCompanyIds: company._id } }),
    ]);
    await Company.deleteOne({ _id: company._id });

    await recordAudit({
      companyId: company._id,
      user: req.user,
      action: 'COMPANY_DELETED',
      entityType: 'Company',
      entityId: company._id,
      summary: `Deleted company ${company.legalName} (${company.code}) and associated records.`,
      req,
    });

    res.json({ deleted: true, id: company._id });
  } catch (err) {
    next(err);
  }
});

export default router;
