import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { ShopProvider } from './context/ShopContext';
import './styles/home.css';

/**
 * Where the site lives: '/sopanamdrapes' on GitHub Pages, '' on Vercel or locally.
 * Read from this bundle's own URL (…/assets/index-xyz.js), so one build works on both.
 */
const basename = new URL(import.meta.url).pathname.replace(/\/(assets|src)\/[^/]*$/, '');

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter basename={basename}>
      <ShopProvider>
        <App />
      </ShopProvider>
    </BrowserRouter>
  </StrictMode>
);
