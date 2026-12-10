import { useState } from 'react';
import { api, formatTime, money } from './api.js';
import { useResource } from './useResource.js';

export default function Admin() {
  const [revision, refresh] = useState(0);
  const [bookingRevision, refreshBookings] = useState(0);
  const movies = useResource('/movies', { revision });
  const bookings = useResource('/admin/bookings', { auth: true, revision: bookingRevision });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  async function save(event, kind) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    if (kind === 'showtimes') fields.startsAt = new Date(fields.startsAt).toISOString();
    setBusy(true);
    setMessage(null);
    try {
      await api('/admin/' + kind, { method: 'POST', auth: true, body: fields });
      setMessage({ ok: true, text: kind === 'movies' ? 'Movie added.' : 'Showtime added.' });
      form.reset();
      if (kind === 'movies') refresh((v) => v + 1);
    } catch (error) {
      setMessage({ ok: false, text: error.message });
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="booking-page">
      <header className="booking-header">
        <h1>Cinema admin</h1>
      </header>
      {message && (
        <p
          role={message.ok ? 'status' : 'alert'}
          className={'booking-message ' + (message.ok ? 'success' : 'error')}
        >
          {message.text}
        </p>
      )}
      <section className="booking-panel admin-bookings-panel">
        <div className="admin-bookings-heading">
          <h2>All bookings</h2>
          <button
            type="button"
            className="text-button"
            onClick={() => refreshBookings((value) => value + 1)}
            disabled={bookings.loading}
          >
            Refresh bookings
          </button>
        </div>
        {bookings.loading && <p role="status">Loading bookings…</p>}
        {bookings.error && <p role="alert">{bookings.error}</p>}
        {bookings.data?.bookings.length === 0 && <p>No bookings have been made yet.</p>}
        {!!bookings.data?.bookings.length && (
          <div className="admin-table-wrap">
            <table className="admin-bookings-table">
              <thead>
                <tr>
                  <th>Booking</th>
                  <th>Customer</th>
                  <th>Movie / Showtime</th>
                  <th>Seat</th>
                  <th>Price</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {bookings.data.bookings.map((booking) => (
                  <tr key={booking.id}>
                    <td>#{booking.id}</td>
                    <td>
                      <strong>{booking.customer_name}</strong>
                      <small>{booking.customer_email}</small>
                    </td>
                    <td>
                      <strong>{booking.movie_title}</strong>
                      <small>{formatTime(booking.starts_at)} · {booking.screen_name}</small>
                    </td>
                    <td>{booking.seat_code}</td>
                    <td>{money(booking.ticket_price)}</td>
                    <td><span className={'admin-booking-status ' + booking.status}>{booking.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {bookings.data?.bookings.length === 500 && (
          <p className="admin-table-note">Showing the latest 500 bookings.</p>
        )}
      </section>
      <section className="booking-panel">
        <h2>Add movie</h2>
        <form className="admin-form" onSubmit={(e) => save(e, 'movies')}>
          <label>
            Title
            <input name="title" required maxLength="180" />
          </label>
          <label>
            Genre
            <input name="genre" required maxLength="100" />
          </label>
          <label>
            Duration (minutes)
            <input name="durationMinutes" type="number" min="1" max="1440" required />
          </label>
          <label>
            Release year
            <input name="releaseYear" type="number" min="1880" max="2200" required />
          </label>
          <label>
            Rating (0–10)
            <input
              name="rating"
              type="number"
              min="0"
              max="10"
              step="0.1"
              defaultValue="0"
              required
            />
          </label>
          <label>
            Poster URL (optional)
            <input name="posterUrl" type="url" maxLength="500" />
          </label>
          <label className="wide">
            Description
            <textarea name="description" rows="3" required maxLength="4000" />
          </label>
          <button className="primary-button" disabled={busy}>
            Add movie
          </button>
        </form>
      </section>
      <section className="booking-panel">
        <h2>Add showtime</h2>
        <form className="admin-form" onSubmit={(e) => save(e, 'showtimes')}>
          <label>
            Movie
            <select aria-label="Movie" name="movieId" required defaultValue="">
              <option value="">Choose a movie</option>
              {movies.data?.movies.map((movie) => (
                <option value={movie.id} key={movie.id}>
                  {movie.title}
                </option>
              ))}
            </select>
          </label>
          <label>
            Start time (your local time)
            <input name="startsAt" type="datetime-local" required />
          </label>
          <label>
            Screen name
            <input name="screenName" maxLength="60" required />
          </label>
          <label>
            Ticket price (EGP)
            <input
              name="ticketPrice"
              type="number"
              min="0.01"
              max="999999.99"
              step="0.01"
              required
            />
          </label>
          <button className="primary-button" disabled={busy || !movies.data?.movies.length}>
            Add showtime
          </button>
        </form>
        {movies.error && <p role="alert">{movies.error}</p>}
      </section>
    </main>
  );
}
