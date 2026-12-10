
import { useState } from 'react';
import { api, formatTime, money } from './api.js';
import { useResource } from './useResource.js';

export default function Admin() {
  const [revision, refresh] = useState(0);
  const [bookingRevision, refreshBookings] = useState(0);

  const [status, setStatus] = useState('all');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);

  const movies = useResource('/movies', { revision });

  const bookings = useResource(
    `/admin/bookings?status=${status}`,
    {
      auth: true,
      revision: bookingRevision
    }
  );

  const movieList = movies.data?.movies || [];
  const bookingList = bookings.data?.bookings || [];

  async function save(event, kind) {
    event.preventDefault();

    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));

    if (kind === 'showtimes') {
      fields.startsAt = new Date(fields.startsAt).toISOString();
    }

    setBusy(true);
    setMessage(null);

    try {
      await api('/admin/' + kind, {
        method: 'POST',
        auth: true,
        body: fields
      });

      setMessage({
        ok: true,
        text: kind === 'movies'
          ? 'Movie added successfully.'
          : 'Showtime added successfully.'
      });

      form.reset();

      if (kind === 'movies') {
        refresh((value) => value + 1);
      }
    } catch (error) {
      setMessage({
        ok: false,
        text: error.message
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="booking-page admin-page">
      <header className="booking-header">
        <h1>Cinema Admin Dashboard</h1>
        <p>Manage movies, showtimes and bookings.</p>
      </header>

      {message && (
        <p
          role={message.ok ? 'status' : 'alert'}
          className={
            'booking-message ' +
            (message.ok ? 'success' : 'error')
          }
        >
          {message.text}
        </p>
      )}

      {/* ADD MOVIE */}
      <section className="booking-panel">
        <h2>Add Movie</h2>

        <form
          className="admin-form"
          onSubmit={(event) => save(event, 'movies')}
        >
          <label>
            Title
            <input
              name="title"
              required
              maxLength="180"
            />
          </label>

          <label>
            Genre
            <input
              name="genre"
              required
              maxLength="100"
            />
          </label>

          <label>
            Duration (minutes)
            <input
              name="durationMinutes"
              type="number"
              min="1"
              max="1440"
              required
            />
          </label>

          <label>
            Release year
            <input
              name="releaseYear"
              type="number"
              min="1880"
              max="2200"
              required
            />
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
            <input
              name="posterUrl"
              type="url"
              maxLength="500"
            />
          </label>

          <label className="wide">
            Description
            <textarea
              name="description"
              rows="3"
              required
              maxLength="4000"
            />
          </label>

          <button
            className="primary-button"
            disabled={busy}
          >
            Add Movie
          </button>
        </form>
      </section>

      {/* ADD SHOWTIME */}
      <section className="booking-panel">
        <h2>Add Showtime</h2>

        <form
          className="admin-form"
          onSubmit={(event) => save(event, 'showtimes')}
        >
          <label>
            Movie
            <select
              name="movieId"
              required
              defaultValue=""
            >
              <option value="">Choose a movie</option>

              {movieList.map((movie) => (
                <option
                  value={movie.id}
                  key={movie.id}
                >
                  {movie.title}
                </option>
              ))}
            </select>
          </label>

          <label>
            Start time
            <input
              name="startsAt"
              type="datetime-local"
              required
            />
          </label>

          <label>
            Screen name
            <input
              name="screenName"
              maxLength="60"
              required
            />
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

          <button
            className="primary-button"
            disabled={busy || movieList.length === 0}
          >
            Add Showtime
          </button>
        </form>

        {movies.error && (
          <p role="alert">{movies.error}</p>
        )}
      </section>

      {/* BOOKINGS */}
      <section className="booking-panel admin-bookings">
        <div className="admin-bookings-header">
          <div>
            <h2>All Bookings</h2>
            <p>View customer reservations and booking details.</p>
          </div>

          <button
            type="button"
            className="primary-button"
            onClick={() => refreshBookings((value) => value + 1)}
          >
            Refresh
          </button>
        </div>

        <div className="admin-booking-controls">
          <label htmlFor="booking-status">
            Booking status
          </label>

          <select
            id="booking-status"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="all">All bookings</option>
            <option value="confirmed">Confirmed</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>

        {bookings.loading && (
          <p role="status">Loading bookings...</p>
        )}

        {bookings.error && (
          <p role="alert">{bookings.error}</p>
        )}

        {!bookings.loading && !bookings.error && bookingList.length === 0 && (
          <p>No bookings found.</p>
        )}

        {bookingList.length > 0 && (
          <div className="admin-bookings-table-wrap">
            <table className="admin-bookings-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Customer</th>
                  <th>Email</th>
                  <th>Movie</th>
                  <th>Showtime</th>
                  <th>Screen</th>
                  <th>Seat</th>
                  <th>Price</th>
                  <th>Status</th>
                  <th>Booking Date</th>
                </tr>
              </thead>

              <tbody>
                {bookingList.map((booking) => (
                  <tr key={booking.id}>
                    <td>{booking.id}</td>
                    <td>{booking.customer_name}</td>
                    <td>{booking.customer_email}</td>
                    <td>{booking.movie_title}</td>
                    <td>{formatTime(booking.starts_at)}</td>
                    <td>{booking.screen_name}</td>
                    <td>{booking.seat_code}</td>
                    <td>{money(booking.ticket_price)}</td>
                    <td>
                      <span
                        className={
                          'admin-booking-status ' + booking.status
                        }
                      >
                        {booking.status}
                      </span>
                    </td>
                    <td>{formatTime(booking.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <p className="admin-bookings-count">
          Displaying {bookingList.length} booking(s).
          Maximum returned by the API: 500.
        </p>
      </section>
    </main>
  );
}
