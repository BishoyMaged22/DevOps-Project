import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { api, hasSession, loginUrl, money, nextPage, setSession } from '../src/api.js';

const storage = new Map();
globalThis.localStorage = {
  getItem(key) { return storage.has(key) ? storage.get(key) : null; },
  setItem(key, value) { storage.set(key, String(value)); },
  removeItem(key) { storage.delete(key); },
};

globalThis.location = {
  pathname: '/booking',
  search: '?movieId=12',
  hash: '#seats',
  origin: 'http://localhost:3000',
};

let dispatchedEvents = [];
globalThis.window = {
  dispatchEvent(event) { dispatchedEvents.push(event.type); },
};

beforeEach(() => {
  storage.clear();
  dispatchedEvents = [];
  location.pathname = '/booking';
  location.search = '?movieId=12';
  location.hash = '#seats';
});

test('stores and clears the login session', () => {
  setSession('jwt-test-token');
  assert.equal(hasSession(), true);
  assert.equal(localStorage.getItem('starCinemaToken'), 'jwt-test-token');
  setSession(null);
  assert.equal(hasSession(), false);
  assert.equal(localStorage.getItem('starCinemaUser'), null);
});

test('builds a login URL that preserves the requested page', () => {
  assert.equal(loginUrl(), '/login?next=%2Fbooking%3FmovieId%3D12%23seats');
});

test('allows a same-origin return URL', () => {
  location.search = '?next=%2Fbooking%3FmovieId%3D12';
  assert.equal(nextPage(), 'http://localhost:3000/booking?movieId=12');
});

test('blocks an external return URL', () => {
  location.search = '?next=https%3A%2F%2Fevil.example';
  assert.equal(nextPage(), '/#movies');
});

test('formats ticket prices as Egyptian pounds', () => {
  assert.match(money(100), /100/);
  assert.match(money(100), /EGP|ج\.م/);
});

test('sends JSON and bearer authentication headers', async () => {
  setSession('jwt-test-token');
  const originalFetch = globalThis.fetch;
  let captured;
  globalThis.fetch = async (url, options) => {
    captured = { url, options };
    return { ok: true, status: 200, json: async () => ({ success: true }) };
  };
  try {
    const result = await api('/bookings', { method: 'POST', auth: true, body: { showtimeId: 7, seatCodes: ['A1'] } });
    assert.deepEqual(result, { success: true });
    assert.equal(captured.url, '/api/bookings');
    assert.equal(captured.options.headers.Authorization, 'Bearer jwt-test-token');
    assert.equal(captured.options.headers['Content-Type'], 'application/json');
    assert.equal(captured.options.body, JSON.stringify({ showtimeId: 7, seatCodes: ['A1'] }));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('clears an expired session after an authenticated 401 response', async () => {
  setSession('expired-token');
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: false,
    status: 401,
    json: async () => ({ error: 'Session expired' }),
  });
  try {
    await assert.rejects(
      api('/auth/me', { auth: true }),
      (error) => error.status === 401 && error.message === 'Session expired',
    );
    assert.equal(hasSession(), false);
    assert.deepEqual(dispatchedEvents, ['cinema-session-expired']);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
