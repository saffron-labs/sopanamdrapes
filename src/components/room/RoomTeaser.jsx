import { Fragment } from 'react';
import { Link } from 'react-router-dom';
import { ORN, RULES, SAREES, leadSaree, sareeSrc, ornSrc } from '../../data/catalog';
import { inr } from '../../lib/format';
import { lookTotals } from '../../lib/looks';
import { SareeImg } from '../cards/SareeImg';
import { RevealHeading } from '../RevealHeading';

/** The carved frame around the teaser photo (objectBoundingBox units). */
const FRAME =
  'M0.5,0.0 C0.6282,0.0 0.7154,0.0221 0.7564,0.0643 C0.7769,0.0846 0.8051,0.0809 0.8282,0.0772 C0.9487,0.0625 1.0,0.1085 1.0,0.1728 C1.0,0.2371 1.0,0.2831 1.0,0.3199 C1.0,0.3428 0.9692,0.3428 0.9692,0.3658 C0.9692,0.3888 1.0,0.3888 1.0,0.4118 C1.0,0.6324 1.0,0.7702 1.0,0.8438 C1.0,0.8897 0.9769,0.9127 0.9359,0.9191 C0.9077,0.9237 0.9,0.9412 0.8718,0.9485 C0.7564,0.9651 0.6154,0.9614 0.5615,0.9706 C0.5282,0.9761 0.5154,0.9926 0.5,1.0 C0.4846,0.9926 0.4718,0.9761 0.4385,0.9706 C0.3846,0.9614 0.2436,0.9651 0.1282,0.9485 C0.1,0.9412 0.0923,0.9237 0.0641,0.9191 C0.0231,0.9127 0.0,0.8897 0.0,0.8438 C0.0,0.7702 0.0,0.6324 0.0,0.4118 C0.0,0.3888 0.0308,0.3888 0.0308,0.3658 C0.0308,0.3428 0.0,0.3428 0.0,0.3199 C0.0,0.2831 0.0,0.2371 0.0,0.1728 C0.0,0.1085 0.0513,0.0625 0.1718,0.0772 C0.1949,0.0809 0.2231,0.0846 0.2436,0.0643 C0.2846,0.0221 0.3718,0.0 0.5,0.0 Z';

/** Home: a slim preview of the Styling Room with one composed look. */
export function RoomTeaser() {
  const s = leadSaree('SA00001', 'bridal');
  const t = lookTotals(s, s.combo);
  const pieces = [[sareeSrc(s.id), s.name, s.eff], ...t.ids.map((id) => [ornSrc(id), ORN[id].name, ORN[id].eff])];
  const starts = SAREES.filter((x) => x.id !== s.id).slice(0, 4);

  return (
    <section id="roomTeaser" className="room-teaser full-bleed-edge" aria-labelledby="teaserTitle">
      <div className="rt-in">
        <svg className="rt-defs" width="0" height="0" aria-hidden="true" focusable="false">
          <clipPath id="rtFrame" clipPathUnits="objectBoundingBox">
            <path d={FRAME} />
          </clipPath>
        </svg>
        <Link className="rt-photo" to={`/styling-room.html?style=${s.id}`} aria-label="Open this look in the Styling Room">
          <SareeImg id={s.id} alt={`${s.name}, ${s.tone}, styled with accessories`} />
          <span className="rt-label" aria-hidden="true">
            <b>{s.fabric.replace(/ Silk$/, '')}</b>
            <small>The styled look</small>
          </span>
          <svg className="rt-line" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
            <path d={FRAME} transform="translate(.5 .5) scale(.955 .968) translate(-.5 -.5)" />
          </svg>
        </Link>
        <div className="rt-copy">
          <p className="room-eyebrow">The Sopanam Styling Room</p>
          <RevealHeading id="teaserTitle">A look, beautifully composed.</RevealHeading>
          <p className="rt-sub">Pick a saree, add its accessories, see the total. {RULES.bundleMinPieces} or more pieces take {RULES.bundlePercent}% off the jewellery.</p>
          <div className="rt-look">
            {pieces.map(([img, name, price], i) => (
              <Fragment key={img}>
                {i > 0 && (
                  <span className="rt-plus" aria-hidden="true">
                    +
                  </span>
                )}
                <span className="rt-piece">
                  <img src={img} alt="" loading="lazy" />
                  <b>{name}</b>
                  <span>{inr(price)}</span>
                </span>
              </Fragment>
            ))}
            <span className="rt-eq" aria-hidden="true">
              =
            </span>
            <span className="rt-total">
              <b>{inr(t.total)}</b>
              {t.save > 0 && <span>you save {inr(t.save + (s.mrp - s.eff))}</span>}
            </span>
          </div>
          <div className="rt-cta">
            <Link className="btn" to="/styling-room.html">
              Compose your own look <span aria-hidden="true">→</span>
            </Link>
            <Link className="btn ghost" to="/styling-room.html?sakhi=1">
              Help me choose
            </Link>
          </div>
        </div>
        <div className="rt-starts">
          <p className="rt-starts-h">Or start from</p>
          <div className="rt-grid">
            {starts.map((x) => (
              <Link key={x.id} className="rt-start" to={`/styling-room.html?style=${x.id}`}>
                <SareeImg id={x.id} />
                <span>
                  {x.name}
                  <small>{x.tone}</small>
                </span>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
