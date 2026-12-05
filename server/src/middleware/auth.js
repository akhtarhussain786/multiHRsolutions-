import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';

export function signAuthToken(user) {
  return jwt.sign(
    {
      sub: String(user._id),
      username: user.username,
      role: user.role,
    },
    env.jwtSecret,
    { expiresIn: '12h' }
  );
}

export async function requireAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

    if (!token) {
      return res.status(401).json({ error: 'Authentication required. Please log in.' });
    }

    const decoded = jwt.verify(token, env.jwtSecret);
    const user = await User.findById(decoded.sub);
    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'Account inactive or not found.' });
    }

    const timeoutMs = (user.sessionTimeoutMinutes || env.sessionTimeoutMinutes) * 60 * 1000;
    if (user.lastActivityAt && Date.now() - new Date(user.lastActivityAt).getTime() > timeoutMs) {
      return res.status(401).json({
        error: 'Session timed out due to inactivity. Please log in again.',
        code: 'SESSION_TIMEOUT',
      });
    }

    user.lastActivityAt = new Date();
    await user.save();

    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({
      error: err.name === 'TokenExpiredError' ? 'Session expired. Please log in again.' : 'Invalid token.',
    });
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions for this action.' });
    }
    next();
  };
}

/**
 * Ensures Company Operators can only access their assigned companies,
 * preventing cross-company data leakage.
 */
export function hasCompanyAccess(user, companyId) {
  if (!user || !companyId) return false;
  if (user.role === 'super_admin') return true;
  const targetId = String(companyId);
  return (user.assignedCompanyIds || []).some((id) => String(id) === targetId);
}

export function requireCompanyAccess(paramOrBodyResolver = (req) => req.params.companyId || req.body.companyId || req.query.companyId) {
  return (req, res, next) => {
    const companyId = paramOrBodyResolver(req);
    if (!companyId) {
      return res.status(400).json({ error: 'Company context (companyId) is required.' });
    }
    if (!hasCompanyAccess(req.user, companyId)) {
      return res.status(403).json({ error: 'Access denied for the requested company.' });
    }
    req.companyId = String(companyId);
    next();
  };
}
