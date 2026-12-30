import { Link } from 'react-router-dom';
import { LogoStacked } from '../brand/Logo';
import { RULES } from '../../data/catalog';
import { POLICY_PAGES, SITE, waLink } from '../../data/site';

/** Instagram, Facebook and YouTube links, when the owner has set them. */
export const socialLinks = () =>
  [
    ['Instagram', SITE.contact.instagram],
    ['Facebook', SITE.contact.facebook],
    ['YouTube', SITE.contact.youtube],
  ].filter(([, url]) => url);

/**
 * Site footer. On the home page it carries its own .wrap; on the other pages it
 * sits inside the page's .wrap, as on the live site.
 */
export function Footer({ ownWrap = false }) {
  const body = (
    <>
      <div className="footer-top">
        <div className="footer-brand-block">
          <h3 className="footer-brand">
            <LogoStacked className="footer-logo" title="Sopanam Drapes" />
          </h3>
          <p className="footer-tagline">South Indian sarees &amp; matching accessories, ready to wear for the moments that matter.</p>
          <div className="footer-atelier-meta">
            {SITE.contact.address && <span>{SITE.contact.address}</span>}
            {SITE.contact.hours && <span>{SITE.contact.hours}</span>}
          </div>
        </div>
        <div className="footer-nav-block">
          <div className="footer-col">
            <h4>Curated Edits</h4>
            <ul>
              <li><Link to="/bridal.html">The Bridal House</Link></li>
              <li><Link to="/festive.html">Festive Kerala</Link></li>
              <li><Link to="/occasions.html?occasion=parties">Occasions &amp; Parties</Link></li>
              <li><Link to="/everyday.html">Everyday &amp; Office</Link></li>
            </ul>
          </div>
          <div className="footer-col">
            <h4>The Archive</h4>
            <ul>
              <li><Link to="/accessories.html">Fine Accessories</Link></li>
              <li><Link to="/occasions.html">All sarees</Link></li>
              <li><Link to="/styling-room.html">Styling Room</Link></li>
              <li className="hide-phone"><Link to="/#heritage">Our Heritage</Link></li>
            </ul>
          </div>
          <div className="footer-col">
            <h4>Client Concierge</h4>
            <ul>
              {waLink() && <li><a href={waLink()} target="_blank" rel="noopener noreferrer">WhatsApp Stylist{SITE.contact.phone ? ` · ${SITE.contact.phone}` : ''}</a></li>}
              {SITE.contact.email && <li><a href={`mailto:${SITE.contact.email}`}>{SITE.contact.email}</a></li>}
              {socialLinks().map(([name, url]) => (
                <li key={name}><a href={url} target="_blank" rel="noopener noreferrer">{name}</a></li>
              ))}
              {POLICY_PAGES.map(([key, to]) => (
                <li key={key}><Link to={to}>{SITE.policies[key].title}</Link></li>
              ))}
            </ul>
          </div>
        </div>
      </div>
      <div className="footer-bottom">
        <p>&copy; 2026 Sopanam Drapes Private Limited. All rights reserved.</p>
        <p className="footer-payments">{RULES.onlinePayments ? 'UPI · RuPay · Visa · Mastercard · NetBanking · Cash on Delivery' : 'Cash on Delivery'}</p>
      </div>
    </>
  );

  return <footer className="luxury-footer">{ownWrap ? <div className="wrap">{body}</div> : body}</footer>;
}
