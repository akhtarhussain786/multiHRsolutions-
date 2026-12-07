import React, { useEffect, useState } from 'react';
import { CreditCard, Download, Eye, Layers, QrCode, Save } from 'lucide-react';
import { apiRequest, downloadBlobWithAuth, downloadPdfWithAuth } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { SeoHead } from '../components/SeoHead.jsx';
import { DocumentPreviewCanvas } from '../components/DocumentPreviewCanvas.jsx';

export default function CardsDesignerPage() {
  const { activeCompany, activeCompanyId, refreshCompanies } = useAuth();
  const [mode, setMode] = useState('single'); // 'single' | 'sheet'
  const [cardType, setCardType] = useState('employee_id_card');
  const [employees, setEmployees] = useState([]);
  const [employeeId, setEmployeeId] = useState('');
  const [sheetEmpIds, setSheetEmpIds] = useState([]);
  const [sheetSide, setSheetSide] = useState('both');
  const [qrSettings, setQrSettings] = useState({ foreground: '#0f172a', background: '#ffffff', size: 180 });
  const [securityPrefs, setSecurityPrefs] = useState({
    maskEmployeeId: true,
    maskPhone: true,
    maskEmail: true,
    showDepartmentOnVerify: true,
  });
  const [previewHtml, setPreviewHtml] = useState('');
  const [previewFormat, setPreviewFormat] = useState('ID_CARD');
  const [issuedDoc, setIssuedDoc] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!activeCompanyId) return;
    setPreviewHtml('');
    setIssuedDoc(null);
    apiRequest(`/employees?companyId=${activeCompanyId}`)
      .then((res) => {
        const list = res.employees || [];
        setEmployees(list);
        setEmployeeId(list[0]?._id || '');
        setSheetEmpIds(list.map((e) => e._id));
      })
      .catch(() => {});
  }, [activeCompanyId]);

  useEffect(() => {
    if (activeCompany) {
      setQrSettings(activeCompany.qrSettings || { foreground: '#0f172a', background: '#ffffff', size: 180 });
      setSecurityPrefs(
        activeCompany.securityPreferences || {
          maskEmployeeId: true,
          maskPhone: true,
          maskEmail: true,
          showDepartmentOnVerify: true,
        }
      );
    }
  }, [activeCompany]);

  const saveCardSettings = async () => {
    setErr('');
    setMsg('');
    try {
      await apiRequest(`/companies/${activeCompanyId}`, {
        method: 'PUT',
        body: { qrSettings, securityPreferences: securityPrefs },
      });
      await refreshCompanies();
      setMsg('Saved QR appearance and public verification privacy settings.');
    } catch (error) {
      setErr(error.message);
    }
  };

  const handlePreview = async () => {
    if (!employeeId) return;
    setErr('');
    try {
      const res = await apiRequest('/documents/preview', {
        method: 'POST',
        body: { companyId: activeCompanyId, documentType: cardType, employeeId },
      });
      setPreviewHtml(res.html);
      setPreviewFormat(cardType === 'employee_id_card' ? 'ID_CARD' : 'VISITING_CARD');
    } catch (error) {
      setErr(error.message);
    }
  };

  const handleIssue = async () => {
    if (!employeeId) return;
    setErr('');
    setMsg('');
    try {
      const res = await apiRequest('/documents/issue', {
        method: 'POST',
        body: { companyId: activeCompanyId, documentType: cardType, employeeId },
      });
      setIssuedDoc(res.document);
      setPreviewHtml(res.document.snapshot.renderedHtml);
      setPreviewFormat(cardType === 'employee_id_card' ? 'ID_CARD' : 'VISITING_CARD');
      setMsg(`Issued print-ready card PDF: ${res.document.documentNumber}`);
    } catch (error) {
      setErr(error.message);
    }
  };

  const handleSheetPreview = async () => {
    if (sheetEmpIds.length === 0) {
      setErr('Select at least one employee for the A4 print sheet.');
      return;
    }
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      const res = await apiRequest('/documents/cards-sheet/preview', {
        method: 'POST',
        body: { companyId: activeCompanyId, cardType, employeeIds: sheetEmpIds, side: sheetSide },
      });
      setPreviewHtml(res.html);
      setPreviewFormat('A4');
      setMsg(`Prepared A4 print sheet for ${res.cardCount} employee(s).`);
    } catch (error) {
      setErr(error.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSheetDownload = async () => {
    if (sheetEmpIds.length === 0) {
      setErr('Select at least one employee for the A4 print sheet.');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      await downloadBlobWithAuth('/documents/cards-sheet/pdf', {
        method: 'POST',
        body: { companyId: activeCompanyId, cardType, employeeIds: sheetEmpIds, side: sheetSide },
        filename: `${activeCompany?.code || 'HR'}-${cardType}-A4-Sheet.pdf`,
      });
      setMsg('Downloaded A4 Multi-Card Print Sheet PDF.');
    } catch (error) {
      setErr(error.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <SeoHead title="ID & Visiting Card Designer | Multi-Company HR" noIndex={true} canonicalPath="/app/cards" />

      <div className="card-header">
        <div>
          <h1 style={{ margin: 0, fontSize: 20 }}>ID Card &amp; Visiting Card Designer ({activeCompany?.code})</h1>
          <p style={{ margin: '2px 0 0', fontSize: 12.5, color: '#64748b' }}>
            Single CR80/Visiting Card PDFs or Bulk A4 Print Sheets (6 ID cards / 8 Visiting cards per A4 page with cut guides).
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn btn-sm ${mode === 'single' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setMode('single')}
          >
            <CreditCard size={14} /> Single Card
          </button>
          <button
            type="button"
            className={`btn btn-sm ${mode === 'sheet' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setMode('sheet')}
          >
            <Layers size={14} /> A4 Multi-Card Sheet ({cardType === 'employee_id_card' ? '6/Page' : '8/Page'})
          </button>
        </div>
      </div>

      {msg && <div className="alert alert-success">{msg}</div>}
      {err && <div className="alert alert-error">{err}</div>}

      <div className="split-generator">
        <div className="card">
          <h2 className="card-title" style={{ marginBottom: 12 }}>
            <CreditCard size={16} style={{ verticalAlign: 'text-bottom' }} /> Card &amp; QR Configuration
          </h2>

          <div className="field">
            <label>Card Format</label>
            <select className="select" value={cardType} onChange={(e) => setCardType(e.target.value)}>
              <option value="employee_id_card">Employee ID Card (54mm × 85.6mm Vertical + QR)</option>
              <option value="visiting_card">Business Visiting Card (90mm × 54mm)</option>
            </select>
          </div>

          {mode === 'single' ? (
            <>
              <div className="field">
                <label>Select Employee</label>
                <select className="select" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
                  {employees.map((e) => (
                    <option key={e._id} value={e._id}>
                      {e.employeeId} - {e.fullName} ({e.designation})
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
                <button type="button" className="btn btn-outline" onClick={handlePreview}>
                  <Eye size={15} /> Preview Front &amp; Back
                </button>
                <button type="button" className="btn btn-primary" onClick={handleIssue}>
                  <QrCode size={15} /> Issue &amp; Generate Print PDF
                </button>
                {issuedDoc && (
                  <button
                    type="button"
                    className="btn btn-success"
                    onClick={() =>
                      downloadPdfWithAuth(issuedDoc._id, `${issuedDoc.documentNumber.replace(/[/\\]/g, '_')}.pdf`)
                    }
                  >
                    <Download size={15} /> Download Card PDF
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="field">
                <label>Print Sides</label>
                <select className="select" value={sheetSide} onChange={(e) => setSheetSide(e.target.value)}>
                  <option value="both">Front Page + Back Page (Duplex / 2 Pages)</option>
                  <option value="front">Front Sides Only</option>
                  <option value="back">Back Sides Only (QR &amp; Address)</option>
                </select>
              </div>

              <div className="field">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label>Select Employees ({sheetEmpIds.length}/{employees.length})</label>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    style={{ padding: '2px 8px', fontSize: 11.5 }}
                    onClick={() =>
                      setSheetEmpIds(sheetEmpIds.length === employees.length ? [] : employees.map((e) => e._id))
                    }
                  >
                    {sheetEmpIds.length === employees.length ? 'Clear All' : 'Select All'}
                  </button>
                </div>
                <div
                  style={{
                    maxHeight: 190,
                    overflowY: 'auto',
                    border: '1px solid #cbd5e1',
                    borderRadius: 7,
                    padding: 8,
                    display: 'grid',
                    gap: 5,
                  }}
                >
                  {employees.map((e) => (
                    <label key={e._id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5 }}>
                      <input
                        type="checkbox"
                        checked={sheetEmpIds.includes(e._id)}
                        onChange={(ev) => {
                          setSheetEmpIds((prev) =>
                            ev.target.checked ? [...prev, e._id] : prev.filter((id) => id !== e._id)
                          );
                        }}
                      />
                      <span>
                        <strong>{e.employeeId}</strong> — {e.fullName}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
                <button type="button" className="btn btn-outline" disabled={busy} onClick={handleSheetPreview}>
                  <Eye size={15} /> Preview A4 Sheet
                </button>
                <button type="button" className="btn btn-primary" disabled={busy} onClick={handleSheetDownload}>
                  <Download size={15} /> {busy ? 'Generating...' : 'Download A4 Print Sheet PDF'}
                </button>
              </div>
            </>
          )}

          <hr style={{ border: 'none', borderTop: '1px solid #e2e8f0', margin: '16px 0' }} />

          <h3 style={{ fontSize: 14, marginBottom: 10 }}>QR Appearance &amp; Public Verify Privacy</h3>
          <div className="grid-2">
            <div className="field">
              <label>QR Foreground</label>
              <input
                type="color"
                className="input"
                style={{ height: 34, padding: 2 }}
                value={qrSettings.foreground || '#0f172a'}
                onChange={(e) => setQrSettings({ ...qrSettings, foreground: e.target.value })}
              />
            </div>
            <div className="field">
              <label>QR Background</label>
              <input
                type="color"
                className="input"
                style={{ height: 34, padding: 2 }}
                value={qrSettings.background || '#ffffff'}
                onChange={(e) => setQrSettings({ ...qrSettings, background: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gap: 7, marginBottom: 12, fontSize: 13 }}>
            {[
              { key: 'maskEmployeeId', label: 'Mask Employee ID on public QR scan' },
              { key: 'maskPhone', label: 'Mask Mobile Number on public QR scan' },
              { key: 'maskEmail', label: 'Mask Email Address on public QR scan' },
              { key: 'showDepartmentOnVerify', label: 'Show Department on public QR scan' },
            ].map((item) => (
              <label key={item.key} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input
                  type="checkbox"
                  checked={Boolean(securityPrefs[item.key])}
                  onChange={(e) => setSecurityPrefs({ ...securityPrefs, [item.key]: e.target.checked })}
                />
                {item.label}
              </label>
            ))}
          </div>

          <button type="button" className="btn btn-outline btn-sm" onClick={saveCardSettings}>
            <Save size={14} /> Save QR &amp; Privacy Settings
          </button>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              {mode === 'single' ? 'Front & Back Card Preview' : 'A4 Multi-Card Print Sheet Preview'}
            </h2>
          </div>
          {previewHtml ? (
            <DocumentPreviewCanvas
              html={previewHtml}
              pageFormat={previewFormat}
              title={mode === 'single' ? 'Front & Back Card Preview' : 'A4 Multi-Card Print Sheet'}
            />
          ) : (
            <div
              style={{
                minHeight: 420,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#64748b',
                border: '1px dashed #cbd5e1',
                borderRadius: 8,
                padding: 20,
                textAlign: 'center',
              }}
            >
              {mode === 'single'
                ? 'Click Preview Front & Back to inspect CR80 / Visiting Card layout.'
                : 'Select employees on the left and click Preview A4 Sheet to inspect the 8-per-page print layout.'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
