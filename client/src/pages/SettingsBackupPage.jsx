import React, { useEffect, useState } from 'react';
import { Download, KeyRound, Mail, MessageCircle, Shield, Upload, Users } from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { SeoHead } from '../components/SeoHead.jsx';
import { PasswordInput } from '../components/PasswordInput.jsx';

export default function SettingsBackupPage() {
  const { user, companies, activeCompany, activeCompanyId, refreshCompanies } = useAuth();
  const [tab, setTab] = useState('channels');
  const [emailCfg, setEmailCfg] = useState({});
  const [waCfg, setWaCfg] = useState({});
  const [users, setUsers] = useState([]);
  const [newUser, setNewUser] = useState({
    username: '',
    email: '',
    fullName: '',
    password: '',
    role: 'company_operator',
    assignedCompanyIds: [],
  });
  const [auditLogs, setAuditLogs] = useState([]);
  const [backupPassphrase, setBackupPassphrase] = useState('');
  const [restoreText, setRestoreText] = useState('');
  const [pwdForm, setPwdForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [editingUser, setEditingUser] = useState(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (activeCompany) {
      setEmailCfg({ ...(activeCompany.emailConfig || {}), password: '' });
      setWaCfg({ ...(activeCompany.whatsappConfig || {}), accessToken: '' });
    }
  }, [activeCompany]);

  useEffect(() => {
    if (!activeCompanyId) return;
    apiRequest(`/backups/audit-logs?companyId=${activeCompanyId}`)
      .then((res) => setAuditLogs(res.logs || []))
      .catch(() => {});
    if (user?.role === 'super_admin') {
      apiRequest('/auth/users')
        .then((res) => setUsers(res.users || []))
        .catch(() => {});
    }
  }, [activeCompanyId, user?.role]);

  const saveChannelConfigs = async (e) => {
    e.preventDefault();
    setMsg('');
    setErr('');
    try {
      await apiRequest(`/companies/${activeCompanyId}`, {
        method: 'PUT',
        body: { emailConfig: emailCfg, whatsappConfig: waCfg },
      });
      await refreshCompanies();
      setMsg('Saved encrypted Email SMTP & WhatsApp delivery configurations.');
    } catch (error) {
      setErr(error.message);
    }
  };

  const createUser = async (e) => {
    e.preventDefault();
    setMsg('');
    setErr('');
    try {
      await apiRequest('/auth/users', { method: 'POST', body: newUser });
      const res = await apiRequest('/auth/users');
      setUsers(res.users || []);
      setNewUser({
        username: '',
        email: '',
        fullName: '',
        password: '',
        role: 'company_operator',
        assignedCompanyIds: [],
      });
      setMsg('Created new admin/operator account.');
    } catch (error) {
      setErr(error.message);
    }
  };

  const handleExportBackup = async () => {
    setErr('');
    setMsg('');
    try {
      const res = await apiRequest('/backups/export', {
        method: 'POST',
        body: { passphrase: backupPassphrase || undefined },
      });
      const blob = new Blob([JSON.stringify({ encryptedPayload: res.encryptedPayload, counts: res.counts }, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.filename;
      a.click();
      URL.revokeObjectURL(url);
      setMsg(`Exported AES-256-GCM encrypted backup (${res.counts.employees} employees, ${res.counts.issuedDocuments} docs).`);
    } catch (error) {
      setErr(error.message);
    }
  };

  const handleRestoreBackup = async () => {
    setErr('');
    setMsg('');
    try {
      const parsed = JSON.parse(restoreText);
      const res = await apiRequest('/backups/restore', {
        method: 'POST',
        body: {
          encryptedPayload: parsed.encryptedPayload || restoreText.trim(),
          passphrase: backupPassphrase || undefined,
          mode: 'merge',
        },
      });
      await refreshCompanies();
      setMsg(`Backup restored successfully (${res.restoredCounts.companies} companies, ${res.restoredCounts.employees} employees).`);
    } catch (error) {
      setErr(error.message || 'Invalid backup JSON or passphrase.');
    }
  };

  return (
    <div>
      <SeoHead title="Settings, Users & Encrypted Backups | Multi-Company HR" noIndex={true} canonicalPath="/app/settings" />

      <div className="card-header">
        <div>
          <h1 style={{ margin: 0, fontSize: 20 }}>Settings, Distribution Channels &amp; Encrypted Backups</h1>
          <p style={{ margin: '2px 0 0', fontSize: 12.5, color: '#64748b' }}>
            Configure company SMTP mailbox, WhatsApp Desktop/Business API, admin roles, and AES-256-GCM backups.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className={`btn ${tab === 'channels' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setTab('channels')}>
            Email &amp; WhatsApp
          </button>
          {user?.role === 'super_admin' && (
            <button type="button" className={`btn ${tab === 'users' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setTab('users')}>
              Admin Roles
            </button>
          )}
          <button type="button" className={`btn ${tab === 'backups' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setTab('backups')}>
            Backup &amp; Audit
          </button>
          <button type="button" className={`btn ${tab === 'account' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setTab('account')}>
            Change Password
          </button>
        </div>
      </div>

      {msg && <div className="alert alert-success">{msg}</div>}
      {err && <div className="alert alert-error">{err}</div>}

      {tab === 'channels' && (
        <form onSubmit={saveChannelConfigs} className="grid-2">
          <div className="card">
            <h2 className="card-title" style={{ marginBottom: 12 }}>
              <Mail size={16} style={{ verticalAlign: 'text-bottom' }} /> Company Email Mailbox (SMTP)
            </h2>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <input
                type="checkbox"
                checked={Boolean(emailCfg.enabled)}
                onChange={(e) => setEmailCfg({ ...emailCfg, enabled: e.target.checked })}
              />
              Enable automated SMTP email sending for {activeCompany?.code}
            </label>
            <div className="grid-2">
              <div className="field">
                <label>SMTP Host</label>
                <input className="input" placeholder="smtp.gmail.com" value={emailCfg.host || ''} onChange={(e) => setEmailCfg({ ...emailCfg, host: e.target.value })} />
              </div>
              <div className="field">
                <label>Port</label>
                <input type="number" className="input" value={emailCfg.port || 587} onChange={(e) => setEmailCfg({ ...emailCfg, port: Number(e.target.value) })} />
              </div>
              <div className="field">
                <label>SMTP Username</label>
                <input className="input" value={emailCfg.user || ''} onChange={(e) => setEmailCfg({ ...emailCfg, user: e.target.value })} />
              </div>
              <div className="field">
                <label>SMTP Password {emailCfg.hasPassword ? '(Saved - leave blank to keep)' : ''}</label>
                <PasswordInput value={emailCfg.password || ''} onChange={(e) => setEmailCfg({ ...emailCfg, password: e.target.value })} />
              </div>
            </div>
            <div className="field">
              <label>Default Subject Template</label>
              <input className="input" value={emailCfg.defaultSubjectTemplate || ''} onChange={(e) => setEmailCfg({ ...emailCfg, defaultSubjectTemplate: e.target.value })} />
            </div>
            <div className="field">
              <label>Default Message Body</label>
              <textarea className="textarea" rows={3} value={emailCfg.defaultMessageTemplate || ''} onChange={(e) => setEmailCfg({ ...emailCfg, defaultMessageTemplate: e.target.value })} />
            </div>
          </div>

          <div className="card">
            <h2 className="card-title" style={{ marginBottom: 12 }}>
              <MessageCircle size={16} style={{ verticalAlign: 'text-bottom' }} /> WhatsApp Delivery Mode
            </h2>
            <div className="field">
              <label>Integration Option</label>
              <select className="select" value={waCfg.mode || 'desktop_web'} onChange={(e) => setWaCfg({ ...waCfg, mode: e.target.value })}>
                <option value="desktop_web">Option A: WhatsApp Desktop / Web (Manual PDF Attachment)</option>
                <option value="business_api">Option B: Official WhatsApp Business Cloud API</option>
              </select>
            </div>
            {waCfg.mode === 'business_api' && (
              <div className="grid-2">
                <div className="field">
                  <label>Phone Number ID</label>
                  <input className="input" value={waCfg.businessPhoneNumberId || ''} onChange={(e) => setWaCfg({ ...waCfg, businessPhoneNumberId: e.target.value })} />
                </div>
                <div className="field">
                  <label>Access Token {waCfg.hasAccessToken ? '(Saved)' : ''}</label>
                  <PasswordInput value={waCfg.accessToken || ''} onChange={(e) => setWaCfg({ ...waCfg, accessToken: e.target.value })} />
                </div>
              </div>
            )}
            <div className="field">
              <label>Default WhatsApp Message Template</label>
              <textarea className="textarea" rows={3} value={waCfg.defaultMessageTemplate || ''} onChange={(e) => setWaCfg({ ...waCfg, defaultMessageTemplate: e.target.value })} />
            </div>
            <button type="submit" className="btn btn-primary">
              Save Channel Settings
            </button>
          </div>
        </form>
      )}

      {tab === 'users' && user?.role === 'super_admin' && (
        <div className="grid-2">
          <form onSubmit={createUser} className="card">
            <h2 className="card-title" style={{ marginBottom: 12 }}>
              <Users size={16} /> Create Admin / Company Operator
            </h2>
            <div className="grid-2">
              <div className="field">
                <label>Username</label>
                <input className="input" required value={newUser.username} onChange={(e) => setNewUser({ ...newUser, username: e.target.value })} />
              </div>
              <div className="field">
                <label>Email</label>
                <input className="input" type="email" required value={newUser.email} onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} />
              </div>
              <div className="field">
                <label>Full Name</label>
                <input className="input" required value={newUser.fullName} onChange={(e) => setNewUser({ ...newUser, fullName: e.target.value })} />
              </div>
              <div className="field">
                <label>Password (min 8 chars)</label>
                <PasswordInput required minLength={8} value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} />
              </div>
            </div>
            <div className="field">
              <label>Role</label>
              <select className="select" value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}>
                <option value="company_operator">Company Operator (Assigned Companies Only)</option>
                <option value="super_admin">Super Admin (All Companies)</option>
              </select>
            </div>
            <div className="field">
              <label>Assign Companies</label>
              <div style={{ display: 'grid', gap: 5 }}>
                {companies.map((c) => (
                  <label key={c._id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                    <input
                      type="checkbox"
                      checked={newUser.assignedCompanyIds.includes(c._id)}
                      onChange={(e) => {
                        const next = e.target.checked
                          ? [...newUser.assignedCompanyIds, c._id]
                          : newUser.assignedCompanyIds.filter((id) => id !== c._id);
                        setNewUser({ ...newUser, assignedCompanyIds: next });
                      }}
                    />
                    {c.name} ({c.code})
                  </label>
                ))}
              </div>
            </div>
            <button type="submit" className="btn btn-primary">
              Create User
            </button>
          </form>

          <div className="card">
            <h2 className="card-title" style={{ marginBottom: 12 }}>Existing Admin Accounts</h2>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Role &amp; Companies</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => {
                    const companyCodes =
                      u.role === 'super_admin'
                        ? 'All Companies'
                        : (u.assignedCompanyIds || [])
                            .map((id) => companies.find((c) => c._id === String(id))?.code || id)
                            .join(', ') || 'None';
                    return (
                      <tr key={u.id}>
                        <td>
                          <strong>{u.username}</strong>
                          <div style={{ fontSize: 11.5, color: '#64748b' }}>{u.email}</div>
                        </td>
                        <td>
                          <span className="badge badge-blue">{u.role}</span>
                          <div style={{ fontSize: 11.5, color: '#475569', marginTop: 3 }}>{companyCodes}</div>
                        </td>
                        <td>
                          <span className={`badge ${u.isActive ? 'badge-green' : 'badge-red'}`}>
                            {u.isActive ? 'Active' : 'Disabled'}
                          </span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() =>
                              setEditingUser({
                                id: u.id,
                                username: u.username,
                                fullName: u.fullName,
                                role: u.role,
                                assignedCompanyIds: (u.assignedCompanyIds || []).map(String),
                                isActive: u.isActive,
                                password: '',
                              })
                            }
                          >
                            Edit / Password
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {editingUser && (
            <div className="modal-backdrop">
              <div className="modal-box" style={{ maxWidth: 520 }}>
                <div className="card-header">
                  <h2 className="card-title">Edit Account: {editingUser.username}</h2>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => setEditingUser(null)}>
                    Close
                  </button>
                </div>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setMsg('');
                    setErr('');
                    try {
                      await apiRequest(`/auth/users/${editingUser.id}`, {
                        method: 'PATCH',
                        body: {
                          fullName: editingUser.fullName,
                          role: editingUser.role,
                          assignedCompanyIds: editingUser.assignedCompanyIds,
                          isActive: editingUser.isActive,
                          ...(editingUser.password ? { password: editingUser.password } : {}),
                        },
                      });
                      const res = await apiRequest('/auth/users');
                      setUsers(res.users || []);
                      setEditingUser(null);
                      setMsg(`Updated account ${editingUser.username}.`);
                    } catch (error) {
                      setErr(error.message);
                    }
                  }}
                >
                  <div className="field">
                    <label>Full Name</label>
                    <input
                      className="input"
                      required
                      value={editingUser.fullName}
                      onChange={(e) => setEditingUser({ ...editingUser, fullName: e.target.value })}
                    />
                  </div>
                  <div className="grid-2">
                    <div className="field">
                      <label>Role</label>
                      <select
                        className="select"
                        value={editingUser.role}
                        onChange={(e) => setEditingUser({ ...editingUser, role: e.target.value })}
                      >
                        <option value="company_operator">Company Operator</option>
                        <option value="super_admin">Super Admin</option>
                      </select>
                    </div>
                    <div className="field">
                      <label>Status</label>
                      <select
                        className="select"
                        value={editingUser.isActive ? 'true' : 'false'}
                        onChange={(e) => setEditingUser({ ...editingUser, isActive: e.target.value === 'true' })}
                      >
                        <option value="true">Active</option>
                        <option value="false">Disabled</option>
                      </select>
                    </div>
                  </div>
                  <div className="field">
                    <label>Reset Password (Optional, min 8 chars)</label>
                    <PasswordInput
                      minLength={8}
                      placeholder="Leave blank to keep existing password"
                      value={editingUser.password}
                      onChange={(e) => setEditingUser({ ...editingUser, password: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label>Assign Companies</label>
                    <div style={{ display: 'grid', gap: 5 }}>
                      {companies.map((c) => (
                        <label key={c._id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                          <input
                            type="checkbox"
                            checked={editingUser.assignedCompanyIds.includes(c._id)}
                            onChange={(e) => {
                              const next = e.target.checked
                                ? [...editingUser.assignedCompanyIds, c._id]
                                : editingUser.assignedCompanyIds.filter((id) => id !== c._id);
                              setEditingUser({ ...editingUser, assignedCompanyIds: next });
                            }}
                          />
                          {c.name} ({c.code})
                        </label>
                      ))}
                    </div>
                  </div>
                  <button type="submit" className="btn btn-primary">
                    Save User Changes
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'backups' && (
        <div className="grid-2">
          <div className="card">
            <h2 className="card-title" style={{ marginBottom: 12 }}>
              <KeyRound size={16} /> AES-256-GCM Encrypted Backup &amp; Restore
            </h2>
            <div className="field">
              <label>Optional Backup Passphrase (Leave blank to use server master key)</label>
              <PasswordInput
                value={backupPassphrase}
                onChange={(e) => setBackupPassphrase(e.target.value)}
                placeholder="Custom encryption passphrase..."
              />
            </div>
            {user?.role === 'super_admin' ? (
              <>
                <button type="button" className="btn btn-primary" onClick={handleExportBackup}>
                  <Download size={15} /> Export Encrypted Backup (.enc.json)
                </button>
                <div className="field" style={{ marginTop: 14 }}>
                  <label>Restore From Backup File (.enc.json) or Paste Content</label>
                  <input
                    type="file"
                    accept=".json,.enc.json"
                    style={{ marginBottom: 8 }}
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f) setRestoreText(await f.text());
                    }}
                  />
                  <textarea
                    className="textarea"
                    rows={4}
                    placeholder="Paste encrypted backup JSON here..."
                    value={restoreText}
                    onChange={(e) => setRestoreText(e.target.value)}
                  />
                </div>
                <button type="button" className="btn btn-outline" onClick={handleRestoreBackup}>
                  <Upload size={15} /> Restore Backup
                </button>
              </>
            ) : (
              <div className="alert alert-info">Only Super Admin can export or restore full multi-company backups.</div>
            )}
          </div>

          <div className="card">
            <h2 className="card-title" style={{ marginBottom: 12 }}>
              <Shield size={16} /> Company Audit Logs ({activeCompany?.code})
            </h2>
            <div style={{ maxHeight: 420, overflowY: 'auto', display: 'grid', gap: 8 }}>
              {auditLogs.map((l) => (
                <div key={l._id} style={{ padding: 9, background: '#f8fafc', borderRadius: 7, border: '1px solid #e2e8f0', fontSize: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <strong>{l.action}</strong>
                    <span style={{ color: '#64748b' }}>{new Date(l.createdAt).toLocaleString('en-IN')}</span>
                  </div>
                  <div>{l.summary}</div>
                  <div style={{ fontSize: 11, color: '#64748b' }}>Actor: {l.actorUsername} ({l.actorRole})</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'account' && (
        <div className="card" style={{ maxWidth: 480 }}>
          <h2 className="card-title" style={{ marginBottom: 12 }}>
            <KeyRound size={16} /> Change My Password ({user?.username})
          </h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setMsg('');
              setErr('');
              if (pwdForm.newPassword !== pwdForm.confirmPassword) {
                setErr('New password and confirmation do not match.');
                return;
              }
              try {
                const res = await apiRequest('/auth/change-password', {
                  method: 'POST',
                  body: {
                    currentPassword: pwdForm.currentPassword,
                    newPassword: pwdForm.newPassword,
                  },
                });
                setPwdForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
                setMsg(res.message || 'Password updated successfully.');
              } catch (error) {
                setErr(error.message);
              }
            }}
          >
            <div className="field">
              <label>Current Password</label>
              <PasswordInput
                required
                value={pwdForm.currentPassword}
                onChange={(e) => setPwdForm({ ...pwdForm, currentPassword: e.target.value })}
              />
            </div>
            <div className="field">
              <label>New Password (min 8 characters)</label>
              <PasswordInput
                required
                minLength={8}
                value={pwdForm.newPassword}
                onChange={(e) => setPwdForm({ ...pwdForm, newPassword: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Confirm New Password</label>
              <PasswordInput
                required
                minLength={8}
                value={pwdForm.confirmPassword}
                onChange={(e) => setPwdForm({ ...pwdForm, confirmPassword: e.target.value })}
              />
            </div>
            <button type="submit" className="btn btn-primary">
              Update Password
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
