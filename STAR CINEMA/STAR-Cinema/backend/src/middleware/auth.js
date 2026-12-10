const jwt = require('jsonwebtoken');
const jwtSecret = require('../jwt-secret');

function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'Authentication required. Please log in.' });
  }
  try {
    const payload = jwt.verify(token, jwtSecret);
    req.user = { id: Number(payload.sub), email: payload.email, name: payload.name };
    return next();
  } catch {
    return res.status(401).json({ error: 'Your session is invalid or expired. Please log in again.' });
  }
}

module.exports = { requireAuth };
