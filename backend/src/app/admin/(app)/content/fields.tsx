'use client';
import { useId, type ReactNode } from 'react';

export const HEADLINE_HINT = '*stars* make words italic; a new line breaks the line';

export function Text({ label, value, onChange, hint, max, area, rows }: { label: string; value: string; onChange: (v: string) => void; hint?: string; max: number; area?: boolean; rows?: number }) {
  const id = useId();
  const near = value.length > max * 0.9;
  return (
    <div className="field">
      <label htmlFor={id}>{label} {hint ? <span className="hint">{hint}</span> : null} <span className={`sc-count${near ? ' near' : ''}`}>{value.length}/{max}</span></label>
      {area
        ? <textarea id={id} value={value} maxLength={max} rows={rows ?? 4} onChange={(e) => onChange(e.target.value)} />
        : <input id={id} value={value} maxLength={max} onChange={(e) => onChange(e.target.value)} />}
    </div>
  );
}

export const Card = ({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) => (
  <div className="card"><h2>{title}</h2>{sub ? <p className="sub sc-cardsub">{sub}</p> : null}{children}</div>
);


export const LINKS: [string, string][] = [
  ['/bridal.html', 'Bridal'], ['/festive.html', 'Festive & celebrations'], ['/festive.html?festival=onam#collection', 'Festive: Onam'],
  ['/festive.html?festival=vishu#collection', 'Festive: Vishu'], ['/festive.html?festival=deepavali#collection', 'Festive: Deepavali'], ['/festive.html?festival=pongal#collection', 'Festive: Pongal'], ['/occasions.html', 'All sarees'],
  ['/everyday.html', 'Everyday'], ['/accessories.html', 'Accessories'], ['/styling-room.html', 'Styling Room'], ['/#collection', 'Home: saree collection'],
];
export function LinkPicker({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const id = useId();
  return (
    <div className="field"><label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {LINKS.map(([to, l]) => <option key={to} value={to}>{l}</option>)}
        {!LINKS.some(([to]) => to === value) ? <option value={value}>{value}</option> : null}
      </select></div>
  );
}

