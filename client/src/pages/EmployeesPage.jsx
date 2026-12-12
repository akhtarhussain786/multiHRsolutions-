import React, { useEffect, useState } from 'react';
import { Download, Plus, Search, Trash2, Upload, UserCheck } from 'lucide-react';
import { apiRequest, downloadBlobWithAuth } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { SeoHead } from '../components/SeoHead.jsx';

const EMPTY_EMP = {
  employeeId: '',
  fullName: '',
  fatherOrGuardianName: '',
  residentialAddress: '',
  mobile: '',
  email: '',
  department: '',
  designation: '',
  jobProfileId: '',
  joiningDate: new Date().toISOString().slice(0, 10),
  employmentStatus: 'active',
  authorizedSignatory: '',
  dob: '',
  emergencyContact: '',
  probationMonths: 3,
  target: '',
  incentive: '',
  noticePeriodDays: 30,
  idExpiryDate: '',
  workLocation: '',
  bloodGroup: '',
  salary: {
    monthlyGross: 20000,
    basic: 10000,
    hra: 4000,
    conveyance: 2000,
    specialAllowance: 4000,
    otherAllowance: 0,
    pfDeduction: 0,
    esicDeduction: 0,
    professionalTax: 200,
    tdsDeduction: 0,
  },
};

