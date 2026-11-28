/** The live site's page name for a route: '/bridal.html' -> 'bridal', '/' -> 'index'. */
export function pageName(pathname) {
  return (pathname.split('/').pop() || 'index.html').replace('.html', '') || 'index';
}
