/** Icons from the live site, drawn with site.css's stroke styles. */
const svg = (children) => (props) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" {...props}>
    {children}
  </svg>
);

export const MenuIcon = svg(<path d="M4 7h16M4 12h16M4 17h16" />);
export const SearchIcon = svg(
  <>
    <circle cx="11" cy="11" r="6.5" />
    <path d="M20 20l-4.2-4.2" />
  </>
);
export const AccountIcon = svg(
  <>
    <circle cx="12" cy="8.5" r="3.8" />
    <path d="M4.5 20c.9-3.8 4-5.6 7.5-5.6s6.6 1.8 7.5 5.6" />
  </>
);
export const ThemeIcon = svg(
  <>
    <circle cx="12" cy="12" r="8" />
    <path d="M12 4a8 8 0 010 16z" fill="currentColor" />
  </>
);
export const BagIcon = svg(
  <>
    <path d="M5.5 8.5h13l-1 11h-11z" />
    <path d="M9 8.5V7a3 3 0 016 0v1.5" />
  </>
);
export const CloseIcon = svg(<path d="M18 6L6 18M6 6l12 12" />);
export const HeartIcon = svg(
  <path d="M12 20.4l-1.35-1.23C5.4 14.42 2 11.34 2 7.55 2 4.46 4.42 2 7.5 2c1.74 0 3.41.81 4.5 2.09C13.09 2.81 14.76 2 16.5 2 19.58 2 22 4.46 22 7.55c0 3.79-3.4 6.87-8.65 11.63z" />
);
