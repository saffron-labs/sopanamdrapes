'use client';
// A small drop-down of checkboxes: which shop pages a saree is shown on (Bridal, Festive, ...).
// The checkboxes are plain form inputs named `name`; `marker` tells the server the picker was sent, so none ticked means none.
import { useEffect, useRef, useState } from 'react';

export const PAGE_LABELS: Record<string, string> = { bridal: 'Bridal', festive: 'Festive', celebrations: 'Celebrations', occasions: 'Occasions', everyday: 'Everyday' };

export function PagesPicker({ name, marker, selected = [], empty = 'Choose pages', label }: { name: string; marker?: string; selected?: string[]; empty?: string; label: string }) {
  const [on, setOn] = useState<string[]>(selected);
  const ref = useRef<HTMLDetailsElement>(null);
  // Close when clicking anywhere else, like a normal drop-down.
  useEffect(() => {
    const close = (e: MouseEvent) => { if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.open = false; };
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, []);
  const text = on.length === 0 ? empty : on.length === Object.keys(PAGE_LABELS).length ? 'All pages' : on.map((w) => PAGE_LABELS[w]).join(', ');
  return (
    <details ref={ref} className={`bk-pages${on.length ? '' : ' none'}`}>
      <summary aria-label={label}>{text}</summary>
      {marker ? <input type="hidden" name={marker} value="1" /> : null}
      <div className="bk-pages-menu" role="group" aria-label={label}>
        {Object.entries(PAGE_LABELS).map(([k, l]) => (
          <label key={k}><input type="checkbox" name={name} value={k} checked={on.includes(k)} onChange={(e) => setOn((cur) => (e.target.checked ? [...cur, k] : cur.filter((x) => x !== k)))} /> {l}</label>
        ))}
      </div>
    </details>
  );
}
