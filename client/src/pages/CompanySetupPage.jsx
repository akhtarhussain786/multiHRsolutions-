import React, { useEffect, useState } from 'react';
import { Building2, Plus, Save, Sparkles, Trash2, Upload } from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { SeoHead } from '../components/SeoHead.jsx';
import { cleanImageFileForUpload, cleanImageUrlToFile } from '../utils/imageAssetCleaner.js';

export default function CompanySetupPage() {
  const { user, companies, activeCompany, refreshCompanies, selectCompany } = useAuth();
  const [form, setForm] = useState(null);
  const [creating, setCreating] = useState(false);
  const [newComp, setNewComp] = useState({
    name: '',
    legalName: '',
    code: '',
    businessCategory: '',
    address: '',
    phone: '',
    email: '',
    website: '',
    numberingPrefix: '',
  });
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (activeCompany) {
      setForm(JSON.parse(JSON.stringify(activeCompany)));
    }
  }, [activeCompany]);

  const handleSave = async (e) => {
    e.preventDefault();
    setMsg('');
    setErr('');
    try {
      await apiRequest(`/companies/${form._id}`, {
        method: 'PUT',
        body: form,
      });
      await refreshCompanies();
      setMsg('Company branding, numbering, and master settings saved.');
    } catch (error) {
      setErr(error.message);
    }
  };

  const handleAssetUpload = async (assetField, file) => {
    if (!file || !form?._id) return;
    setMsg('');
    setErr('');
    try {
      const needsBgClean = assetField === 'stampUrl' || assetField === 'signatureUrl';
      const uploadFile = needsBgClean ? await cleanImageFileForUpload(file) : file;
      const fd = new FormData();
      fd.append('file', uploadFile);
      const res = await apiRequest(`/companies/${form._id}/assets/${assetField}`, {
        method: 'POST',
        body: fd,
      });
      setForm(res.company);
      await refreshCompanies();
      setMsg(
        needsBgClean
          ? `Uploaded & auto-cleaned ${assetField.replace('Url', '')} background successfully.`
          : `Uploaded ${assetField.replace('Url', '')} successfully.`
      );
    } catch (error) {
      setErr(error.message);
    }
  };

  const handleCleanExistingAsset = async (assetField) => {
    const existingUrl = form?.assets?.[assetField];
    if (!existingUrl || !form?._id) return;
    setMsg('');
    setErr('');
    try {
      const cleanedFile = await cleanImageUrlToFile(existingUrl, `${assetField.replace('Url', '')}-clean.png`);
      const fd = new FormData();
      fd.append('file', cleanedFile);
      const res = await apiRequest(`/companies/${form._id}/assets/${assetField}`, {
        method: 'POST',
        body: fd,
      });
      setForm(res.company);
      await refreshCompanies();
      setMsg(`Removed background & trimmed ${assetField.replace('Url', '')} successfully.`);
    } catch (error) {
      setErr(error.message || 'Unable to clean existing asset background.');
    }
  };

  const handleCreateCompany = async (e) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      const res = await apiRequest('/companies', { method: 'POST', body: newComp });
      await refreshCompanies();
      selectCompany(res.company._id);
      setCreating(false);
      setNewComp({
        name: '',
        legalName: '',
        code: '',
        businessCategory: '',
        address: '',
        phone: '',
        email: '',
        website: '',
        numberingPrefix: '',
      });
      setMsg(`Created company ${res.company.legalName}.`);
    } catch (error) {
      setErr(error.message);
    }
  };

  const handleDeleteCompany = async () => {
    if (!form?._id) return;
    if (
      !window.confirm(
        `Delete company "${form.legalName}" (${form.code})? This will permanently delete all employees, templates, documents, and QR cards for this company.`
      )
    ) {
      return;
    }
    setMsg('');
    setErr('');
    try {
      await apiRequest(`/companies/${form._id}`, { method: 'DELETE' });
      await refreshCompanies();
      setMsg(`Deleted company ${form.legalName}.`);
    } catch (error) {
      setErr(error.message);
    }
  };

  if (!form) return null;

  return (
    <div>
      <SeoHead title="Company Master Setup | Multi-Company HR" noIndex={true} canonicalPath="/app/companies" />

      <div className="card-header">
        <div>
          <h1 style={{ margin: 0, fontSize: 20 }}>Multi-Company Master Setup</h1>
          <p style={{ margin: '2px 0 0', fontSize: 12.5, color: '#64748b' }}>
            Configure isolated legal names, letterheads, stamps, signatures, prefixes, and status per company.
          </p>
        </div>
        {user?.role === 'super_admin' && (
          <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
            <Plus size={15} /> Add New Company
          </button>
        )}
      </div>

      {msg && <div className="alert alert-success">{msg}</div>}
      {err && <div className="alert alert-error">{err}</div>}

      <div className="grid-4" style={{ marginBottom: 16 }}>
        {companies.map((c) => (
          <button
            type="button"
            key={c._id}
            onClick={() => selectCompany(c._id)}
            className="card"
            style={{
              textAlign: 'left',
              cursor: 'pointer',
              borderColor: c._id === form._id ? '#0f2d52' : undefined,
              borderWidth: c._id === form._id ? 2 : 1,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: 13.5 }}>{c.code}</strong>
              <span className={`badge ${c.status === 'active' ? 'badge-green' : 'badge-amber'}`}>
                {c.status}
              </span>
            </div>
            <div style={{ fontWeight: 700, marginTop: 4 }}>{c.name}</div>
            <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>{c.numberingPrefix}</div>
          </button>
        ))}
      </div>

      <form onSubmit={handleSave} className="grid-2">
        <div className="card">
          <h2 className="card-title" style={{ marginBottom: 12 }}>
            <Building2 size={16} style={{ verticalAlign: 'text-bottom' }} /> Entity &amp; Contact Profile
          </h2>
          <div className="grid-2">
            <div className="field">
              <label>Display Name</label>
              <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            </div>
            <div className="field">
              <label>Legal Entity Name</label>
              <input className="input" value={form.legalName} onChange={(e) => setForm({ ...form, legalName: e.target.value })} required />
            </div>
          </div>
          <div className="grid-2">
            <div className="field">
              <label>Business Category</label>
              <input className="input" value={form.businessCategory || ''} onChange={(e) => setForm({ ...form, businessCategory: e.target.value })} />
            </div>
            <div className="field">
              <label>Company Status</label>
              <select className="select" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                <option value="active">Active</option>
                <option value="disabled">Disabled</option>
                <option value="archived">Archived</option>
              </select>
            </div>
          </div>
          <div className="field">
            <label>Tagline</label>
            <input className="input" value={form.tagline || ''} onChange={(e) => setForm({ ...form, tagline: e.target.value })} />
          </div>
          <div className="field">
            <label>Registered / Office Address</label>
            <textarea className="textarea" rows={2} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} required />
          </div>
          <div className="grid-3">
            <div className="field">
              <label>Phone</label>
              <input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} required />
            </div>
            <div className="field">
              <label>Official Email</label>
              <input className="input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
            </div>
            <div className="field">
              <label>Website</label>
              <input className="input" value={form.website || ''} onChange={(e) => setForm({ ...form, website: e.target.value })} />
            </div>
          </div>

          <h3 style={{ fontSize: 14, marginTop: 14, marginBottom: 8 }}>Document Numbering &amp; QR Preferences</h3>
          <div className="grid-3">
            <div className="field">
              <label>Numbering Prefix</label>
              <input className="input" value={form.numberingPrefix} onChange={(e) => setForm({ ...form, numberingPrefix: e.target.value })} required />
            </div>
            <div className="field">
              <label>Next Sequence #</label>
              <input
                type="number"
                className="input"
                value={form.nextSequenceNumber}
                onChange={(e) => setForm({ ...form, nextSequenceNumber: Number(e.target.value) })}
              />
            </div>
            <div className="field">
              <label>Primary Brand Color</label>
              <input
                type="color"
                className="input"
                style={{ height: 36, padding: 2 }}
                value={form.theme?.primaryColor || '#0f2d52'}
                onChange={(e) => setForm({ ...form, theme: { ...form.theme, primaryColor: e.target.value } })}
              />
            </div>
          </div>
          <div className="field">
            <label>Online Verification Domain / Base URL</label>
            <input
              className="input"
              placeholder="https://verify.yourcompany.in"
              value={form.verificationDomain || ''}
              onChange={(e) => setForm({ ...form, verificationDomain: e.target.value })}
            />
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <button type="submit" className="btn btn-primary">
              <Save size={15} /> Save Company Setup
            </button>
            {user?.role === 'super_admin' && companies.length > 1 && (
              <button type="button" className="btn btn-danger" onClick={handleDeleteCompany}>
                <Trash2 size={15} /> Delete Company
              </button>
            )}
          </div>
        </div>

        <div className="card">
          <h2 className="card-title" style={{ marginBottom: 12 }}>Branding Assets, Seal &amp; Signatory</h2>
          {[
            { field: 'logoUrl', label: 'Company Logo' },
            { field: 'stampUrl', label: 'Official Stamp / Seal' },
            { field: 'signatureUrl', label: 'Authorized Signature' },
            { field: 'letterheadBgUrl', label: 'Letterhead Background (Optional)' },
          ].map((item) => (
            <div key={item.field} className="asset-upload-row">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: '1 1 200px' }}>
                {form.assets?.[item.field] ? (
                  <img
                    src={form.assets[item.field]}
                    alt={item.label}
                    style={{
                      width: 56,
                      height: 48,
                      objectFit: 'contain',
                      background:
                        item.field === 'stampUrl' || item.field === 'signatureUrl'
                          ? 'repeating-conic-gradient(#f1f5f9 0% 25%, #ffffff 0% 50%) 50% / 10px 10px'
                          : '#f8fafc',
                      border: '1px solid #e2e8f0',
                      borderRadius: 6,
                      padding: 2,
                    }}
                  />
                ) : (
                  <div style={{ width: 56, height: 48, background: '#f1f5f9', borderRadius: 6 }} />
                )}
                <div>
                  <strong style={{ fontSize: 13 }}>{item.label}</strong>
                  <div style={{ fontSize: 11.5, color: '#64748b' }}>
                    {item.field === 'stampUrl' || item.field === 'signatureUrl'
                      ? 'Auto-removes background on upload (PNG / JPG / SVG)'
                      : 'PNG / JPG / SVG'}
                  </div>
                </div>
              </div>
              <div className="asset-upload-actions">
                {(item.field === 'stampUrl' || item.field === 'signatureUrl') &&
                  form.assets?.[item.field] &&
                  !String(form.assets[item.field]).startsWith('data:image/svg+xml') && (
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      title="Remove dark/white background and trim margins"
                      onClick={() => handleCleanExistingAsset(item.field)}
                    >
                      <Sparkles size={13} /> Fix Bg
                    </button>
                  )}
                <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer' }}>
                  <Upload size={13} /> Upload
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      handleAssetUpload(item.field, file);
                    }}
                  />
                </label>
              </div>
            </div>
          ))}

          <div className="grid-2" style={{ marginTop: 12 }}>
            <div className="field">
              <label>Default Signatory Name</label>
              <input
                className="input"
                value={form.assets?.signatoryName || ''}
                onChange={(e) => setForm({ ...form, assets: { ...form.assets, signatoryName: e.target.value } })}
              />
            </div>
            <div className="field">
              <label>Signatory Designation</label>
              <input
                className="input"
                value={form.assets?.signatoryDesignation || ''}
                onChange={(e) =>
                  setForm({ ...form, assets: { ...form.assets, signatoryDesignation: e.target.value } })
                }
              />
            </div>
          </div>
          <div className="field">
            <label>Document Footer Text</label>
            <input
              className="input"
              value={form.assets?.footerText || ''}
              onChange={(e) => setForm({ ...form, assets: { ...form.assets, footerText: e.target.value } })}
            />
          </div>
        </div>
      </form>

      {creating && (
        <div className="modal-backdrop">
          <div className="modal-box">
            <div className="card-header">
              <h2 className="card-title">Add New Company Profile</h2>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setCreating(false)}>
                Close
              </button>
            </div>
            <form onSubmit={handleCreateCompany}>
              <div className="grid-2">
                <div className="field">
                  <label>Display Name</label>
                  <input className="input" required value={newComp.name} onChange={(e) => setNewComp({ ...newComp, name: e.target.value })} />
                </div>
                <div className="field">
                  <label>Legal Name</label>
                  <input className="input" required value={newComp.legalName} onChange={(e) => setNewComp({ ...newComp, legalName: e.target.value })} />
                </div>
                <div className="field">
                  <label>Company Code (e.g. ABC)</label>
                  <input className="input" required value={newComp.code} onChange={(e) => setNewComp({ ...newComp, code: e.target.value.toUpperCase() })} />
                </div>
                <div className="field">
                  <label>Numbering Prefix</label>
                  <input className="input" placeholder="ABC/HR/2026/" value={newComp.numberingPrefix} onChange={(e) => setNewComp({ ...newComp, numberingPrefix: e.target.value.toUpperCase() })} />
                </div>
                <div className="field">
                  <label>Phone</label>
                  <input className="input" required value={newComp.phone} onChange={(e) => setNewComp({ ...newComp, phone: e.target.value })} />
                </div>
                <div className="field">
                  <label>Email</label>
                  <input className="input" type="email" required value={newComp.email} onChange={(e) => setNewComp({ ...newComp, email: e.target.value })} />
                </div>
              </div>
              <div className="field">
                <label>Address</label>
                <input className="input" required value={newComp.address} onChange={(e) => setNewComp({ ...newComp, address: e.target.value })} />
              </div>
              <button type="submit" className="btn btn-primary">
                Create Company
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
