import { Link } from 'react-router-dom';
import { SITE, builtInSrcSet } from '../../data/site';
import { Headline } from '../../lib/richText';

/**
 * Hero banner above each collection page. The photo and words come from the Site content page (SITE.collections).
 * Every banner has the same layout (src/styles/banner.css): a small label and a headline of two lines at most, centred
 * top to bottom. Only the side the words sit on, light or dark words, and the one button are set here.
 */
const BANNERS = {
  bridal: { label: 'The Bridal House', slide: 'on-light left' },
  festive: { label: 'Festive & celebrations', slide: 'on-light right mustard' },
  parties: { label: 'The Saree Collection', slide: 'on-dark left' },
  everyday: { label: 'Everyday & office', slide: 'on-light right' },
  ornaments: { label: 'Accessories', slide: 'on-dark left', button: ['#collection', 'Shop accessories'], link: ['/styling-room.html', 'Build a look'] },
};

export function PageBanner({ pageKey }) {
  const b = BANNERS[pageKey];
  const c = SITE.collections[pageKey];
  if (!b || !c) return null;
  return (
    <section className="banner banner-short" aria-label={b.label}>
      <div className="slides">
        <article className={`slide ${b.slide} is-active`}>
          <picture>
            {c.imagePhone && <source media="(max-width:860px)" srcSet={c.imagePhone} />}
            <img
              src={c.image}
              srcSet={builtInSrcSet(c.image)}
              sizes="100vw"
              width="2048"
              height="720"
              style={c.focus !== '50% 50%' ? { objectPosition: c.focus } : undefined}
              alt={c.alt}
            />
          </picture>
          <div className="banner-copy">
            {c.eyebrow && <p className="eyebrow">{c.eyebrow}</p>}
            <h1 className="hl">
              <Headline text={c.headline} />
            </h1>
            {c.lead && <p className="lead">{c.lead}</p>}
            {b.button && (
              <div className="cta">
                <Link className="btn" to={b.button[0]}>
                  {b.button[1]}
                </Link>
                <Link className="banner-link" to={b.link[0]}>
                  {b.link[1]}
                </Link>
              </div>
            )}
          </div>
        </article>
      </div>
    </section>
  );
}
