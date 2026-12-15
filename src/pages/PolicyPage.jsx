import { Link } from 'react-router-dom';
import { SITE, waLink } from '../data/site';
import { PolicyText } from '../lib/richText';
import { Footer } from '../components/layout/Footer';

/** Returns, Shipping, Privacy and Terms: plain pages whose words the owner writes on the Site content page. */
export function PolicyPage({ policy }) {
  const p = SITE.policies[policy];
  const c = SITE.contact;
  return (
    <main id="mainContent" className="wrap policy-page">
      {/* Not a <nav>: site.css styles every bare nav as the header menu. */}
      <div className="policy-crumb" role="navigation" aria-label="Breadcrumb">
        <Link to="/">Home</Link> <span aria-hidden="true">/</span> <span>{p.title}</span>
      </div>
      <article className="policy-body">
        <h1>{p.title}</h1>
        <PolicyText text={p.body} />
        <section className="policy-contact" aria-label="Contact us">
          <h2>Questions?</h2>
          <p>
            {waLink() && (
              <>
                <a href={waLink()} target="_blank" rel="noopener noreferrer">
                  WhatsApp{c.phone ? ` ${c.phone}` : ''}
                </a>
                {c.email ? ' · ' : ''}
              </>
            )}
            {c.email && <a href={`mailto:${c.email}`}>{c.email}</a>}
          </p>
          {(c.address || c.hours) && <p className="policy-meta">{[c.address, c.hours].filter(Boolean).join(' · ')}</p>}
        </section>
      </article>
      <Footer />
    </main>
  );
}
