const assert = require('node:assert/strict');
const { randomBytes, randomUUID } = require('node:crypto');
const { chromium } = require('playwright');
const path = require('node:path');
const fs = require('node:fs/promises');

async function capture(page, name) {
  if (!process.env.STAR_TEST_EVIDENCE) return;
  await fs.mkdir(process.env.STAR_TEST_EVIDENCE, { recursive: true });
  await page
    .locator('main')
    .screenshot({ path: path.join(process.env.STAR_TEST_EVIDENCE, name), animations: 'disabled' });
}

const base = new URL(process.argv[2] || 'http://127.0.0.1:8080');
const id = randomUUID();
const browsers = [];
const link = (path) => new URL(path, base).href;
async function openPage() {
  const options = process.env.CHROMIUM_BIN
    ? {
        executablePath: process.env.CHROMIUM_BIN,
        args: ['--disable-gpu', '--disable-dev-shm-usage'],
      }
    : {};
  const browser = await chromium.launch(options);
  browsers.push(browser);
  const page = await browser.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', (error) => console.error('Browser:', error.message));
  if (process.env.SKIP_REMOTE_MEDIA === '1')
    await page.route('**/*', (r) => {
      if (new URL(r.request().url()).origin === base.origin) return r.continue();
      return r.abort();
    });
  return page;
}
async function register(page, label) {
  const password = randomBytes(16).toString('hex');
  await page.goto(link('/register'));
  await page.getByLabel('Full Name').fill('Cinema ' + label);
  await page.getByLabel('Email Address').fill(`${label}-${id}@example.invalid`);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByLabel('Confirm Password').fill(password);
  await page.getByRole('button', { name: 'Create My Account' }).click();
  await page.getByRole('button', { name: 'Logout' }).waitFor();
}
async function openShow(page, movieId, showtimeId) {
  await page.goto(link('/booking?movieId=' + movieId));
  await page.getByLabel('Showtime', { exact: true }).selectOption(String(showtimeId));
  await page.getByRole('button', { name: 'Seat A1', exact: true }).waitFor();
}
const seat = (page, code) => page.getByRole('button', { name: 'Seat ' + code, exact: true });
async function run() {
  const a = await openPage(),
    b = await openPage();
  await Promise.all([register(a, 'alpha'), register(b, 'bravo')]);
  const api = async (path) => {
    const response = await fetch(link('/api' + path));
    assert.equal(response.status, 200);
    return response.json();
  };
  const { movies } = await api('/movies');
  let chosen;
  for (const movie of movies) {
    for (const show of (await api(`/movies/${movie.id}/showtimes`)).showtimes) {
      const free = (await api(`/showtimes/${show.id}/seats`)).seats.filter((s) => !s.booked);
      if (free.length >= 2) {
        chosen = { movie, show, codes: free.slice(0, 2).map((s) => s.code) };
        break;
      }
    }
    if (chosen) break;
  }
  assert.ok(chosen, 'A future showtime with two free seats is required.');
  const {
    movie,
    show,
    codes: [x, y],
  } = chosen;
  await Promise.all([a, b].map((page) => openShow(page, movie.id, show.id)));
  await seat(b, x).click();
  await seat(a, x).click();
  await seat(a, y).click();
  await a.getByRole('button', { name: 'Confirm booking' }).click();
  await a.getByText(`Booking confirmed for ${x}, ${y}.`, { exact: false }).waitFor();
  await capture(a, 'booking-confirmation.png');
  await b.getByRole('button', { name: 'Confirm booking' }).click();
  await b.getByRole('alert').filter({ hasText: 'just booked' }).waitFor();
  await openShow(b, movie.id, show.id);
  assert.equal(await seat(b, x).isDisabled(), true);
  await a.getByRole('link', { name: 'View my bookings' }).click();
  const ticket = a
    .locator('article')
    .filter({ has: a.locator('strong', { hasText: new RegExp('^' + x + '$') }) });
  await ticket.getByRole('button', { name: 'Cancel booking' }).click();
  await ticket.getByText('cancelled', { exact: true }).waitFor();
  await b.getByRole('button', { name: 'Refresh seats' }).click();
  await seat(b, x).click();
  await b.getByRole('button', { name: 'Confirm booking' }).click();
  await b.getByText(`Booking confirmed for ${x}.`, { exact: false }).waitFor();
  console.log(
    'PASS Chromium: two accounts register, reserve, see a stale-seat conflict, refresh, cancel, and rebook',
  );
  // Release any remaining test tickets through the same customer UI.
  for (const page of [a, b]) {
    await page.goto(link('/bookings'));
    await page.locator('.ticket').first().waitFor();
    const active = page.getByRole('button', { name: 'Cancel booking' });
    while (await active.count()) {
      const change = page.waitForResponse(
        (r) => r.request().method() === 'GET' && r.url().endsWith('/api/bookings/mine'),
      );
      await active.first().click();
      await change;
      await page.waitForFunction(
        () => document.querySelector('.ticket') && !document.querySelector('main [role="status"]'),
      );
    }
  }
  if (!process.env.STAR_ADMIN_EMAIL || !process.env.STAR_ADMIN_PASSWORD) return;
  await a.getByRole('button', { name: 'Logout' }).click();
  await a.goto(link('/login'));
  await a.getByLabel('Email Address').fill(process.env.STAR_ADMIN_EMAIL);
  await a.getByLabel('Password', { exact: true }).fill(process.env.STAR_ADMIN_PASSWORD);
  await a.getByRole('button', { name: 'Login to Your Account' }).click();
  await a.getByRole('link', { name: 'Admin', exact: true }).click();
  const title = 'Browser screening ' + id;
  await a.getByLabel('Title', { exact: true }).fill(title);
  await a.getByLabel('Genre').fill('Drama');
  await a.getByLabel('Duration (minutes)').fill('96');
  await a.getByLabel('Release year').fill('2026');
  await a.getByLabel('Description').fill('Integration test film.');
  await a.getByRole('button', { name: 'Add movie', exact: true }).click();
  await a.getByText('Movie added.', { exact: true }).waitFor();
  await a.getByLabel('Movie', { exact: true }).selectOption({ label: title });
  const date = new Date(Date.now() + 2 * 86400000);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  await a.getByLabel('Start time (your local time)').fill(date.toISOString().slice(0, 16));
  await a.getByLabel('Screen name').fill('QA screen');
  await a.getByLabel('Ticket price (EGP)').fill('135.50');
  await a.getByRole('button', { name: 'Add showtime', exact: true }).click();
  await a.getByText('Showtime added.', { exact: true }).waitFor();
  await capture(a, 'admin-showtime.png');
  await b.goto(link('/#movies'));
  await b
    .locator('article')
    .filter({ hasText: title })
    .getByRole('link', { name: 'Book Now' })
    .click();
  await b.getByRole('button', { name: 'Seat H10', exact: true }).waitFor();
  assert.match(
    await b.getByLabel('Showtime', { exact: true }).locator('option:checked').innerText(),
    /QA screen/,
  );
  await seat(b, 'H10').click();
  await b.getByRole('button', { name: 'Confirm booking' }).click();
  await b.getByText('Booking confirmed for H10.', { exact: false }).waitFor();
  await b.getByRole('link', { name: 'View my bookings' }).click();
  const newTicket = b
    .locator('article')
    .filter({ has: b.getByRole('heading', { name: title, exact: true }) });
  await newTicket.getByRole('button', { name: 'Cancel booking' }).click();
  await newTicket.getByText('cancelled', { exact: true }).waitFor();
  console.log(
    'PASS Chromium: admin publishes a film and showtime; a customer books a seat on that show and cancels the ticket',
  );
}
run()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const browser of browsers) await browser.close().catch(() => {});
  });
