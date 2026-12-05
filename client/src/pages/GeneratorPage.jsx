import React, { useEffect, useState } from 'react';
import { Download, Eye, FileCheck, Mail, MessageCircle, Plus, Upload } from 'lucide-react';
import { apiRequest, downloadBlobWithAuth, downloadPdfWithAuth } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { SeoHead } from '../components/SeoHead.jsx';
import { DocumentPreviewCanvas } from '../components/DocumentPreviewCanvas.jsx';

const DOC_TYPE_OPTIONS = [
  { value: 'offer_letter', label: 'Offer Letter' },
  { value: 'appointment_letter', label: 'Appointment Letter' },
  { value: 'salary_slip', label: 'Salary Slip' },
  { value: 'employee_id_card', label: 'Employee ID Card (Front & Back + QR)' },
  { value: 'visiting_card', label: 'Visiting Card (Front & Back)' },
  { value: 'experience_letter', label: 'Experience Letter' },
  { value: 'relieving_letter', label: 'Relieving Letter' },
  { value: 'termination_letter', label: 'Termination Letter' },
];

export default function GeneratorPage() {
  const { activeCompany, activeCompanyId } = useAuth();
  const [documentType, setDocumentType] = useState('offer_letter');
  const [profiles, setProfiles] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [jobProfileId, setJobProfileId] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [templateId, setTemplateId] = useState('');
  const [overrides, setOverrides] = useState({});
  const [salaryInput, setSalaryInput] = useState({
    payMonth: new Date().toISOString().slice(0, 7),
    totalDays: 26,
    presentDays: 26,
    paidLeaveDays: 0,
    overtimeAmount: 0,
    incentiveAmount: 0,
    bonusAmount: 0,
    advanceDeduction: 0,
    otherDeduction: 0,
    remarks: '',
  });
  const [importedRows, setImportedRows] = useState([]);
  const [previewHtml, setPreviewHtml] = useState('');
  const [previewFormat, setPreviewFormat] = useState('A4');
  const [previewDocNo, setPreviewDocNo] = useState('');
  const [salaryCalc, setSalaryCalc] = useState(null);
  const [issuedDoc, setIssuedDoc] = useState(null);
  const [quickEmpOpen, setQuickEmpOpen] = useState(false);
  const [quickPhotoFile, setQuickPhotoFile] = useState(null);
  const [quickPhotoPreview, setQuickPhotoPreview] = useState('');
  const [quickEmp, setQuickEmp] = useState({
    employeeId: '',
    fullName: '',
    fatherOrGuardianName: '',
    residentialAddress: '',
    mobile: '',
    email: '',
    designation: '',
    department: '',
    monthlyGross: 20000,
    joiningDate: new Date().toISOString().slice(0, 10),
  });
  const [sendModal, setSendModal] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const loadContextData = async () => {
    if (!activeCompanyId) return;
    const [pRes, eRes, tRes] = await Promise.all([
      apiRequest(`/job-profiles?companyId=${activeCompanyId}&activeOnly=true`),
      apiRequest(`/employees?companyId=${activeCompanyId}`),
      apiRequest(`/templates?companyId=${activeCompanyId}`),
    ]);
    const pList = pRes.jobProfiles || [];
    const eList = eRes.employees || [];
    const tList = tRes.templates || [];
    setProfiles(pList);
    setEmployees(eList);
    setTemplates(tList);
    if (!employeeId && eList[0]) {
      const firstEmp = eList[0];
      setEmployeeId(firstEmp._id);
      setJobProfileId(firstEmp.jobProfileId || pList[0]?._id || '');
      setOverrides({
        designation: firstEmp.designation,
        department: firstEmp.department,
        monthlyGross: firstEmp.salary?.monthlyGross || 0,
        workingHours: '',
        probationMonths: firstEmp.probationMonths ?? 3,
        noticePeriodDays: firstEmp.noticePeriodDays ?? 30,
        target: firstEmp.target || '',
        incentive: firstEmp.incentive || '',
        customBody: '',
      });
    }
  };

  useEffect(() => {
    setIssuedDoc(null);
    setPreviewHtml('');
    setEmployeeId('');
    setImportedRows([]);
    loadContextData().catch(() => {});
  }, [activeCompanyId]);

  useEffect(() => {
    const matching =
      templates.find((t) => t.documentType === documentType && t.jobProfileId === jobProfileId && t.isActive) ||
      templates.find((t) => t.documentType === documentType && t.isActive);
    setTemplateId(matching?._id || '');
  }, [documentType, jobProfileId, templates]);

  const handleEmployeeChange = (id) => {
    setEmployeeId(id);
    const emp = employees.find((e) => e._id === id);
    if (emp) {
      if (emp.jobProfileId) setJobProfileId(emp.jobProfileId);
      setOverrides({
        designation: emp.designation,
        department: emp.department,
        monthlyGross: emp.salary?.monthlyGross || 0,
        workingHours: '',
        probationMonths: emp.probationMonths ?? 3,
        noticePeriodDays: emp.noticePeriodDays ?? 30,
        target: emp.target || '',
        incentive: emp.incentive || '',
        customBody: '',
      });
    }
  };

  const handleQuickCreateEmployee = async (e) => {
    e.preventDefault();
    setErr('');
    try {
      const selectedProf = profiles.find((p) => p._id === jobProfileId);
      const res = await apiRequest('/employees', {
        method: 'POST',
        body: {
          companyId: activeCompanyId,
          employeeId: quickEmp.employeeId.toUpperCase(),
          fullName: quickEmp.fullName,
          fatherOrGuardianName: quickEmp.fatherOrGuardianName,
          residentialAddress: quickEmp.residentialAddress,
          mobile: quickEmp.mobile,
          email: quickEmp.email,
          department: quickEmp.department || selectedProf?.department || 'Operations',
          designation: quickEmp.designation || selectedProf?.title || 'Executive',
          jobProfileId: jobProfileId || null,
          joiningDate: quickEmp.joiningDate,
          authorizedSignatory: activeCompany?.assets?.signatoryName || 'Authorized Signatory',
          salary: {
            monthlyGross: Number(quickEmp.monthlyGross || 0),
            basic: Math.round(Number(quickEmp.monthlyGross || 0) * 0.5),
            hra: Math.round(Number(quickEmp.monthlyGross || 0) * 0.2),
            conveyance: Math.round(Number(quickEmp.monthlyGross || 0) * 0.1),
            specialAllowance: Math.round(Number(quickEmp.monthlyGross || 0) * 0.2),
          },
        },
      });
      if (quickPhotoFile && res.employee?._id) {
        const fd = new FormData();
        fd.append('photo', quickPhotoFile);
        await apiRequest(`/employees/${res.employee._id}/photo`, { method: 'POST', body: fd });
      }
      await loadContextData();
      setEmployeeId(res.employee._id);
      setQuickEmpOpen(false);
      setQuickPhotoFile(null);
      setQuickPhotoPreview('');
      setMsg(`Created employee ${res.employee.fullName} (${res.employee.employeeId}) and selected for generation.`);
    } catch (error) {
      setErr(error.message);
    }
  };

  const runPreview = async () => {
    if (!activeCompanyId || !employeeId) {
      setErr('Please select or create an employee first.');
      return;
    }
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      const res = await apiRequest('/documents/preview', {
        method: 'POST',
        body: {
          companyId: activeCompanyId,
          documentType,
          jobProfileId: jobProfileId || null,
          templateId: templateId || null,
          employeeId,
          overrides,
          salaryInput,
        },
      });
      setPreviewHtml(res.html);
      setPreviewFormat(res.pageFormat || 'A4');
      setPreviewDocNo(res.previewDocumentNumber);
      setSalaryCalc(res.salarySlip);
    } catch (error) {
      setErr(error.message);
    } finally {
      setBusy(false);
    }
  };

  const handleIssuePdf = async () => {
    if (!activeCompanyId || !employeeId) return;
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      const res = await apiRequest('/documents/issue', {
        method: 'POST',
        body: {
          companyId: activeCompanyId,
          documentType,
          jobProfileId: jobProfileId || null,
          templateId: templateId || null,
          employeeId,
          overrides,
          salaryInput,
        },
      });
      setIssuedDoc(res.document);
      setPreviewHtml(res.document.snapshot.renderedHtml);
      setPreviewFormat(res.document.snapshot.pageFormat || 'A4');
      setMsg(`Issued & saved immutable PDF: ${res.document.documentNumber}`);
    } catch (error) {
      setErr(error.message);
    } finally {
      setBusy(false);
    }
  };

  const handleAttendanceImport = async (file) => {
    if (!file || !activeCompanyId) return;
    setErr('');
    setMsg('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('companyId', activeCompanyId);
      const res = await apiRequest('/salary/import-attendance', {
        method: 'POST',
        body: fd,
      });
      setImportedRows(res.matched || []);
      const currentEmpMatch = (res.matched || []).find((m) => m.employee._id === employeeId) || res.matched?.[0];
      if (currentEmpMatch) {
        setEmployeeId(currentEmpMatch.employee._id);
        setSalaryInput((prev) => ({
          ...prev,
          ...currentEmpMatch.attendanceRow,
        }));
        setMsg(
          `Imported attendance file (${res.matchedCount} matched, ${res.unmatchedCount} unmatched). Loaded ${currentEmpMatch.employee.fullName}.`
        );
      } else {
        setMsg(`Parsed ${res.totalRows} rows, but no Employee ID matched ${activeCompany?.code}.`);
      }
    } catch (error) {
      setErr(error.message);
    }
  };

  const openEmailComposer = () => {
    if (!issuedDoc) return;
    setSendModal({
      channel: 'email',
      recipient: issuedDoc.snapshot?.employee?.email || '',
      subject: `${issuedDoc.documentType.replace(/_/g, ' ').toUpperCase()} - ${activeCompany?.name} (${issuedDoc.documentNumber})`,
      message: `Dear ${issuedDoc.snapshot?.employee?.fullName},\n\nPlease find attached your ${issuedDoc.documentType.replace(/_/g, ' ')} (Ref: ${issuedDoc.documentNumber}) issued by ${activeCompany?.legalName}.\n\nRegards,\nHR Department`,
    });
  };

  const openWhatsAppComposer = () => {
    if (!issuedDoc) return;
    setSendModal({
      channel: 'whatsapp',
      recipient: issuedDoc.snapshot?.employee?.mobile || '',
      message: `Hello ${issuedDoc.snapshot?.employee?.fullName}, your ${issuedDoc.documentType.replace(/_/g, ' ')} (Ref: ${issuedDoc.documentNumber}) from ${activeCompany?.legalName} is ready. Please check the attached PDF.`,
    });
  };

  const handleDispatchMessage = async (e) => {
    e.preventDefault();
    if (!issuedDoc || !sendModal) return;
    setErr('');
    try {
      if (sendModal.channel === 'email') {
        const res = await apiRequest(`/documents/${issuedDoc._id}/email`, {
          method: 'POST',
          body: {
            recipientEmail: sendModal.recipient,
            subject: sendModal.subject,
            messageBody: sendModal.message,
          },
        });
        setMsg(`Email status: ${res.result.status} — ${res.result.providerResponse}`);
      } else {
        const res = await apiRequest(`/documents/${issuedDoc._id}/whatsapp`, {
          method: 'POST',
          body: {
            recipientPhone: sendModal.recipient,
            customMessage: sendModal.message,
          },
        });
        if (res.result.shareUrl) {
          window.open(res.result.shareUrl, '_blank', 'noopener,noreferrer');
        }
        setMsg(`WhatsApp (${res.result.channel}): ${res.result.status} — ${res.result.providerResponse}`);
      }
      setSendModal(null);
    } catch (error) {
      setErr(error.message);
    }
  };

  return (
    <div>
      <SeoHead title="Document Generator & PDF Preview | Multi-Company HR" noIndex={true} canonicalPath="/app/generator" />

      <div className="card-header">
        <div>
          <h1 style={{ margin: 0, fontSize: 20 }}>HR Document Generator &amp; Live Print Preview</h1>
          <p style={{ margin: '2px 0 0', fontSize: 12.5, color: '#64748b' }}>
            Active Company: <strong>{activeCompany?.legalName}</strong> • Preview matches final print-ready PDF output.
          </p>
        </div>
      </div>

      {msg && <div className="alert alert-success">{msg}</div>}
      {err && <div className="alert alert-error">{err}</div>}

      <div className="split-generator">
        <div className="card">
          <h2 className="card-title" style={{ marginBottom: 12 }}>1. Configure Document</h2>

          <div className="field">
            <label>Document Type</label>
            <select className="select" value={documentType} onChange={(e) => setDocumentType(e.target.value)}>
              {DOC_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label>Job Profile (Auto-loads Role Clauses)</label>
            <select className="select" value={jobProfileId} onChange={(e) => setJobProfileId(e.target.value)}>
              <option value="">-- Optional / Use Employee Default --</option>
              {profiles.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.title} ({p.department})
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label>Employee ({employees.length} in {activeCompany?.code})</label>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                style={{ padding: '2px 8px', fontSize: 11.5 }}
                onClick={() => setQuickEmpOpen(true)}
              >
                <Plus size={12} /> Quick Create Employee
              </button>
            </div>
            <select className="select" value={employeeId} onChange={(e) => handleEmployeeChange(e.target.value)}>
              <option value="">-- Select Employee --</option>
              {employees.map((e) => (
                <option key={e._id} value={e._id}>
                  {e.employeeId} - {e.fullName} ({e.designation})
                </option>
              ))}
            </select>
          </div>

          <div className="grid-2">
            <div className="field">
              <label>Designation Override</label>
              <input
                className="input"
                value={overrides.designation || ''}
                onChange={(e) => setOverrides({ ...overrides, designation: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Monthly Gross Override (₹)</label>
              <input
                type="number"
                className="input"
                value={overrides.monthlyGross ?? ''}
                onChange={(e) => setOverrides({ ...overrides, monthlyGross: Number(e.target.value) })}
              />
            </div>
            <div className="field">
              <label>Working Hours Override</label>
              <input
                className="input"
                placeholder="Use profile default"
                value={overrides.workingHours || ''}
                onChange={(e) => setOverrides({ ...overrides, workingHours: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Notice Period Override (Days)</label>
              <input
                type="number"
                className="input"
                value={overrides.noticePeriodDays ?? ''}
                onChange={(e) => setOverrides({ ...overrides, noticePeriodDays: Number(e.target.value) })}
              />
            </div>
          </div>

          {documentType !== 'salary_slip' && documentType !== 'employee_id_card' && documentType !== 'visiting_card' && (
            <div className="field">
              <label>Additional Terms / Note (Optional)</label>
              <textarea
                className="textarea"
                rows={2}
                placeholder="Optional extra terms appended below standard template wording..."
                value={overrides.customBody || ''}
                onChange={(e) => setOverrides({ ...overrides, customBody: e.target.value })}
              />
            </div>
          )}

          {documentType === 'salary_slip' && (
            <div style={{ padding: 12, background: '#f8fafc', borderRadius: 8, border: '1px solid #cbd5e1', marginBottom: 12 }}>
              <div className="card-header" style={{ marginBottom: 8 }}>
                <strong style={{ fontSize: 13 }}>Monthly Attendance &amp; Payroll Values</strong>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() =>
                      downloadBlobWithAuth(`/salary/attendance-template?companyId=${activeCompanyId}`, {
                        filename: `${activeCompany?.code || 'HR'}-attendance-template.csv`,
                      })
                    }
                  >
                    <Download size={13} /> Sample CSV
                  </button>
                  <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer' }}>
                    <Upload size={13} /> Import CSV/Excel
                    <input
                      type="file"
                      accept=".csv,.xlsx,.xls"
                      hidden
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        handleAttendanceImport(f);
                      }}
                    />
                  </label>
                </div>
              </div>
              <div className="grid-3">
                <div className="field">
                  <label>Pay Month</label>
                  <input
                    type="month"
                    className="input"
                    value={salaryInput.payMonth}
                    onChange={(e) => setSalaryInput({ ...salaryInput, payMonth: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Working Days</label>
                  <input
                    type="number"
                    className="input"
                    value={salaryInput.totalDays}
                    onChange={(e) => setSalaryInput({ ...salaryInput, totalDays: Number(e.target.value) })}
                  />
                </div>
                <div className="field">
                  <label>Present Days</label>
                  <input
                    type="number"
                    className="input"
                    value={salaryInput.presentDays}
                    onChange={(e) => setSalaryInput({ ...salaryInput, presentDays: Number(e.target.value) })}
                  />
                </div>
                <div className="field">
                  <label>Paid Leave</label>
                  <input
                    type="number"
                    className="input"
                    value={salaryInput.paidLeaveDays}
                    onChange={(e) => setSalaryInput({ ...salaryInput, paidLeaveDays: Number(e.target.value) })}
                  />
                </div>
                <div className="field">
                  <label>Incentive (₹)</label>
                  <input
                    type="number"
                    className="input"
                    value={salaryInput.incentiveAmount}
                    onChange={(e) => setSalaryInput({ ...salaryInput, incentiveAmount: Number(e.target.value) })}
                  />
                </div>
                <div className="field">
                  <label>Advance Ded. (₹)</label>
                  <input
                    type="number"
                    className="input"
                    value={salaryInput.advanceDeduction}
                    onChange={(e) => setSalaryInput({ ...salaryInput, advanceDeduction: Number(e.target.value) })}
                  />
                </div>
              </div>
              {importedRows.length > 0 && (
                <div style={{ marginTop: 10, padding: 10, background: '#ffffff', borderRadius: 7, border: '1px solid #cbd5e1', fontSize: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
                    <strong>Imported Matched Rows ({importedRows.length})</strong>
                    <button
                      type="button"
                      className="btn btn-success btn-sm"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        setErr('');
                        setMsg('');
                        try {
                          await downloadBlobWithAuth('/salary/bulk-generate-zip', {
                            method: 'POST',
                            body: { companyId: activeCompanyId, rows: importedRows },
                            filename: `${activeCompany?.code || 'HR'}-Salary-Slips-${salaryInput.payMonth}.zip`,
                          });
                          setMsg(`Generated & downloaded ${importedRows.length} Salary Slip PDFs in ZIP!`);
                        } catch (error) {
                          setErr(error.message);
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      <Download size={13} /> Generate All Slips (ZIP)
                    </button>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {importedRows.map((m) => (
                      <button
                        type="button"
                        key={m.employee._id}
                        className={`btn btn-sm ${m.employee._id === employeeId ? 'btn-primary' : 'btn-outline'}`}
                        onClick={() => {
                          setEmployeeId(m.employee._id);
                          setSalaryInput((prev) => ({ ...prev, ...m.attendanceRow }));
                        }}
                      >
                        {m.employee.employeeId} ({m.attendanceRow.presentDays}d)
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {salaryCalc && (
                <div style={{ fontSize: 12.5, fontWeight: 700, color: '#065f46', marginTop: 6 }}>
                  Verified Net Pay: ₹{salaryCalc.netPay.toLocaleString('en-IN')} (Gross ₹
                  {salaryCalc.grossEarnings.toLocaleString('en-IN')} - Ded ₹
                  {salaryCalc.totalDeductions.toLocaleString('en-IN')})
                </div>
              )}
            </div>
          )}

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
            <button type="button" className="btn btn-outline" onClick={runPreview} disabled={busy}>
              <Eye size={15} /> {busy ? 'Rendering...' : 'Render Preview'}
            </button>
            <button type="button" className="btn btn-primary" onClick={handleIssuePdf} disabled={busy}>
              <FileCheck size={15} /> {busy ? 'Generating PDF...' : 'Issue & Save PDF'}
            </button>
          </div>

          {issuedDoc && (
            <div
              style={{
                marginTop: 16,
                padding: 12,
                background: '#ecfdf5',
                border: '1px solid #a7f3d0',
                borderRadius: 8,
              }}
            >
              <div style={{ fontWeight: 700, color: '#065f46', marginBottom: 8 }}>
                Issued: {issuedDoc.documentNumber}
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-success btn-sm"
                  onClick={() =>
                    downloadPdfWithAuth(
                      issuedDoc._id,
                      `${issuedDoc.documentNumber.replace(/[/\\]/g, '_')}.pdf`
                    )
                  }
                >
                  <Download size={14} /> Download PDF
                </button>
                <button type="button" className="btn btn-outline btn-sm" onClick={openEmailComposer}>
                  <Mail size={14} /> Send Email
                </button>
                <button type="button" className="btn btn-outline btn-sm" onClick={openWhatsAppComposer}>
                  <MessageCircle size={14} /> Send WhatsApp
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              2. Live Print-Exact Preview {previewDocNo ? `(${previewDocNo})` : ''}
            </h2>
          </div>
          {previewHtml ? (
            <DocumentPreviewCanvas
              html={previewHtml}
              pageFormat={previewFormat}
              title={`Live Print-Exact Preview ${previewDocNo ? `(${previewDocNo})` : ''}`}
            />
          ) : (
            <div
              style={{
                minHeight: 520,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#64748b',
                border: '1px dashed #cbd5e1',
                borderRadius: 8,
                padding: 24,
                textAlign: 'center',
              }}
            >
              Select Document Type, Job Profile, and Employee on the left, then click <strong>Render Preview</strong> or{' '}
              <strong>Issue &amp; Save PDF</strong>.
            </div>
          )}
        </div>
      </div>

      {quickEmpOpen && (
        <div className="modal-backdrop">
          <div className="modal-box" style={{ maxWidth: 640 }}>
            <div className="card-header">
              <h2 className="card-title">Quick Create Employee ({activeCompany?.code})</h2>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setQuickEmpOpen(false)}>
                Close
              </button>
            </div>
            <form onSubmit={handleQuickCreateEmployee}>
              <div className="grid-2">
                <div className="field">
                  <label>Employee ID *</label>
                  <input className="input" required placeholder={`${activeCompany?.code}-EMP-005`} value={quickEmp.employeeId} onChange={(e) => setQuickEmp({ ...quickEmp, employeeId: e.target.value })} />
                </div>
                <div className="field">
                  <label>Full Name *</label>
                  <input className="input" required value={quickEmp.fullName} onChange={(e) => setQuickEmp({ ...quickEmp, fullName: e.target.value })} />
                </div>
                <div className="field">
                  <label>Father / Guardian Name *</label>
                  <input className="input" required value={quickEmp.fatherOrGuardianName} onChange={(e) => setQuickEmp({ ...quickEmp, fatherOrGuardianName: e.target.value })} />
                </div>
                <div className="field">
                  <label>Mobile *</label>
                  <input className="input" required value={quickEmp.mobile} onChange={(e) => setQuickEmp({ ...quickEmp, mobile: e.target.value })} />
                </div>
                <div className="field">
                  <label>Email *</label>
                  <input className="input" type="email" required value={quickEmp.email} onChange={(e) => setQuickEmp({ ...quickEmp, email: e.target.value })} />
                </div>
                <div className="field">
                  <label>Monthly Gross (₹) *</label>
                  <input className="input" type="number" required value={quickEmp.monthlyGross} onChange={(e) => setQuickEmp({ ...quickEmp, monthlyGross: Number(e.target.value) })} />
                </div>
                <div className="field">
                  <label>Designation</label>
                  <input className="input" value={quickEmp.designation} onChange={(e) => setQuickEmp({ ...quickEmp, designation: e.target.value })} />
                </div>
                <div className="field">
                  <label>Joining Date *</label>
                  <input className="input" type="date" required value={quickEmp.joiningDate} onChange={(e) => setQuickEmp({ ...quickEmp, joiningDate: e.target.value })} />
                </div>
              </div>
              <div className="field">
                <label>Residential Address *</label>
                <input className="input" required value={quickEmp.residentialAddress} onChange={(e) => setQuickEmp({ ...quickEmp, residentialAddress: e.target.value })} />
              </div>
              <div style={{ marginBottom: 14, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                {quickPhotoPreview && (
                  <img
                    src={quickPhotoPreview}
                    alt="Employee preview"
                    style={{ width: 48, height: 56, objectFit: 'cover', borderRadius: 6, border: '1px solid #cbd5e1' }}
                  />
                )}
                <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer' }}>
                  <Upload size={14} /> Upload Employee Photo
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setQuickPhotoFile(file);
                      setQuickPhotoPreview(URL.createObjectURL(file));
                    }}
                  />
                </label>
              </div>
              <button type="submit" className="btn btn-primary">
                Save &amp; Select Employee
              </button>
            </form>
          </div>
        </div>
      )}

      {sendModal && (
        <div className="modal-backdrop">
          <div className="modal-box" style={{ maxWidth: 560 }}>
            <div className="card-header">
              <h2 className="card-title">
                {sendModal.channel === 'email' ? 'Send Document via Email' : 'Share Document via WhatsApp'}
              </h2>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setSendModal(null)}>
                Close
              </button>
            </div>
            <form onSubmit={handleDispatchMessage}>
              <div className="field">
                <label>{sendModal.channel === 'email' ? 'Recipient Email' : 'Recipient WhatsApp Number'}</label>
                <input
                  className="input"
                  required
                  value={sendModal.recipient}
                  onChange={(e) => setSendModal({ ...sendModal, recipient: e.target.value })}
                />
              </div>
              {sendModal.channel === 'email' && (
                <div className="field">
                  <label>Subject</label>
                  <input
                    className="input"
                    required
                    value={sendModal.subject}
                    onChange={(e) => setSendModal({ ...sendModal, subject: e.target.value })}
                  />
                </div>
              )}
              <div className="field">
                <label>Editable Message Template</label>
                <textarea
                  className="textarea"
                  rows={4}
                  required
                  value={sendModal.message}
                  onChange={(e) => setSendModal({ ...sendModal, message: e.target.value })}
                />
              </div>
              <button type="submit" className="btn btn-primary">
                {sendModal.channel === 'email' ? 'Send Email with PDF' : 'Dispatch WhatsApp'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
