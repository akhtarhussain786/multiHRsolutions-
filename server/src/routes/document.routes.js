import express from 'express';
import fs from 'fs';
import path from 'path';
import { Company } from '../models/Company.js';
import { Employee } from '../models/Employee.js';
import { JobProfile } from '../models/JobProfile.js';
import { DocumentTemplate } from '../models/DocumentTemplate.js';
import { IssuedDocument } from '../models/IssuedDocument.js';
import { EmployeeVerificationCard } from '../models/EmployeeVerificationCard.js';
import { hasCompanyAccess, requireAuth, requireCompanyAccess } from '../middleware/auth.js';
import { env } from '../config/env.js';
import { generateVerificationToken } from '../utils/crypto.js';
import { calculateSalarySlip } from '../utils/salaryCalculator.js';
import { renderDocumentHtml, renderMultiCardSheetHtml } from '../utils/templateRenderer.js';
import { generateJpgBufferFromHtml, generatePdfBufferFromHtml, generatePngBufferFromHtml } from '../utils/pdfGenerator.js';
import { sendDocumentEmail } from '../utils/mailer.js';
import { dispatchWhatsApp } from '../utils/whatsapp.js';
import { recordAudit } from '../utils/audit.js';

const router = express.Router();

function ensurePdfDir() {
  if (!fs.existsSync(env.generatedPdfDir)) {
    fs.mkdirSync(env.generatedPdfDir, { recursive: true });
  }
}

function resolveVerificationBaseUrl(company, req = null) {
  const configured = (company?.verificationDomain || '').trim().replace(/\/+$/, '');
  const isLocalConfigured = /localhost|127\.0\.0\.1/i.test(configured);
  if (configured && !(env.isProd && isLocalConfigured)) {
    return configured;
  }
  if (env.publicAppUrl && !(env.isProd && /localhost|127\.0\.0\.1/i.test(env.publicAppUrl))) {
    return env.publicAppUrl;
  }
  if (req?.get?.('host')) {
    return `${req.protocol}://${req.get('host')}`;
  }
  return env.publicAppUrl || '';
}

async function getNextPreviewNumber(company) {
  let seq = Number(company.nextSequenceNumber || 1001);
  for (let i = 0; i < 50; i++) {
    const candidate = `${company.numberingPrefix}${seq}`;
    const exists = await IssuedDocument.exists({ companyId: company._id, documentNumber: candidate });
    if (!exists) return candidate;
    seq += 1;
  }
  return `${company.numberingPrefix}${seq}`;
}

export async function allocateUniqueDocumentNumber(company) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const updated = await Company.findOneAndUpdate(
      { _id: company._id },
      { $inc: { nextSequenceNumber: 1 } },
      { new: false }
    );
    const seq = Number(updated?.nextSequenceNumber || company.nextSequenceNumber || 1001);
    const candidate = `${company.numberingPrefix}${seq}`;
    const exists = await IssuedDocument.exists({
      companyId: company._id,
      documentNumber: candidate,
    });
    if (!exists) {
      return candidate;
    }
  }
  throw Object.assign(new Error('Unable to allocate a unique document number.'), { status: 409 });
}

async function resolveGenerationInputs({ companyId, documentType, jobProfileId, templateId, employeeId }) {
  const company = await Company.findById(companyId);
  if (!company) throw Object.assign(new Error('Company not found.'), { status: 404 });

  const employee = await Employee.findOne({ _id: employeeId, companyId: company._id });
  if (!employee) {
    throw Object.assign(new Error('Employee not found in the selected company.'), { status: 404 });
  }

  let jobProfile = null;
  if (jobProfileId) {
    jobProfile = await JobProfile.findOne({ _id: jobProfileId, companyId: company._id });
    if (!jobProfile) {
      throw Object.assign(new Error('Job profile does not belong to the selected company.'), { status: 400 });
    }
  } else if (employee.jobProfileId) {
    jobProfile = await JobProfile.findOne({ _id: employee.jobProfileId, companyId: company._id });
  }

  let template = null;
  if (templateId) {
    template = await DocumentTemplate.findOne({ _id: templateId, companyId: company._id });
  }
  if (!template && jobProfile) {
    template = await DocumentTemplate.findOne({
      companyId: company._id,
      documentType,
      jobProfileId: jobProfile._id,
      isActive: true,
    });
  }
  if (!template) {
    template = await DocumentTemplate.findOne({
      companyId: company._id,
      documentType,
      jobProfileId: null,
      isActive: true,
    });
  }

  return { company, employee, jobProfile, template };
}

