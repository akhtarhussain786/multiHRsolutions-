import express from 'express';
import { Company } from '../models/Company.js';
import { env } from '../config/env.js';

const router = express.Router();

function resolvePublicBaseUrl(req) {
  if (env.publicAppUrl && !/localhost|127\.0\.0\.1/i.test(env.publicAppUrl)) {
    return env.publicAppUrl;
  }
  const host = req.get('host');
  if (host) {
    return `${req.protocol}://${host}`;
  }
  return env.publicAppUrl || '';
}

router.get('/robots.txt', (req, res) => {
  const baseUrl = resolvePublicBaseUrl(req);
  const lines = [
    'User-agent: *',
    'Allow: /',
    'Allow: /workflow',
    'Allow: /documents',
    'Allow: /features',
    'Allow: /companies',
    'Disallow: /app',
    'Disallow: /login',
    'Disallow: /api/',
    'Disallow: /verify',
    '',
    `Sitemap: ${baseUrl}/sitemap.xml`,
  ];
  res.type('text/plain').send(lines.join('\n'));
});

router.get('/sitemap.xml', async (req, res) => {
  const baseUrl = resolvePublicBaseUrl(req);
  const now = new Date().toISOString().split('T')[0];

  let companyUrls = [];
  try {
    const activeCompanies = await Company.find({ status: 'active' }).select('slug updatedAt').lean();
    companyUrls = activeCompanies.map((c) => ({
      loc: `${baseUrl}/companies#company-${c.slug}`,
      lastmod: (c.updatedAt ? new Date(c.updatedAt) : new Date()).toISOString().split('T')[0],
      priority: '0.7',
    }));
  } catch {
    companyUrls = [];
  }

  const staticRoutes = [
    { loc: `${baseUrl}/`, lastmod: now, priority: '1.0', changefreq: 'weekly' },
    { loc: `${baseUrl}/workflow`, lastmod: now, priority: '0.8', changefreq: 'monthly' },
    { loc: `${baseUrl}/documents`, lastmod: now, priority: '0.8', changefreq: 'monthly' },
    { loc: `${baseUrl}/features`, lastmod: now, priority: '0.8', changefreq: 'monthly' },
    { loc: `${baseUrl}/companies`, lastmod: now, priority: '0.8', changefreq: 'weekly' },
    { loc: `${baseUrl}/login`, lastmod: now, priority: '0.5', changefreq: 'monthly' },
  ];

  const allUrls = [...staticRoutes, ...companyUrls];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${allUrls
  .map(
    (u) => `  <url>
    <loc>${u.loc}</loc>
    <lastmod>${u.lastmod}</lastmod>
    <changefreq>${u.changefreq || 'monthly'}</changefreq>
    <priority>${u.priority}</priority>
  </url>`
  )
  .join('\n')}
</urlset>`;

  res.type('application/xml').send(xml);
});

router.get('/api/public/portal-summary', async (req, res, next) => {
  try {
    const companies = await Company.find({ status: 'active' })
      .select('name legalName slug code businessCategory tagline website theme.primaryColor assets.logoUrl')
      .sort({ name: 1 })
      .lean();
    res.json({ companies });
  } catch (err) {
    next(err);
  }
});

export default router;
