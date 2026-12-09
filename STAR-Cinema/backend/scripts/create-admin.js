const bcrypt = require('bcryptjs');
const { pool } = require('../src/db');

async function createAdmin() {
  const email = (process.argv[2] || '').trim().toLowerCase();
  const name = (process.argv[3] || 'Cinema Administrator').trim();
  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    email.length > 190 ||
    name.length < 2 ||
    name.length > 100
  ) {
    throw new Error(
      'Usage: pass the email and display name as arguments, and the password on standard input.',
    );
  }
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  const password = Buffer.concat(chunks)
    .toString('utf8')
    .replace(/\r?\n$/, '');
  if (password.length < 12 || Buffer.byteLength(password) > 72)
    throw new Error('Use at least 12 characters and at most 72 UTF-8 bytes.');
  const hash = await bcrypt.hash(password, 12);
  const conn = await pool.getConnection();
  try {
    await conn.query(`CREATE TABLE IF NOT EXISTS cinema_admins (
      user_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB`);
    await conn.beginTransaction();
    const [user] = await conn.execute(
      'INSERT INTO users (name,email,password_hash) VALUES (?,?,?)',
      [name, email, hash],
    );
    await conn.execute('INSERT INTO cinema_admins (user_id) VALUES (?)', [user.insertId]);
    await conn.commit();
    console.log('Administrator created. Sign in on the normal login page.');
  } catch (error) {
    await conn.rollback();
    if (error.code === 'ER_DUP_ENTRY')
      throw new Error(
        'This email already belongs to an account. Choose an unused administrator email.',
      );
    throw error;
  } finally {
    conn.release();
  }
}
createAdmin()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
