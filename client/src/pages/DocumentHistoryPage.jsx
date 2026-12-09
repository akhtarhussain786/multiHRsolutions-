import React, { useEffect, useState } from 'react';
import { Download, Mail, MessageCircle, RefreshCw, Search, Trash2 } from 'lucide-react';
import { apiRequest, downloadPdfWithAuth } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { SeoHead } from '../components/SeoHead.jsx';

export default function DocumentHistoryPage() {
  const { activeCompany, activeCompanyId } = useAuth();
  const [docs, setDocs] = useState([]);
  const [search, setSearch] = useState('');
  const [reissueTarget, setReissueTarget] = useState(null);
  const [reissueReason, setReissueReason] = useState('');
  const [designationOverride, setDesignationOverride] = useState('');
  const [logsDoc, setLogsDoc] = useState(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = async () => {
    if (!activeCompanyId) return;
    const res = await apiRequest(
      `/documents?companyId=${activeCompanyId}&search=${encodeURIComponent(search)}`
    );
    setDocs(res.documents || []);
  };

  useEffect(() => {
    load().catch(() => {});
  }, [activeCompanyId, search]);

  const handleReissue = async (e) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      const res = await apiRequest(`/documents/${reissueTarget._id}/reissue`, {
        method: 'POST',
        body: {
          reason: reissueReason,
          overrides: designationOverride ? { designation: designationOverride } : {},
        },
      });
      setReissueTarget(null);
      setReissueReason('');
      await load();
      setMsg(
        `Reissued as ${res.document.documentNumber} (v${res.document.versionNumber}). Previous version preserved as superseded.`
      );
    } catch (error) {
      setErr(error.message);
    }
  };

  const handleEmail = async (doc) => {
    setErr('');
    try {
      const res = await apiRequest(`/documents/${doc._id}/email`, {
        method: 'POST',
        body: { recipientEmail: doc.snapshot?.employee?.email },
      });
      await load();
      setMsg(`Email (${doc.documentNumber}): ${res.result.status} — ${res.result.providerResponse}`);
    } catch (error) {
      setErr(error.message);
    }
  };

  const handleWhatsApp = async (doc) => {
    setErr('');
    try {
      const res = await apiRequest(`/documents/${doc._id}/whatsapp`, {
        method: 'POST',
        body: { recipientPhone: doc.snapshot?.employee?.mobile },
      });
      if (res.result.shareUrl) {
        window.open(res.result.shareUrl, '_blank', 'noopener,noreferrer');
      }
      await load();
      setMsg(`WhatsApp (${doc.documentNumber}): ${res.result.status} — ${res.result.providerResponse}`);
    } catch (error) {
      setErr(error.message);
    }
  };

  const handleDelete = async (doc) => {
    if (!window.confirm(`Delete issued document "${doc.documentNumber}" (${doc.snapshot?.employee?.fullName || ''})?`)) {
      return;
    }
    setErr('');
    setMsg('');
    try {
      await apiRequest(`/documents/${doc._id}`, { method: 'DELETE' });
      setMsg(`Deleted document ${doc.documentNumber}.`);
      await load();
    } catch (error) {
      setErr(error.message);
    }
  };

  return (
    <div>
      <SeoHead title="Document History & Reissue | Multi-Company HR" noIndex={true} canonicalPath="/app/history" />

      <div className="card-header">
        <div>
          <h1 style={{ margin: 0, fontSize: 20 }}>Issued Document History ({activeCompany?.code})</h1>
          <p style={{ margin: '2px 0 0', fontSize: 12.5, color: '#64748b' }}>
            Read-only issued snapshots, template versions, delivery logs, and non-destructive corrected reissues.
          </p>
        </div>
      </div>

      {msg && <div className="alert alert-success">{msg}</div>}
      {err && <div className="alert alert-error">{err}</div>}

      <div className="card">
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 14 }}>
          <Search size={16} color="#64748b" />
          <input
            className="input"
            style={{ maxWidth: 380 }}
            placeholder="Search by Document Number, Employee Name, or ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Document No</th>
                <th>Type &amp; Version</th>
                <th>Employee</th>
                <th>Issued By / Date</th>
                <th>Status</th>
                <th>Deliveries</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {docs.map((d) => (
                <tr key={d._id}>
                  <td><strong>{d.documentNumber}</strong></td>
                  <td>
                    <span className="badge badge-blue">{d.documentType.replace(/_/g, ' ')}</span>
                    <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                      Doc v{d.versionNumber} • Tpl v{d.templateVersion}
                    </div>
                  </td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{d.snapshot?.employee?.fullName}</div>
                    <div style={{ fontSize: 11.5, color: '#64748b' }}>{d.snapshot?.employee?.employeeId}</div>
                  </td>
                  <td>
                    <div>{d.issuedByUsername}</div>
                    <div style={{ fontSize: 11.5, color: '#64748b' }}>
                      {new Date(d.issueDate).toLocaleDateString('en-IN')}
                    </div>
                  </td>
                  <td>
                    <span className={`badge ${d.status === 'issued' ? 'badge-green' : 'badge-amber'}`}>
                      {d.status}
                    </span>
                  </td>
                  <td>
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => setLogsDoc(d)}>
                      Logs ({(d.deliveryLogs || []).length})
                    </button>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => downloadPdfWithAuth(d._id, `${d.documentNumber.replace(/[/\\]/g, '_')}.pdf`)}
                      >
                        <Download size={13} /> PDF
                      </button>
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => handleEmail(d)}>
                        <Mail size={13} />
                      </button>
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => handleWhatsApp(d)}>
                        <MessageCircle size={13} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => {
                          setReissueTarget(d);
                          setDesignationOverride(d.snapshot?.employee?.designation || '');
                          setReissueReason('');
                        }}
                      >
                        <RefreshCw size={13} /> Reissue
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() => handleDelete(d)}
                        title="Delete Document"
                      >
                        <Trash2 size={13} /> Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {docs.length === 0 && (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: 24, color: '#64748b' }}>
                    No issued documents found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {reissueTarget && (
        <div className="modal-backdrop">
          <div className="modal-box" style={{ maxWidth: 520 }}>
            <div className="card-header">
              <h2 className="card-title">Corrected Reissue ({reissueTarget.documentNumber})</h2>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setReissueTarget(null)}>
                Close
              </button>
            </div>
            <p style={{ fontSize: 12.5, color: '#475569' }}>
              Creates a new versioned document linked to {reissueTarget.documentNumber} without overwriting the
              original record.
            </p>
            <form onSubmit={handleReissue}>
              <div className="field">
                <label>Correction / Reissue Reason *</label>
                <input
                  className="input"
                  required
                  value={reissueReason}
                  onChange={(e) => setReissueReason(e.target.value)}
                  placeholder="e.g., Designation typo correction"
                />
              </div>
              <div className="field">
                <label>Updated Designation (Optional)</label>
                <input
                  className="input"
                  value={designationOverride}
                  onChange={(e) => setDesignationOverride(e.target.value)}
                />
              </div>
              <button type="submit" className="btn btn-primary">
                Issue Corrected Version
              </button>
            </form>
          </div>
        </div>
      )}

      {logsDoc && (
        <div className="modal-backdrop">
          <div className="modal-box">
            <div className="card-header">
              <h2 className="card-title">Delivery Logs: {logsDoc.documentNumber}</h2>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setLogsDoc(null)}>
                Close
              </button>
            </div>
            {(logsDoc.deliveryLogs || []).length === 0 ? (
              <p style={{ color: '#64748b' }}>No delivery attempts logged yet.</p>
            ) : (
              <div style={{ display: 'grid', gap: 8 }}>
                {logsDoc.deliveryLogs.map((l, i) => (
                  <div key={l._id || i} style={{ padding: 10, background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <strong>
                        {l.channel.toUpperCase()} &rarr; {l.recipient}
                      </strong>
                      <span className={`badge ${l.status === 'sent_confirmed' || l.status === 'completed' ? 'badge-green' : 'badge-amber'}`}>
                        {l.status}
                      </span>
                    </div>
                    <div style={{ fontSize: 12, color: '#475569', marginTop: 4 }}>{l.providerResponse}</div>
                    <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                      Attempted by {l.attemptedBy} at {new Date(l.attemptedAt).toLocaleString('en-IN')}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
