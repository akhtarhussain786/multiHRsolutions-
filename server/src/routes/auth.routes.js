import express from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { User } from '../models/User.js';
import { requireAuth, requireRole, signAuthToken } from '../middleware/auth.js';
import { recordAudit } from '../utils/audit.js';

const router = express.Router();

const loginSchema = z.object({
  identifier: z.string().min(2),
  password: z.string().min(4),
});

router.post('/login', async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Username/email and password are required.' });
    }

    const identifier = parsed.data.identifier.trim().toLowerCase();
    const user = await User.findOne({
      $or: [{ username: identifier }, { email: identifier }],
    });

    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'Invalid credentials or account disabled.' });
    }

    const ok = await bcrypt.compare(parsed.data.password, user.passwordHash);
    if (!ok) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    user.lastLoginAt = new Date();
    user.lastActivityAt = new Date();
    await user.save();

    const token = signAuthToken(user);
    await recordAudit({
      user,
      action: 'USER_LOGIN',
      entityType: 'User',
      entityId: user._id,
      summary: `${user.username} (${user.role}) logged in.`,
      req,
    });

    res.json({
      token,
      user: user.toSafeJSON(),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, async (req, res) => {
  res.json({ user: req.user.toSafeJSON() });
});

router.post('/logout', requireAuth, async (req, res) => {
  await recordAudit({
    user: req.user,
    action: 'USER_LOGOUT',
    entityType: 'User',
    entityId: req.user._id,
    summary: `${req.user.username} logged out.`,
    req,
  });
  res.json({ ok: true });
});

router.post('/change-password', requireAuth, async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword || String(newPassword).length < 8) {
      return res.status(400).json({ error: 'Current password and a new password (min 8 characters) are required.' });
    }
    const ok = await bcrypt.compare(String(currentPassword), req.user.passwordHash);
    if (!ok) {
      return res.status(400).json({ error: 'Current password is incorrect.' });
    }
    req.user.passwordHash = await bcrypt.hash(String(newPassword), 12);
    await req.user.save();

    await recordAudit({
      user: req.user,
      action: 'USER_PASSWORD_CHANGED',
      entityType: 'User',
      entityId: req.user._id,
      summary: `${req.user.username} updated their account password.`,
      req,
    });
    res.json({ ok: true, message: 'Password updated successfully.' });
  } catch (err) {
    next(err);
  }
});

router.get('/users', requireAuth, requireRole('super_admin'), async (req, res, next) => {
  try {
    const users = await User.find().sort({ createdAt: -1 });
    res.json({ users: users.map((u) => u.toSafeJSON()) });
  } catch (err) {
    next(err);
  }
});

const createUserSchema = z.object({
  username: z.string().min(3).max(50),
  email: z.string().email(),
  fullName: z.string().min(2),
  password: z.string().min(8),
  role: z.enum(['super_admin', 'company_operator']),
  assignedCompanyIds: z.array(z.string()).default([]),
  sessionTimeoutMinutes: z.number().min(5).max(1440).default(60),
});

router.post('/users', requireAuth, requireRole('super_admin'), async (req, res, next) => {
  try {
    const parsed = createUserSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid user payload.', details: parsed.error.flatten() });
    }

    const exists = await User.findOne({
      $or: [
        { username: parsed.data.username.toLowerCase() },
        { email: parsed.data.email.toLowerCase() },
      ],
    });
    if (exists) {
      return res.status(409).json({ error: 'Username or email already exists.' });
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    const created = await User.create({
      username: parsed.data.username.toLowerCase(),
      email: parsed.data.email.toLowerCase(),
      fullName: parsed.data.fullName,
      passwordHash,
      role: parsed.data.role,
      assignedCompanyIds: parsed.data.assignedCompanyIds,
      sessionTimeoutMinutes: parsed.data.sessionTimeoutMinutes,
    });

    await recordAudit({
      user: req.user,
      action: 'ADMIN_USER_CREATED',
      entityType: 'User',
      entityId: created._id,
      summary: `Created ${created.role} account for ${created.username}.`,
      req,
    });

    res.status(201).json({ user: created.toSafeJSON() });
  } catch (err) {
    next(err);
  }
});

router.patch('/users/:id', requireAuth, requireRole('super_admin'), async (req, res, next) => {
  try {
    const target = await User.findById(req.params.id);
    if (!target) return res.status(404).json({ error: 'User not found.' });

    const { fullName, role, assignedCompanyIds, isActive, sessionTimeoutMinutes, password } = req.body;
    if (fullName !== undefined) target.fullName = fullName;
    if (role !== undefined && ['super_admin', 'company_operator'].includes(role)) target.role = role;
    if (Array.isArray(assignedCompanyIds)) target.assignedCompanyIds = assignedCompanyIds;
    if (typeof isActive === 'boolean') target.isActive = isActive;
    if (sessionTimeoutMinutes !== undefined) target.sessionTimeoutMinutes = Number(sessionTimeoutMinutes);
    if (password && String(password).length >= 8) {
      target.passwordHash = await bcrypt.hash(String(password), 12);
    }

    await target.save();
    await recordAudit({
      user: req.user,
      action: 'ADMIN_USER_UPDATED',
      entityType: 'User',
      entityId: target._id,
      summary: `Updated user ${target.username} (active: ${target.isActive}).`,
      req,
    });

    res.json({ user: target.toSafeJSON() });
  } catch (err) {
    next(err);
  }
});

export default router;
