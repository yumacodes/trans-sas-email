export function mailUrl(op, params = {}) {
  return '/api/mail?' + new URLSearchParams({ op, ...params });
}

export async function mailRequest(op, { data, params, signal } = {}) {
  const response = await fetch(mailUrl(op, params), {
    method: data ? 'POST' : 'GET',
    headers: data ? { 'Content-Type': 'application/json' } : undefined,
    body: data ? JSON.stringify(data) : undefined,
    credentials: 'same-origin',
    cache: 'no-store',
    signal,
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && !['login', 'session'].includes(op)) {
      window.dispatchEvent(new Event('webmail-session-expired'));
    }
    const error = new Error(payload.error || 'The mail service is unavailable. Try again.');
    error.status = response.status;
    throw error;
  }
  return payload;
}
