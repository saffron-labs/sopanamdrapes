/** Line icons for the account panel (1.5px stroke, currentColor). */
const line = (children) =>
  function Glyph(props) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
        {children}
      </svg>
    );
  };

export const ParcelGlyph = line(
  <>
    <path d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5z" />
    <path d="M3.5 7.5 12 12l8.5-4.5M12 12v9M7.8 5.3l8.4 4.5" />
  </>
);
export const HeartGlyph = line(<path d="M12 20s-7.5-4.6-7.5-10.1A4.2 4.2 0 0 1 12 7.4a4.2 4.2 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z" />);
export const LooksGlyph = line(
  <>
    <path d="M12 4.5a1.8 1.8 0 1 1 1.8 1.8c-.8 0-1.8.5-1.8 1.4V9" />
    <path d="M12 9 3.5 15.6c-.8.6-.4 1.9.6 1.9h15.8c1 0 1.4-1.3.6-1.9z" />
  </>
);
export const ProfileGlyph = line(
  <>
    <circle cx="12" cy="8.5" r="3.5" />
    <path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5" />
    <path d="m18.5 3.5.5 1.4 1.4.5-1.4.5-.5 1.4-.5-1.4-1.4-.5 1.4-.5z" />
  </>
);
export const PinGlyph = line(
  <>
    <path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z" />
    <circle cx="12" cy="10" r="2.3" />
  </>
);
export const SparkGlyph = line(
  <>
    <path d="M12 3.5 13.6 9l5.4 1.6-5.4 1.6L12 17.7l-1.6-5.5L5 10.6 10.4 9z" />
    <path d="m18.5 16 .6 1.9 1.9.6-1.9.6-.6 1.9-.6-1.9-1.9-.6 1.9-.6z" />
  </>
);
export const EyeGlyph = line(
  <>
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
    <circle cx="12" cy="12" r="3" />
  </>
);
export const ArrowGlyph = line(<path d="M5 12h14M13 6l6 6-6 6" />);
export const ChevronDownGlyph = line(<path d="m6 9.5 6 6 6-6" />);
export const ChevronGlyph = line(<path d="m9.5 6 6 6-6 6" />);
export const BackGlyph = line(<path d="M15 6l-6 6 6 6" />);
export const TruckGlyph = line(
  <>
    <path d="M2.5 6.5h11v9h-11zM13.5 9.5h4l3 3v3h-7" />
    <circle cx="6.5" cy="17" r="1.6" />
    <circle cx="17" cy="17" r="1.6" />
  </>
);
export const CheckGlyph = line(<path d="m5 12.5 4.2 4L19 7" />);
export const ExitGlyph = line(<path d="M14 4.5h4.5v15H14M10 8l-4 4 4 4M6 12h10" />);
export const HelpGlyph = line(
  <>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M9.6 9.4a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.1-2.4 3.7M12 16.8v.2" />
  </>
);

/** WhatsApp's mark, in its brand green. */
export function WhatsAppGlyph(props) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" {...props}>
      <path
        fill="#25D366"
        d="M12 2.2a9.7 9.7 0 0 0-8.3 14.7L2.3 21.8l5-1.3A9.7 9.7 0 1 0 12 2.2z"
      />
      <path
        fill="#fff"
        d="M17.3 14.4c-.3-.1-1.7-.8-1.9-.9-.3-.1-.5-.1-.7.1l-.9 1.1c-.2.2-.3.2-.6.1a7.8 7.8 0 0 1-3.9-3.4c-.3-.5.3-.5.8-1.6.1-.2 0-.4 0-.5l-.9-2.1c-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.4s1 2.8 1.2 3c.1.2 2 3.1 4.9 4.3 1.8.8 2.5.8 3.4.7.6-.1 1.7-.7 1.9-1.4.2-.7.2-1.2.2-1.4-.1-.1-.3-.2-.6-.3z"
      />
    </svg>
  );
}

/** The pleat-steps mark from the brand: fanned lines rising like temple steps. */
export function PleatMark(props) {
  return (
    <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" aria-hidden="true" {...props}>
      <path d="M14 50h36M17 44h30M20 38h24M23 32h18M26 26h12M29 20h6" />
      <path d="M32 8c-3 3-3 7 0 9 3-2 3-6 0-9z" />
    </svg>
  );
}

/** Faint gold line-art lily for the corner of the signed-in panel. */
export function FloralCorner(props) {
  return (
    <svg viewBox="0 0 200 200" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M190 200c-8-40-30-70-70-95M150 200c4-30-6-58-30-95M120 105c-6-26-4-52 10-78 14 22 16 52-10 78z" />
      <path d="M120 105c-24-14-50-14-78 6 24 18 54 16 78-6zM120 105c22-24 50-34 80-26-12 28-44 40-80 26z" />
      <path d="M120 105c-30 4-52 20-62 48 28 6 56-8 62-48zM120 105c8 30 4 60-14 90M120 105c-8 20-30 36-40 62" />
      <path d="M130 27c-4 24-6 50-10 78M42 111c26 0 52-2 78-6M200 79c-28 8-56 14-80 26" />
      <circle cx="120" cy="105" r="3" />
      <circle cx="128" cy="62" r="1.5" />
      <circle cx="80" cy="108" r="1.5" />
      <circle cx="165" cy="92" r="1.5" />
    </svg>
  );
}
