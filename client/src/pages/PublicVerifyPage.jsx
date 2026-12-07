import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Clock, Search, ShieldAlert, ShieldCheck } from 'lucide-react';
import { SeoHead } from '../components/SeoHead.jsx';

export default function PublicVerifyPage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const [lookupToken, setLookupToken] = useState(token || '');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(Boolean(token));

  useEffect(() => {
    setLookupToken(token || '');
    if (!token) {
      setData(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    fetch(`/api/verification/public/${encodeURIComponent(token)}`)
      .then(async (res) => {
        const body = await res.json();
        return { ok: res.ok, body };
      })
      .then(({ body }) => setData(body))
      .catch(() =>
        setData({
          verified: false,
          status: 'ERROR',
          message: 'Unable to reach verification server. Please check internet connection.',
        })
      )
      .finally(() => setLoading(false));
  }, [token]);

  const handleTokenSearch = (e) => {
    e.preventDefault();
    const cleaned = lookupToken.trim();
    if (cleaned) {
      navigate(`/verify/${encodeURIComponent(cleaned)}`);
    }
  };

  const statusConfig = {
    ACTIVE: {
      bg: '#ecfdf5',
      border: '#10b981',
      text: '#065f46',
      label: 'ACTIVE & VERIFIED',
      Icon: CheckCircle2,
    },
    INACTIVE: {
      bg: '#fef2f2',
      border: '#ef4444',
      text: '#991b1b',
      label: 'INACTIVE / BLOCKED',
      Icon: ShieldAlert,
    },
    EXPIRED: {
      bg: '#fffbeb',
      border: '#f59e0b',
      text: '#92400e',
      label: 'EXPIRED ID CARD',
      Icon: Clock,
    },
  }[data?.status] || {
    bg: '#fef2f2',
    border: '#dc2626',
    text: '#991b1b',
    label: 'UNVERIFIED / UNKNOWN ID',
    Icon: AlertTriangle,
  };

  const StatusIcon = statusConfig.Icon;

  return (
    <div
      style={{
        minHeight: '100vh',
        background: '#f1f5f9',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
      }}
    >
      <SeoHead
        title="Employee ID Online QR Verification"
        description="Real-time server-side verification for official employee identity cards."
        canonicalPath={`/verify/${token || ''}`}
        noIndex={true}
      />

      <main style={{ width: '100%', maxWidth: 460 }}>
        <div className="card verify-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <ShieldCheck size={20} color="#0f2d52" />
              <strong style={{ fontSize: 14 }}>Official ID Verification</strong>
            </div>
            <span className="badge badge-slate">Live Server Check</span>
          </div>

          {!token ? (
            <form onSubmit={handleTokenSearch}>
              <h1 style={{ margin: '0 0 6px', fontSize: 18 }}>Verify Employee ID Card</h1>
              <p style={{ margin: '0 0 14px', fontSize: 13, color: '#475569' }}>
                Scan the QR code printed on the back of an Employee ID Card, or paste the verification token below.
              </p>
              <div className="field">
                <label htmlFor="verify-token-input">Verification Token</label>
                <input
                  id="verify-token-input"
                  className="input"
                  placeholder="Paste secure verification token..."
                  value={lookupToken}
                  onChange={(e) => setLookupToken(e.target.value)}
                  required
                />
              </div>
              <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>
                <Search size={15} /> Check Live ID Status
              </button>
            </form>
          ) : loading ? (
            <div style={{ padding: '40px 0', textAlign: 'center', color: '#475569' }}>
              Verifying secure token with server...
            </div>
          ) : !data?.company ? (
            <div
              style={{
                background: statusConfig.bg,
                border: `1.5px solid ${statusConfig.border}`,
                borderRadius: 10,
                padding: 18,
                textAlign: 'center',
                color: statusConfig.text,
              }}
            >
              <StatusIcon size={36} style={{ marginBottom: 8 }} />
              <h1 style={{ margin: '0 0 6px', fontSize: 18 }}>{statusConfig.label}</h1>
              <p style={{ margin: 0, fontSize: 13.5 }}>{data?.message || 'Verification record not found.'}</p>
            </div>
          ) : (
            <>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  paddingBottom: 14,
                  borderBottom: '1px solid #e2e8f0',
                  marginBottom: 16,
                }}
              >
                {data.company.logoUrl && (
                  <img
                    src={data.company.logoUrl}
                    alt={data.company.name}
                    style={{ width: 52, height: 52, objectFit: 'contain', borderRadius: 8 }}
                  />
                )}
                <div>
                  <div style={{ fontWeight: 800, fontSize: 15.5, color: data.company.primaryColor || '#0f2d52' }}>
                    {data.company.legalName}
                  </div>
                  <div style={{ fontSize: 12, color: '#64748b' }}>{data.company.phone}</div>
                </div>
              </div>

              <div
                style={{
                  background: statusConfig.bg,
                  border: `1.5px solid ${statusConfig.border}`,
                  borderRadius: 10,
                  padding: '12px 14px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  color: statusConfig.text,
                  marginBottom: 16,
                }}
              >
                <StatusIcon size={24} />
                <div>
                  <div style={{ fontWeight: 800, fontSize: 14 }}>{statusConfig.label}</div>
                  <div style={{ fontSize: 12 }}>{data.cardMeta?.statusReason}</div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 14, alignItems: 'center', marginBottom: 16, flexWrap: 'wrap' }}>
                {data.employee.photoUrl ? (
                  <img
                    src={data.employee.photoUrl}
                    alt={data.employee.fullName}
                    style={{
                      width: 82,
                      height: 96,
                      objectFit: 'cover',
                      borderRadius: 8,
                      border: '2px solid #cbd5e1',
                    }}
                  />
                ) : (
                  <div
                    style={{
                      width: 82,
                      height: 96,
                      borderRadius: 8,
                      background: '#e2e8f0',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 11,
                      fontWeight: 700,
                      color: '#64748b',
                    }}
                  >
                    PHOTO
                  </div>
                )}

                <div>
                  <h1 style={{ margin: '0 0 3px', fontSize: 19 }}>{data.employee.fullName}</h1>
                  <div style={{ fontWeight: 700, color: '#d97706', fontSize: 13.5 }}>
                    {data.employee.designation}
                  </div>
                  {data.employee.department && (
                    <div style={{ fontSize: 12.5, color: '#475569' }}>{data.employee.department}</div>
                  )}
                  <div style={{ fontSize: 12.5, color: '#0f172a', marginTop: 6 }}>
                    <strong>ID:</strong> {data.employee.maskedEmployeeId}
                  </div>
                </div>
              </div>

              <div
                style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: 8,
                  padding: 12,
                  fontSize: 12.5,
                  color: '#334155',
                  display: 'grid',
                  gap: 5,
                }}
              >
                {data.employee.maskedMobile && (
                  <div>
                    <strong>Contact (Masked):</strong> {data.employee.maskedMobile}
                  </div>
                )}
                {data.employee.maskedEmail && (
                  <div>
                    <strong>Email (Masked):</strong> {data.employee.maskedEmail}
                  </div>
                )}
                <div>
                  <strong>Issued On:</strong>{' '}
                  {data.cardMeta?.issuedAt ? new Date(data.cardMeta.issuedAt).toLocaleDateString('en-IN') : 'N/A'}
                </div>
                {data.cardMeta?.expiresAt && (
                  <div>
                    <strong>Valid Upto:</strong>{' '}
                    {new Date(data.cardMeta.expiresAt).toLocaleDateString('en-IN')}
                  </div>
                )}
                <div>
                  <strong>Checked At:</strong> {new Date(data.checkedAt).toLocaleString('en-IN')}
                </div>
              </div>
            </>
          )}

          <div style={{ marginTop: 16, textAlign: 'center', fontSize: 12, color: '#64748b' }}>
            <Link to="/" style={{ color: '#1d4ed8', fontWeight: 600 }}>
              Multi-Company HR Verification Portal
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
