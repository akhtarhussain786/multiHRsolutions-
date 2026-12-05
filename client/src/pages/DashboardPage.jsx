import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CreditCard, FilePlus2, FileText, QrCode, Users } from 'lucide-react';
import { apiRequest, downloadPdfWithAuth } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { SeoHead } from '../components/SeoHead.jsx';

export default function DashboardPage() {
  const { activeCompany, activeCompanyId } = useAuth();
  const [stats, setStats] = useState({ employees: 0, documents: 0, activeCards: 0, profiles: 0 });
  const [recentDocs, setRecentDocs] = useState([]);
  const [recentLogs, setRecentLogs] = useState([]);

  useEffect(() => {
    if (!activeCompanyId) return;
    Promise.all([
      apiRequest(`/employees?companyId=${activeCompanyId}`),
      apiRequest(`/documents?companyId=${activeCompanyId}`),
      apiRequest(`/verification?companyId=${activeCompanyId}`),
      apiRequest(`/job-profiles?companyId=${activeCompanyId}`),
      apiRequest(`/backups/audit-logs?companyId=${activeCompanyId}`),
    ])
      .then(([empRes, docRes, cardRes, profRes, logRes]) => {
        setStats({
          employees: (empRes.employees || []).length,
          documents: (docRes.documents || []).length,
          activeCards: (cardRes.cards || []).filter((c) => c.status === 'ACTIVE').length,
          profiles: (profRes.jobProfiles || []).length,
        });
        setRecentDocs((docRes.documents || []).slice(0, 6));
        setRecentLogs((logRes.logs || []).slice(0, 8));
      })
      .catch(() => {});
  }, [activeCompanyId]);

  if (!activeCompany) {
    return <div className="alert alert-info">No active company assigned to your account.</div>;
  }

  return (
    <div>
      <SeoHead title={`Dashboard - ${activeCompany.name}`} noIndex={true} canonicalPath="/app" />

      <div className="card" style={{ marginBottom: 18, borderLeft: `5px solid ${activeCompany.theme?.primaryColor || '#0f2d52'}` }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            {activeCompany.assets?.logoUrl && (
              <img
                src={activeCompany.assets.logoUrl}
                alt={activeCompany.name}
                style={{ width: 52, height: 52, objectFit: 'contain', borderRadius: 8 }}
              />
            )}
            <div>
              <h1 style={{ margin: 0, fontSize: 20 }}>{activeCompany.legalName}</h1>
              <div style={{ fontSize: 12.5, color: '#64748b' }}>
                {activeCompany.businessCategory} • Next Doc No: <strong>{activeCompany.numberingPrefix}{activeCompany.nextSequenceNumber}</strong>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Link to="/app/generator" className="btn btn-primary">
              <FilePlus2 size={15} /> New HR Document
            </Link>
            <Link to="/app/employees" className="btn btn-outline">
              <Users size={15} /> Add / Manage Employees
            </Link>
            <Link to="/app/cards" className="btn btn-accent">
              <CreditCard size={15} /> Issue ID / Visiting Card
            </Link>
          </div>
        </div>
      </div>

      <div className="grid-4" style={{ marginBottom: 18 }}>
        <div className="card">
          <div style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>EMPLOYEES</div>
          <div style={{ fontSize: 28, fontWeight: 800, marginTop: 4 }}>{stats.employees}</div>
        </div>
        <div className="card">
          <div style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>ISSUED DOCUMENTS</div>
          <div style={{ fontSize: 28, fontWeight: 800, marginTop: 4 }}>{stats.documents}</div>
        </div>
        <div className="card">
          <div style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>ACTIVE QR ID CARDS</div>
          <div style={{ fontSize: 28, fontWeight: 800, marginTop: 4, color: '#059669' }}>{stats.activeCards}</div>
        </div>
        <div className="card">
          <div style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>JOB PROFILES</div>
          <div style={{ fontSize: 28, fontWeight: 800, marginTop: 4 }}>{stats.profiles}</div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Recent Issued Documents</h2>
            <Link to="/app/history" className="btn btn-outline btn-sm">
              View All
            </Link>
          </div>
          {recentDocs.length === 0 ? (
            <p style={{ color: '#64748b', margin: 0 }}>
              No documents issued yet for {activeCompany.name}. Use Document Generator to issue your first PDF.
            </p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Doc No</th>
                    <th>Type</th>
                    <th>Employee</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {recentDocs.map((d) => (
                    <tr key={d._id}>
                      <td><strong>{d.documentNumber}</strong></td>
                      <td><span className="badge badge-blue">{d.documentType.replace(/_/g, ' ')}</span></td>
                      <td>{d.snapshot?.employee?.fullName}</td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => downloadPdfWithAuth(d._id, `${d.documentNumber.replace(/[/\\]/g, '_')}.pdf`)}
                        >
                          <FileText size={13} /> PDF
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Recent Audit Activity</h2>
            <Link to="/app/verification" className="btn btn-outline btn-sm">
              <QrCode size={13} /> QR Control
            </Link>
          </div>
          {recentLogs.length === 0 ? (
            <p style={{ color: '#64748b', margin: 0 }}>No audit events recorded for this company yet.</p>
          ) : (
            <div style={{ display: 'grid', gap: 8 }}>
              {recentLogs.map((l) => (
                <div
                  key={l._id}
                  style={{
                    padding: '8px 10px',
                    background: '#f8fafc',
                    borderRadius: 7,
                    border: '1px solid #e2e8f0',
                    fontSize: 12.5,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                    <strong style={{ color: '#0f2d52' }}>{l.action}</strong>
                    <span style={{ color: '#64748b' }}>
                      {new Date(l.createdAt).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div>{l.summary}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
