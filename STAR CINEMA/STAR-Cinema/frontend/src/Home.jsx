import { useState } from 'react';
import { useResource } from './useResource.js';

function MovieCard({ movie }) {
  const [broken, setBroken] = useState(false);
  return (
    <article className="movie-card">
      {movie.poster_url && !broken ? (
        <img src={movie.poster_url} alt="" loading="lazy" onError={() => setBroken(true)} />
      ) : (
        <div className="poster-placeholder" aria-hidden="true">
          ✦
        </div>
      )}
      <h3>{movie.title}</h3>
      <p className="movie-meta">
        {movie.genre} · {movie.duration_minutes} min
      </p>
      <a className="primary-button" href={'/booking?movieId=' + movie.id}>
        Book Now
      </a>
    </article>
  );
}

export default function Home() {
  const [contactSent, setContactSent] = useState(false);
  const [revision, refresh] = useState(0);
  const movies = useResource('/movies', { revision });
  return (
    <main>
      <section className="hero">
        <div className="hero-content">
          <p className="welcome-text">welcome to</p>
          <h1 className="cinema-title">S T A R Cinema</h1>
          <p className="hero-description">Your journey into the world of cinema starts here.</p>
          <a href="#movies" className="hero-button">
            Explore Movies
          </a>
        </div>
      </section>
      <section id="movies" className="movies-section">
        <div className="section-heading">
          <h2>Explore Movies</h2>
        </div>
        {movies.loading && <p role="status">Loading movies…</p>}
        {movies.error && (
          <p role="alert">
            {movies.error} <button onClick={() => refresh(revision + 1)}>Retry</button>
          </p>
        )}
        {movies.data?.movies.length === 0 && <p>No movies are listed yet.</p>}
        <div className="movie-grid">
          {movies.data?.movies.map((movie) => (
            <MovieCard key={movie.id} movie={movie} />
          ))}
        </div>
      </section>
      <section id="about" className="about-section">
        <div className="section-heading">
          <h2>About STAR Cinema</h2>
        </div>
        <div className="about-content">
          <p>
            Welcome to STAR Cinema, where every movie takes you on a new journey. Discover amazing
            stories, explore different worlds, and make every movie night special.
          </p>
        </div>
      </section>
      <section id="contact" className="contact-section">
        <div className="section-heading">
          <h2>Contact Us</h2>
        </div>
        <form
          className="contact-form"
          onSubmit={(event) => {
            event.preventDefault();
            setContactSent(true);
            event.currentTarget.reset();
          }}
        >
          <p>Practice contact form. Messages stay in your browser.</p>
          <label className="form-group">
            Your Name
            <input name="name" required />
          </label>
          <label className="form-group">
            Your Email
            <input name="email" type="email" required />
          </label>
          <label className="form-group">
            Your Message
            <textarea name="message" rows="4" required />
          </label>
          <button className="primary-button">Submit demo message</button>
          {contactSent && <p role="status">Demo form completed.</p>}
        </form>
      </section>
    </main>
  );
}
