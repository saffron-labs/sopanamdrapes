import { Link } from 'react-router-dom';
import { FESTIVALS } from '../../data/catalog';

function Crumbs({ label }) {
  return (
    <div className="subpage-crumbs">
      <Link to="/">Home</Link> / {label}
    </div>
  );
}

/** Link to the Festive page filtered to one festival (or all festive sarees), scrolled to the list. */
export const festivalLink = (key) => `/festive.html${key ? `?festival=${key}` : ''}#collection`;

/** Festive page: one photo card per festival. A card filters the list below to that festival. */
export function FestiveIntro({ crumb, active }) {
  return (
    <>
      <section className="band-section">
        <div className="wrap">
          <Crumbs label={crumb} />
          <div className="festive-split">
            <div className="festive-intro-col">
              <div className="festive-rule" aria-hidden="true"></div>
              <h2>
                Shop by
                <br />
                Celebration
              </h2>
              <p>
                Silks for celebrations,
                <br />
                tradition for generations.
              </p>
              <Link className="btn" to={festivalLink(null)}>
                Shop All Festive <span aria-hidden="true">→</span>
              </Link>
            </div>
            <div className="festive-mosaic">
              {FESTIVALS.filter((f) => f.card).map((f) => (
                <Link key={f.key} className={`festive-tile${active === f.key ? ' is-on' : ''}`} to={festivalLink(f.key)} aria-current={active === f.key ? 'true' : undefined}>
                  <div className="festive-tile-img">
                    <img src={f.img} alt={f.alt} width="800" height="680" loading="lazy" />
                  </div>
                  <div className="festive-tile-foot">
                    <div>
                      <strong>{f.name}</strong>
                      <small>{f.sub}</small>
                    </div>
                    <span className="arrow" aria-hidden="true">
                      →
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="ornaments-banner full-bleed-edge">
        <div className="ornaments-media" aria-hidden="true">
          <img src="img/ornaments-banner.jpg" alt="Antique gold accessories on cream silk" width="1408" height="768" loading="lazy" />
        </div>
        <div className="wrap ornaments-banner-inner">
          <div className="ornaments-copy">
            <h2>
              Complete the
              <br />
              Festive Look
            </h2>
            <p className="ornaments-sub">Pair with exquisite accessories for a flawless celebration.</p>
            <Link className="editorial-link" to="/accessories.html">
              Shop Jewellery <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
