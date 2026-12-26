// الجلسة في كوكي HttpOnly — الـJS مش شايف التوكن. هنا بنقرا كوكي الـCSRF بس (مش سر) ونبعته مع أي طلب بيغيّر بيانات.
export function getCsrf() {
  const m = document.cookie.match(/(?:^|;\s*)mizan_csrf=([^;]+)/);
  return m ? decodeURIComponent(m[1]) : '';
}

export async function api(path, { method = 'GET', body } = {}) {
  const mutating = method !== 'GET' && method !== 'HEAD';
  const res = await fetch(`/api${path}`, {
    method,
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...(mutating ? { 'X-CSRF-Token': getCsrf() } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || 'حصل خطأ، جرّب تاني');
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export function formatDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  return d.toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

export function formatShort(value) {
  if (!value) return '—';
  const d = new Date(value);
  return d.toLocaleDateString('ar-EG', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function daysUntil(value) {
  if (!value) return null;
  return Math.ceil((new Date(value).getTime() - Date.now()) / (24 * 3600 * 1000));
}

export function money(n) {
  return new Intl.NumberFormat('ar-EG').format(n || 0);
}
