import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { loadLiveCatalogue } from './lib/liveCatalogue';
import { loadLiveSite } from './lib/liveSite';
import { applySite } from './data/site';
import { previewSale } from './lib/festive';
import { ShopProvider } from './context/ShopContext';
import './styles/motion.css';
import './styles/product.css';
import './styles/mobile.css';
import './styles/account.css';
import './styles/phone.css';
import './styles/phone-screens.css';
import './styles/phone-account.css';
import './styles/phone-room.css';
import './styles/account-lite.css';
import './styles/brand.css';
import './styles/card-a.css';
import './styles/festive.css';
import './styles/site-content.css';
import './styles/trust.css';
import './styles/festive-page.css';
import './styles/checkout.css';
import './styles/banner.css';
import './styles/home-hero.css';

/**
 * Where the site lives: '/sopanamdrapes' on GitHub Pages, '' on Vercel or locally.
 * Read from this bundle's own URL (…/assets/index-xyz.js), so one build works on both.
 */
const basename = new URL(import.meta.url).pathname.replace(/\/(assets|src)\/[^/]*$/, '');

/**
 * Photos, Sakhi's page and other files use relative paths (img/…, stylist.html).
 * Pin them to the site's folder so they still resolve when the address has no
 * trailing slash (saffronlabs.in/sopanamdrapes) or comes from a client-side route.
 */
const base = document.createElement('base');
base.href = `${location.origin}${basename}/`;
document.head.prepend(base);

// Catalogue first (the site content can name a lead saree from it), then the owner's site content.
// A problem here must never stop the page from drawing: the built-in copy stays.
Promise.all([loadLiveCatalogue(), loadLiveSite()]).then(([, site]) => {
  if (site) applySite(site);
  previewSale();
}).catch((e) => console.error('[site content]', e)).then(() =>
  createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter basename={basename}>
      <ShopProvider>
        <App />
      </ShopProvider>
    </BrowserRouter>
  </StrictMode>
  )
);
