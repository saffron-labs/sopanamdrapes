import type { SiteContent } from './site-content';

const PAGES: Record<string, { seo?: keyof SiteContent['seo']['pages']; policy?: keyof SiteContent['policies'] }> = {
  home: { seo: 'home' }, 'index.html': { seo: 'home' },
  'bridal.html': { seo: 'bridal' }, 'festive.html': { seo: 'festive' }, 'celebrations.html': { seo: 'festive' },
  'occasions.html': { seo: 'parties' }, 'everyday.html': { seo: 'everyday' }, 'accessories.html': { seo: 'ornaments' },
  'styling-room.html': { seo: 'styling' },
  'returns.html': { policy: 'returns' }, 'shipping.html': { policy: 'shipping' }, 'privacy.html': { policy: 'privacy' }, 'terms.html': { policy: 'terms' },
};

const attr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** JSON inside <script>: no "</script>", no HTML comment openers, no line separators. */
const inlineJson = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

function setMeta(html: string, re: RegExp, value: string): string {
  return html.replace(re, (_m, before: string, after: string) => `${before}${attr(value)}${after}`);
}

export type ProductMeta = { title: string; description: string; image?: string };

export function withPageMeta(html: string, c: SiteContent, page: string, origin: string, product: ProductMeta | null = null): string {
  const p = PAGES[page] ?? {};
  const seo = p.seo ? c.seo.pages[p.seo] : undefined;
  const policy = p.policy ? c.policies[p.policy] : undefined;
  const title = product ? `${product.title} · Sopanam Drapes` : policy ? `${policy.title} · Sopanam Drapes` : seo?.title || 'Sopanam Drapes';
  const description = product?.description || seo?.description || c.seo.pages.home.description;
  const picture = product?.image || c.seo.shareImage;
  const image = /^https:/.test(picture) ? picture : `${origin}/${picture.replace(/^\//, '')}`;
  let out = html.replace(/<title>[^<]*<\/title>/, `<title>${attr(title)}</title>`);
  out = setMeta(out, /(<meta name="description" content=")[^"]*(")/, description);
  out = setMeta(out, /(<meta property="og:title" content=")[^"]*(")/, title);
  out = setMeta(out, /(<meta property="og:description" content=")[^"]*(")/, description);
  out = setMeta(out, /(<meta property="og:image" content=")[^"]*(")/, image);
  return out.replace('</head>', `<script>window.__SITE__=${inlineJson(c)}</script></head>`);
}

