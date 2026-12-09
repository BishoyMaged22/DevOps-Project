const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });
const mysql = require('mysql2/promise');

if (process.env.NODE_ENV === 'production' && (!process.env.DB_PASSWORD || /^CHANGE_ME/i.test(process.env.DB_PASSWORD))) {
  throw new Error('Set DB_PASSWORD to the credentials of the MySQL application user.');
}

const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'cinema_app',
  password: process.env.DB_PASSWORD || 'cinema_local_password_change_me',
  database: process.env.DB_NAME || 'star_cinema',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  timezone: 'Z',
  decimalNumbers: true
});

async function checkDatabase() {
  const connection = await pool.getConnection();
  try { await connection.query('SELECT 1'); }
  finally { connection.release(); }
}

module.exports = { pool, checkDatabase };
