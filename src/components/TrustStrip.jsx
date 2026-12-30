import { SITE } from '../data/site';

/**
 * The store's promises, shown where the buying decision happens: under the home
 * hero and on every saree page. The words are set on the Site content page; the icons stay in this order.
 */
const ICONS = ['silk', 'truck', 'return', 'chat'];

function PromiseIcon({ name }) {
  const common = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };
  switch (name) {
    case 'silk':
      return (
        <svg {...common}>
          <path d="M12 3l2.4 4.9 5.4.8-3.9 3.8.9 5.4L12 15.4l-4.8 2.5.9-5.4-3.9-3.8 5.4-.8z" />
        </svg>
      );
    case 'truck':
      return (
        <svg {...common}>
          <path d="M3 7h11v9H3zM14 10h4l3 3v3h-7" />
          <circle cx="7" cy="17.5" r="1.6" />
          <circle cx="17.5" cy="17.5" r="1.6" />
        </svg>
      );
    case 'return':
      return (
        <svg {...common}>
          <path d="M4 9h11a5 5 0 010 10H9" />
          <path d="M8 5L4 9l4 4" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <path d="M20 12a8 8 0 01-11.6 7.1L4 20l1-4.2A8 8 0 1120 12z" />
        </svg>
      );
  }
}

export function TrustStrip({ compact = false }) {
  return (
    <section className={`sd-promise full-bleed-edge${compact ? ' is-compact' : ''}`} aria-label="Our promises" data-keep-clear="">
      <ul className="sd-promise-list">
        {SITE.promises.map(({ title, text: line }, i) => (
          <li key={ICONS[i]} className="sd-promise-item">
            <span className="sd-promise-icon">
              <PromiseIcon name={ICONS[i]} />
            </span>
            <span className="sd-promise-text">
              <strong>{title}</strong>
              {!compact && line && <span>{line}</span>}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
