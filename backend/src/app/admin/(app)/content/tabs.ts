/** Sections of the Site content page, in order. */
export const TABS = [
  ['home', 'Home page'],
  ['collections', 'Collection pages'],
  ['menu', 'Menu'],
  ['contact', 'Contact & store'],
  ['promises', 'Promises'],
  ['policies', 'Policy pages'],
  ['seo', 'Google & sharing'],
  ['festivals', 'Festivals & offers'],
  ['history', 'Versions & undo'],
] as const;
export type Tab = (typeof TABS)[number][0];
