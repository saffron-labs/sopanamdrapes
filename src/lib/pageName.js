/** The live site's page name for a route: '/bridal.html' -> 'bridal', '/' -> 'index'. */
export function pageName(pathname) {
  const name = (pathname.split('/').pop() || 'index.html').replace('.html', '') || 'index';
  // The page is called Accessories now, but its internal key (Sakhi context, titles, nav) stays 'ornaments'.
  return name === 'accessories' ? 'ornaments' : name;
}
