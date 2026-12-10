const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const path = require('node:path');

// Replace the database pool before loading the route modules. These are API
// integration tests with a deterministic in-memory database double, not RDS tests.
const users = [];
let nextUserId = 1;
let duplicateNextBooking = false;
let transactionCommitted = false;
let transactionRolledBack = false;

const pool = {
  async execute(sql, params = []) {
    if (sql.includes('SELECT id FROM users WHERE email')) {
      return [users.filter((user) => user.email === params[0]).map(({ id }) => ({ id }))];
    }
    if (sql.includes('INSERT INTO users')) {
      const [name, email, password_hash] = params;
      const user = { id: nextUserId++, name, email, password_hash };
      users.push(user);
      return [{ insertId: user.id }];
    }
    if (sql.includes('SELECT id,name,email,password_hash FROM users')) {
      return [users.filter((user) => user.email === params[0])];
    }
    if (sql.includes('SELECT user_id FROM cinema_admins')) return [[]];
    throw new Error(`Unexpected pool query in test: ${sql}`);
  },
  async getConnection() {
    return {
      async beginTransaction() {},
      async execute(sql) {
        if (sql.includes('SELECT id FROM showtimes')) return [[{ id: 7 }]];
        if (sql.includes('INSERT INTO bookings')) {
          if (duplicateNextBooking) {
            duplicateNextBooking = false;
            const error = new Error('Duplicate active seat');
            error.code = 'ER_DUP_ENTRY';
            throw error;
          }
          return [{ insertId: 101 }];
        }
        throw new Error(`Unexpected connection query in test: ${sql}`);
      },
      async commit() { transactionCommitted = true; },
      async rollback() { transactionRolledBack = true; },
      release() {},
    };
  },
};

const dbPath = require.resolve('../src/db');
require.cache[dbPath] = {
  id: dbPath,
  filename: dbPath,
  loaded: true,
  exports: { pool },
  children: [],
  paths: [],
};

const authRoutes = require('../src/routes/auth');
const bookingRoutes = require('../src/routes/bookings');
const jwtSecret = require('../src/jwt-secret');

const app = express();
app.use(express.json());
app.use('/auth', authRoutes);
app.use('/bookings', bookingRoutes);
let server;
let baseUrl;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

async function request(route, options = {}) {
  const response = await fetch(`${baseUrl}${route}`, {
    ...options,
    headers: { ...(options.body ? { 'content-type': 'application/json' } : {}), ...options.headers },
  });
  return { status: response.status, body: await response.json() };
}

async function createUser() {
  const password = 'CinemaPass123';
  const password_hash = await bcrypt.hash(password, 4);
  users.push({ id: nextUserId++, name: 'Test User', email: 'test@example.com', password_hash });
  return { email: 'test@example.com', password };
}

function tokenFor(id = 1) {
  return jwt.sign({ email: 'test@example.com', name: 'Test User' }, jwtSecret, {
    subject: String(id), expiresIn: '1h',
  });
}

test('registration rejects invalid email before database access', async () => {
  const result = await request('/auth/register', {
    method: 'POST', body: JSON.stringify({ name: 'Test User', email: 'not-an-email', password: 'CinemaPass123' }),
  });
  assert.equal(result.status, 400);
  assert.match(result.body.error, /valid email/i);
});

test('registration creates an account and returns a signed token', async () => {
  const result = await request('/auth/register', {
    method: 'POST', body: JSON.stringify({ name: 'New User', email: 'NEW@example.com', password: 'CinemaPass123' }),
  });
  assert.equal(result.status, 201);
  assert.equal(result.body.user.email, 'new@example.com');
  assert.ok(result.body.token);
  const payload = jwt.verify(result.body.token, jwtSecret);
  assert.equal(payload.sub, String(result.body.user.id));
  assert.notEqual(users.find((user) => user.email === 'new@example.com').password_hash, 'CinemaPass123');
});

test('registration rejects an email that already exists', async () => {
  const result = await request('/auth/register', {
    method: 'POST', body: JSON.stringify({ name: 'Another User', email: 'new@example.com', password: 'CinemaPass123' }),
  });
  assert.equal(result.status, 409);
});

test('login accepts correct credentials and rejects an incorrect password', async () => {
  const credentials = await createUser();
  const success = await request('/auth/login', {
    method: 'POST', body: JSON.stringify(credentials),
  });
  assert.equal(success.status, 200);
  assert.ok(success.body.token);

  const failure = await request('/auth/login', {
    method: 'POST', body: JSON.stringify({ ...credentials, password: 'WrongPassword123' }),
  });
  assert.equal(failure.status, 401);
});

test('protected booking endpoint rejects requests without a token', async () => {
  const result = await request('/bookings', {
    method: 'POST', body: JSON.stringify({ showtimeId: 7, seatCodes: ['A1'] }),
  });
  assert.equal(result.status, 401);
});

test('booking validates showtime and seat codes', async () => {
  const token = tokenFor();
  const invalidShowtime = await request('/bookings', {
    method: 'POST', headers: { authorization: `Bearer ${token}` },
    body: JSON.stringify({ showtimeId: 0, seatCodes: ['A1'] }),
  });
  assert.equal(invalidShowtime.status, 400);

  const invalidSeats = await request('/bookings', {
    method: 'POST', headers: { authorization: `Bearer ${token}` },
    body: JSON.stringify({ showtimeId: 7, seatCodes: ['A1', 'A1'] }),
  });
  assert.equal(invalidSeats.status, 400);
});

test('booking confirms a valid seat selection transactionally', async () => {
  transactionCommitted = false;
  const result = await request('/bookings', {
    method: 'POST', headers: { authorization: `Bearer ${tokenFor()}` },
    body: JSON.stringify({ showtimeId: 7, seatCodes: ['A1', 'B10'] }),
  });
  assert.equal(result.status, 201);
  assert.deepEqual(result.body.seatCodes, ['A1', 'B10']);
  assert.equal(transactionCommitted, true);
});

test('booking reports a seat conflict when another booking wins the race', async () => {
  duplicateNextBooking = true;
  transactionRolledBack = false;
  const result = await request('/bookings', {
    method: 'POST', headers: { authorization: `Bearer ${tokenFor()}` },
    body: JSON.stringify({ showtimeId: 7, seatCodes: ['C4'] }),
  });
  assert.equal(result.status, 409);
  assert.match(result.body.error, /just booked/i);
  assert.equal(transactionRolledBack, true);
});
