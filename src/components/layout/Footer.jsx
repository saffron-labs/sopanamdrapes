import { Link } from 'react-router-dom';
import { LogoStacked } from '../brand/Logo';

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
            <span>Fort Kochi Store · Kerala 682001</span>
            <span>Mon – Sat · 10:00 AM – 7:00 PM IST</span>
          </div>
        </div>
        <div className="footer-nav-block">
          <div className="footer-col">
            <h4>Curated Edits</h4>
            <ul>
              <li><Link to="/bridal.html">The Bridal House</Link></li>
              <li><Link to="/festive.html">Festive Kerala</Link></li>
              <li><Link to="/celebrations.html">Celebrations</Link></li>
              <li><Link to="/occasions.html">Occasions &amp; Parties</Link></li>
              <li><Link to="/everyday.html">Everyday &amp; Office</Link></li>
            </ul>
          </div>
          <div className="footer-col">
            <h4>The Archive</h4>
            <ul>
              <li><Link to="/accessories.html">Fine Accessories</Link></li>
              <li><Link to="/#collection">All Sarees</Link></li>
              <li><Link to="/styling-room.html">Styling Room</Link></li>
              <li><Link to="/#heritage">Our Heritage</Link></li>
            </ul>
          </div>
          <div className="footer-col">
            <h4>Client Concierge</h4>
            <ul>
              <li><a href="https://wa.me/919847012345" target="_blank" rel="noopener noreferrer">WhatsApp Stylist · +91 98470 12345</a></li>
              <li><a href="mailto:care@sopanamdrapes.com">care@sopanamdrapes.com</a></li>
              <li><span>Silk Mark Certified Silks</span></li>
              <li><span>Insured Pan-India Delivery</span></li>
              <li><span>7-Day Boutique Returns</span></li>
            </ul>
          </div>
        </div>
      </div>
      <div className="footer-bottom">
        <p>&copy; 2026 Sopanam Drapes Private Limited. All rights reserved.</p>
        <p className="footer-payments">UPI · RuPay · Visa · Mastercard · NetBanking · Cash on Delivery</p>
      </div>
    </>
  );

  return <footer className="luxury-footer">{ownWrap ? <div className="wrap">{body}</div> : body}</footer>;
}
