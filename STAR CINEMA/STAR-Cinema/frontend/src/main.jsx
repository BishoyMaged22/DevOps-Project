import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { api, hasSession, loginUrl, setSession } from './api.js';
import Home from './Home.jsx';
import Auth from './Auth.jsx';
import Booking from './Booking.jsx';
import MyBookings from './MyBookings.jsx';
import Admin from './Admin.jsx';
import '../style.css';
import './booking.css';
import './app.css';

function Stars() {
  const canvas = useRef(null);
  useEffect(() => {
    const context = canvas.current.getContext('2d');
    if (!context) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let stars = [],
      frame;
    function draw() {
      context.clearRect(0, 0, innerWidth, innerHeight);
      for (const star of stars) {
        context.beginPath();
        context.arc(star.x, star.y, star.size, 0, Math.PI * 2);
        context.fillStyle = `rgba(186,230,253,${star.opacity})`;
        context.fill();
        star.y = (star.y - star.speed + innerHeight) % innerHeight;
      }
      if (!reduced && !document.hidden) frame = requestAnimationFrame(draw);
    }
    function resize() {
      cancelAnimationFrame(frame);
      const ratio = Math.min(devicePixelRatio || 1, 2);
      canvas.current.width = innerWidth * ratio;
      canvas.current.height = innerHeight * ratio;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      stars = Array.from({ length: 100 }, () => ({
        x: Math.random() * innerWidth,
        y: Math.random() * innerHeight,
        size: 0.3 + Math.random() * 1.5,
        speed: 0.08 + Math.random() * 0.25,
        opacity: 0.25 + Math.random() * 0.6,
      }));
      draw();
    }
    function visibility() {
      cancelAnimationFrame(frame);
      if (!document.hidden) draw();
    }
    resize();
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, []);
  return <canvas ref={canvas} id="starsCanvas" aria-hidden="true" />;
}

const route = location.pathname.replace(/\.html$/, '').replace(/\/$/, '') || '/';
const authPage = route === '/login' || route === '/register';
const titles = {
  '/': 'Movies',
  '/index': 'Movies',
  '/login': 'Login',
  '/register': 'Create account',
  '/booking': 'Book seats',
  '/bookings': 'My bookings',
  '/admin': 'Cinema admin',
};
document.title = (titles[route] || 'Page not found') + ' | STAR Cinema';
if (authPage) document.body.classList.add('auth-page');
if (route === '/register') document.body.classList.add('register-page');

function App() {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(hasSession);
  const [sessionError, setSessionError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    const expire = () => setUser(null);
    window.addEventListener('cinema-session-expired', expire);
    if (hasSession())
      api('/auth/me', { auth: true, signal: controller.signal })
        .then((r) => setUser(r.user))
        .catch((e) => {
          if (e.name !== 'AbortError' && e.status !== 401) setSessionError(e.message);
        })
        .finally(() => {
          if (!controller.signal.aborted) setChecking(false);
        });
    return () => {
      controller.abort();
      window.removeEventListener('cinema-session-expired', expire);
    };
  }, []);
  let page;
  if (route === '/' || route === '/index') page = <Home />;
  else if (authPage) page = <Auth register={route === '/register'} />;
  else if (route === '/booking') page = <Booking user={user} />;
  else if (route === '/bookings' || route === '/admin') {
    if (checking)
      page = (
        <main className="booking-page" role="status">
          Checking account…
        </main>
      );
    else if (!user)
      page = (
        <main className="booking-page">
          <a className="primary-button" href={loginUrl()}>
            Login to continue
          </a>
        </main>
      );
    else if (route === '/bookings') page = <MyBookings />;
    else
      page = user.isAdmin ? (
        <Admin />
      ) : (
        <main className="booking-page" role="alert">
          This page requires a cinema administrator.
        </main>
      );
  } else
    page = (
      <main className="booking-page">
        <h1>Page not found</h1>
        <a href="/">Back to movies</a>
      </main>
    );
  return (
    <>
      <Stars />
      <header className="navbar">
        <a href="/" className="logo">
          STAR Cinema
        </a>
        <nav className="nav-links" aria-label="Main navigation">
          <a href="/#movies">Movies</a>
          <a href="/#about">About</a>
          <a href="/#contact">Contact</a>
          {user ? (
            <>
              <a href="/bookings">My bookings</a>
              {user.isAdmin && <a href="/admin">Admin</a>}
              <button
                className="nav-button"
                onClick={() => {
                  setSession(null);
                  location.assign('/');
                }}
              >
                Logout
              </button>
            </>
          ) : (
            <>
              <a href="/login">Login</a>
              <a className="register-link" href="/register">
                Register
              </a>
            </>
          )}
        </nav>
      </header>
      {sessionError && <p role="alert">{sessionError}</p>}
      {page}
      <footer className="footer">
        <a href="/" className="footer-logo">
          STAR Cinema
        </a>
        <p>© 2026 STAR Cinema. All rights reserved.</p>
      </footer>
    </>
  );
}
createRoot(document.getElementById('root')).render(<App />);