export default function EmployeesPage() {
  const { activeCompany, activeCompanyId } = useAuth();
  const [employees, setEmployees] = useState([]);
  const [profiles, setProfiles] = useState([]);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null);
  const [pendingPhotoFile, setPendingPhotoFile] = useState(null);
  const [pendingPhotoPreview, setPendingPhotoPreview] = useState('');
  const [pendingSignFile, setPendingSignFile] = useState(null);
  const [pendingSignPreview, setPendingSignPreview] = useState('');
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');

  const load = async () => {
    if (!activeCompanyId) return;
    const [eRes, pRes] = await Promise.all([
      apiRequest(`/employees?companyId=${activeCompanyId}&search=${encodeURIComponent(search)}`),
      apiRequest(`/job-profiles?companyId=${activeCompanyId}`),
    ]);
    setEmployees(eRes.employees || []);
    setProfiles(pRes.jobProfiles || []);
  };

  useEffect(() => {
    load().catch(() => {});
  }, [activeCompanyId, search]);

  const applyJobProfileDefaults = (profileId) => {
    const prof = profiles.find((p) => p._id === profileId);
    if (!prof || !editing) return;
    const pay = prof.defaultPayStructure || {};
    const gross =
      Number(pay.basic || 0) +
      Number(pay.hra || 0) +
      Number(pay.conveyance || 0) +
      Number(pay.specialAllowance || 0);
    setEditing({
      ...editing,
      jobProfileId: prof._id,
      department: prof.department,
      designation: prof.title,
      probationMonths: prof.defaultProbationMonths ?? 3,
      noticePeriodDays: prof.defaultNoticePeriodDays ?? 30,
      target: prof.defaultTargets || '',
      incentive: pay.incentiveRule || '',
      salary: {
        ...editing.salary,
        monthlyGross: gross,
        basic: pay.basic || 0,
        hra: pay.hra || 0,
        conveyance: pay.conveyance || 0,
        specialAllowance: pay.specialAllowance || 0,
      },
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      if (editing._id) {
        await apiRequest(`/employees/${editing._id}`, { method: 'PUT', body: editing });
        setMsg(`Updated employee ${editing.fullName}.`);
      } else {
        const created = await apiRequest('/employees', {
          method: 'POST',
          body: { ...editing, companyId: activeCompanyId },
        });
        if (pendingPhotoFile && created.employee?._id) {
          const fd = new FormData();
          fd.append('photo', pendingPhotoFile);
          await apiRequest(`/employees/${created.employee._id}/photo`, { method: 'POST', body: fd });
        }
        if (pendingSignFile && created.employee?._id) {
          const fd = new FormData();
          fd.append('signature', pendingSignFile);
          await apiRequest(`/employees/${created.employee._id}/signature`, { method: 'POST', body: fd });
        }
        setMsg(`Created employee ${editing.fullName} (${editing.employeeId}).`);
      }
      setEditing(null);
      setPendingPhotoFile(null);
      setPendingPhotoPreview('');
      setPendingSignFile(null);
      setPendingSignPreview('');
      await load();
    } catch (error) {
      setErr(error.message);
    }
  };

  const handleSignatureUpload = async (empId, file) => {
    if (!file) return;
    setErr('');
    try {
      const fd = new FormData();
      fd.append('signature', file);
      const res = await apiRequest(`/employees/${empId}/signature`, { method: 'POST', body: fd });
      setEditing(res.employee);
      await load();
      setMsg('Employee signature uploaded.');
    } catch (error) {
      setErr(error.message);
    }
  };

  const handleDelete = async (emp) => {
    if (!window.confirm(`Delete employee "${emp.fullName}" (${emp.employeeId})? This will also remove their active QR verification card.`)) {
      return;
    }
    setErr('');
    setMsg('');
    try {
      await apiRequest(`/employees/${emp._id}`, { method: 'DELETE' });
      setMsg(`Deleted employee ${emp.fullName} (${emp.employeeId}).`);
      await load();
    } catch (error) {
      setErr(error.message);
    }
  };

  const handlePhotoUpload = async (empId, file) => {
    if (!file) return;
    setErr('');
    try {
      const fd = new FormData();
      fd.append('photo', file);
      const res = await apiRequest(`/employees/${empId}/photo`, { method: 'POST', body: fd });
      setEditing(res.employee);
      await load();
      setMsg('Employee photo uploaded.');
    } catch (error) {
      setErr(error.message);
    }
  };

  const handleBulkImport = async (file) => {
    if (!file || !activeCompanyId) return;
    setErr('');
    setMsg('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('companyId', activeCompanyId);
      const res = await apiRequest('/employees/import', { method: 'POST', body: fd });
      await load();
      setMsg(
        `Bulk Import: ${res.importedCount} employees added, ${res.skippedCount} skipped.${
          res.skipped?.length ? ` First skip: Row ${res.skipped[0].row} (${res.skipped[0].reason})` : ''
        }`
      );
    } catch (error) {
      setErr(error.message);
    }
  };

  return (
    <div>
      <SeoHead title="Employees Master | Multi-Company HR" noIndex={true} canonicalPath="/app/employees" />

      <div className="card-header">
        <div>
          <h1 style={{ margin: 0, fontSize: 20 }}>Employee Master Directory ({activeCompany?.code})</h1>
          <p style={{ margin: '2px 0 0', fontSize: 12.5, color: '#64748b' }}>
            Enter once and reuse across Offer Letters, Appointment Letters, Salary Slips, ID Cards, and Visiting Cards.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => downloadBlobWithAuth('/employees/import-template', { filename: 'employee-import-template.csv' })}
          >
            <Download size={14} /> Sample CSV
          </button>
          <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer' }}>
            <Upload size={14} /> Bulk Import CSV/Excel
            <input
              type="file"
              accept=".csv,.xlsx,.xls"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                handleBulkImport(f);
              }}
            />
          </label>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setErr('');
              setPendingPhotoFile(null);
              setPendingPhotoPreview('');
              setEditing({
                ...EMPTY_EMP,
                authorizedSignatory: activeCompany?.assets?.signatoryName || 'Authorized Signatory',
              });
            }}
          >
            <Plus size={15} /> Add Employee
          </button>
        </div>
      </div>

      {msg && <div className="alert alert-success">{msg}</div>}
      {err && <div className="alert alert-error">{err}</div>}

      <div className="card" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 14 }}>
          <Search size={16} color="#64748b" />
          <input
            className="input"
            style={{ maxWidth: 380 }}
            placeholder="Search by Employee ID, Name, Role, Department, Mobile..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Emp ID</th>
                <th>Employee</th>
                <th>Designation / Dept</th>
                <th>Monthly Gross</th>
                <th>Contact</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {employees.map((emp) => (
                <tr key={emp._id}>
                  <td><strong>{emp.employeeId}</strong></td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      {emp.photoUrl ? (
                        <img src={emp.photoUrl} alt={emp.fullName} style={{ width: 32, height: 32, borderRadius: 6, objectFit: 'cover' }} />
                      ) : (
                        <div style={{ width: 32, height: 32, borderRadius: 6, background: '#e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700 }}>
                          {emp.fullName?.[0]}
                        </div>
                      )}
                      <div>
                        <div style={{ fontWeight: 600 }}>{emp.fullName}</div>
                        <div style={{ fontSize: 11.5, color: '#64748b' }}>S/o {emp.fatherOrGuardianName}</div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div>{emp.designation}</div>
                    <div style={{ fontSize: 11.5, color: '#64748b' }}>{emp.department}</div>
                  </td>
                  <td>₹{Number(emp.salary?.monthlyGross || 0).toLocaleString('en-IN')}</td>
                  <td>
                    <div>{emp.mobile}</div>
                    <div style={{ fontSize: 11.5, color: '#64748b' }}>{emp.email}</div>
                  </td>
                  <td>
                    <span className={`badge ${emp.employmentStatus === 'active' ? 'badge-green' : 'badge-amber'}`}>
                      {emp.employmentStatus}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => {
                          setErr('');
                          setEditing({
                            ...emp,
                            joiningDate: emp.joiningDate ? String(emp.joiningDate).slice(0, 10) : '',
                            dob: emp.dob ? String(emp.dob).slice(0, 10) : '',
                            idExpiryDate: emp.idExpiryDate ? String(emp.idExpiryDate).slice(0, 10) : '',
                          });
                        }}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() => handleDelete(emp)}
                        title="Delete Employee"
                      >
                        <Trash2 size={13} /> Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {employees.length === 0 && (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', color: '#64748b', padding: 24 }}>
                    No employees found for {activeCompany?.name}.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {editing && (
        <div className="modal-backdrop">
          <div className="modal-box" style={{ maxWidth: 880 }}>
            <div className="card-header">
              <h2 className="card-title">
                <UserCheck size={17} style={{ verticalAlign: 'text-bottom' }} />{' '}
                {editing._id ? `Edit Employee: ${editing.fullName}` : 'Create Employee Master Record'}
              </h2>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setEditing(null)}>
                Close
              </button>
            </div>

            {err && <div className="alert alert-error">{err}</div>}

            <form onSubmit={handleSave}>
              <div className="grid-3">
                <div className="field">
                  <label>Employee ID *</label>
                  <input
                    className="input"
                    required
                    placeholder={`${activeCompany?.code}-EMP-002`}
                    value={editing.employeeId}
                    onChange={(e) => setEditing({ ...editing, employeeId: e.target.value.toUpperCase() })}
                  />
                </div>
                <div className="field">
                  <label>Full Name *</label>
                  <input
                    className="input"
                    required
                    value={editing.fullName}
                    onChange={(e) => setEditing({ ...editing, fullName: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Father / Guardian Name *</label>
                  <input
                    className="input"
                    required
                    value={editing.fatherOrGuardianName}
                    onChange={(e) => setEditing({ ...editing, fatherOrGuardianName: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid-3">
                <div className="field">
                  <label>Link Job Profile (Auto-fills Pay &amp; Terms)</label>
                  <select
                    className="select"
                    value={editing.jobProfileId || ''}
                    onChange={(e) => applyJobProfileDefaults(e.target.value)}
                  >
                    <option value="">-- Select Job Profile --</option>
                    {profiles.map((p) => (
                      <option key={p._id} value={p._id}>
                        {p.title} ({p.department})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>Designation *</label>
                  <input
                    className="input"
                    required
                    value={editing.designation}
                    onChange={(e) => setEditing({ ...editing, designation: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Department *</label>
                  <input
                    className="input"
                    required
                    value={editing.department}
                    onChange={(e) => setEditing({ ...editing, department: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid-3">
                <div className="field">
                  <label>Mobile Number *</label>
                  <input
                    className="input"
                    required
                    value={editing.mobile}
                    onChange={(e) => setEditing({ ...editing, mobile: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Email Address *</label>
                  <input
                    className="input"
                    type="email"
                    required
                    value={editing.email}
                    onChange={(e) => setEditing({ ...editing, email: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Joining Date *</label>
                  <input
                    className="input"
                    type="date"
                    required
                    value={editing.joiningDate}
                    onChange={(e) => setEditing({ ...editing, joiningDate: e.target.value })}
                  />
                </div>
              </div>

              <div className="field">
                <label>Residential Address *</label>
                <input
                  className="input"
                  required
                  value={editing.residentialAddress}
                  onChange={(e) => setEditing({ ...editing, residentialAddress: e.target.value })}
                />
              </div>

              <div className="grid-4">
                <div className="field">
                  <label>Monthly Gross (₹) *</label>
                  <input
                    type="number"
                    className="input"
                    required
                    value={editing.salary?.monthlyGross ?? 0}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        salary: { ...editing.salary, monthlyGross: Number(e.target.value) },
                      })
                    }
                  />
                </div>
                <div className="field">
                  <label>Basic</label>
                  <input
                    type="number"
                    className="input"
                    value={editing.salary?.basic ?? 0}
                    onChange={(e) =>
                      setEditing({ ...editing, salary: { ...editing.salary, basic: Number(e.target.value) } })
                    }
                  />
                </div>
                <div className="field">
                  <label>HRA</label>
                  <input
                    type="number"
                    className="input"
                    value={editing.salary?.hra ?? 0}
                    onChange={(e) =>
                      setEditing({ ...editing, salary: { ...editing.salary, hra: Number(e.target.value) } })
                    }
                  />
                </div>
                <div className="field">
                  <label>Conveyance</label>
                  <input
                    type="number"
                    className="input"
                    value={editing.salary?.conveyance ?? 0}
                    onChange={(e) =>
                      setEditing({ ...editing, salary: { ...editing.salary, conveyance: Number(e.target.value) } })
                    }
                  />
                </div>
              </div>

              <div className="grid-4">
                <div className="field">
                  <label>Special Allowance</label>
                  <input
                    type="number"
                    className="input"
                    value={editing.salary?.specialAllowance ?? 0}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        salary: { ...editing.salary, specialAllowance: Number(e.target.value) },
                      })
                    }
                  />
                </div>
                <div className="field">
                  <label>PF Deduction</label>
                  <input
                    type="number"
                    className="input"
                    value={editing.salary?.pfDeduction ?? 0}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        salary: { ...editing.salary, pfDeduction: Number(e.target.value) },
                      })
                    }
                  />
                </div>
                <div className="field">
                  <label>Professional Tax</label>
                  <input
                    type="number"
                    className="input"
                    value={editing.salary?.professionalTax ?? 0}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        salary: { ...editing.salary, professionalTax: Number(e.target.value) },
                      })
                    }
                  />
                </div>
                <div className="field">
                  <label>TDS Deduction</label>
                  <input
                    type="number"
                    className="input"
                    value={editing.salary?.tdsDeduction ?? 0}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        salary: { ...editing.salary, tdsDeduction: Number(e.target.value) },
                      })
                    }
                  />
                </div>
              </div>

              <div className="grid-4">
                <div className="field">
                  <label>Date of Birth</label>
                  <input
                    type="date"
                    className="input"
                    value={editing.dob || ''}
                    onChange={(e) => setEditing({ ...editing, dob: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Probation (Months)</label>
                  <input
                    type="number"
                    className="input"
                    value={editing.probationMonths ?? 3}
                    onChange={(e) => setEditing({ ...editing, probationMonths: Number(e.target.value) })}
                  />
                </div>
                <div className="field">
                  <label>Notice Period (Days)</label>
                  <input
                    type="number"
                    className="input"
                    value={editing.noticePeriodDays ?? 30}
                    onChange={(e) => setEditing({ ...editing, noticePeriodDays: Number(e.target.value) })}
                  />
                </div>
                <div className="field">
                  <label>Incentive Rule</label>
                  <input
                    className="input"
                    value={editing.incentive || ''}
                    onChange={(e) => setEditing({ ...editing, incentive: e.target.value })}
                  />
                </div>
              </div>

              <div className="field">
                <label>Assigned Monthly Target (Optional)</label>
                <input
                  className="input"
                  value={editing.target || ''}
                  onChange={(e) => setEditing({ ...editing, target: e.target.value })}
                />
              </div>

              <div className="grid-4">
                <div className="field">
                  <label>Employment Status</label>
                  <select
                    className="select"
                    value={editing.employmentStatus}
                    onChange={(e) => setEditing({ ...editing, employmentStatus: e.target.value })}
                  >
                    <option value="active">Active</option>
                    <option value="probation">Probation</option>
                    <option value="on_leave">On Leave</option>
                    <option value="resigned">Resigned</option>
                    <option value="terminated">Terminated</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
                <div className="field">
                  <label>Authorized Signatory *</label>
                  <input
                    className="input"
                    required
                    value={editing.authorizedSignatory}
                    onChange={(e) => setEditing({ ...editing, authorizedSignatory: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Emergency Contact</label>
                  <input
                    className="input"
                    value={editing.emergencyContact || ''}
                    onChange={(e) => setEditing({ ...editing, emergencyContact: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>ID Card Expiry Date</label>
                  <input
                    type="date"
                    className="input"
                    value={editing.idExpiryDate || ''}
                    onChange={(e) => setEditing({ ...editing, idExpiryDate: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Work Location</label>
                  <input
                    className="input"
                    placeholder="e.g. Siwan, Bihar"
                    value={editing.workLocation || ''}
                    onChange={(e) => setEditing({ ...editing, workLocation: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Blood Group</label>
                  <select
                    className="select"
                    value={editing.bloodGroup || ''}
                    onChange={(e) => setEditing({ ...editing, bloodGroup: e.target.value })}
                  >
                    <option value="">-- Select --</option>
                    <option value="A+">A+</option>
                    <option value="A-">A-</option>
                    <option value="B+">B+</option>
                    <option value="B-">B-</option>
                    <option value="O+">O+</option>
                    <option value="O-">O-</option>
                    <option value="AB+">AB+</option>
                    <option value="AB-">AB-</option>
                  </select>
                </div>
              </div>

              <div
                style={{
                  marginBottom: 14,
                  padding: 10,
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: 8,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  flexWrap: 'wrap',
                }}
              >
                {(pendingPhotoPreview || editing.photoUrl) ? (
                  <img
                    src={pendingPhotoPreview || editing.photoUrl}
                    alt="Employee"
                    style={{ width: 52, height: 60, objectFit: 'cover', borderRadius: 6, border: '1px solid #cbd5e1' }}
                  />
                ) : (
                  <div
                    style={{
                      width: 52,
                      height: 60,
                      borderRadius: 6,
                      background: '#e2e8f0',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 10,
                      fontWeight: 700,
                      color: '#64748b',
                    }}
                  >
                    PHOTO
                  </div>
                )}
                <div>
                  <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer' }}>
                    <Upload size={14} /> {editing._id ? 'Upload / Change Photo' : 'Upload Employee Photo'}
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        if (editing._id) {
                          handlePhotoUpload(editing._id, file);
                        } else {
                          setPendingPhotoFile(file);
                          setPendingPhotoPreview(URL.createObjectURL(file));
                        }
                      }}
                    />
                  </label>
                  <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 4 }}>
                    PNG / JPG / WEBP (Used on Employee ID Card &amp; QR Verification)
                  </div>
                </div>
                {(pendingSignPreview || editing.signatureUrl) && (
                  <img
                    src={pendingSignPreview || editing.signatureUrl}
                    alt="Employee Signature"
                    style={{ height: 36, maxWidth: 90, objectFit: 'contain', background: '#fff', borderRadius: 4, border: '1px solid #cbd5e1', padding: 2 }}
                  />
                )}
                <div>
                  <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer' }}>
                    <Upload size={14} /> {editing._id ? 'Upload Signature' : 'Employee Signature'}
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        if (editing._id) {
                          handleSignatureUpload(editing._id, file);
                        } else {
                          setPendingSignFile(file);
                          setPendingSignPreview(URL.createObjectURL(file));
                        }
                      }}
                    />
                  </label>
                </div>
              </div>

              <button type="submit" className="btn btn-primary">
                Save Employee Record
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
