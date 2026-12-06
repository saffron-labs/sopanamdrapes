'use client';

import { useEffect, useState } from 'react';

type Snap = {
  now: number; pages: { name: string; n: number }[]; devices: { name: string; n: number }[];
  feed: { text: string; at: string; device: string; source: string }[]; at: string;
};

const ago = (iso: string) => {
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  return `${Math.floor(s / 3600)} hr ago`;
};
const pageName = (p: string) => (p === '/' ? 'Home page' : p.replace(/^\//, '').replace(/[-/]/g, ' '));

export function LivePanel({ initial }: { initial: Snap }) {
  const [snap, setSnap] = useState(initial);
  const [offline, setOffline] = useState(false);
  const [, tick] = useState(0);

  useEffect(() => {
    let stop = false;
    const pull = async () => {
      if (document.hidden) return;
      try {
        const r = await fetch('/admin/intelligence/live', { cache: 'no-store' });
        if (r.status === 401) { window.location.href = '/admin/login'; return; }
        if (!r.ok) throw new Error('bad');
        const next = (await r.json()) as Snap;
        if (!stop) { setSnap(next); setOffline(false); }
      } catch { if (!stop) setOffline(true); }
    };
    const a = setInterval(pull, 8000);
    const b = setInterval(() => tick((n) => n + 1), 15000);
    const onVis = () => { if (!document.hidden) void pull(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { stop = true; clearInterval(a); clearInterval(b); document.removeEventListener('visibilitychange', onVis); };
  }, []);

  const phones = snap.devices.find((d) => d.name === 'mobile')?.n ?? 0;
  return (
    <section className="live" aria-label="Visitors on the site right now">
      <div className="live-main">
        <div className="live-top"><span className={`pulse${offline ? ' off' : ''}`} aria-hidden /><span>{offline ? 'Reconnecting' : 'On the site right now'}</span></div>
        <div className="live-n" aria-live="polite">{snap.now}</div>
        <div className="live-sub">
          {snap.now === 0 ? 'Nobody is browsing at this moment.' : `${snap.now === 1 ? 'person is' : 'people are'} browsing. ${phones} on a phone, ${snap.now - phones} on a larger screen.`}
        </div>
        {snap.pages.length > 0 ? (
          <ul className="live-pages">{snap.pages.map((p) => <li key={p.name}><span>{pageName(p.name)}</span><b>{p.n}</b></li>)}</ul>
        ) : null}
      </div>
      <div className="live-feed">
        <h3>What they are doing</h3>
        {snap.feed.length === 0 ? <p className="mute">Activity shows up here as visitors browse.</p> : (
          <ul>{snap.feed.map((f, i) => <li key={`${f.at}${i}`}><span>{f.text}</span><em>{ago(f.at)}</em></li>)}</ul>
        )}
      </div>
    </section>
  );
}
