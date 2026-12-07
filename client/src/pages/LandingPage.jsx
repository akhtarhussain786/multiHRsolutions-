import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  CreditCard,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Lock,
  Mail,
  Menu,
  QrCode,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { SeoHead } from '../components/SeoHead.jsx';

const DOCUMENT_CATALOG = [
  { title: 'Offer Letter', desc: 'Company letterhead, candidate details, compensation & acceptance terms.' },
  { title: 'Appointment Letter', desc: 'Role-specific working hours, probation, leave policy & KPI clauses.' },
  { title: 'Salary Slip', desc: 'Transparent earnings, deductions, attendance proration & net pay.' },
  { title: 'Employee ID Card', desc: 'CR80 front & back print layout with live QR verification token.' },
  { title: 'Visiting Card', desc: 'Print-ready front & back business cards with company branding.' },
  { title: 'Experience Certificate', desc: 'Verified tenure & role summary built from saved employee profiles.' },
  { title: 'Relieving Letter', desc: 'Formal clearance & relieving confirmation with reference numbering.' },
  { title: 'Termination Notice', desc: 'Approved policy notice with immutable version & audit trail.' },
];

const WORKFLOW_STEPS = [
  { step: '1', title: 'Select Company', desc: 'Pick the legal entity with isolated logo, letterhead, stamp & numbering series.' },
  { step: '2', title: 'Choose Role & Employee', desc: 'Auto-load designation policies and reuse saved employee master records.' },
  { step: '3', title: 'Preview & Issue PDF', desc: 'Review the print-exact A4 or CR80 card preview and generate an immutable PDF.' },
  { step: '4', title: 'Distribute & Verify', desc: 'Send via Email or WhatsApp and verify employee IDs live via QR code.' },
];

