import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { COLLECTION_PAGES } from './data/pages';
import { setContextPage, startContextTracking } from './context/shopperContext';
import { pageName } from './lib/pageName';
import { startHeartbeat, track } from './lib/track';
import { Header } from './components/layout/Header';
import { MobileNav, MobileSearch } from './components/layout/MobileNav';
import { PageCurtain } from './components/layout/PageCurtain';
import { Overlays } from './components/overlays/Overlays';
import { SakhiLauncher } from './components/sakhi/SakhiLauncher';
import { CollectionPage } from './pages/CollectionPage';
import { HomePage } from './pages/HomePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { OrnamentsPage } from './pages/OrnamentsPage';
import { ProductPage } from './pages/ProductPage';
import { AccessoryPage } from './pages/AccessoryPage';
import { LookbookPreviewPage } from './pages/LookbookPreviewPage';
import { usePhone } from './phone/usePhone';
import { PhoneHome } from './phone/PhoneHome';
import { PhoneListing } from './phone/PhoneListing';
import { PhoneOrnaments } from './phone/PhoneOrnaments';
import { PhoneProduct } from './phone/PhoneProduct';
import { PhoneAccessory } from './phone/PhoneAccessory';
import { StylingRoomPage } from './pages/StylingRoomPage';
import { PhoneStylingRoom } from './phone/PhoneStylingRoom';
import { PolicyPage } from './pages/PolicyPage';
import { SiteNotices } from './components/layout/SiteNotices';
import { FestiveLayer } from './components/festive/Festive';
import { POLICY_PAGES, SITE } from './data/site';

const BODY_CLASS = {
  index: 'home-page',
  'styling-room': 'room-body studio-body',
};

/** Page name → its entry in the owner's Google titles (Site content → Google & sharing). */
const SEO_KEY = { index: 'home', bridal: 'bridal', festive: 'festive', occasions: 'parties', everyday: 'everyday', ornaments: 'ornaments', 'styling-room': 'styling' };

function pageMeta(page) {
  const policy = POLICY_PAGES.find(([key]) => key === page);
  if (policy) return { title: `${SITE.policies[page].title} · Sopanam Drapes`, description: SITE.seo.pages.home.description };
  const seo = SITE.seo.pages[SEO_KEY[page]];
  return { title: seo?.title || 'Sopanam Drapes', description: seo?.description || SITE.seo.pages.home.description };
}

/** Per-page body class and title, scroll position, and Sakhi's page context. */
function usePageEffects() {
  const { pathname, hash, key } = useLocation();
  const page = pageName(pathname);

  useEffect(() => {
    const cls = (BODY_CLASS[page] || '').split(' ').filter(Boolean);
    document.body.classList.add(...cls);
    // The saree and accessory pages name themselves after the product.
    if (page !== 'saree' && page !== 'accessory') {
      const meta = pageMeta(page);
      document.title = meta.title;
      document.querySelector('meta[name="description"]')?.setAttribute('content', meta.description);
    }
    setContextPage(page);
    return () => document.body.classList.remove(...cls);
  }, [page, pathname]);

  // New page: start at the top, or at the #section the link points to.
  useEffect(() => {
    if (!hash) {
      window.scrollTo(0, 0);
      return;
    }
    const raf = requestAnimationFrame(() => document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' }));
    return () => cancelAnimationFrame(raf);
    // key: clicking the same #link again is a new navigation and scrolls again
  }, [pathname, hash, key]);

  useEffect(() => startContextTracking(), []);

  useEffect(() => {
    track('pageview');
    startHeartbeat();
  }, [pathname]);
}

function CelebrationsRedirect() {
  const { search, hash } = useLocation();
  return <Navigate to={`/festive.html${search}${hash}`} replace />;
}

export default function App() {
  usePageEffects();
  const phone = usePhone();

  return (
    <div id="app">
      <SiteNotices />
      <Header />
      <MobileSearch />
      <Routes>
        <Route path="/" element={phone ? <PhoneHome /> : <HomePage />} />
        <Route path="/index.html" element={phone ? <PhoneHome /> : <HomePage />} />
        {Object.values(COLLECTION_PAGES).map((p) => (
          <Route key={p.key} path={p.path} element={phone ? <PhoneListing key={p.key} page={p} /> : <CollectionPage key={p.key} page={p} />} />
        ))}
        <Route path="/accessories.html" element={phone ? <PhoneOrnaments /> : <OrnamentsPage />} />
        <Route path="/ornaments.html" element={<Navigate to="/accessories.html" replace />} />
        {/* Celebrations was merged into Festive (Dec 2026); old links and search results land there. */}
        <Route path="/celebrations.html" element={<CelebrationsRedirect />} />
        <Route path="/styling-room.html" element={phone ? <PhoneStylingRoom /> : <StylingRoomPage />} />
        <Route path="/saree.html" element={phone ? <PhoneProduct /> : <ProductPage />} />
        <Route path="/accessory.html" element={phone ? <PhoneAccessory /> : <AccessoryPage />} />
        <Route path="/lookbook.html" element={<LookbookPreviewPage />} />
        {POLICY_PAGES.map(([key, path]) => (
          <Route key={key} path={path} element={<PolicyPage policy={key} />} />
        ))}
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
      <Overlays />
      <SakhiLauncher />
      <MobileNav />
      <PageCurtain />
      <FestiveLayer />
    </div>
  );
}
