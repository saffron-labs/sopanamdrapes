import { Link } from 'react-router-dom';
import { Footer } from '../components/layout/Footer';

export function NotFoundPage() {
  return (
    <main id="mainContent">
      <div className="wrap" style={{ padding: '96px 0', textAlign: 'center' }}>
        <p className="eyebrow">404</p>
        <h1 style={{ fontSize: 'clamp(34px,4.6vw,52px)', marginTop: 12 }}>That page has drifted off the rack.</h1>
        <p style={{ color: 'var(--muted)', marginTop: 12 }}>We couldn't find what you were looking for.</p>
        <div style={{ marginTop: 28 }}>
          <Link className="btn" to="/">
            Back to home
          </Link>
        </div>
      </div>
      <div className="wrap">
        <Footer />
      </div>
    </main>
  );
}
