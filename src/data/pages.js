import { BRIDAL_FULL, saree } from './catalog';

/**
 * Collection pages, ported from each live page's window.PAGE_CFG plus its headings.
 * `set` is the ornament set styled with the lead saree.
 */
export const COLLECTION_PAGES = {
  bridal: {
    key: 'bridal',
    path: '/bridal.html',
    navLabel: 'Bridal',
    crumb: 'The Bridal House',
    title: 'The Bridal House',
    sub: 'Muhurtham to reception. Heavy Kanjivaram and Banarasi silks, curated with pure temple gold.',
    sarees: ['SA00002', 'SA00001'],
    more: ['SA00007', 'SA00006', 'SA00004'],
    lead: 'SA00002',
    set: BRIDAL_FULL,
  },
  festive: {
    key: 'festive',
    path: '/festive.html',
    navLabel: 'Festive',
    crumb: 'Festive Kerala',
    title: 'All Sarees',
    sub: 'A curated collection of our finest festive sarees, ready to ship.',
    intro: 'festive',
    sarees: ['SA00007', 'SA00002', 'SA00001', 'SA00004'],
    more: ['SA00006', 'SA00008', 'SA00003'],
    lead: 'SA00007',
    set: saree('SA00007').combo,
  },
  celebrations: {
    key: 'celebrations',
    path: '/celebrations.html',
    navLabel: 'Celebrations',
    crumb: 'Celebrations',
    title: 'All Sarees',
    sub: 'A curated collection of our finest festive sarees, ready to ship.',
    intro: 'celebrations',
    sarees: ['SA00006', 'SA00004'],
    more: ['SA00002', 'SA00001', 'SA00008'],
    lead: 'SA00006',
    set: saree('SA00006').combo,
  },
  parties: {
    key: 'parties',
    path: '/occasions.html',
    navLabel: 'Occasions',
    crumb: 'All Sarees',
    title: 'All Sarees',
    sub: 'A curated collection of our finest festive sarees, ready to ship.',
    sarees: ['SA00001', 'SA00007', 'SA00002', 'SA00004', 'SA00003', 'SA00006', 'SA00005', 'SA00008'],
    more: ['SA00002', 'SA00005'],
    lead: 'SA00001',
    set: saree('SA00001').combo,
  },
  everyday: {
    key: 'everyday',
    path: '/everyday.html',
    navLabel: 'Everyday',
    crumb: 'Everyday & office',
    title: 'Everyday & Office',
    sub: 'Breathable cotton and tussar silk for effortless poise from morning to evening.',
    sarees: ['SA00005', 'SA00008'],
    more: ['SA00003', 'SA00007', 'SA00006'],
    lead: 'SA00005',
    set: { earrings: 'OR00007', bangles: 'OR00004' },
  },
};

/** Main navigation, in order. */
export const NAV = [
  ['/bridal.html', 'Bridal'],
  ['/festive.html', 'Festive'],
  ['/celebrations.html', 'Celebrations'],
  ['/occasions.html', 'Occasions'],
  ['/everyday.html', 'Everyday'],
  ['/accessories.html', 'Accessories'],
  ['/styling-room.html', 'Styling Room'],
];

/** "Other chapters": which House Edit card each page hides (it would link to itself). */
export const EDIT_EXCLUDE = {
  bridal: 'kanchipuram',
  festive: 'kasavu',
  celebrations: 'banarasi',
  parties: 'trending',
  everyday: 'tussar',
  ornaments: 'organza',
};

/** Ask Sakhi subtitle per page. */
export const SAKHI_LINES = {
  bridal: 'Style my bridal look',
  festive: 'Style my Onam look',
  celebrations: 'Style my festive look',
  occasions: 'Style my party look',
  everyday: 'Style my office look',
  ornaments: 'Help me pick accessories',
};
