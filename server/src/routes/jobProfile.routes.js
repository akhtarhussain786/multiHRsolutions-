import express from 'express';
import { JobProfile } from '../models/JobProfile.js';
import { hasCompanyAccess, requireAuth, requireCompanyAccess } from '../middleware/auth.js';
import { recordAudit } from '../utils/audit.js';

const router = express.Router();

router.get('/', requireAuth, requireCompanyAccess((req) => req.query.companyId), async (req, res, next) => {
  try {
    const filter = { companyId: req.companyId };
    if (req.query.activeOnly === 'true') {
      filter.isActive = true;
    }
    const profiles = await JobProfile.find(filter).sort({ title: 1 });
    res.json({ jobProfiles: profiles });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, requireCompanyAccess((req) => req.body.companyId), async (req, res, next) => {
  try {
    const created = await JobProfile.create({
      ...req.body,
      companyId: req.companyId,
      version: 1,
      updatedBy: req.user.username,
    });

    await recordAudit({
      companyId: req.companyId,
      user: req.user,
      action: 'JOB_PROFILE_CREATED',
      entityType: 'JobProfile',
      entityId: created._id,
      summary: `Created job profile "${created.title}" (${created.department}).`,
      req,
    });

    res.status(201).json({ jobProfile: created });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requireAuth, async (req, res, next) => {
  try {
    const profile = await JobProfile.findById(req.params.id);
    if (!profile) return res.status(404).json({ error: 'Job profile not found.' });
    if (!hasCompanyAccess(req.user, profile.companyId)) {
      return res.status(403).json({ error: 'Access denied for this company job profile.' });
    }

    const fields = [
      'title',
      'department',
      'summary',
      'defaultPayStructure',
      'defaultWorkingHours',
      'defaultProbationMonths',
      'defaultNoticePeriodDays',
      'defaultLeaveRules',
      'defaultTargets',
      'clauses',
      'isActive',
    ];
    for (const f of fields) {
      if (req.body[f] !== undefined) {
        profile[f] = req.body[f];
      }
    }
    profile.version = (profile.version || 1) + 1;
    profile.updatedBy = req.user.username;
    await profile.save();

    await recordAudit({
      companyId: profile.companyId,
      user: req.user,
      action: 'JOB_PROFILE_UPDATED',
      entityType: 'JobProfile',
      entityId: profile._id,
      summary: `Updated job profile "${profile.title}" to v${profile.version}.`,
      req,
    });

    res.json({ jobProfile: profile });
  } catch (err) {
    next(err);
  }
});

export default router;
