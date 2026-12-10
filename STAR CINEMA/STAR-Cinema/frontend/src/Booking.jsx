import { useState } from 'react';
import { api, formatTime, loginUrl, money } from './api.js';
import { useResource } from './useResource.js';

function Seats({ show, user, onBusy }) {
  const [revision, refresh] = useState(0);
  const [selected, select] = useState([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const seats = useResource(`/showtimes/${show.id}/seats`, { revision });
  const rows = groupRows(seats.data?.seats || []);
  const available = new Set(
    (seats.data?.seats || []).filter((seat) => !seat.booked).map((seat) => seat.code),
  );
  const chosen = selected.filter((code) => available.has(code));
  function toggle(code) {
    setMessage(null);
    select(chosen.includes(code) ? chosen.filter((value) => value !== code) : [...chosen, code]);
  }
  async function confirm() {
    if (!chosen.length || busy) return;
    setBusy(true);
    onBusy(true);
    setMessage(null);
    try {
      await api('/bookings', {
        method: 'POST',
        auth: true,
        body: { showtimeId: show.id, seatCodes: chosen },
      });
      select([]);
      setMessage({ ok: true, text: `Booking confirmed for ${chosen.join(', ')}.` });
      refresh((value) => value + 1);
    } catch (error) {
      setMessage({ ok: false, text: error.message });
      if (error.status === 409 || error.status === 404) {
        select([]);
        refresh((value) => value + 1);
      }
    } finally {
      setBusy(false);
      onBusy(false);
    }
  }
  return (
    <>
      <section className="booking-panel">
        <h2>Choose your seats</h2>
        <div className="screen">SCREEN</div>
        {seats.loading && <p role="status">Loading seats…</p>}
        {seats.error && <p role="alert">{seats.error}</p>}
        <div className="seat-map">
          {Array.from(rows, ([row, entries]) => (
            <div className="seat-row" key={row}>
              <span className="row-label">{row}</span>
              {entries.map((seat) => (
                <button
                  key={seat.code}
                  type="button"
                  aria-label={'Seat ' + seat.code}
                  title={seat.booked ? 'Booked' : seat.code}
                  aria-pressed={chosen.includes(seat.code)}
                  disabled={seat.booked || busy}
                  className={
                    'seat ' +
                    (seat.booked ? 'booked' : chosen.includes(seat.code) ? 'selected' : '')
                  }
                  onClick={() => toggle(seat.code)}
                >
                  {seat.code.slice(1)}
                </button>
              ))}
            </div>
          ))}
        </div>
        <div className="seat-legend">
          {['Available', 'Selected', 'Booked'].map((type) => (
            <span className="legend-item" key={type}>
              <i className={'legend-box ' + type.toLowerCase()} />
              {type}
            </span>
          ))}
        </div>
        <button
          className="text-button"
          disabled={busy || seats.loading}
          onClick={() => {
            select([]);
            refresh((v) => v + 1);
          }}
        >
          Refresh seats
        </button>
      </section>
      <section className="booking-panel booking-summary">
        <h2>Booking summary</h2>
        <p>
          {show.screen_name} · {formatTime(show.starts_at)}
        </p>
        <p>
          Seats: <strong>{chosen.join(', ') || 'None'}</strong>
        </p>
        <div className="total-price">{money(chosen.length * Number(show.ticket_price))}</div>
        {user ? (
          <button className="confirm-btn" onClick={confirm} disabled={busy || !chosen.length}>
            {busy ? 'Saving…' : 'Confirm booking'}
          </button>
        ) : (
          <a className="primary-button" href={loginUrl()}>
            Login to book
          </a>
        )}
        {message && (
          <p
            className={'booking-message ' + (message.ok ? 'success' : 'error')}
            role={message.ok ? 'status' : 'alert'}
          >
            {message.text} {message.ok && <a href="/bookings">View my bookings</a>}
          </p>
        )}
      </section>
    </>
  );
}

function groupRows(seats) {
  const rows = new Map();
  for (const seat of seats) {
    const key = seat.code[0];
    if (!rows.has(key)) rows.set(key, []);
    rows.get(key).push(seat);
  }
  return rows;
}

function Showtimes({ movie, user, busy, onBusy }) {
  const result = useResource(`/movies/${movie.id}/showtimes`);
  const [picked, pick] = useState('');
  const shows = result.data?.showtimes || [];
  const show = shows.find((item) => String(item.id) === picked) || shows[0];
  return (
    <>
      <section className="booking-panel">
        <div className="booking-field">
          <label htmlFor="showtime">Showtime</label>
          <select
            id="showtime"
            disabled={!show || busy}
            value={show?.id ?? ''}
            onChange={(e) => pick(e.target.value)}
          >
            {!show && <option value="">{result.loading ? 'Loading…' : 'No upcoming shows'}</option>}
            {shows.map((item) => (
              <option key={item.id} value={item.id}>
                {formatTime(item.starts_at)} · {item.screen_name} · {money(item.ticket_price)}
              </option>
            ))}
          </select>
        </div>
        {result.error && <p role="alert">{result.error}</p>}
      </section>
      {show && <Seats key={show.id} show={show} user={user} onBusy={onBusy} />}
    </>
  );
}

export default function Booking({ user }) {
  const result = useResource('/movies');
  const [picked, pick] = useState('');
  const [busy, setBusy] = useState(false);
  const query = new URLSearchParams(location.search);
  const movies = result.data?.movies || [];
  const movie =
    movies.find((item) => String(item.id) === (picked || query.get('movieId'))) ||
    movies.find((item) => item.title === query.get('movie')) ||
    movies[0];
  return (
    <main className="booking-page">
      <a className="back-link" href="/#movies">
        ← Back to Movies
      </a>
      <header className="booking-header">
        <h1>Book your seats</h1>
      </header>
      <section className="booking-panel">
        <div className="booking-field">
          <label htmlFor="movie">Movie</label>
          <select
            id="movie"
            value={movie?.id ?? ''}
            disabled={!movie || busy}
            onChange={(e) => pick(e.target.value)}
          >
            {!movie && (
              <option value="">{result.loading ? 'Loading…' : 'No movies available'}</option>
            )}
            {movies.map((item) => (
              <option key={item.id} value={item.id}>
                {item.title}
              </option>
            ))}
          </select>
        </div>
        {result.error && <p role="alert">{result.error}</p>}
      </section>
      {movie && <Showtimes key={movie.id} movie={movie} user={user} busy={busy} onBusy={setBusy} />}
    </main>
  );
}
