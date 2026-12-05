import express from 'express';
import { EmployeeVerificationCard } from '../models/EmployeeVerificationCard.js';
import { Employee } from '../models/Employee.js';
import { Company } from '../models/Company.js';
import { hasCompanyAccess, requireAuth, requireCompanyAccess } from '../middleware/auth.js';
import { generateVerificationToken, maskEmail, maskIdentifier } from '../utils/crypto.js';
import { recordAudit } from '../utils/audit.js';
import { env } from '../config/env.js';

const router = express.Router();

// Admin: list verification cards for active company
router.get('/', requireAuth, requireCompanyAccess((req) => req.query.companyId), async (req, res, next) => {
  try {
    const cards = await EmployeeVerificationCard.find({ companyId: req.companyId })
      .populate('employeeObjectId', 'fullName designation department employeeId photoUrl employmentStatus')
      .sort({ updatedAt: -1 });
    res.json({ cards });
  } catch (err) {
    next(err);
  }
});

// Admin: issue a fresh verification card token
router.post('/issue', requireAuth, requireCompanyAccess((req) => req.body.companyId), async (req, res, next) => {
  try {
    const employee = await Employee.findOne({ _id: req.body.employeeId, companyId: req.companyId });
    if (!employee) return res.status(404).json({ error: 'Employee not found in this company.' });

    const company = await Company.findById(req.companyId);
    const defaultMonths = company?.securityPreferences?.defaultIdValidityMonths || 12;
    const expiresAt =
      req.body.expiresAt ||
      employee.idExpiryDate ||
      new Date(Date.now() + defaultMonths * 30 * 24 * 60 * 60 * 1000);

    const card = await EmployeeVerificationCard.create({
      companyId: req.companyId,
      employeeObjectId: employee._id,
      employeeIdCode: employee.employeeId,
      verificationToken: generateVerificationToken(),
      status: 'ACTIVE',
      issuedAt: new Date(),
      expiresAt,
      lastStatusReason: req.body.reason || 'Admin issued verification ID',
      lastStatusChangedBy: req.user.username,
      lastStatusChangedAt: new Date(),
      statusHistory: [
        {
          status: 'ACTIVE',
          reason: req.body.reason || 'Admin issued verification ID',
          changedBy: req.user._id,
          changedByUsername: req.user.username,
          changedAt: new Date(),
        },
      ],
    });

    await recordAudit({
      companyId: req.companyId,
      user: req.user,
      action: 'ID_CARD_ISSUED',
      entityType: 'EmployeeVerificationCard',
      entityId: card._id,
      summary: `Issued verification token for ${employee.fullName} (${employee.employeeId}).`,
      req,
    });

    res.status(201).json({ card });
  } catch (err) {
    next(err);
  }
});

// Admin: Activate, Deactivate/Block, Reactivate, or Expire an ID
router.patch('/:id/status', requireAuth, async (req, res, next) => {
  try {
    const card = await EmployeeVerificationCard.findById(req.params.id);
    if (!card) return res.status(404).json({ error: 'Verification card not found.' });
    if (!hasCompanyAccess(req.user, card.companyId)) {
      return res.status(403).json({ error: 'Access denied.' });
    }

    const { status, reason, expiresAt } = req.body;
    if (!['ACTIVE', 'INACTIVE', 'EXPIRED'].includes(status)) {
      return res.status(400).json({ error: 'Status must be ACTIVE, INACTIVE, or EXPIRED.' });
    }
    if (!reason || String(reason).trim().length < 3) {
      return res.status(400).json({ error: 'A clear reason (at least 3 characters) is required for audit trail.' });
    }

    const previousStatus = card.status;
    card.status = status;
    if (expiresAt !== undefined) {
      card.expiresAt = expiresAt ? new Date(expiresAt) : null;
    }
    card.lastStatusReason = reason.trim();
    card.lastStatusChangedBy = req.user.username;
    card.lastStatusChangedAt = new Date();
    card.statusHistory.push({
      status,
      reason: reason.trim(),
      changedBy: req.user._id,
      changedByUsername: req.user.username,
      changedAt: new Date(),
    });
    await card.save();

    await recordAudit({
      companyId: card.companyId,
      user: req.user,
      action: status === 'INACTIVE' ? 'EMPLOYEE_ID_DEACTIVATED' : 'EMPLOYEE_ID_STATUS_CHANGED',
      entityType: 'EmployeeVerificationCard',
      entityId: card._id,
      summary: `Changed ID ${card.employeeIdCode} status from ${previousStatus} to ${status}. Reason: ${reason.trim()}`,
      metadata: { previousStatus, newStatus: status, reason: reason.trim() },
      req,
    });

    res.json({ card });
  } catch (err) {
    next(err);
  }
});

// Public endpoint: scanned by QR codes on printed ID cards (no login required)
router.get('/public/:token', async (req, res, next) => {
  try {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');

    const token = String(req.params.token || '').trim();
    if (!token || token.length < 12) {
      return res.status(404).json({
        verified: false,
        status: 'INVALID',
        message: 'Invalid or forged verification token.',
      });
    }

    const card = await EmployeeVerificationCard.findOne({ verificationToken: token });
    if (!card) {
      return res.status(404).json({
        verified: false,
        status: 'UNKNOWN',
        message: 'No matching employee ID record found. This card may be forged or unissued.',
      });
    }

    const [company, employee] = await Promise.all([
      Company.findById(card.companyId),
      Employee.findById(card.employeeObjectId),
    ]);

    if (!company || !employee) {
      return res.status(404).json({
        verified: false,
        status: 'UNKNOWN',
        message: 'Verification record is unavailable.',
      });
    }

    let effectiveStatus = card.status;
    if (effectiveStatus === 'ACTIVE' && card.expiresAt && new Date(card.expiresAt) < new Date()) {
      effectiveStatus = 'EXPIRED';
    }
    if (company.status !== 'active' && effectiveStatus === 'ACTIVE') {
      effectiveStatus = 'INACTIVE';
    }

    card.scanCount = (card.scanCount || 0) + 1;
    card.lastScannedAt = new Date();
    await card.save();

    const prefs = company.securityPreferences || {};
    const maskedId = prefs.maskEmployeeId !== false ? maskIdentifier(employee.employeeId, 3) : employee.employeeId;

    res.json({
      verified: effectiveStatus === 'ACTIVE',
      status: effectiveStatus,
      checkedAt: new Date().toISOString(),
      company: {
        name: company.name,
        legalName: company.legalName,
        logoUrl: company.assets?.logoUrl || '',
        website: company.website || '',
        phone: company.phone || '',
        primaryColor: company.theme?.primaryColor || '#0f2d52',
      },
      employee: {
        fullName: employee.fullName,
        designation: employee.designation,
        department: prefs.showDepartmentOnVerify !== false ? employee.department : undefined,
        photoUrl: employee.photoUrl || '',
        maskedEmployeeId: maskedId,
        maskedMobile: prefs.maskPhone !== false ? maskIdentifier(employee.mobile, 3) : undefined,
        maskedEmail: prefs.maskEmail !== false ? maskEmail(employee.email) : undefined,
      },
      cardMeta: {
        issuedAt: card.issuedAt,
        expiresAt: card.expiresAt,
        lastStatusChangedAt: card.lastStatusChangedAt,
        statusReason: effectiveStatus === 'ACTIVE' ? 'Verified Active Employee' : card.lastStatusReason,
        verificationHost: company.verificationDomain || env.publicAppUrl,
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