router.post('/preview', requireAuth, requireCompanyAccess((req) => req.body.companyId), async (req, res, next) => {
  try {
    const { companyId, documentType, jobProfileId, templateId, employeeId, overrides = {}, salaryInput = {}, side = 'both' } =
      req.body;

    const { company, employee, jobProfile, template } = await resolveGenerationInputs({
      companyId,
      documentType,
      jobProfileId,
      templateId,
      employeeId,
    });

    const previewNumber = await getNextPreviewNumber(company);
    let salarySlip = null;
    if (documentType === 'salary_slip') {
      salarySlip = calculateSalarySlip({ employee: employee.toObject(), company: company.toObject(), ...salaryInput });
    }

    let verificationUrl = '';
    if (documentType === 'employee_id_card' || documentType === 'visiting_card') {
      const existingCard = await EmployeeVerificationCard.findOne({
        companyId: company._id,
        employeeObjectId: employee._id,
        status: 'ACTIVE',
      }).sort({ createdAt: -1 });
      const base = resolveVerificationBaseUrl(company, req);
      verificationUrl = `${base}/verify/${existingCard?.verificationToken || 'PREVIEW-TOKEN'}`;
    }

    const { html, pageFormat } = await renderDocumentHtml({
      company: company.toObject(),
      documentType,
      documentNumber: previewNumber,
      issueDate: new Date(),
      employee: employee.toObject(),
      jobProfile: jobProfile?.toObject() || null,
      template: template?.toObject() || null,
      overrides,
      salarySlip,
      verificationUrl,
      side,
    });

    res.json({
      html,
      pageFormat,
      previewDocumentNumber: previewNumber,
      salarySlip,
      templateVersion: template?.version || 1,
      jobProfileVersion: jobProfile?.version || 1,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/issue', requireAuth, requireCompanyAccess((req) => req.body.companyId), async (req, res, next) => {
  try {
    const {
      companyId,
      documentType,
      jobProfileId,
      templateId,
      employeeId,
      overrides = {},
      salaryInput = {},
      issueNewIdToken = false,
    } = req.body;

    const { company, employee, jobProfile, template } = await resolveGenerationInputs({
      companyId,
      documentType,
      jobProfileId,
      templateId,
      employeeId,
    });

    // Atomic collision-proof sequence allocation per company
    const documentNumber = await allocateUniqueDocumentNumber(company);
    const issueDate = new Date();

    let salarySlip = null;
    if (documentType === 'salary_slip') {
      salarySlip = calculateSalarySlip({ employee: employee.toObject(), company: company.toObject(), ...salaryInput });
    }

    let verificationCard = null;
    let verificationToken = '';
    let verificationUrl = '';

    if (documentType === 'employee_id_card' || documentType === 'visiting_card') {
      if (!issueNewIdToken) {
        verificationCard = await EmployeeVerificationCard.findOne({
          companyId: company._id,
          employeeObjectId: employee._id,
          status: 'ACTIVE',
        }).sort({ createdAt: -1 });
      }
      if (!verificationCard) {
        const defaultMonths = company.securityPreferences?.defaultIdValidityMonths || 12;
        const expiresAt =
          overrides.idExpiryDate ||
          employee.idExpiryDate ||
          new Date(Date.now() + defaultMonths * 30 * 24 * 60 * 60 * 1000);

        verificationCard = await EmployeeVerificationCard.create({
          companyId: company._id,
          employeeObjectId: employee._id,
          employeeIdCode: employee.employeeId,
          verificationToken: generateVerificationToken(),
          status: 'ACTIVE',
          issuedAt: issueDate,
          expiresAt,
          lastStatusReason: 'Employee ID Card Issued',
          lastStatusChangedBy: req.user.username,
          lastStatusChangedAt: issueDate,
          statusHistory: [
            {
              status: 'ACTIVE',
              reason: 'Employee ID Card Issued',
              changedBy: req.user._id,
              changedByUsername: req.user.username,
              changedAt: issueDate,
            },
          ],
        });

        await recordAudit({
          companyId: company._id,
          user: req.user,
          action: 'ID_CARD_ISSUED',
          entityType: 'EmployeeVerificationCard',
          entityId: verificationCard._id,
          summary: `Issued QR Verification ID for ${employee.fullName} (${employee.employeeId}).`,
          req,
        });
      }

      verificationToken = verificationCard.verificationToken;
      const base = resolveVerificationBaseUrl(company, req);
      verificationUrl = `${base}/verify/${verificationToken}`;
    }

    const { html, pageFormat } = await renderDocumentHtml({
      company: company.toObject(),
      documentType,
      documentNumber,
      issueDate,
      employee: employee.toObject(),
      jobProfile: jobProfile?.toObject() || null,
      template: template?.toObject() || null,
      overrides,
      salarySlip,
      verificationUrl,
      side,
    });

    ensurePdfDir();
    const safeFilename = `${company.code}-${documentNumber.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;
    const pdfBuffer = await generatePdfBufferFromHtml(html, pageFormat);
    fs.writeFileSync(path.join(env.generatedPdfDir, safeFilename), pdfBuffer);

    const issuedDoc = await IssuedDocument.create({
      companyId: company._id,
      employeeObjectId: employee._id,
      documentType,
      documentNumber,
      templateId: template?._id || null,
      templateVersion: template?.version || 1,
      jobProfileId: jobProfile?._id || null,
      jobProfileVersion: jobProfile?.version || 1,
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
          _id: employee._id,
          employeeId: employee.employeeId,
          fullName: employee.fullName,
          designation: overrides.designation || employee.designation,
          department: overrides.department || employee.department,
          mobile: overrides.mobile || employee.mobile,
          email: overrides.email || employee.email,
        },
        overrides,
        salarySlip,
        verificationToken,
        verificationUrl,
        renderedHtml: html,
        pageFormat,
      },
      pdfFilename: safeFilename,
    });

    await recordAudit({
      companyId: company._id,
      user: req.user,
      action: 'DOCUMENT_ISSUED',
      entityType: 'IssuedDocument',
      entityId: issuedDoc._id,
      summary: `Issued ${documentType} (${documentNumber}) for ${employee.fullName} (${employee.employeeId}).`,
      req,
    });

    res.status(201).json({ document: issuedDoc, verificationCard });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/reissue', requireAuth, async (req, res, next) => {
  try {
    const oldDoc = await IssuedDocument.findById(req.params.id);
    if (!oldDoc) return res.status(404).json({ error: 'Original document not found.' });
    if (!hasCompanyAccess(req.user, oldDoc.companyId)) {
      return res.status(403).json({ error: 'Access denied.' });
    }

    const { overrides = {}, salaryInput = {}, reason = 'Corrected reissue' } = req.body;
    const { company, employee, jobProfile, template } = await resolveGenerationInputs({
      companyId: oldDoc.companyId,
      documentType: oldDoc.documentType,
      jobProfileId: oldDoc.jobProfileId,
      templateId: oldDoc.templateId,
      employeeId: oldDoc.employeeObjectId,
    });

    const newNumber = await allocateUniqueDocumentNumber(company);
    const issueDate = new Date();

    const mergedOverrides = { ...(oldDoc.snapshot?.overrides || {}), ...overrides };
    let salarySlip = oldDoc.snapshot?.salarySlip || null;
    if (oldDoc.documentType === 'salary_slip') {
      salarySlip = calculateSalarySlip({
        employee: employee.toObject(),
        company: company.toObject(),
        ...(salaryInput || {}),
      });
    }

    const { html, pageFormat } = await renderDocumentHtml({
      company: company.toObject(),
      documentType: oldDoc.documentType,
      documentNumber: newNumber,
      issueDate,
      employee: employee.toObject(),
      jobProfile: jobProfile?.toObject() || null,
      template: template?.toObject() || null,
      overrides: mergedOverrides,
      salarySlip,
      verificationUrl: oldDoc.snapshot?.verificationUrl || '',
    });

    ensurePdfDir();
    const safeFilename = `${company.code}-${newNumber.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;
    const pdfBuffer = await generatePdfBufferFromHtml(html, pageFormat);
    fs.writeFileSync(path.join(env.generatedPdfDir, safeFilename), pdfBuffer);

    oldDoc.status = 'superseded';
    await oldDoc.save();

    const reissued = await IssuedDocument.create({
      companyId: company._id,
      employeeObjectId: employee._id,
      documentType: oldDoc.documentType,
      documentNumber: newNumber,
      templateId: template?._id || oldDoc.templateId,
      templateVersion: template?.version || oldDoc.templateVersion,
      jobProfileId: jobProfile?._id || oldDoc.jobProfileId,
      jobProfileVersion: jobProfile?.version || oldDoc.jobProfileVersion,
      issueDate,
      issuedBy: req.user._id,
      issuedByUsername: req.user.username,
      reissueOfDocumentId: oldDoc._id,
      reissueReason: reason,
      versionNumber: (oldDoc.versionNumber || 1) + 1,
      status: 'issued',
      snapshot: {
        ...oldDoc.snapshot,
        overrides: mergedOverrides,
        salarySlip,
        renderedHtml: html,
        pageFormat,
      },
      pdfFilename: safeFilename,
    });

    await recordAudit({
      companyId: company._id,
      user: req.user,
      action: 'DOCUMENT_REISSUED',
      entityType: 'IssuedDocument',
      entityId: reissued._id,
      summary: `Reissued ${oldDoc.documentNumber} -> ${newNumber} (v${reissued.versionNumber}). Reason: ${reason}`,
      req,
    });

    res.status(201).json({ document: reissued, supersededDocumentId: oldDoc._id });
  } catch (err) {
    next(err);
  }
});

router.get('/', requireAuth, requireCompanyAccess((req) => req.query.companyId), async (req, res, next) => {
  try {
    const filter = { companyId: req.companyId };
    if (req.query.documentType) filter.documentType = req.query.documentType;
    if (req.query.employeeId) filter.employeeObjectId = req.query.employeeId;
    if (req.query.search) {
      const q = String(req.query.search).trim();
      filter.$or = [
        { documentNumber: { $regex: q, $options: 'i' } },
        { 'snapshot.employee.fullName': { $regex: q, $options: 'i' } },
        { 'snapshot.employee.employeeId': { $regex: q, $options: 'i' } },
      ];
    }

    const documents = await IssuedDocument.find(filter)
      .select('-snapshot.renderedHtml')
      .sort({ createdAt: -1 })
      .limit(200);

    res.json({ documents });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const doc = await IssuedDocument.findById(req.params.id);
    if (!doc) return res.status(404).json({ error: 'Document not found.' });
    if (!hasCompanyAccess(req.user, doc.companyId)) {
      return res.status(403).json({ error: 'Access denied.' });
    }
    res.json({ document: doc });
  } catch (err) {
    next(err);
  }
});

async function loadOrRegeneratePdf(doc) {
  ensurePdfDir();
  const fullPath = doc.pdfFilename ? path.join(env.generatedPdfDir, doc.pdfFilename) : '';
  if (fullPath && fs.existsSync(fullPath)) {
    return fs.readFileSync(fullPath);
  }
  const buf = await generatePdfBufferFromHtml(doc.snapshot.renderedHtml, doc.snapshot.pageFormat || 'A4');
  if (fullPath) {
    fs.writeFileSync(fullPath, buf);
  }
  return buf;
}

router.get('/:id/pdf', requireAuth, async (req, res, next) => {
  try {
    const doc = await IssuedDocument.findById(req.params.id);
    if (!doc) return res.status(404).json({ error: 'Document not found.' });
    if (!hasCompanyAccess(req.user, doc.companyId)) {
      return res.status(403).json({ error: 'Access denied.' });
    }

    const side = ['front', 'back'].includes(String(req.query.side)) ? String(req.query.side) : 'both';
    let pdfBuffer;
    if (side !== 'both' && (doc.documentType === 'employee_id_card' || doc.documentType === 'visiting_card')) {
      const [companyDoc, employeeDoc] = await Promise.all([
        Company.findById(doc.companyId).lean(),
        Employee.findById(doc.employeeObjectId).lean(),
      ]);
      const { html, pageFormat } = await renderDocumentHtml({
        company: companyDoc || doc.snapshot?.company,
        documentType: doc.documentType,
        documentNumber: doc.documentNumber,
        issueDate: doc.issueDate,
        employee: employeeDoc || doc.snapshot?.employee,
        overrides: doc.snapshot?.overrides || {},
        verificationUrl: doc.snapshot?.verificationUrl || '',
        side,
      });
      pdfBuffer = await generatePdfBufferFromHtml(html, pageFormat);
    } else {
      pdfBuffer = await loadOrRegeneratePdf(doc);
    }
    if (req.query.logDownload === 'true') {
      doc.deliveryLogs.push({
        channel: 'download',
        recipient: req.user.username,
        status: 'completed',
        providerResponse: 'PDF downloaded/reprinted from document archive.',
        attemptedBy: req.user.username,
        attemptedAt: new Date(),
        confirmedAt: new Date(),
      });
      await doc.save();
    }

    const downloadName = `${doc.documentNumber.replace(/[/\\]/g, '_')}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `${req.query.inline === 'true' ? 'inline' : 'attachment'}; filename="${downloadName}"`
    );
    res.send(pdfBuffer);
  } catch (err) {
    next(err);
  }
});

async function handleCardImageExport(req, res, next, format) {
  try {
    const doc = await IssuedDocument.findById(req.params.id);
    if (!doc) return res.status(404).json({ error: 'Document not found.' });
    if (!hasCompanyAccess(req.user, doc.companyId)) {
      return res.status(403).json({ error: 'Access denied.' });
    }
    if (doc.documentType !== 'employee_id_card' && doc.documentType !== 'visiting_card') {
      return res.status(400).json({ error: 'Image export is supported for ID Cards and Visiting Cards.' });
    }

    const side = req.query.side === 'back' ? 'back' : 'front';
    const [companyDoc, employeeDoc] = await Promise.all([
      Company.findById(doc.companyId).lean(),
      Employee.findById(doc.employeeObjectId).lean(),
    ]);
    const { html } = await renderDocumentHtml({
      company: companyDoc || doc.snapshot?.company,
      documentType: doc.documentType,
      documentNumber: doc.documentNumber,
      issueDate: doc.issueDate,
      employee: employeeDoc || doc.snapshot?.employee,
      overrides: doc.snapshot?.overrides || {},
      verificationUrl: doc.snapshot?.verificationUrl || '',
      side,
    });
    const selector = doc.documentType === 'visiting_card' ? '.vcard' : '.card-sheet';
    const isJpg = format === 'jpg';
    const buffer = isJpg
      ? await generateJpgBufferFromHtml(html, selector)
      : await generatePngBufferFromHtml(html, selector);
    const ext = isJpg ? 'jpg' : 'png';
    const downloadName = `${doc.documentNumber.replace(/[/\\]/g, '_')}-${side.toUpperCase()}-HQ.${ext}`;
    res.setHeader('Content-Type', isJpg ? 'image/jpeg' : 'image/png');
    res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
    res.send(buffer);
  } catch (err) {
    next(err);
  }
}

router.get('/:id/png', requireAuth, (req, res, next) => handleCardImageExport(req, res, next, 'png'));
router.get('/:id/jpg', requireAuth, (req, res, next) => handleCardImageExport(req, res, next, 'jpg'));

router.post('/:id/email', requireAuth, async (req, res, next) => {
  try {
    const doc = await IssuedDocument.findById(req.params.id);
    if (!doc) return res.status(404).json({ error: 'Document not found.' });
    if (!hasCompanyAccess(req.user, doc.companyId)) {
      return res.status(403).json({ error: 'Access denied.' });
    }

    const company = await Company.findById(doc.companyId);
    const recipientEmail = req.body.recipientEmail || doc.snapshot?.employee?.email;
    if (!recipientEmail) {
      return res.status(400).json({ error: 'Recipient email address is required.' });
    }

    const side = ['front', 'back'].includes(String(req.query.side)) ? String(req.query.side) : 'both';
    let pdfBuffer;
    if (side !== 'both' && (doc.documentType === 'employee_id_card' || doc.documentType === 'visiting_card')) {
      const [companyDoc, employeeDoc] = await Promise.all([
        Company.findById(doc.companyId).lean(),
        Employee.findById(doc.employeeObjectId).lean(),
      ]);
      const { html, pageFormat } = await renderDocumentHtml({
        company: companyDoc || doc.snapshot?.company,
        documentType: doc.documentType,
        documentNumber: doc.documentNumber,
        issueDate: doc.issueDate,
        employee: employeeDoc || doc.snapshot?.employee,
        overrides: doc.snapshot?.overrides || {},
        verificationUrl: doc.snapshot?.verificationUrl || '',
        side,
      });
      pdfBuffer = await generatePdfBufferFromHtml(html, pageFormat);
    } else {
      pdfBuffer = await loadOrRegeneratePdf(doc);
    }
    const result = await sendDocumentEmail({
      company,
      document: doc,
      recipientEmail,
      subject: req.body.subject,
      messageBody: req.body.messageBody,
      pdfBuffer,
    });

    doc.deliveryLogs.push({
      channel: 'email',
      recipient: recipientEmail,
      subject: result.subject || req.body.subject || '',
      messagePreview: result.messagePreview || '',
      status: result.status,
      providerResponse: result.providerResponse,
      attemptedBy: req.user.username,
      attemptedAt: new Date(),
      confirmedAt: result.confirmedAt,
    });
    await doc.save();

    await recordAudit({
      companyId: doc.companyId,
      user: req.user,
      action: 'DOCUMENT_EMAIL_ATTEMPTED',
      entityType: 'IssuedDocument',
      entityId: doc._id,
      summary: `Email attempt (${result.status}) for ${doc.documentNumber} to ${recipientEmail}.`,
      req,
    });

    res.json({ result, deliveryLogs: doc.deliveryLogs });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/whatsapp', requireAuth, async (req, res, next) => {
  try {
    const doc = await IssuedDocument.findById(req.params.id);
    if (!doc) return res.status(404).json({ error: 'Document not found.' });
    if (!hasCompanyAccess(req.user, doc.companyId)) {
      return res.status(403).json({ error: 'Access denied.' });
    }

    const company = await Company.findById(doc.companyId);
    const recipientPhone = req.body.recipientPhone || doc.snapshot?.employee?.mobile;
    const result = await dispatchWhatsApp({
      company,
      document: doc,
      recipientPhone,
      customMessage: req.body.customMessage,
      publicDocumentUrl: req.body.publicDocumentUrl || '',
    });

    doc.deliveryLogs.push({
      channel: result.channel,
      recipient: result.recipient || recipientPhone || '',
      messagePreview: result.messagePreview || '',
      status: result.status,
      providerResponse: result.providerResponse,
      attemptedBy: req.user.username,
      attemptedAt: new Date(),
      confirmedAt: result.confirmedAt || null,
    });
    await doc.save();

    await recordAudit({
      companyId: doc.companyId,
      user: req.user,
      action: 'DOCUMENT_WHATSAPP_ATTEMPTED',
      entityType: 'IssuedDocument',
      entityId: doc._id,
      summary: `WhatsApp ${result.channel} (${result.status}) for ${doc.documentNumber} to ${result.recipient}.`,
      req,
    });

    res.json({ result, deliveryLogs: doc.deliveryLogs });
  } catch (err) {
    next(err);
  }
});

async function buildCardSheetData({ companyId, cardType, employeeIds = [], side = 'both', actor, req = null }) {
  const company = await Company.findById(companyId);
  if (!company) throw Object.assign(new Error('Company not found.'), { status: 404 });

  const filter = { companyId: company._id };
  if (Array.isArray(employeeIds) && employeeIds.length > 0) {
    filter._id = { $in: employeeIds };
  }
  const employees = await Employee.find(filter).sort({ employeeId: 1 });
  if (employees.length === 0) {
    throw Object.assign(new Error('No employees selected for card sheet.'), { status: 400 });
  }

  const template = await DocumentTemplate.findOne({
    companyId: company._id,
    documentType: cardType,
    jobProfileId: null,
    isActive: true,
  });

  const base = resolveVerificationBaseUrl(company, req);
  const items = [];

  for (const emp of employees) {
    let verificationUrl = '';
    if (cardType === 'employee_id_card' || cardType === 'visiting_card') {
      let card = await EmployeeVerificationCard.findOne({
        companyId: company._id,
        employeeObjectId: emp._id,
        status: 'ACTIVE',
      }).sort({ createdAt: -1 });
      if (!card) {
        const defaultMonths = company.securityPreferences?.defaultIdValidityMonths || 12;
        const expiresAt = emp.idExpiryDate || new Date(Date.now() + defaultMonths * 30 * 24 * 60 * 60 * 1000);
        card = await EmployeeVerificationCard.create({
          companyId: company._id,
          employeeObjectId: emp._id,
          employeeIdCode: emp.employeeId,
          verificationToken: generateVerificationToken(),
          status: 'ACTIVE',
          issuedAt: new Date(),
          expiresAt,
          lastStatusReason: 'Multi-Card Print Sheet Issuance',
          lastStatusChangedBy: actor?.username || 'system',
          lastStatusChangedAt: new Date(),
          statusHistory: [
            {
              status: 'ACTIVE',
              reason: 'Multi-Card Print Sheet Issuance',
              changedBy: actor?._id || null,
              changedByUsername: actor?.username || 'system',
              changedAt: new Date(),
            },
          ],
        });
      }
      verificationUrl = `${base}/verify/${card.verificationToken}`;
    }
    items.push({ employee: emp.toObject(), verificationUrl });
  }

  const html = await renderMultiCardSheetHtml({
    company: company.toObject(),
    cardType,
    items,
    template: template?.toObject() || null,
    side,
  });
  return { company, employees, html };
}

router.post('/cards-sheet/preview', requireAuth, requireCompanyAccess((req) => req.body.companyId), async (req, res, next) => {
  try {
    const { companyId, cardType = 'employee_id_card', employeeIds = [], side = 'both' } = req.body;
    const { employees, html } = await buildCardSheetData({
      companyId,
      cardType,
      employeeIds,
      side,
      actor: req.user,
      req,
    });
    res.json({ html, pageFormat: 'A4', cardCount: employees.length });
  } catch (err) {
    next(err);
  }
});

router.post('/cards-sheet/pdf', requireAuth, requireCompanyAccess((req) => req.body.companyId), async (req, res, next) => {
  try {
    const { companyId, cardType = 'employee_id_card', employeeIds = [], side = 'both' } = req.body;
    const { company, employees, html } = await buildCardSheetData({
      companyId,
      cardType,
      employeeIds,
      side,
      actor: req.user,
      req,
    });
    const pdfBuffer = await generatePdfBufferFromHtml(html, 'A4');

    await recordAudit({
      companyId: company._id,
      user: req.user,
      action: 'BULK_CARD_SHEET_GENERATED',
      entityType: 'Company',
      entityId: company._id,
      summary: `Generated A4 ${cardType} print sheet for ${employees.length} employees (${side}).`,
      req,
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${company.code}-${cardType}-A4-Sheet.pdf"`);
    res.send(pdfBuffer);
  } catch (err) {
    next(err);
  }
});

async function handleCardImageExport(req, res, next, format) {
  try {
    const doc = await IssuedDocument.findById(req.params.id);
    if (!doc) return res.status(404).json({ error: 'Document not found.' });
    if (!hasCompanyAccess(req.user, doc.companyId)) {
      return res.status(403).json({ error: 'Access denied.' });
    }
    if (doc.documentType !== 'employee_id_card' && doc.documentType !== 'visiting_card') {
      return res.status(400).json({ error: 'Image export is supported for ID Cards and Visiting Cards.' });
    }

    const side = req.query.side === 'back' ? 'back' : 'front';
    const [companyDoc, employeeDoc] = await Promise.all([
      Company.findById(doc.companyId).lean(),
      Employee.findById(doc.employeeObjectId).lean(),
    ]);
    const { html } = await renderDocumentHtml({
      company: companyDoc || doc.snapshot?.company,
      documentType: doc.documentType,
      documentNumber: doc.documentNumber,
      issueDate: doc.issueDate,
      employee: employeeDoc || doc.snapshot?.employee,
      overrides: doc.snapshot?.overrides || {},
      verificationUrl: doc.snapshot?.verificationUrl || '',
      side,
    });
    const selector = doc.documentType === 'visiting_card' ? '.vcard' : '.card-sheet';
    const isJpg = format === 'jpg';
    const buffer = isJpg
      ? await generateJpgBufferFromHtml(html, selector)
      : await generatePngBufferFromHtml(html, selector);
    const ext = isJpg ? 'jpg' : 'png';
    const downloadName = `${doc.documentNumber.replace(/[/\\]/g, '_')}-${side.toUpperCase()}-HQ.${ext}`;
    res.setHeader('Content-Type', isJpg ? 'image/jpeg' : 'image/png');
    res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
    res.send(buffer);
  } catch (err) {
    next(err);
  }
}

router.get('/:id/png', requireAuth, (req, res, next) => handleCardImageExport(req, res, next, 'png'));
router.get('/:id/jpg', requireAuth, (req, res, next) => handleCardImageExport(req, res, next, 'jpg'));

router.delete('/:id', requireAuth, async (req, res, next) => {
  try {
    const doc = await IssuedDocument.findById(req.params.id);
    if (!doc) return res.status(404).json({ error: 'Document not found.' });
    if (!hasCompanyAccess(req.user, doc.companyId)) {
      return res.status(403).json({ error: 'Access denied for this company document.' });
    }

    if (doc.pdfFilename) {
      const pdfPath = path.join(env.generatedPdfDir, doc.pdfFilename);
      if (fs.existsSync(pdfPath)) {
        fs.unlinkSync(pdfPath);
      }
    }

    await IssuedDocument.deleteOne({ _id: doc._id });

    await recordAudit({
      companyId: doc.companyId,
      user: req.user,
      action: 'DOCUMENT_DELETED',
      entityType: 'IssuedDocument',
      entityId: doc._id,
      summary: `Deleted issued document ${doc.documentNumber} (${doc.documentType}) for ${doc.snapshot?.employee?.fullName || 'employee'}.`,
      req,
    });

    res.json({ deleted: true, id: doc._id });
  } catch (err) {
    next(err);
  }
});

export default router;
