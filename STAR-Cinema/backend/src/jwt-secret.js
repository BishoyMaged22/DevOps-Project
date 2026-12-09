const secret = process.env.JWT_SECRET;
if (
  process.env.NODE_ENV === 'production' &&
  (!secret || secret.length < 32 || /^CHANGE_ME/i.test(secret))
) {
  throw new Error('Set JWT_SECRET to a random value of at least 32 characters.');
}
module.exports = secret || 'local_dev_secret_change_before_real_use_please';
