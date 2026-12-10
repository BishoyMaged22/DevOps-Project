import { useState } from 'react';
import { api, formatTime, money } from './api.js';
import { useResource } from './useResource.js';

export default function MyBookings() {
  const [revision, refresh] = useState(0);
  const [pending, setPending] = useState(null);
  const [error, setError] = useState('');
  const result = useResource('/bookings/mine', { auth: true, revision });
  async function cancel(id) {
    setError('');
    setPending(id);
    try {
      await api(`/bookings/${id}/cancel`, { method: 'PATCH', auth: true });
      refresh((v) => v + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setPending(null);
    }
  }
  return (
    <main className="booking-page">
      <header className="booking-header">
        <h1>My bookings</h1>
      </header>
      {result.loading && <p role="status">Loading bookings…</p>}
      {(error || result.error) && <p role="alert">{error || result.error}</p>}
      {result.data?.bookings.length === 0 && (
        <p>
          No bookings yet.{' '}
          <a className="text-button" href="/#movies">
            Explore movies
          </a>
        </p>
      )}
      {result.data?.bookings.map((booking) => (
        <article className="booking-panel ticket" key={booking.id}>
          <div>
            <h2>{booking.title}</h2>
            <p>
              {formatTime(booking.starts_at)} · {booking.screen_name}
            </p>
            <p>
              Seat <strong>{booking.seat_code}</strong> · {money(booking.ticket_price)}
            </p>
          </div>
          <div>
            <p className="ticket-status">{booking.status}</p>
            {booking.status === 'confirmed' && (
              <button
                disabled={pending !== null}
                className="text-button"
                onClick={() => cancel(booking.id)}
              >
                Cancel booking
              </button>
            )}
          </div>
        </article>
      ))}
    </main>
  );
}
