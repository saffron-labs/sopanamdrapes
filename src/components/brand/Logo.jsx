import { MARK, WORD, LOTUS, FULL } from './logoPaths';

/**
 * The approved Sopanam Drapes logo as inline SVG. Every piece paints with
 * currentColor, so the surrounding CSS picks gold or maroon per background
 * (maroon on white, gold on maroon, dark mode and the home hero).
 */

// Horizontal lockup: the S mark beside SOPANAM / DRAPES (no lotus), sized to the mark's height.
const GAP = 110;
const WORD_SCALE = MARK.h / (WORD.h * 1.8);
const LOCKUP = { w: MARK.w + GAP + WORD.w * WORD_SCALE, h: MARK.h };

function Svg({ w, h, className, title, children }) {
  return (
    <svg
      viewBox={`0 0 ${Math.round(w)} ${Math.round(h)}`}
      className={className}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      {children}
    </svg>
  );
}

/** Mark only: favicons, tiny spots, loaders. */
export function LogoMark({ className, title }) {
  return (
    <Svg w={MARK.w} h={MARK.h} className={className} title={title}>
      <path fill="currentColor" d={MARK.d} />
    </Svg>
  );
}

/** Mark + wordmark on one line: headers and the footer. */
export function LogoLockup({ className, title }) {
  return (
    <Svg w={LOCKUP.w} h={LOCKUP.h} className={className} title={title}>
      <path fill="currentColor" d={MARK.d} />
      <path
        fill="currentColor"
        transform={`translate(${MARK.w + GAP} ${(LOCKUP.h - WORD.h * WORD_SCALE) / 2}) scale(${WORD_SCALE})`}
        d={WORD.d}
      />
    </Svg>
  );
}

/** The full stacked logo with the lotus: sign-in, 404, big spots. */
export function LogoStacked({ className, title }) {
  return (
    <Svg w={FULL.w} h={FULL.h} className={className} title={title}>
      <path fill="currentColor" d={FULL.d} />
    </Svg>
  );
}

export { LOTUS };
