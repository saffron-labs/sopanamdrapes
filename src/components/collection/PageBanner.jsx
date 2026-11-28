import { Link } from 'react-router-dom';

const Arrow = () => <span aria-hidden="true">→</span>;

/** Hero banner above each collection page, from the live pages. */
const BANNERS = {
  bridal: {
    label: 'The Bridal House',
    slide: 'on-light left no-shade',
    img: 'hero-bride',
    tall: true,
    alt: 'A bride in a red and gold silk saree with a jasmine and rose garland and gold temple jewellery looks down with a soft smile',
    eyebrow: 'The bridal house',
    hl: (
      <>
        Silk she will be <em>remembered in.</em>
      </>
    ),
    lead: 'Kanjivaram and Banarasi sarees with a full set of gold, from necklace to waistband.',
    cta: [
      ['#collection', 'Shop the edit'],
      ['#look', 'See the styled set', true],
    ],
  },
  festive: {
    label: 'Festive Collection',
    slide: 'on-dark left',
    img: 'hero-pink',
    alt: 'Festive Kerala Silk Sarees',
    eyebrow: 'FESTIVE COLLECTION',
    hl: (
      <>
        Celebrate Traditions.
        <br />
        in Timeless Elegance.
      </>
    ),
    lead: 'Grace for every festival, woven in silk.',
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
    img: 'hero-blue',
    alt: 'Curated celebrations sarees and jewellery',
    eyebrow: 'CELEBRATIONS',
    hl: (
      <>
        Celebrate traditions.
        <br />
        In timeless elegance.
      </>
    ),
    lead: "A curated collection for life's most cherished moments.",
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
    img: 'hero-plate',
    objectPosition: '50% 32%',
    alt: 'The Saree Collection · Timeless drapes, endless elegance',
    eyebrow: 'THE SAREE COLLECTION',
    hl: (
      <>
        Timeless drapes.
        <br />
        Endless elegance.
      </>
    ),
  },
  everyday: {
    label: 'Everyday & office',
    slide: 'on-light right top',
    img: 'hero-mint',
    alt: 'A woman in a mint green soft silk saree with a slim gold border holds a cup in a bright airy room with a vase of orange flowers',
    eyebrow: 'Everyday and office',
    hl: (
      <>
        Silk light enough for <em>every day.</em>
      </>
    ),
    lead: 'Cotton and easy silk sarees for long working days.',
    cta: [
      ['#collection', 'Shop the edit'],
      ['#look', 'See the styled set', true],
    ],
  },
  ornaments: {
    label: 'Ornaments',
    slide: 'on-dark left strong',
    img: 'hero-orn',
    alt: 'A smiling bride in a red and gold silk saree with a jasmine garland and layered gold jewellery holds a plate of sweets',
    eyebrow: 'Jewellery, matched',
    hl: (
      <>
        Every detail, <em>already chosen.</em>
      </>
    ),
    lead: 'Necklaces, bangles, earrings, rings, anklets, bracelets and waistbands. Buy a piece, or build a full set with your saree.',
    cta: [
      ['#collection', 'Shop ornaments'],
      ['/styling-room.html', 'Build a look', true],
    ],
  },
};

export function PageBanner({ pageKey }) {
  const b = BANNERS[pageKey];
  if (!b) return null;
  return (
    <section className={`banner${b.tall ? '' : ' banner-short'}`} aria-label={b.label}>
      <div className="slides">
        <article className={`slide ${b.slide} is-active`}>
          <picture>
            <source media="(max-width:860px)" srcSet={`img/${b.img}-phone.jpg`} />
            <img
              src={`img/${b.img}-2048.jpg`}
              srcSet={`img/${b.img}-1280.jpg 1440w, img/${b.img}-2048.jpg 2048w`}
              sizes="100vw"
              width="2048"
              height={b.tall ? 1152 : 720}
              style={b.objectPosition ? { objectPosition: b.objectPosition } : undefined}
              alt={b.alt}
            />
          </picture>
          <div className="banner-copy">
            <p className="eyebrow">{b.eyebrow}</p>
            <h1 className="hl">{b.hl}</h1>
            {b.lead && <p className="lead">{b.lead}</p>}
            {b.cta && (
              <div className="cta">
                {b.cta.map(([to, label, ghost], i) => {
                  const cls = ghost ? 'btn ghost' : 'btn';
                  return to.startsWith('#') ? (
                    <a key={i} className={cls} href={to}>
                      {label}
                    </a>
                  ) : (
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
