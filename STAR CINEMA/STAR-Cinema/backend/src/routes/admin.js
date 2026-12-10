
const express = require('express');
const { pool } = require('../db');
const { requireAuth } = require('../middleware/auth');
const { requireAdmin } = require('../admin-access');

const router = express.Router();

router.use(requireAuth, requireAdmin);

function textField(value, limit) {
  if (typeof value !== 'string') return null;

  const text = value.trim();

  return text.length && text.length <= limit ? text : null;
}

function validPoster(url) {
  if (url === '') return true;

  try {
    return url.length <= 500 && new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
}

// Get all cinema bookings for administrators.
// Customers continue to use GET /api/bookings/mine.
router.get('/bookings', async (req, res, next) => {
  const status = String(req.query.status || 'all');

  if (!['all', 'confirmed', 'cancelled'].includes(status)) {
    return res.status(400).json({
      error: 'Status must be all, confirmed or cancelled.'
    });
  }

  try {
    const [bookings] = await pool.execute(
      `SELECT
          b.id,
          b.seat_code,
          b.status,
          b.created_at,
          u.name AS customer_name,
          u.email AS customer_email,
          s.starts_at,
          s.screen_name,
          s.ticket_price,
          m.id AS movie_id,
          m.title AS movie_title
       FROM bookings b
       JOIN users u ON u.id = b.user_id
       JOIN showtimes s ON s.id = b.showtime_id
       JOIN movies m ON m.id = s.movie_id
       WHERE (? = 'all' OR b.status = ?)
       ORDER BY b.created_at DESC
       LIMIT 500`,
      [status, status]
    );

    res.json({ bookings });
  } catch (error) {
    next(error);
  }
});

// Add a new movie.
router.post('/movies', async (req, res, next) => {
  const title = textField(req.body.title, 180);
  const genre = textField(req.body.genre, 100);
  const description = textField(req.body.description, 4000);
  const duration = Number(req.body.durationMinutes);
  const year = Number(req.body.releaseYear);
  const rating = Number(req.body.rating ?? 0);
  const poster = String(req.body.posterUrl || '').trim();

  if (
    !title ||
    !genre ||
    !description ||
    !Number.isInteger(duration) ||
    duration < 1 ||
    duration > 1440 ||
    !Number.isInteger(year) ||
    year < 1880 ||
    year > 2200 ||
    !Number.isFinite(rating) ||
    rating < 0 ||
    rating > 10 ||
    !validPoster(poster)
  ) {
    return res.status(400).json({
      error: 'Check the movie details. An optional poster must use an HTTPS address.'
    });
  }

  try {
    const [result] = await pool.execute(
      `INSERT INTO movies
       (title, description, genre, duration_minutes, rating, poster_url, release_year)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [title, description, genre, duration, rating, poster, year]
    );

    res.status(201).json({
      movie: {
        id: result.insertId,
        title
      }
    });
  } catch (error) {
    next(error);
  }
});

// Add a new showtime.
router.post('/showtimes', async (req, res, next) => {
  const movieId = Number(req.body.movieId);
  const screen = textField(req.body.screenName, 60);
  const price = Number(req.body.ticketPrice);
  const starts = new Date(req.body.startsAt);

  if (
    !Number.isSafeInteger(movieId) ||
    movieId < 1 ||
    !screen ||
    !Number.isFinite(price) ||
    price < 0.01 ||
    price > 999999.99 ||
    !Number.isFinite(starts.getTime()) ||
    starts <= new Date()
  ) {
    return res.status(400).json({
      error: 'Choose a movie, a future start time, a screen and a valid ticket price.'
    });
  }

  try {
    const [result] = await pool.execute(
      `INSERT INTO showtimes
       (movie_id, starts_at, screen_name, ticket_price)
       VALUES (?, ?, ?, ?)`,
      [movieId, starts, screen, price]
    );

    res.status(201).json({
      showtime: {
        id: result.insertId,
        movieId
      }
    });
  } catch (error) {
    if (error.code === 'ER_NO_REFERENCED_ROW_2') {
      return res.status(404).json({
        error: 'Movie not found.'
      });
    }

    next(error);
  }
});

module.exports = router;