export default function LandingPage({ section = '' }) {
  const [companies, setCompanies] = useState([]);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    fetch('/api/public/portal-summary')
      .then((r) => (r.ok ? r.json() : { companies: [] }))
      .then((data) => setCompanies(data.companies || []))
      .catch(() => setCompanies([]));
  }, []);

  useEffect(() => {
    if (section) {
      const el = document.getElementById(section);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }, [section]);

  const canonicalPath = section ? `/${section}` : '/';
  const pageTitle = section
    ? `${section.charAt(0).toUpperCase() + section.slice(1)} | Multi-Company HR Document Automation`
    : 'Multi-Company HR Document Automation & Online QR Verification Suite';

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'Multi-Company HR Document Automation & Online QR Verification Suite',
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Windows, Web',
    description:
      'Multi-company HR document automation software for offer letters, appointment letters, salary slips, employee ID cards with live QR verification, visiting cards, and audit-ready delivery.',
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'INR',
    },
    featureList: [
      'Strict Multi-Company Branding & Data Isolation',
      'Reusable Job-Specific Policy & Clause Library',
      'Print-Exact A4 & CR80 Card PDF Generation',
      'Live Server-Side QR ID Card Verification',
      'Excel/CSV Attendance Import for Salary Slips',
      'Email & WhatsApp Document Delivery Tracking',
    ],
  };

  return (
    <div style={{ minHeight: '100vh', background: '#f8fafc', color: '#0f172a' }}>
      <SeoHead
        title={pageTitle}
        description="Manage multiple companies, reusable job-specific policies, print-accurate offer/appointment letters, salary slips, visiting cards, and real-time QR employee ID verification."
        canonicalPath={canonicalPath}
        jsonLd={jsonLd}
      />

      <header className="lp-header">
        <div className="lp-container">
          <div className="lp-nav-row">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 9,
                  background: 'rgba(20, 184, 166, 0.16)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <ShieldCheck size={22} color="#2dd4bf" />
              </div>
              <div>
                <strong style={{ fontSize: 16.5, display: 'block', lineHeight: 1.15 }}>Multi-Company HR Suite</strong>
                <span style={{ fontSize: 11.5, color: '#94a3b8' }}>Document Automation &amp; ID Verification</span>
              </div>
            </div>

            <button
              type="button"
              className="lp-menu-toggle"
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((prev) => !prev)}
            >
              {menuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>

            <nav aria-label="Public Navigation" className={`lp-nav-links ${menuOpen ? 'open' : ''}`}>
              <Link to="/workflow" className="lp-link" onClick={() => setMenuOpen(false)}>Workflow</Link>
              <Link to="/documents" className="lp-link" onClick={() => setMenuOpen(false)}>Documents</Link>
              <Link to="/features" className="lp-link" onClick={() => setMenuOpen(false)}>Capabilities</Link>
              <Link to="/companies" className="lp-link" onClick={() => setMenuOpen(false)}>Companies</Link>
              <Link to="/verify" className="lp-link" onClick={() => setMenuOpen(false)}>Verify ID</Link>
              <Link to="/login" className="btn btn-accent" onClick={() => setMenuOpen(false)}>
                Admin Login <ArrowRight size={15} />
              </Link>
            </nav>
          </div>
        </div>
      </header>

      <main>
        <section className="lp-hero">
          <div className="lp-container">
            <div className="lp-hero-grid">
              <div>
                <span
                  className="badge"
                  style={{
                    background: 'rgba(20, 184, 166, 0.18)',
                    color: '#5eead4',
                    border: '1px solid rgba(94, 234, 212, 0.35)',
                    marginBottom: 14,
                  }}
                >
                  <Sparkles size={12} /> Enterprise Multi-Company HR Platform
                </span>
                <h1 style={{ fontSize: 'clamp(28px, 4vw, 44px)', margin: '0 0 14px', lineHeight: 1.14, fontWeight: 800 }}>
                  Automate Letters, Payroll Slips &amp; Live QR Employee IDs Across Every Company
                </h1>
                <p style={{ fontSize: 15.5, color: '#cbd5e1', margin: '0 0 24px', lineHeight: 1.6 }}>
                  Manage independent legal entities, letterheads, stamps, job-specific policy clauses, and reusable
                  employee profiles from one workspace. Generate print-ready PDFs, send via Email or WhatsApp, and
                  verify ID cards online in real time.
                </p>
                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                  <Link to="/login" className="btn btn-accent" style={{ padding: '11px 20px', fontSize: 14.5 }}>
                    Open HR Workspace <ArrowRight size={16} />
                  </Link>
                  <a
                    href="#documents"
                    className="btn btn-outline"
                    style={{
                      padding: '11px 20px',
                      fontSize: 14.5,
                      background: 'rgba(255,255,255,0.08)',
                      color: '#ffffff',
                      borderColor: 'rgba(255,255,255,0.3)',
                    }}
                  >
                    Explore Documents
                  </a>
                </div>

                <div className="lp-stat-strip">
                  <div>
                    <div className="lp-stat-val">4+ Entities</div>
                    <div className="lp-stat-lbl">Isolated branding &amp; prefixes</div>
                  </div>
                  <div>
                    <div className="lp-stat-val">8 Doc Types</div>
                    <div className="lp-stat-lbl">Letters, slips &amp; CR80 cards</div>
                  </div>
                  <div>
                    <div className="lp-stat-val">Live QR</div>
                    <div className="lp-stat-lbl">Instant server-side ID check</div>
                  </div>
                </div>
              </div>

              <div className="lp-mockup" aria-label="Platform Preview Summary">
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    borderBottom: '2px solid #3730a3',
                    paddingBottom: 10,
                    marginBottom: 12,
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 800, fontSize: 14, color: '#3730a3' }}>OFFICIAL HR WORKSPACE</div>
                    <div style={{ fontSize: 11.5, color: '#64748b' }}>Company-Isolated Document Pipeline</div>
                  </div>
                  <span className="badge badge-green">VERIFIED</span>
                </div>

                <div style={{ display: 'grid', gap: 10 }}>
                  <div
                    style={{
                      padding: 12,
                      background: '#f8fafc',
                      borderRadius: 8,
                      border: '1px solid #e2e8f0',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                    }}
                  >
                    <div className="lp-icon-box" style={{ marginBottom: 0 }}>
                      <FileCheck2 size={20} />
                    </div>
                    <div>
                      <strong style={{ fontSize: 13.5 }}>Print-Exact Offer &amp; Appointment PDFs</strong>
                      <div style={{ fontSize: 12, color: '#64748b' }}>Auto-filled letterhead, seal, signature &amp; clauses</div>
                    </div>
                  </div>

                  <div
                    style={{
                      padding: 12,
                      background: '#f8fafc',
                      borderRadius: 8,
                      border: '1px solid #e2e8f0',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                    }}
                  >
                    <div className="lp-icon-box" style={{ marginBottom: 0, background: '#ecfdf5', color: '#059669' }}>
                      <QrCode size={20} />
                    </div>
                    <div>
                      <strong style={{ fontSize: 13.5 }}>Online QR Employee ID Verification</strong>
                      <div style={{ fontSize: 12, color: '#64748b' }}>Block or reactivate printed IDs immediately</div>
                    </div>
                  </div>

                  <div
                    style={{
                      padding: 12,
                      background: '#f8fafc',
                      borderRadius: 8,
                      border: '1px solid #e2e8f0',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                    }}
                  >
                    <div className="lp-icon-box" style={{ marginBottom: 0, background: '#fffbeb', color: '#d97706' }}>
                      <FileSpreadsheet size={20} />
                    </div>
                    <div>
                      <strong style={{ fontSize: 13.5 }}>Attendance Import &amp; Net Pay Slips</strong>
                      <div style={{ fontSize: 12, color: '#64748b' }}>CSV/Excel attendance import with transparent deductions</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="workflow" className="lp-section lp-section-alt">
          <div className="lp-container">
            <div className="lp-section-head">
              <h2>Streamlined 4-Step Document Workflow</h2>
              <p>Enter an employee record once and generate any official HR document in seconds.</p>
            </div>
            <div className="grid-4">
              {WORKFLOW_STEPS.map((w) => (
                <article key={w.step} className="card" style={{ background: '#f8fafc' }}>
                  <span className="lp-step-num">{w.step}</span>
                  <h3 style={{ margin: '0 0 6px', fontSize: 15.5 }}>{w.title}</h3>
                  <p style={{ margin: 0, fontSize: 13, color: '#475569' }}>{w.desc}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="documents" className="lp-section">
          <div className="lp-container">
            <div className="lp-section-head">
              <h2>Supported HR Documents &amp; Cards</h2>
              <p>Standardized, version-controlled templates tailored per company and job profile.</p>
            </div>
            <div className="grid-4">
              {DOCUMENT_CATALOG.map((doc) => (
                <article key={doc.title} className="card">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                    <CheckCircle2 size={16} color="#059669" />
                    <h3 style={{ margin: 0, fontSize: 15 }}>{doc.title}</h3>
                  </div>
                  <p style={{ margin: 0, fontSize: 13, color: '#475569' }}>{doc.desc}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="features" className="lp-section lp-section-alt">
          <div className="lp-container">
            <div className="lp-section-head">
              <h2>Core Platform Capabilities</h2>
              <p>Built for multi-company HR operations, strict data isolation, and tamper-proof verification.</p>
            </div>
            <div className="grid-3">
              {[
                {
                  icon: Building2,
                  title: 'Multi-Company Master Isolation',
                  desc: 'Independent logos, letterheads, stamps, signatures, numbering prefixes, and templates so Company A records never mix with Company B.',
                },
                {
                  icon: FileText,
                  title: 'Job Profile Policy Library',
                  desc: 'Pre-configured role rules for Field Marketing, Telecallers, Receptionists, Developers, Graphic Designers, and Video Editors.',
                },
                {
                  icon: QrCode,
                  title: 'Live QR Employee Verification',
                  desc: 'Unpredictable secure tokens on printed ID cards display live server status (ACTIVE, INACTIVE, EXPIRED) without reprinting.',
                },
                {
                  icon: CreditCard,
                  title: 'Print-Exact PDF & Card Engine',
                  desc: 'Browser preview matches final print-ready PDF output across A4 letters, CR80 ID cards (85.6×54mm), and visiting cards.',
                },
                {
                  icon: Mail,
                  title: 'Email, WhatsApp & Payroll Import',
                  desc: 'Import Excel/CSV attendance for salary slips, email attached PDFs via company SMTP, or share via WhatsApp.',
                },
                {
                  icon: Lock,
                  title: 'Audit Trail & Encrypted Backups',
                  desc: 'Immutable document history with versioned reissues, role-based access control, audit logs, and encrypted backup & restore.',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <article key={item.title} className="card">
                    <div className="lp-icon-box">
                      <Icon size={22} />
                    </div>
                    <h3 style={{ margin: '0 0 6px', fontSize: 16 }}>{item.title}</h3>
                    <p style={{ margin: 0, color: '#475569', fontSize: 13.5, lineHeight: 1.55 }}>{item.desc}</p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        <section id="companies" className="lp-section">
          <div className="lp-container">
            <div className="lp-section-head">
              <h2>Configured Business Entities</h2>
              <p>Each organization operates with independent branding, numbering prefix, and employee directory.</p>
            </div>
            <div className="grid-2">
              {companies.map((c) => (
                <article
                  key={c._id}
                  id={`company-${c.slug}`}
                  className="card"
                  style={{
                    display: 'flex',
                    gap: 14,
                    alignItems: 'center',
                    borderLeft: `5px solid ${c.theme?.primaryColor || '#0f2d52'}`,
                  }}
                >
                  {c.assets?.logoUrl ? (
                    <img
                      src={c.assets.logoUrl}
                      alt={`${c.name} logo`}
                      style={{ width: 58, height: 58, objectFit: 'contain', borderRadius: 8, flexShrink: 0 }}
                    />
                  ) : (
                    <div
                      style={{
                        width: 58,
                        height: 58,
                        borderRadius: 8,
                        background: c.theme?.primaryColor || '#0f2d52',
                        color: '#fff',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 800,
                        flexShrink: 0,
                      }}
                    >
                      {c.code}
                    </div>
                  )}
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <h3 style={{ margin: 0, fontSize: 16 }}>{c.legalName}</h3>
                      <span className="badge badge-slate">{c.code}</span>
                    </div>
                    <div style={{ fontSize: 12.5, color: '#64748b', marginTop: 2 }}>{c.businessCategory}</div>
                    {c.tagline && (
                      <div style={{ fontSize: 12.5, color: '#0f2d52', marginTop: 5, display: 'flex', alignItems: 'center', gap: 5 }}>
                        <CheckCircle2 size={13} color="#059669" /> {c.tagline}
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer
        style={{
          background: '#0f172a',
          color: '#cbd5e1',
          padding: '28px 20px',
          borderTop: '3px solid #0d9488',
        }}
      >
        <div
          className="lp-container"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 14,
            flexWrap: 'wrap',
            fontSize: 13,
          }}
        >
          <div>
            <strong style={{ color: '#ffffff' }}>Multi-Company HR Document Automation Software</strong>
            <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 2 }}>
              Centralized Employee Records, Payroll Slips &amp; Online QR Verification
            </div>
          </div>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'center' }}>
            <Link to="/workflow" style={{ color: '#cbd5e1' }}>Workflow</Link>
            <Link to="/documents" style={{ color: '#cbd5e1' }}>Documents</Link>
            <Link to="/companies" style={{ color: '#cbd5e1' }}>Companies</Link>
            <Link to="/verify" style={{ color: '#cbd5e1' }}>Verify ID</Link>
            <Link to="/login" className="btn btn-accent btn-sm">
              Admin Sign In
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
