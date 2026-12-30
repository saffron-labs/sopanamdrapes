import type { NextConfig } from 'next';

const isDev = process.env.NODE_ENV !== 'production';

// The admin is server-rendered only; the storefront pages are static files served from /public.
const csp = [
  "default-src 'self'",
  // Razorpay Checkout is loaded by the storefront, not the admin. Storefront CSP is set per-route below.
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ');

const baseHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(self)' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
];

// The shop's own pages. Google sign-in opens a window that must be able to answer back, and Sakhi runs in a frame of the same site.
const shopHeaders = [
  ...baseHeaders.filter((h) => !['Cross-Origin-Opener-Policy', 'Permissions-Policy'].includes(h.key)),
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(self "https://api.razorpay.com" "https://checkout.razorpay.com")' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'Content-Security-Policy', value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'" },
];

const config: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  experimental: { serverActions: { bodySizeLimit: '6mb' } },
  serverExternalPackages: ['postgres', '@electric-sql/pglite'],
  // The built storefront is copied into /public. Its home page and page addresses are served through
  // /storefront-page, which adds the title, description, share image and content set on /admin/content.
  async rewrites() {
    const pages = ['bridal', 'festive', 'occasions', 'everyday', 'accessories', 'styling-room', 'saree', 'accessory', 'returns', 'shipping', 'privacy', 'terms'];
    return {
      beforeFiles: [
        { source: '/', destination: '/storefront-page/home' },
        { source: `/:file(${pages.map((p) => `${p}\\.html`).join('|')})`, destination: '/storefront-page/:file' },
      ],
      afterFiles: [], fallback: [],
    };
  },
  // Renamed and merged pages: keep old links, bookmarks and search results working.
  // Ornaments is now Accessories; Celebrations was merged into Festive (Dec 2026).
  async redirects() {
    return [
      { source: '/ornaments.html', destination: '/accessories.html', permanent: true },
      { source: '/celebrations.html', destination: '/festive.html', permanent: true },
    ];
  },
  async headers() {
    return [
      // First, so the stricter rules below win for the admin and the API.
      { source: '/:path*', headers: shopHeaders },
      { source: '/admin/:path*', headers: [...baseHeaders, { key: 'Content-Security-Policy', value: csp }, { key: 'X-Frame-Options', value: 'DENY' }, { key: 'Cache-Control', value: 'no-store' }] },
      { source: '/api/:path*', headers: [...baseHeaders, { key: 'Cache-Control', value: 'no-store' }] },
      // A header set here wins over the route's own, so the public catalogue needs its cache rule here too. Without it
      // every page view waits for the function and the database. Same value as api/v1/catalog/route.ts.
      { source: '/api/v1/catalog', headers: [{ key: 'Cache-Control', value: 'public, s-maxage=20, stale-while-revalidate=60' }] },
    ];
  },
};

export default config;
