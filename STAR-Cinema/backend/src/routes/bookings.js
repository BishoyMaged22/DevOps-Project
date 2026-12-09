const express = require('express');
const { pool } = require('../db');
const { requireAuth } = require('../middleware/auth');
const router = express.Router();

router.post('/', requireAuth, async (req, res, next) => {
  const showtimeId = Number(req.body.showtimeId);
  const raw = req.body.seatCodes === undefined ? [req.body.seatCode] : req.body.seatCodes;
  if (!Number.isSafeInteger(showtimeId) || showtimeId < 1) return res.status(400).json({ error: 'A valid showtimeId is required.' });
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 80) return res.status(400).json({ error: 'Choose between 1 and 80 seats.' });
  const codes = raw.map(code => String(code || '').trim().toUpperCase());
  if (new Set(codes).size !== codes.length || codes.some(code => !/^[A-H](?:[1-9]|10)$/.test(code))) {
    return res.status(400).json({ error: 'Choose different seats between A1 and H10.' });
  }
  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [times] = await connection.execute('SELECT id FROM showtimes WHERE id=? AND starts_at > UTC_TIMESTAMP() FOR UPDATE', [showtimeId]);
    if (!times.length) {
      await connection.rollback();
      return res.status(404).json({ error: 'Showtime not found or already started.' });
    }
    // The unique active-seat index and this transaction make a group reservation all-or-nothing.
    const values = codes.map(() => "(?,?,?,'confirmed')").join(',');
    const params = codes.flatMap(code => [req.user.id, showtimeId, code]);
    const [insert] = await connection.execute(`INSERT INTO bookings (user_id,showtime_id,seat_code,status) VALUES ${values}`, params);
    await connection.commit();
    const response = { message: 'Booking confirmed.', showtimeId, seatCodes: codes };
    if (codes.length === 1) response.booking = { id: insert.insertId, showtimeId, seatCode: codes[0], status: 'confirmed' };
    res.status(201).json(response);
  } catch (error) {
    if (connection) await connection.rollback().catch(() => {});
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'One of these seats was just booked. Please choose again.' });
    next(error);
  } finally { if (connection) connection.release(); }
});

router.get('/mine', requireAuth, async (req, res, next) => {
  try {
    const [bookings] = await pool.execute(
      `SELECT b.id,b.seat_code,b.status,b.created_at,s.starts_at,s.screen_name,s.ticket_price,m.id AS movie_id,m.title,m.poster_url
       FROM bookings b JOIN showtimes s ON s.id=b.showtime_id JOIN movies m ON m.id=s.movie_id
       WHERE b.user_id=? ORDER BY b.created_at DESC`, [req.user.id]);
    res.json({ bookings });
  } catch (error) { next(error); }
});

router.patch('/:bookingId/cancel', requireAuth, async (req, res, next) => {
  try {
    const bookingId = Number(req.params.bookingId);
    if (!Number.isSafeInteger(bookingId) || bookingId < 1) return res.status(400).json({ error: 'Invalid booking id.' });
    const [result] = await pool.execute("UPDATE bookings SET status='cancelled' WHERE id=? AND user_id=? AND status='confirmed'", [bookingId, req.user.id]);
    if (!result.affectedRows) return res.status(404).json({ error: 'Active booking not found.' });
    res.json({ message: 'Booking cancelled.' });
  } catch (error) { next(error); }
});

module.exports = router;
