import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <main id="main-content" className="sub-page">
      <section className="sub-hero">
        <p className="eyebrow">404</p>
        <h1>This page <em>doesn't exist.</em></h1>
        <p className="sub-lead">It may have moved, or the link may be wrong.</p>
        <Link className="text-link" to="/">Back to home <span aria-hidden="true">↗</span></Link>
      </section>
    </main>
  );
}
