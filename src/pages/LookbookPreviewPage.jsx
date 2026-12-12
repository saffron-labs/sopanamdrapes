import { useLayoutEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ORN, SLOT_LABEL, saree } from '../data/catalog';
import { inr } from '../lib/format';
import { RunwayLookbook } from '../components/lookbook/RunwayLookbook';
import { Footer } from '../components/layout/Footer';
import '../styles/lookbook.css';

/** Preview only: the runway lookbook with the real catalogue. */
const ORDER = ['SA00001', 'SA00002', 'SA00007', 'SA00004', 'SA00006', 'SA00003', 'SA00008'];

const LOOKS = ORDER.map((id) => {
  const s = saree(id);
  const ornaments = Object.values(s.combo || {})
    .map((oid) => ORN[oid])
    .filter(Boolean)
    .slice(0, 2);
  return {
    src: `img/cut/${id}.webp`,
    alt: `${s.name} in ${s.tone}`,
    name: `${s.name} · ${s.tone}`,
    products: [
      { kind: 'Saree', name: s.name, price: inr(s.eff), src: `img/cut/${id}.webp`, crop: { top: 0.12, bottom: 0.72 } },
      ...ornaments.map((o) => ({ kind: SLOT_LABEL[o.slot], name: o.name, price: inr(o.eff), src: `img/orn/${o.id}-s.jpg` })),
    ],
  };
});

export function LookbookPreviewPage() {
  const navigate = useNavigate();
  const [header, setHeader] = useState(74);
  useLayoutEffect(() => {
    const el = document.querySelector('header');
    if (!el) return undefined;
    const ro = new ResizeObserver(() => setHeader(el.getBoundingClientRect().bottom));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <main id="mainContent">
      <RunwayLookbook
        looks={LOOKS}
        eyebrow="The Sopanam Runway"
        title="Festive Edit"
        blurb="Seven drapes, each styled with its matching accessories. Scroll to bring the next look forward."
        topOffset={Math.round(header)}
        onShopLook={(i) => navigate(`/styling-room.html?style=${ORDER[i]}`)}
      />
      <div className="wrap">
        <Footer />
      </div>
    </main>
  );
}
