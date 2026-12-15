import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { loadLiveCatalogue } from './lib/liveCatalogue';
import { ShopProvider } from './context/ShopContext';
import './styles/home.css';
import './styles/motion.css';
import './styles/product.css';
import './styles/mobile.css';
import './styles/account.css';
import './styles/phone.css';
import './styles/phone-screens.css';
import './styles/phone-account.css';
import './styles/brand.css';
import './styles/card-a.css';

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

loadLiveCatalogue().then(() =>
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
