import React, { useEffect, useState } from 'react';
import { ExternalLink, Plus, QrCode, ShieldAlert, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { SeoHead } from '../components/SeoHead.jsx';

export default function VerificationManagementPage() {
  const { activeCompany, activeCompanyId } = useAuth();
  const [cards, setCards] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [selectedEmpId, setSelectedEmpId] = useState('');
  const [modalCard, setModalCard] = useState(null);
  const [newStatus, setNewStatus] = useState('INACTIVE');
  const [reason, setReason] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = async () => {
    if (!activeCompanyId) return;
    const [cRes, eRes] = await Promise.all([
      apiRequest(`/verification?companyId=${activeCompanyId}`),
      apiRequest(`/employees?companyId=${activeCompanyId}`),
    ]);
    setCards(cRes.cards || []);
    setEmployees(eRes.employees || []);
    setSelectedEmpId((eRes.employees || [])[0]?._id || '');
  };

  useEffect(() => {
    load().catch(() => {});
  }, [activeCompanyId]);

  const handleIssueToken = async () => {
    if (!selectedEmpId) return;
    setErr('');
    setMsg('');
    try {
      await apiRequest('/verification/issue', {
        method: 'POST',
        body: { companyId: activeCompanyId, employeeId: selectedEmpId },
      });
      await load();
      setMsg('Issued new active verification QR token.');
    } catch (error) {
      setErr(error.message);
    }
  };

  const handleStatusUpdate = async (e) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      await apiRequest(`/verification/${modalCard._id}/status`, {
        method: 'PATCH',
        body: { status: newStatus, reason },
      });
      setModalCard(null);
      setReason('');
      await load();
      setMsg('ID verification status updated. Old printed cards will reflect the new status immediately on scan.');
    } catch (error) {
      setErr(error.message);
    }
  };

  return (
    <div>
      <SeoHead title="QR Verification Control | Multi-Company HR" noIndex={true} canonicalPath="/app/verification" />

      <div className="card-header">
        <div>
          <h1 style={{ margin: 0, fontSize: 20 }}>Online QR Verification Control ({activeCompany?.code})</h1>
          <p style={{ margin: '2px 0 0', fontSize: 12.5, color: '#64748b' }}>
            Activate, Deactivate/Block, Reactivate, or Expire employee IDs in real time with mandatory audit reasons.
          </p>
        </div>

        <div className="inline-select-action">
          <select
            className="select"
            value={selectedEmpId}
            onChange={(e) => setSelectedEmpId(e.target.value)}
          >
            {employees.map((e) => (
              <option key={e._id} value={e._id}>
                {e.employeeId} - {e.fullName}
              </option>
            ))}
          </select>
          <button type="button" className="btn btn-primary" onClick={handleIssueToken}>
            <Plus size={15} /> Issue New QR ID
          </button>
        </div>
      </div>

      {msg && <div className="alert alert-success">{msg}</div>}
      {err && <div className="alert alert-error">{err}</div>}

      <div className="card">
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Verification Token</th>
                <th>Status</th>
                <th>Last Reason / Changed By</th>
                <th>Scans</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {cards.map((c) => (
                <tr key={c._id}>
                  <td>
                    <strong>{c.employeeObjectId?.fullName || c.employeeIdCode}</strong>
                    <div style={{ fontSize: 11.5, color: '#64748b' }}>
                      {c.employeeIdCode} • {c.employeeObjectId?.designation}
                    </div>
                  </td>
                  <td>
                    <code style={{ fontSize: 11.5 }}>{c.verificationToken.slice(0, 14)}...</code>
                  </td>
                  <td>
                    <span
                      className={`badge ${
                        c.status === 'ACTIVE'
                          ? 'badge-green'
                          : c.status === 'INACTIVE'
                          ? 'badge-red'
                          : 'badge-amber'
                      }`}
                    >
                      {c.status}
                    </span>
                  </td>
                  <td>
                    <div style={{ fontSize: 12.5 }}>{c.lastStatusReason}</div>
                    <div style={{ fontSize: 11, color: '#64748b' }}>
                      By {c.lastStatusChangedBy} • {new Date(c.lastStatusChangedAt).toLocaleString('en-IN')}
                    </div>
                  </td>
                  <td>{c.scanCount || 0}</td>
                  <td>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <a
                        href={`/verify/${c.verificationToken}`}
                        target="_blank"
                        rel="noreferrer"
                        className="btn btn-outline btn-sm"
                      >
                        <ExternalLink size={13} /> Test Scan
                      </a>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => {
                          setModalCard(c);
                          setNewStatus(c.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE');
                          setReason('');
                        }}
                      >
                        {c.status === 'ACTIVE' ? <ShieldAlert size={13} /> : <ShieldCheck size={13} />} Change Status
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {cards.length === 0 && (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: 24, color: '#64748b' }}>
                    <QrCode size={22} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                    No QR ID tokens issued for {activeCompany?.name} yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalCard && (
        <div className="modal-backdrop">
          <div className="modal-box" style={{ maxWidth: 500 }}>
            <div className="card-header">
              <h2 className="card-title">Update ID Verification Status</h2>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setModalCard(null)}>
                Close
              </button>
            </div>
            <form onSubmit={handleStatusUpdate}>
              <div className="field">
                <label>New Status</label>
                <select className="select" value={newStatus} onChange={(e) => setNewStatus(e.target.value)}>
                  <option value="ACTIVE">ACTIVE (Valid / Reactivate)</option>
                  <option value="INACTIVE">INACTIVE (Deactivate / Block Immediately)</option>
                  <option value="EXPIRED">EXPIRED</option>
                </select>
              </div>
              <div className="field">
                <label>Audit Reason (Required) *</label>
                <textarea
                  className="textarea"
                  rows={3}
                  required
                  placeholder="e.g., Employee resigned / ID lost / Rejoined duty..."
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </div>
              <button type="submit" className="btn btn-primary">
                Confirm Status Change
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
