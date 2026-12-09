const express = require('express');
const { pool } = require('../db');
const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const search = String(req.query.search || '').trim();
    const [movies] = search
      ? await pool.execute('SELECT id,title,description,genre,duration_minutes,rating,poster_url,release_year FROM movies WHERE title LIKE ? OR genre LIKE ? ORDER BY title', [`%${search}%`, `%${search}%`])
      : await pool.query('SELECT id,title,description,genre,duration_minutes,rating,poster_url,release_year FROM movies ORDER BY id');
    res.json({ movies });
  } catch (error) { next(error); }
});

router.get('/:movieId/showtimes', async (req, res, next) => {
  try {
    const movieId = Number(req.params.movieId);
    if (!Number.isSafeInteger(movieId) || movieId < 1) return res.status(400).json({ error: 'Invalid movie id.' });
    const [showtimes] = await pool.execute(
      `SELECT s.id,s.movie_id,s.starts_at,s.screen_name,s.ticket_price,
        (SELECT COUNT(*) FROM bookings b WHERE b.showtime_id=s.id AND b.status='confirmed') AS booked_seats
       FROM showtimes s WHERE s.movie_id=? AND s.starts_at > NOW() ORDER BY s.starts_at`, [movieId]);
    res.json({ showtimes });
  } catch (error) { next(error); }
});

module.exports = router;
