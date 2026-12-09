import { useState } from 'react';
import { api, nextPage, setSession } from './api.js';

export default function Auth({ register }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const password = fields.get('password');
    if (register && password !== fields.get('confirmPassword')) {
      setError('Passwords do not match.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const data = await api(register ? '/auth/register' : '/auth/login', {
        method: 'POST',
        body: {
          ...(register && { name: fields.get('name').trim() }),
          email: fields.get('email').trim(),
          password,
        },
      });
      setSession(data.token);
      location.assign(nextPage());
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }
  const alternate = (register ? '/login' : '/register') + location.search;
  return (
    <main className="auth-container">
      <section className="auth-card">
        <div className="auth-icon" aria-hidden="true">
          ✦
        </div>
        <h1>{register ? 'Join STAR Cinema' : 'Welcome Back'}</h1>
        <form onSubmit={submit} className="auth-form">
          {register && (
            <label className="form-group">
              Full Name
              <input name="name" autoComplete="name" minLength="2" maxLength="100" required />
            </label>
          )}
          <label className="form-group">
            Email Address
            <input type="email" name="email" autoComplete="email" maxLength="190" required />
          </label>
          <label className="form-group">
            Password
            <input
              type="password"
              name="password"
              autoComplete={register ? 'new-password' : 'current-password'}
              minLength={register ? 8 : undefined}
              maxLength={register ? 72 : undefined}
              required
            />
          </label>
          {register && (
            <label className="form-group">
              Confirm Password
              <input type="password" name="confirmPassword" autoComplete="new-password" required />
            </label>
          )}
          <button className="auth-btn" disabled={busy}>
            {busy ? 'Please wait…' : register ? 'Create My Account' : 'Login to Your Account'}
          </button>
        </form>
        {error && (
          <p role="alert" className="form-feedback error">
            {error}
          </p>
        )}
        <p className="auth-footer">
          {register ? 'Already have an account?' : 'New to STAR Cinema?'}{' '}
          <a href={alternate}>{register ? 'Login' : 'Create an account'}</a>
        </p>
      </section>
    </main>
  );
}
