'use client';
// A small drop-down of checkboxes: which shop pages a saree is shown on (Bridal, Festive, ...), or, with
// `options={FESTIVAL_OPTIONS}`, which festivals it is for (Onam, Vishu, ...).
// The checkboxes are plain form inputs named `name`; `marker` tells the server the picker was sent, so none ticked means none.
import { useEffect, useRef, useState } from 'react';

// Celebrations was merged into Festive (Dec 2026), so it is no longer offered.
export const PAGE_LABELS: Record<string, string> = { bridal: 'Bridal', festive: 'Festive', occasions: 'Occasions', everyday: 'Everyday' };
export const FESTIVAL_OPTIONS: Record<string, string> = { Onam: 'Onam', Vishu: 'Vishu', Deepavali: 'Deepavali', Pongal: 'Pongal', Christmas: 'Christmas', Perunnal: 'Perunnal' };

export function PagesPicker({ name, marker, selected = [], empty = 'Choose pages', all = 'All pages', label, options = PAGE_LABELS }: { name: string; marker?: string; selected?: string[]; empty?: string; all?: string; label: string; options?: Record<string, string> }) {
  const [on, setOn] = useState<string[]>(selected);
  const ref = useRef<HTMLDetailsElement>(null);
  // Close when clicking anywhere else, like a normal drop-down.
  useEffect(() => {
    const close = (e: MouseEvent) => { if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.open = false; };
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, []);
  const text = on.length === 0 ? empty : on.length === Object.keys(options).length ? all : on.map((w) => options[w]).join(', ');
  return (
    <details ref={ref} className={`bk-pages${on.length ? '' : ' none'}`}>
      <summary aria-label={label}>{text}</summary>
      {marker ? <input type="hidden" name={marker} value="1" /> : null}
      <div className="bk-pages-menu" role="group" aria-label={label}>
        {Object.entries(options).map(([k, l]) => (
          <label key={k}><input type="checkbox" name={name} value={k} checked={on.includes(k)} onChange={(e) => setOn((cur) => (e.target.checked ? [...cur, k] : cur.filter((x) => x !== k)))} /> {l}</label>
        ))}
      </div>
    </details>
  );
}
