const API_BASE = '/api';

export function getStoredToken() {
  return localStorage.getItem('hr_auth_token') || '';
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem('hr_auth_token', token);
  } else {
    localStorage.removeItem('hr_auth_token');
  }
}

export async function apiRequest(path, options = {}) {
  const token = getStoredToken();
  const isFormData = options.body instanceof FormData;
  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    body: isFormData
      ? options.body
      : options.body && typeof options.body !== 'string'
      ? JSON.stringify(options.body)
      : options.body,
  });

  if (res.status === 401) {
    setStoredToken('');
  }

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : await res.text();

  if (!res.ok) {
    const err = new Error(data?.error || `Request failed with status ${res.status}`);
    err.status = res.status;
    err.code = data?.code;
    throw err;
  }

  return data;
}

export async function downloadPdfWithAuth(documentId, filename, logDownload = true) {
  return downloadBlobWithAuth(
    `/documents/${documentId}/pdf${logDownload ? '?logDownload=true' : ''}`,
    { filename: filename || `document-${documentId}.pdf` }
  );
}

export async function downloadBlobWithAuth(urlPath, { method = 'GET', body, filename } = {}) {
  const token = getStoredToken();
  const headers = {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(body ? { 'Content-Type': 'application/json' } : {}),
  };
  const res = await fetch(`${API_BASE}${urlPath}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    let msg = 'Failed to download file.';
    try {
      msg = JSON.parse(errText)?.error || msg;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename || 'download';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
