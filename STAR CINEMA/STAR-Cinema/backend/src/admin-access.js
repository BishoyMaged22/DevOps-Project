const { pool } = require('./db');

async function isAdmin(userId) {
  try {
    const [rows] = await pool.execute('SELECT user_id FROM cinema_admins WHERE user_id=?', [
      userId,
    ]);
    return rows.length > 0;
  } catch (error) {
    // Older project volumes acquire this table when the operator provisions the first administrator.
    if (error.code === 'ER_NO_SUCH_TABLE') return false;
    throw error;
  }
}

async function requireAdmin(req, res, next) {
  try {
    if (await isAdmin(req.user.id)) return next();
    res.status(403).json({ error: 'Cinema administrator access is required.' });
  } catch (error) {
    next(error);
  }
}

module.exports = { isAdmin, requireAdmin };
