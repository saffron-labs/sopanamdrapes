import { copyFileSync } from 'node:fs';
import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/**
 * The live site's page URLs. The app keeps them so old links, search results,
 * WhatsApp shares and Sakhi's own links all keep working.
 */
export const PAGE_FILES = [
  'bridal.html',
  'festive.html',
  'celebrations.html', // merged into Festive: still a real file so it boots the app, which redirects to festive.html
  'occasions.html',
  'everyday.html',
  'accessories.html',
  'ornaments.html', // old URL: still a real file so it boots the app, which redirects to accessories.html
  'styling-room.html',
  'saree.html',
  'accessory.html',
  'lookbook.html',
  'returns.html',
  'shipping.html',
  'privacy.html',
  'terms.html',
];

/**
 * GitHub Pages has no SPA fallback, so a refresh on /bridal.html would 404.
 * Writing the app shell under every page name (plus 404.html) means each URL is a
 * real file that boots the app, which then routes to the right page.
 */
function pageShells() {
  let outDir;
  return {
    name: 'sopanam-page-shells',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const shell = resolve(outDir, 'index.html');
      for (const file of [...PAGE_FILES, '404.html']) copyFileSync(shell, resolve(outDir, file));
    },
  };
}

// Relative base: every page sits at the top level, so the same build works at
// saffronlabs.in/sopanamdrapes/ (GitHub Pages) and at the root on Vercel.
export default defineConfig({
  base: './',
  plugins: [react(), pageShells()],
});
