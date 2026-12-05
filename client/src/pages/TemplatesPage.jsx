import React, { useEffect, useState } from 'react';
import { CheckCircle2, Plus, Save, ShieldAlert } from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { SeoHead } from '../components/SeoHead.jsx';

export default function TemplatesPage() {
  const { activeCompany, activeCompanyId } = useAuth();
  const [tab, setTab] = useState('profiles');
  const [profiles, setProfiles] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [selectedProfile, setSelectedProfile] = useState(null);
  const [selectedTemplate, setSelectedTemplate] = useState(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const loadData = async () => {
    if (!activeCompanyId) return;
    const [pRes, tRes] = await Promise.all([
      apiRequest(`/job-profiles?companyId=${activeCompanyId}`),
      apiRequest(`/templates?companyId=${activeCompanyId}`),
    ]);
    setProfiles(pRes.jobProfiles || []);
    setTemplates(tRes.templates || []);
    setSelectedProfile((pRes.jobProfiles || [])[0] || null);
    setSelectedTemplate((tRes.templates || [])[0] || null);
  };

  useEffect(() => {
    loadData().catch(() => {});
  }, [activeCompanyId]);

  const saveProfile = async (e) => {
    e.preventDefault();
    setMsg('');
    setErr('');
    try {
      const res = selectedProfile._id
        ? await apiRequest(`/job-profiles/${selectedProfile._id}`, { method: 'PUT', body: selectedProfile })
        : await apiRequest('/job-profiles', { method: 'POST', body: { ...selectedProfile, companyId: activeCompanyId } });
      await loadData();
      setSelectedProfile(res.jobProfile);
      setMsg(`Saved job profile "${res.jobProfile.title}" (v${res.jobProfile.version}).`);
    } catch (error) {
      setErr(error.message);
    }
  };

  const saveTemplate = async (e, markReviewed = false) => {
    e?.preventDefault();
    setMsg('');
    setErr('');
    try {
      const payload = { ...selectedTemplate, markLaborLawReviewed: markReviewed };
      const res = selectedTemplate._id
        ? await apiRequest(`/templates/${selectedTemplate._id}`, { method: 'PUT', body: payload })
        : await apiRequest('/templates', { method: 'POST', body: { ...payload, companyId: activeCompanyId } });
      await loadData();
      setSelectedTemplate(res.template);
      setMsg(`Saved template "${res.template.name}" (v${res.template.version}).`);
    } catch (error) {
      setErr(error.message);
    }
  };

  return (
    <div>
      <SeoHead title="Job Profiles & Policy Templates | Multi-Company HR" noIndex={true} canonicalPath="/app/templates" />

      <div className="card-header">
        <div>
          <h1 style={{ margin: 0, fontSize: 20 }}>Job Profiles &amp; Policy Template Library</h1>
          <p style={{ margin: '2px 0 0', fontSize: 12.5, color: '#64748b' }}>
            Company: <strong>{activeCompany?.name}</strong> • Selecting a job profile automatically loads company-specific clauses and compensation rules.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            className={`btn ${tab === 'profiles' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setTab('profiles')}
          >
            Job Profiles ({profiles.length})
          </button>
          <button
            type="button"
            className={`btn ${tab === 'templates' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setTab('templates')}
          >
            Document Templates ({templates.length})
          </button>
        </div>
      </div>

      {msg && <div className="alert alert-success">{msg}</div>}
      {err && <div className="alert alert-error">{err}</div>}

      {tab === 'profiles' ? (
        <div className="split-sidebar-list">
          <div className="card">
            <div className="card-header">
              <strong style={{ fontSize: 13.5 }}>Roles for {activeCompany?.code}</strong>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() =>
                  setSelectedProfile({
                    title: '',
                    department: '',
                    summary: '',
                    defaultWorkingHours: '10:00 AM to 6:30 PM',
                    defaultProbationMonths: 3,
                    defaultNoticePeriodDays: 30,
                    defaultLeaveRules: '',
                    defaultTargets: '',
                    defaultPayStructure: { basic: 15000, hra: 5000, conveyance: 2000, specialAllowance: 3000, incentiveRule: '' },
                    clauses: [],
                  })
                }
              >
                <Plus size={13} /> New Role
              </button>
            </div>
            <div style={{ display: 'grid', gap: 6 }}>
              {profiles.map((p) => (
                <button
                  type="button"
                  key={p._id}
                  onClick={() => setSelectedProfile(JSON.parse(JSON.stringify(p)))}
                  style={{
                    textAlign: 'left',
                    padding: '10px 12px',
                    borderRadius: 8,
                    border: `1px solid ${selectedProfile?._id === p._id ? '#0f2d52' : '#e2e8f0'}`,
                    background: selectedProfile?._id === p._id ? '#eff6ff' : '#fff',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: 13 }}>{p.title}</div>
                  <div style={{ fontSize: 11.5, color: '#64748b' }}>
                    {p.department} • v{p.version}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {selectedProfile && (
            <form onSubmit={saveProfile} className="card">
              <div className="card-header">
                <h2 className="card-title">{selectedProfile._id ? `Edit: ${selectedProfile.title}` : 'New Job Profile'}</h2>
                <span className="badge badge-slate">Version {selectedProfile.version || 1}</span>
              </div>
              <div className="grid-2">
                <div className="field">
                  <label>Designation / Role Title</label>
                  <input
                    className="input"
                    required
                    value={selectedProfile.title}
                    onChange={(e) => setSelectedProfile({ ...selectedProfile, title: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Department</label>
                  <input
                    className="input"
                    required
                    value={selectedProfile.department}
                    onChange={(e) => setSelectedProfile({ ...selectedProfile, department: e.target.value })}
                  />
                </div>
              </div>
              <div className="grid-3">
                <div className="field">
                  <label>Working Hours</label>
                  <input
                    className="input"
                    value={selectedProfile.defaultWorkingHours || ''}
                    onChange={(e) => setSelectedProfile({ ...selectedProfile, defaultWorkingHours: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Probation (Months)</label>
                  <input
                    type="number"
                    className="input"
                    value={selectedProfile.defaultProbationMonths ?? 3}
                    onChange={(e) => setSelectedProfile({ ...selectedProfile, defaultProbationMonths: Number(e.target.value) })}
                  />
                </div>
                <div className="field">
                  <label>Notice Period (Days)</label>
                  <input
                    type="number"
                    className="input"
                    value={selectedProfile.defaultNoticePeriodDays ?? 30}
                    onChange={(e) => setSelectedProfile({ ...selectedProfile, defaultNoticePeriodDays: Number(e.target.value) })}
                  />
                </div>
              </div>

              <div className="grid-4">
                {['basic', 'hra', 'conveyance', 'specialAllowance'].map((k) => (
                  <div className="field" key={k}>
                    <label>Default {k.toUpperCase()}</label>
                    <input
                      type="number"
                      className="input"
                      value={selectedProfile.defaultPayStructure?.[k] ?? 0}
                      onChange={(e) =>
                        setSelectedProfile({
                          ...selectedProfile,
                          defaultPayStructure: {
                            ...selectedProfile.defaultPayStructure,
                            [k]: Number(e.target.value),
                          },
                        })
                      }
                    />
                  </div>
                ))}
              </div>

              <div className="grid-2">
                <div className="field">
                  <label>Default Targets / Deliverables</label>
                  <textarea
                    className="textarea"
                    rows={2}
                    value={selectedProfile.defaultTargets || ''}
                    onChange={(e) => setSelectedProfile({ ...selectedProfile, defaultTargets: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Default Leave Rules</label>
                  <textarea
                    className="textarea"
                    rows={2}
                    value={selectedProfile.defaultLeaveRules || ''}
                    onChange={(e) => setSelectedProfile({ ...selectedProfile, defaultLeaveRules: e.target.value })}
                  />
                </div>
              </div>

              <div className="card-header" style={{ marginTop: 8 }}>
                <strong style={{ fontSize: 13.5 }}>Role-Specific Policy Clauses</strong>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() =>
                    setSelectedProfile({
                      ...selectedProfile,
                      clauses: [
                        ...(selectedProfile.clauses || []),
                        {
                          key: `clause_${Date.now()}`,
                          title: 'New Policy Clause',
                          body: '',
                          category: 'general',
                          requiresLaborLawReview: true,
                          reviewedByAdmin: false,
                        },
                      ],
                    })
                  }
                >
                  <Plus size={13} /> Add Clause
                </button>
              </div>

              {(selectedProfile.clauses || []).map((cl, idx) => (
                <div
                  key={cl.key || idx}
                  style={{
                    padding: 10,
                    background: '#f8fafc',
                    borderRadius: 8,
                    border: '1px solid #e2e8f0',
                    marginBottom: 8,
                  }}
                >
                  <div style={{ display: 'flex', gap: 8, marginBottom: 6, alignItems: 'center' }}>
                    <input
                      className="input"
                      value={cl.title}
                      onChange={(e) => {
                        const next = [...selectedProfile.clauses];
                        next[idx] = { ...cl, title: e.target.value };
                        setSelectedProfile({ ...selectedProfile, clauses: next });
                      }}
                    />
                    {cl.requiresLaborLawReview && (
                      <span className={`badge ${cl.reviewedByAdmin ? 'badge-green' : 'badge-amber'}`}>
                        {cl.reviewedByAdmin ? 'Labor Law Reviewed' : 'Needs Review'}
                      </span>
                    )}
                  </div>
                  <textarea
                    className="textarea"
                    rows={2}
                    value={cl.body}
                    onChange={(e) => {
                      const next = [...selectedProfile.clauses];
                      next[idx] = { ...cl, body: e.target.value };
                      setSelectedProfile({ ...selectedProfile, clauses: next });
                    }}
                  />
                </div>
              ))}

              <button type="submit" className="btn btn-primary" style={{ marginTop: 8 }}>
                <Save size={15} /> Save Job Profile (Bump Version)
              </button>
            </form>
          )}
        </div>
      ) : (
        <div className="split-sidebar-list">
          <div className="card">
            <div className="card-header">
              <strong style={{ fontSize: 13.5 }}>Document Templates</strong>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() =>
                  setSelectedTemplate({
                    name: 'Custom Job-Specific Template',
                    documentType: 'offer_letter',
                    jobProfileId: profiles[0]?._id || '',
                    subjectLine: 'Offer of Employment - {{employee.designation}}',
                    salutation: 'Dear {{employee.fullName}},',
                    introParagraph: '',
                    bodyTemplate: '',
                    closingParagraph: '',
                    requiresLaborLawReview: true,
                    isApproved: false,
                  })
                }
              >
                <Plus size={13} /> New Template
              </button>
            </div>
            <div style={{ display: 'grid', gap: 6 }}>
              {templates.map((t) => (
                <button
                  type="button"
                  key={t._id}
                  onClick={() => setSelectedTemplate(JSON.parse(JSON.stringify(t)))}
                  style={{
                    textAlign: 'left',
                    padding: '10px 12px',
                    borderRadius: 8,
                    border: `1px solid ${selectedTemplate?._id === t._id ? '#0f2d52' : '#e2e8f0'}`,
                    background: selectedTemplate?._id === t._id ? '#eff6ff' : '#fff',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: 13 }}>{t.name}</div>
                  <div style={{ fontSize: 11.5, color: '#64748b' }}>
                    {t.documentType.replace(/_/g, ' ')} • v{t.version}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {selectedTemplate && (
            <form onSubmit={(e) => saveTemplate(e, false)} className="card">
              <div className="card-header">
                <h2 className="card-title">{selectedTemplate.name}</h2>
                <div style={{ display: 'flex', gap: 6 }}>
                  <span className="badge badge-blue">v{selectedTemplate.version}</span>
                  {selectedTemplate.requiresLaborLawReview && (
                    <span className={`badge ${selectedTemplate.isApproved ? 'badge-green' : 'badge-amber'}`}>
                      {selectedTemplate.isApproved ? 'Labor-Law Approved' : 'Pending Review'}
                    </span>
                  )}
                </div>
              </div>

              <div className="alert alert-info" style={{ fontSize: 12 }}>
                Supported placeholders: <code>{'{{employee.fullName}}'}</code>, <code>{'{{employee.designation}}'}</code>,{' '}
                <code>{'{{employee.department}}'}</code>, <code>{'{{employee.joiningDateFormatted}}'}</code>,{' '}
                <code>{'{{employee.monthlyGrossFormatted}}'}</code>, <code>{'{{company.legalName}}'}</code>
              </div>

              <div className="grid-2">
                <div className="field">
                  <label>Template Name</label>
                  <input
                    className="input"
                    value={selectedTemplate.name}
                    onChange={(e) => setSelectedTemplate({ ...selectedTemplate, name: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Document Type</label>
                  <select
                    className="select"
                    disabled={Boolean(selectedTemplate._id)}
                    value={selectedTemplate.documentType}
                    onChange={(e) => setSelectedTemplate({ ...selectedTemplate, documentType: e.target.value })}
                  >
                    <option value="offer_letter">Offer Letter</option>
                    <option value="appointment_letter">Appointment Letter</option>
                    <option value="salary_slip">Salary Slip</option>
                    <option value="employee_id_card">Employee ID Card</option>
                    <option value="visiting_card">Visiting Card</option>
                    <option value="experience_letter">Experience Letter</option>
                    <option value="relieving_letter">Relieving Letter</option>
                    <option value="termination_letter">Termination Letter</option>
                  </select>
                </div>
                <div className="field">
                  <label>Link to Job Profile (Optional Override)</label>
                  <select
                    className="select"
                    value={selectedTemplate.jobProfileId || ''}
                    onChange={(e) => setSelectedTemplate({ ...selectedTemplate, jobProfileId: e.target.value })}
                  >
                    <option value="">Company Default (All Roles)</option>
                    {profiles.map((p) => (
                      <option key={p._id} value={p._id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>Subject Line</label>
                  <input
                    className="input"
                    value={selectedTemplate.subjectLine || ''}
                    onChange={(e) => setSelectedTemplate({ ...selectedTemplate, subjectLine: e.target.value })}
                  />
                </div>
              </div>

              <div className="field">
                <label>Salutation</label>
                <input
                  className="input"
                  value={selectedTemplate.salutation || ''}
                  onChange={(e) => setSelectedTemplate({ ...selectedTemplate, salutation: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Intro Paragraph</label>
                <textarea
                  className="textarea"
                  rows={3}
                  value={selectedTemplate.introParagraph || ''}
                  onChange={(e) => setSelectedTemplate({ ...selectedTemplate, introParagraph: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Main Body Template</label>
                <textarea
                  className="textarea"
                  rows={4}
                  value={selectedTemplate.bodyTemplate || ''}
                  onChange={(e) => setSelectedTemplate({ ...selectedTemplate, bodyTemplate: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Closing Paragraph</label>
                <textarea
                  className="textarea"
                  rows={2}
                  value={selectedTemplate.closingParagraph || ''}
                  onChange={(e) => setSelectedTemplate({ ...selectedTemplate, closingParagraph: e.target.value })}
                />
              </div>

              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button type="submit" className="btn btn-primary">
                  <Save size={15} /> Save Template (v{selectedTemplate.version + 1})
                </button>
                <button
                  type="button"
                  className="btn btn-success"
                  onClick={() => saveTemplate(null, true)}
                >
                  <CheckCircle2 size={15} /> Mark Labor-Law Reviewed &amp; Approve
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
