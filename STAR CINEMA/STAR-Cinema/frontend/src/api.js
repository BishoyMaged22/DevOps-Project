const tokenKey = 'starCinemaToken';

export function setSession(token) {
  if (token) localStorage.setItem(tokenKey, token);
  else {
    localStorage.removeItem(tokenKey);
    localStorage.removeItem('starCinemaUser');
  }
}

export function hasSession() {
  return Boolean(localStorage.getItem(tokenKey));
}

export function loginUrl() {
  return '/login?next=' + encodeURIComponent(location.pathname + location.search + location.hash);
}

export function nextPage() {
  const next = new URLSearchParams(location.search).get('next');
  if (!next) return '/#movies';
  try {
    const url = new URL(next, location.origin);
    if (url.origin === location.origin) return url.href;
  } catch {
    /* An invalid return address goes to the catalogue. */
  }
  return '/#movies';
}

export async function api(path, { method = 'GET', body, auth = false, signal } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth && hasSession()) headers.Authorization = 'Bearer ' + localStorage.getItem(tokenKey);
  const response = await fetch('/api' + path, {
    method,
    headers,
    signal,
    body: JSON.stringify(body),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && auth) {
      setSession(null);
      window.dispatchEvent(new Event('cinema-session-expired'));
    }
    const error = new Error(result.error || 'The cinema service is unavailable. Please try again.');
    error.status = response.status;
    throw error;
  }
  return result;
}

export const formatTime = (value) =>
  new Date(value).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
export const money = (value) =>
  new Intl.NumberFormat('en-EG', {
    style: 'currency',
    currency: 'EGP',
  }).format(value);
