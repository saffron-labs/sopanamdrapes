import { Link } from 'react-router-dom';
import { SITE, builtInSrcSet } from '../../data/site';
import { Headline } from '../../lib/richText';

const Arrow = () => <span aria-hidden="true">→</span>;

/**
 * Hero banner above each collection page. The photo and words come from the Site content page (SITE.collections);
 * the layout of each banner (which side the words sit on, light or dark text, its buttons) stays fixed here.
 */
const BANNERS = {
  bridal: {
    label: 'The Bridal House',
    slide: 'on-light left no-shade',
    tall: true,
    cta: [
      ['#collection', 'Shop the edit'],
      ['#look', 'See the styled set', true],
    ],
  },
  festive: {
    label: 'Festive Collection',
    slide: 'on-dark left',
    cta: [
      [
        '#collection',
        <>
          Explore Festive Collection <Arrow />
        </>,
      ],
    ],
  },
  celebrations: {
    label: 'Celebrations',
    slide: 'on-dark right',
    cta: [
      [
        '#collection',
        <>
          Explore Collection <Arrow />
        </>,
      ],
    ],
  },
  parties: {
    label: 'The Saree Collection',
    slide: 'on-dark left',
  },
  everyday: {
    label: 'Everyday & office',
    slide: 'on-light right top',
    cta: [
      ['#collection', 'Shop the edit'],
      ['#look', 'See the styled set', true],
    ],
  },
  ornaments: {
    label: 'Accessories',
    slide: 'on-dark left strong',
    cta: [
      ['#collection', 'Shop accessories'],
      ['/styling-room.html', 'Build a look', true],
    ],
  },
};

export function PageBanner({ pageKey }) {
  const b = BANNERS[pageKey];
  const c = SITE.collections[pageKey];
  if (!b || !c) return null;
  return (
    <section className={`banner${b.tall ? '' : ' banner-short'}`} aria-label={b.label}>
      <div className="slides">
        <article className={`slide ${b.slide} is-active`}>
          <picture>
            {c.imagePhone && <source media="(max-width:860px)" srcSet={c.imagePhone} />}
            <img
              src={c.image}
              srcSet={builtInSrcSet(c.image)}
              sizes="100vw"
              width="2048"
              height={b.tall ? 1152 : 720}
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
            {b.cta && (
              <div className="cta">
                {b.cta.map(([to, label, ghost], i) => {
                  const cls = ghost ? 'btn ghost' : 'btn';
                  return (
                    <Link key={i} className={cls} to={to}>
                      {label}
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </article>
      </div>
    </section>
  );
}
