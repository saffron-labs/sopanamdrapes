import { Link } from 'react-router-dom';

function Crumbs({ label }) {
  return (
    <div className="subpage-crumbs">
      <Link to="/">Home</Link> / {label}
    </div>
  );
}

const FESTIVE_TILES = [
  ['SA00001', 'Banarasi Silk Saree in royal maroon', 'Onam Collection', 'Grace in every drape'],
  ['SA00003', 'Chiffon Printed Saree in peach', 'Vishu Collection', 'A celebration in silk'],
  ['SA00002', 'Kanjivaram Silk Saree in emerald green', 'Deepavali Collection', 'Light up tradition'],
  ['SA00004', 'Organza Saree in royal blue', 'Pongal Collection', 'Harvest in elegance'],
];

/** Festive page: festival collections and the accessories banner, above the catalogue. */
export function FestiveIntro({ crumb }) {
  return (
    <>
      <section className="band-section">
        <div className="wrap">
          <Crumbs label={crumb} />
          <div className="festive-split">
            <div className="festive-intro-col">
              <div className="festive-rule" aria-hidden="true"></div>
              <h2>
                Our Festive
                <br />
                Collection
              </h2>
              <p>
                Silks for celebrations,
                <br />
                tradition for generations.
              </p>
              <Link className="btn" to="#collection">
                Shop All Festive <span aria-hidden="true">→</span>
              </Link>
            </div>
            <div className="festive-mosaic">
              {FESTIVE_TILES.map(([id, alt, title, sub]) => (
                <Link key={id} className="festive-tile" to={`/styling-room.html?style=${id}`}>
                  <div className="festive-tile-img">
                    <img src={`img/${id}.jpg`} alt={alt} width="800" height="680" loading="lazy" />
                  </div>
                  <div className="festive-tile-foot">
                    <div>
                      <strong>{title}</strong>
                      <small>{sub}</small>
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

const CELEB_CARDS = [
  ['/festive.html', 'img/celeb-onam.jpg', 'Onam Kasavu Cotton Saree', 'Onam', 'Grace in every drape'],
  ['/styling-room.html?style=SA00001', 'img/celeb-diwali.jpg', 'Deepavali Maroon Banarasi Silk Saree', 'Diwali', 'Light up traditions'],
  ['/bridal.html', 'img/celeb-vishu.jpg', 'Vishu Emerald Kanjivaram Silk Saree', 'Vishu', 'A season of joy'],
  ['#look', 'img/celeb-pongal.jpg', 'Pongal Royal Blue Silk Saree', 'Pongal', 'Tradition in style'],
];

/** Celebrations page: shop by celebration, above the catalogue. */
export function CelebrationsIntro({ crumb }) {
  return (
    <>
      <section className="band-section">
        <div className="wrap">
          <Crumbs label={crumb} />
          <div className="celeb-ruled-head">
            <h2>Shop by Celebration</h2>
          </div>
          <div className="celeb-row">
            {CELEB_CARDS.map(([to, img, alt, title, sub]) => (
              <Link key={title} className="celeb-card" to={to}>
                <img src={img} alt={alt} width="800" height="620" loading="lazy" />
                <div className="celeb-card-meta">
                  <div>
                    <strong>{title}</strong>
                    <small>{sub}</small>
                  </div>
                  <span className="celeb-circle-arrow" aria-hidden="true">
                    →
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
