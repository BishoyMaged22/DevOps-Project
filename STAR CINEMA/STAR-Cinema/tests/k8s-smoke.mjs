
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';

const base = new URL(process.argv[2] || 'http://127.0.0.1:8080');
const run = randomUUID();
const accounts = [];

async function api(path, { method = 'GET', token, body, status = 200 } = {}) {
  const response = await fetch(new URL('/api' + path, base), {
    method,
    headers: {
      ...(body && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: 'Bearer ' + token }),
    },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });

  const responseText = await response.text();

  let json;
  try {
    json = responseText ? JSON.parse(responseText) : {};
  } catch {
    json = { rawResponse: responseText };
  }

  console.log(`\nAPI TEST: ${method} ${path}`);
  console.log(`EXPECTED STATUS: ${status}`);
  console.log(`ACTUAL STATUS: ${response.status}`);
  console.log('RESPONSE:', JSON.stringify(json));

  if (status !== null) {
    assert.equal(
      response.status,
      status,
      `${method} ${path}: Expected ${status}, received ${response.status}. Response: ${JSON.stringify(json.error || json)}`,
    );
  }

  return { ...json, httpStatus: response.status };
}

const log = (text) => console.log('PASS', text);

try {
  const home = await fetch(base);
  assert.equal(home.status, 200);
  assert.match(await home.text(), /id="root"/);

  for (const path of ['/booking?movieId=1', '/bookings', '/admin']) {
    const page = await fetch(new URL(path, base));
    assert.equal(
      page.status,
      200,
      `SPA route ${path} must return the frontend shell`,
    );
    assert.match(await page.text(), /id="root"/);
  }

  assert.equal((await api('/health')).database, 'connected');

  log('Frontend shell, booking routes and API-to-MySQL health via the same origin');

  for (const name of ['First Customer', 'Second Customer']) {
    const password = randomBytes(18).toString('hex');
    const email = `${accounts.length}-${run}@example.invalid`;

    const created = await api('/auth/register', {
      method: 'POST',
      status: 201,
      body: { name, email, password },
    });

    accounts.push(created);

    const login = await api('/auth/login', {
      method: 'POST',
      body: { email, password },
    });

    assert.equal(
      (await api('/auth/me', { token: login.token })).user.id,
      created.user.id,
    );
  }

  log('Two independent accounts registered and signed in');

  const [a, b] = accounts;

  await api('/bookings/mine', { status: 401 });
  await api('/admin/bookings', { status: 401 });

  await api('/admin/movies', {
    method: 'POST',
    body: {},
    token: a.token,
    status: 403,
  });

  await api('/admin/bookings', {
    token: a.token,
    status: 403,
  });

  log('Anonymous and customer access controls');

  const { movies } = await api('/movies');

  let show, free;

  for (const movie of movies) {
    for (const slot of (
      await api(`/movies/${movie.id}/showtimes`)
    ).showtimes) {
      const seats = (
        await api(`/showtimes/${slot.id}/seats`)
      ).seats.filter((s) => !s.booked);

      if (seats.length >= 3) {
        show = slot;
        free = seats.slice(-3).map((s) => s.code);
        break;
      }
    }

    if (show) break;
  }

  assert.ok(
    show,
    'Create a future show with at least 3 free seats using the admin page.',
  );

  const [first, second, third] = free;

  const book = (token, codes, status) =>
    api('/bookings', {
      method: 'POST',
      token,
      status,
      body: {
        showtimeId: show.id,
        seatCodes: codes,
      },
    });

  const mine = async (token) =>
    (await api('/bookings/mine', { token })).bookings;

  const isBooked = async (code) =>
    (await api(`/showtimes/${show.id}/seats`))
      .seats.find((s) => s.code === code).booked;

  await book(a.token, [first, second], 201);

  assert.equal(await isBooked(first), true);
  assert.equal(await isBooked(second), true);

  const booking = (await mine(a.token)).find(
    (item) =>
      item.seat_code === first &&
      item.status === 'confirmed',
  );

  assert.ok(booking);
  assert.equal((await mine(b.token)).length, 0);

  log('Two-seat transaction, persisted ticket history and occupied seats');

  await book(b.token, [third, first], 409);

  assert.equal(await isBooked(third), false);

  await api(`/bookings/${booking.id}/cancel`, {
    method: 'PATCH',
    token: b.token,
    status: 404,
  });

  await api(`/bookings/${booking.id}/cancel`, {
    method: 'PATCH',
    token: a.token,
  });

  assert.equal(await isBooked(first), false);

  log('Conflicting group rolls back; only the owner can cancel; the seat reopens');

  const race = await Promise.all(
    [a, b].map((account) => book(account.token, [first], null)),
  );

  assert.deepEqual(
    race.map((r) => r.httpStatus).sort(),
    [201, 409],
  );

  log('Simultaneous requests for one seat produce exactly one successful reservation');

  if (
    process.env.STAR_ADMIN_EMAIL &&
    process.env.STAR_ADMIN_PASSWORD
  ) {
    const admin = await api('/auth/login', {
      method: 'POST',
      body: {
        email: process.env.STAR_ADMIN_EMAIL,
        password: process.env.STAR_ADMIN_PASSWORD,
      },
    });

    assert.equal(
      (await api('/auth/me', { token: admin.token })).user.isAdmin,
      true,
    );

    const adminBookings = await api('/admin/bookings', {
      token: admin.token,
    });

    assert.ok(Array.isArray(adminBookings.bookings));

    const { movie } = await api('/admin/movies', {
      method: 'POST',
      status: 201,
      token: admin.token,
      body: {
        title: `Smoke ${run}`,
        genre: 'Drama',
        description: 'Test screening',
        durationMinutes: 90,
        rating: 8,
        releaseYear: 2026,
      },
    });

    const { showtime } = await api('/admin/showtimes', {
      method: 'POST',
      status: 201,
      token: admin.token,
      body: {
        movieId: movie.id,
        screenName: 'QA',
        startsAt: new Date(Date.now() + 86400000).toISOString(),
        ticketPrice: 120,
      },
    });

    assert.equal(
      (await api(`/movies/${movie.id}/showtimes`))
        .showtimes[0].id,
      showtime.id,
    );

    log('Administrator can review all bookings and publish a movie with a future showtime');
  }

} finally {
  for (const account of accounts) {
    const { bookings } = await api('/bookings/mine', {
      token: account.token,
    });

    for (const item of bookings.filter(
      (b) => b.status === 'confirmed',
    )) {
      await api(`/bookings/${item.id}/cancel`, {
        method: 'PATCH',
        token: account.token,
      });
    }
  }
}
