'use client';
// Click any photo inside a .ph frame to see it full size. One listener for the whole page.
import { useEffect, useRef, useState } from 'react';

export function PhotoZoom() {
  const [shown, setShown] = useState<{ src: string; alt: string } | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const t = e.target;
      if (!(t instanceof HTMLImageElement) || !t.closest('.ph')) return;
      setShown({ src: t.currentSrc || t.src, alt: t.alt });
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, []);

  useEffect(() => {
    if (!shown) return;
    const prev = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setShown(null); };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); prev?.focus(); };
  }, [shown]);

  if (!shown) return null;
  return (
    <div className="zoom" role="dialog" aria-modal="true" aria-label={shown.alt || 'Photo'} onClick={() => setShown(null)}>
      <button ref={closeRef} className="zoom-x" type="button" aria-label="Close photo" onClick={() => setShown(null)}>×</button>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={shown.src} alt={shown.alt} onClick={(e) => e.stopPropagation()} />
      <a className="zoom-open" href={shown.src} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>Open original</a>
    </div>
  );
}
