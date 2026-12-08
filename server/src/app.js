import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import mongoose from 'mongoose';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { env } from './config/env.js';
import authRoutes from './routes/auth.routes.js';
import companyRoutes from './routes/company.routes.js';
import jobProfileRoutes from './routes/jobProfile.routes.js';
import templateRoutes from './routes/template.routes.js';
import employeeRoutes from './routes/employee.routes.js';
import documentRoutes from './routes/document.routes.js';
import verificationRoutes from './routes/verification.routes.js';
import salaryRoutes from './routes/salary.routes.js';
import backupRoutes from './routes/backup.routes.js';
import seoRoutes from './routes/seo.routes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'"],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
          imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
          frameSrc: ["'self'", 'blob:', 'data:'],
          connectSrc: ["'self'", ...env.corsOrigins],
        },
      },
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  app.use(compression());
  app.use((req, res, next) => {
    const requestHost = req.get('host');
    const isLocalRequest = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(requestHost || '');
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (env.corsOrigins.includes(origin)) return callback(null, true);
        try {
          const parsedOrigin = new URL(origin);
          if (requestHost && parsedOrigin.host === requestHost) {
            return callback(null, true);
          }
          if (isLocalRequest && /^(localhost|127\.0\.0\.1)$/i.test(parsedOrigin.hostname)) {
            return callback(null, true);
          }
        } catch {
          // invalid origin header
        }
        if (!env.isProd && /^https?:\/\/[a-z0-9.-]+\.(ngrok-free\.app|ngrok-free\.dev|ngrok\.io)$/i.test(origin)) {
          return callback(null, true);
        }
        return callback(new Error(`CORS blocked for origin: ${origin}`));
      },
      credentials: true,
    })(req, res, next);
  });

  app.use(express.json({ limit: '15mb' }));
  app.use(express.urlencoded({ extended: true, limit: '15mb' }));

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many authentication attempts. Please try again shortly.' },
  });

  const verifyLimiter = rateLimit({
    windowMs: 5 * 60 * 1000,
    max: 180,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Verification rate limit reached. Please retry in a moment.' },
  });

  if (!fs.existsSync(env.uploadsDir)) {
    fs.mkdirSync(env.uploadsDir, { recursive: true });
  }
  app.use('/uploads', express.static(env.uploadsDir, { maxAge: '7d' }));

  app.get('/api/health', (req, res) => {
    const dbConnected = mongoose.connection.readyState === 1;
    res.status(dbConnected ? 200 : 503).json({
      status: dbConnected ? 'ok' : 'degraded',
      dbState: dbConnected ? 'connected' : 'disconnected',
      service: 'Multi-Company HR Document Automation API',
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/', seoRoutes);
  app.use('/api/auth', authLimiter, authRoutes);
  app.use('/api/companies', companyRoutes);
  app.use('/api/job-profiles', jobProfileRoutes);
  app.use('/api/templates', templateRoutes);
  app.use('/api/employees', employeeRoutes);
  app.use('/api/documents', documentRoutes);
  app.use('/api/verification/public', verifyLimiter);
  app.use('/api/verification', verificationRoutes);
  app.use('/api/salary', salaryRoutes);
  app.use('/api/backups', backupRoutes);

  // Serve built React frontend in production with dynamic SEO head metadata injection
  const clientDistDir = path.resolve(__dirname, '../../client/dist');
  if (fs.existsSync(clientDistDir)) {
    app.use(
      express.static(clientDistDir, {
        maxAge: '7d',
        index: false,
      })
    );

    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) return next();
      // Do not serve HTML fallback for missing static assets (.js, .css, .png, etc.)
      if (/\.[a-zA-Z0-9]{2,8}$/.test(req.path)) return next();
      const indexFile = path.join(clientDistDir, 'index.html');
      if (!fs.existsSync(indexFile)) return next();

      let html = fs.readFileSync(indexFile, 'utf8');
      const isVerifyRoute = req.path === '/verify' || req.path.startsWith('/verify/');
      const isAdminRoute =
        req.path === '/app' ||
        req.path.startsWith('/app/') ||
        req.path === '/login' ||
        ['/dashboard', '/company-setup', '/templates', '/employees', '/generator', '/cards', '/verification', '/history', '/settings'].includes(req.path);

      if (isVerifyRoute) {
        res.setHeader('X-Robots-Tag', 'noindex, nofollow');
        html = html.replace(
          '<meta name="robots" content="index, follow" />',
          '<meta name="robots" content="noindex, nofollow" />'
        );
        html = html.replace(
          /<title>.*?<\/title>/,
          '<title>Employee ID Online QR Verification | Multi-Company HR Portal</title>'
        );
      } else if (isAdminRoute) {
        res.setHeader('X-Robots-Tag', 'noindex, nofollow');
        html = html.replace(
          '<meta name="robots" content="index, follow" />',
          '<meta name="robots" content="noindex, nofollow" />'
        );
      }

      res.setHeader('Cache-Control', 'no-store');
      res.type('text/html').send(html);
    });
  }

  app.use((req, res) => {
    res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
  });

  app.use((err, req, res, next) => {
    const status = err.status || 500;
    if (status >= 500) {
      console.error('[API Error]', err);
    }
    res.status(status).json({
      error: env.isProd && status >= 500 ? 'Internal server error' : err.message || 'Internal server error',
    });
  });

  return app;
}
