'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';

const ICONS: Record<string, ReactNode> = {
  '/admin/intelligence': <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Zm10 3.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z" />,
  '/admin': <path d="M4 13h6V4H4v9Zm0 7h6v-4H4v4Zm10 0h6V11h-6v9Zm0-16v4h6V4h-6Z" />,
  '/admin/orders': <path d="M6 7h12l-1 13H7L6 7Zm3 0a3 3 0 0 1 6 0" />,
  '/admin/catalog': <path d="M3 12 12 3h8v8l-9 9-8-8Zm13-4h.01" />,
  '/admin/customers': <path d="M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-6 9c0-3.3 2.7-6 6-6s6 2.7 6 6m1-15a3 3 0 0 1 0 6m2 4c2.3.6 4 2.6 4 5" />,
  '/admin/promos': <path d="M19 5 5 19M7.5 9a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Zm9 9a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z" />,
  '/admin/settings': <path d="M4 7h10m4 0h2M4 17h2m4 0h10M14 4v6m-4 4v6" />,
  '/admin/team': <path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6l-7-3Zm-3 9 2 2 4-4" />,
  '/admin/audit': <path d="M12 7v5l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />,
};

const PALETTES = [
  { id: 'mono', label: 'Mono', swatch: 'linear-gradient(135deg,#121212 50%,#d2d2cd 50%)' },
  { id: 'pastel', label: 'Pastel', swatch: 'linear-gradient(135deg,#a9d2f1 33%,#a7e1ca 33% 66%,#f6b4a3 66%)' },
  { id: 'ocean', label: 'Ocean', swatch: 'linear-gradient(135deg,#173f5f 50%,#9fdce0 50%)' },
  { id: 'sage', label: 'Sage', swatch: 'linear-gradient(135deg,#234a3a 50%,#bfe0c4 50%)' },
] as const;

const Icon = ({ children }: { children: ReactNode }) => (
  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);

export function Dock({ links, signOut, who }: { links: { href: string; label: string }[]; signOut: () => void | Promise<void>; who: string }) {
  const path = usePathname();
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [palette, setPalette] = useState<string>('mono');
  const [pop, setPop] = useState(false);

  useEffect(() => {
    const r = document.getElementById('cb-root');
    if (!r) return;
    setTheme(r.dataset.theme === 'dark' ? 'dark' : 'light');
    setPalette(r.dataset.palette || 'mono');
  }, []);

  const apply = (key: 'theme' | 'palette', v: string) => {
    const r = document.getElementById('cb-root');
    if (r) r.dataset[key] = v;
    try { localStorage.setItem(`sd-admin-${key}`, v); } catch { /* private mode */ }
  };
  const flip = () => { const n = theme === 'dark' ? 'light' : 'dark'; setTheme(n); apply('theme', n); };
  const pick = (id: string) => { setPalette(id); apply('palette', id); setPop(false); };

  return (
    <nav className="dock" aria-label="Admin">
      <Link href="/admin" className="dock-btn dock-brand" aria-label="Sopanam Drapes admin home">
        <svg width="22" height="22" viewBox="0 0 34 34" fill="none" aria-hidden="true"><path d="M3 31h28M7 31V23h6M13 23v-8h6M19 15V7h8" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
        <span className="dock-tip">Sopanam Drapes</span>
      </Link>
      <span className="dock-sep" aria-hidden="true" />
      {links.map((l) => {
        const on = l.href === '/admin' ? path === '/admin' : path.startsWith(l.href);
        return (
          <Link key={l.href} href={l.href} className="dock-btn" aria-current={on ? 'page' : undefined} aria-label={l.label}>
            <Icon>{ICONS[l.href]}</Icon>
            <span className="dock-tip">{l.label}</span>
          </Link>
        );
      })}
      <span className="dock-sep" aria-hidden="true" />
      <div className="dock-wrap">
        <button type="button" className="dock-btn" onClick={() => setPop((o) => !o)} aria-expanded={pop} aria-haspopup="dialog" aria-label="Colour palette">
          <Icon><path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-.9 2-1.8 0-1.2-1-1.5-1-2.7 0-1 .8-1.5 1.8-1.5H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3Zm-4 9a1 1 0 1 1 0-2 1 1 0 0 1 0 2Zm2-4a1 1 0 1 1 0-2 1 1 0 0 1 0 2Zm5 0a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z" /></Icon>
          <span className="dock-tip">Palette</span>
        </button>
        {pop && (
          <div className="pal-pop" role="dialog" aria-label="Colour palette">
            <b>Palette</b>
            {PALETTES.map((p) => (
              <button key={p.id} type="button" aria-pressed={palette === p.id} onClick={() => pick(p.id)}><i style={{ background: p.swatch }} />{p.label}</button>
            ))}
          </div>
        )}
      </div>
      <button type="button" className="dock-btn" onClick={flip} aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}>
        <Icon>{theme === 'dark' ? <path d="M12 4V2m0 20v-2M4 12H2m20 0h-2M5.6 5.6 4.2 4.2m15.6 15.6-1.4-1.4M5.6 18.4l-1.4 1.4M19.8 4.2l-1.4 1.4M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10Z" /> : <path d="M20 14.5A8 8 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z" />}</Icon>
        <span className="dock-tip">{theme === 'dark' ? 'Light theme' : 'Dark theme'}</span>
      </button>
      <form action={signOut}>
        <button type="submit" className="dock-btn" aria-label="Sign out">
          <Icon><path d="M9 4H5v16h4m6-12 4 4-4 4m4-4H9" /></Icon>
          <span className="dock-tip">Sign out · {who}</span>
        </button>
      </form>
    </nav>
  );
}
