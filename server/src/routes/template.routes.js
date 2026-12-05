import express from 'express';
import { DocumentTemplate, DOCUMENT_TYPES } from '../models/DocumentTemplate.js';
import { hasCompanyAccess, requireAuth, requireCompanyAccess } from '../middleware/auth.js';
import { recordAudit } from '../utils/audit.js';

const router = express.Router();

router.get('/', requireAuth, requireCompanyAccess((req) => req.query.companyId), async (req, res, next) => {
  try {
    const filter = { companyId: req.companyId };
    if (req.query.documentType) {
      filter.documentType = req.query.documentType;
    }
    const templates = await DocumentTemplate.find(filter).sort({ documentType: 1, name: 1 });
    res.json({ templates, documentTypes: DOCUMENT_TYPES });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, requireCompanyAccess((req) => req.body.companyId), async (req, res, next) => {
  try {
    const created = await DocumentTemplate.create({
      ...req.body,
      companyId: req.companyId,
      jobProfileId: req.body.jobProfileId || null,
      version: 1,
      updatedBy: req.user.username,
    });

    await recordAudit({
      companyId: req.companyId,
      user: req.user,
      action: 'TEMPLATE_CREATED',
      entityType: 'DocumentTemplate',
      entityId: created._id,
      summary: `Created template "${created.name}" (${created.documentType}).`,
      req,
    });

    res.status(201).json({ template: created });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requireAuth, async (req, res, next) => {
  try {
    const template = await DocumentTemplate.findById(req.params.id);
    if (!template) return res.status(404).json({ error: 'Template not found.' });
    if (!hasCompanyAccess(req.user, template.companyId)) {
      return res.status(403).json({ error: 'Access denied for this company template.' });
    }

    const fields = [
      'name',
      'jobProfileId',
      'subjectLine',
      'salutation',
      'introParagraph',
      'bodyTemplate',
      'closingParagraph',
      'footerNote',
      'cardLayout',
      'requiresLaborLawReview',
      'isApproved',
      'isActive',
    ];
    for (const f of fields) {
      if (req.body[f] !== undefined) {
        template[f] = req.body[f] === '' && f === 'jobProfileId' ? null : req.body[f];
      }
    }

    if (req.body.markLaborLawReviewed) {
      template.isApproved = true;
      template.laborLawReviewedBy = req.user.username;
      template.laborLawReviewedAt = new Date();
    }

    template.version = (template.version || 1) + 1;
    template.updatedBy = req.user.username;
    await template.save();

    await recordAudit({
      companyId: template.companyId,
      user: req.user,
      action: 'TEMPLATE_UPDATED',
      entityType: 'DocumentTemplate',
      entityId: template._id,
      summary: `Edited template "${template.name}" (${template.documentType}) -> v${template.version}.`,
      req,
    });

    res.json({ template });
  } catch (err) {
    next(err);
  }
});

export default router;
