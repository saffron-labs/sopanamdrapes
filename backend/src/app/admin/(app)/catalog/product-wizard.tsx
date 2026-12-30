'use client';
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';

type WizardStep = { id: string; title: string; hint: string; node: ReactNode };
type SummaryRow = { label: string; name: string; fmt?: 'rupees' | 'percent' | 'lines' | 'multi' };

type Props = {
  action: (f: FormData) => void | Promise<void>;
  steps: WizardStep[];
  summary: SummaryRow[];
  hidden: Record<string, string>;
  /** New items keep a draft in this browser so a refresh or a failed save loses nothing. Edits pass null. */
  draftKey: string | null;
  /** Clears a stale draft once the item exists. */
  clearDraftKey?: string;
  canWrite: boolean;
  submitLabel: string;
};

// File inputs are skipped: a chosen file cannot be restored from a draft, and the browser blocks setting its value.
const fieldsOf = (root: HTMLElement) => Array.from(root.querySelectorAll<HTMLInputElement>('input[name],select[name],textarea[name]')).filter((el) => el.type !== 'file');

const readDraft = (key: string): Record<string, string | string[]> => {
  try { return JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, string | string[]>; } catch { return {}; }
};

const show = (form: HTMLFormElement, r: SummaryRow): string => {
  const els = Array.from(form.elements).filter((e): e is HTMLInputElement => (e as HTMLInputElement).name === r.name);
  if (r.fmt === 'multi') return els.filter((e) => e.checked).map((e) => e.parentElement?.textContent?.trim() ?? e.value).join(', ') || 'None';
  const val = (els[0]?.value ?? '').trim();
  if (!val) return 'Not set';
  if (r.fmt === 'rupees') return `₹${Number(val).toLocaleString('en-IN')}`;
  if (r.fmt === 'percent') return `${val}%`;
  if (r.fmt === 'lines') { const n = val.split('\n').filter((l) => l.trim()).length; return `${n} ${n === 1 ? 'item' : 'items'}`; }
  const sel = els[0] as unknown as HTMLSelectElement;
  return sel.tagName === 'SELECT' ? (sel.selectedOptions[0]?.textContent ?? val) : val;
};

/** One long form shown a few questions at a time. Every step stays mounted, so nothing is lost moving back and forth. */
export function ProductWizard({ action, steps, summary, hidden, draftKey, clearDraftKey, canWrite, submitLabel }: Props) {
  const formRef = useRef<HTMLFormElement>(null);
  const panels = useRef<(HTMLDivElement | null)[]>([]);
  const [i, setI] = useState(0);
  const [rows, setRows] = useState<{ label: string; value: string }[]>([]);
  const [restored, setRestored] = useState(false);
  const last = steps.length - 1;
  const editing = draftKey === null;

  useEffect(() => {
    if (clearDraftKey) localStorage.removeItem(clearDraftKey);
    const form = formRef.current;
    if (!draftKey || !form) return;
    const d = readDraft(draftKey);
    let any = false;
    for (const el of fieldsOf(form)) {
      const v = d[el.name];
      if (v == null) continue;
      any = true;
      if (el.type === 'checkbox') el.checked = (v as string[]).includes(el.value);
      else el.value = (Array.isArray(v) ? v[0] : v) ?? '';
    }
    if (any) setRestored(true);
  }, [draftKey, clearDraftKey]);

  const save = useCallback(() => {
    const form = formRef.current;
    if (!draftKey || !form) return;
    const d: Record<string, string | string[]> = {};
    for (const el of fieldsOf(form)) {
      if (el.type === 'checkbox') { const a = (d[el.name] as string[] | undefined) ?? []; if (el.checked) a.push(el.value); d[el.name] = a; }
      else d[el.name] = el.value;
    }
    localStorage.setItem(draftKey, JSON.stringify(d));
  }, [draftKey]);

  const stepOfInvalid = () => {
    for (let n = 0; n < panels.current.length; n++) {
      const p = panels.current[n];
      if (p && fieldsOf(p).some((el) => !el.checkValidity())) return n;
    }
    return -1;
  };

  const go = (n: number) => {
    if (n > i) { // moving forward: check this step first
      const p = panels.current[i];
      const bad = p ? fieldsOf(p).find((el) => !el.checkValidity()) : undefined;
      if (bad) { bad.reportValidity(); return; }
    }
    if (n === last && formRef.current) setRows(summary.map((r) => ({ label: r.label, value: show(formRef.current!, r) })));
    setI(n);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    const bad = stepOfInvalid();
    if (bad < 0) return;
    e.preventDefault();
    setI(bad);
    requestAnimationFrame(() => panels.current[bad] && fieldsOf(panels.current[bad]!).find((el) => !el.checkValidity())?.reportValidity());
  };

  return (
    <form ref={formRef} action={action} onSubmit={onSubmit} onChange={save} noValidate className="card wiz">
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <ol className="wiz-steps" aria-label="Steps">
        {steps.map((s, n) => (
          <li key={s.id} className={n === i ? 'on' : n < i ? 'done' : ''}>
            <button type="button" onClick={() => go(n)} aria-current={n === i ? 'step' : undefined}>
              <span className="dot">{n < i ? '✓' : n + 1}</span><span className="t">{s.title}</span>
            </button>
          </li>))}
      </ol>
      <div className="wiz-bar" aria-hidden><i style={{ width: `${((i + 1) / steps.length) * 100}%` }} /></div>
      {restored ? <div className="wiz-note">We brought back what you had typed earlier on this device.</div> : null}
      <fieldset disabled={!canWrite} style={{ border: 0, padding: 0, margin: 0 }}>
        {steps.map((s, n) => (
          <div key={s.id} ref={(el) => { panels.current[n] = el; }} hidden={n !== i} className="wiz-panel">
            <h2>{s.title}</h2>
            <p className="sub wiz-hint">{s.hint}</p>
            {s.node}
            {n === last ? (
              <dl className="wiz-sum">{rows.map((r) => <div key={r.label}><dt>{r.label}</dt><dd>{r.value}</dd></div>)}</dl>) : null}
          </div>))}
      </fieldset>
      <div className="wiz-nav">
        <button type="button" className="btn ghost" onClick={() => go(i - 1)} style={{ visibility: i === 0 ? 'hidden' : 'visible' }}>Back</button>
        <span className="sub">Step {i + 1} of {steps.length}</span>
        <span className="actions">
          {editing && canWrite && i !== last ? <button className="btn ghost" type="submit">{submitLabel}</button> : null}
          {/* The keys keep these two buttons apart: reused, the press on Next would also submit the form. */}
          {i < last ? <button key="next" type="button" className="btn" onClick={() => go(i + 1)}>Next</button>
            : canWrite ? <button key="submit" className="btn" type="submit">{submitLabel}</button> : null}
        </span>
      </div>
    </form>
  );
}
