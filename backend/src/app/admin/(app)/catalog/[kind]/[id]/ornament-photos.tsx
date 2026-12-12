'use client';
// "Make the other two photos with AI": quotes the Higgsfield price first, runs only after the admin confirms,
// then polls until the photos are ready to approve.
import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { quoteShotsAction, refreshShotsAction, startShotsAction } from '../../../../ornament-shot-actions';

type Quote = Extract<Awaited<ReturnType<typeof quoteShotsAction>>, { ok: true }>['quote'];
const usd = (n: number) => `$${n < 1 ? n.toFixed(3).replace(/0$/, '') : n.toFixed(2)}`;

export function GenerateShots({ id, pending, labels }: { id: string; pending: number; labels: Record<string, string> }) {
  const router = useRouter();
  const [quote, setQuote] = useState<Quote | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, start] = useTransition();

  useEffect(() => {
    if (!pending) return;
    const until = Date.now() + 15 * 60_000;
    const t = setInterval(async () => {
      if (Date.now() > until) return clearInterval(t);
      const r = await refreshShotsAction(id);
      if (r.ok && r.changed) router.refresh();
    }, 6000);
    return () => clearInterval(t);
  }, [pending, id, router]);

  const ask = () => start(async () => {
    setMsg(null);
    const r = await quoteShotsAction(id);
    if (!r.ok) { setMsg({ ok: false, text: r.error }); return; }
    const q = r.quote;
    if (q.problem) { setMsg({ ok: false, text: 'Add the product photo first. The AI photos are made from it' }); return; }
    if (!q.configured) { setMsg({ ok: false, text: 'Higgsfield is not set up on this server yet (HIGGSFIELD_API_KEY_ID and HIGGSFIELD_API_KEY_SECRET)' }); return; }
    if (!q.views) { setMsg({ ok: false, text: 'Both photos already exist or are being made' }); return; }
    setQuote(q);
  });

  const go = () => start(async () => {
    if (!quote) return;
    const r = await startShotsAction(id, quote.usdTotal);
    setQuote(null);
    if (!r.ok) { setMsg({ ok: false, text: r.error }); return; }
    setMsg({ ok: r.started > 0, text: `Started ${r.started} photo${r.started === 1 ? '' : 's'} (${usd(r.usd)}). They appear for approval in about a minute.${r.skipped.length ? ` Skipped: ${r.skipped.slice(0, 3).join('; ')}` : ''}` });
    router.refresh();
  });

  const overCap = quote && quote.usdTotal != null && quote.spentTodayUsd + quote.usdTotal > quote.capUsd;
  return (
    <div className="bk-gen">
      {!quote ? (
        <button type="button" className="btn ghost sm" onClick={ask} disabled={busy}>{busy ? 'Checking the price…' : 'Make the empty photos with AI'}</button>
      ) : (
        <div className="bk-quote" role="dialog" aria-label="Confirm generation">
          <div><strong>{quote.views} photo{quote.views === 1 ? '' : 's'}</strong>: {quote.shots.map((s) => labels[s] ?? s).join(', ')}</div>
          <div className="sub">
            {quote.usdTotal != null ? <>About <b>{usd(quote.usdEach!)}</b> each, <b>{usd(quote.usdTotal)}</b> in all (≈ ₹{quote.inrTotal}). </> : <>Higgsfield did not give a price; its listed rate applies. </>}
            Today so far: {usd(quote.spentTodayUsd)} of the {usd(quote.capUsd)} daily limit. Model: {quote.model}.
          </div>
          <div className="actions" style={{ marginTop: 8 }}>
            <button type="button" className="btn sm" onClick={go} disabled={busy || !!overCap}>{busy ? 'Starting…' : `Generate ${quote.views} photo${quote.views === 1 ? '' : 's'}`}</button>
            <button type="button" className="btn ghost sm" onClick={() => setQuote(null)} disabled={busy}>Cancel</button>
            {overCap ? <span className="sub" style={{ color: 'var(--cb-down)' }}>Over today&apos;s limit</span> : null}
          </div>
        </div>
      )}
      {msg ? <div className="sub" role={msg.ok ? 'status' : 'alert'} style={{ marginTop: 6, color: msg.ok ? 'var(--cb-up)' : 'var(--cb-down)' }}>{msg.text}</div> : null}
      {pending ? <div className="sub" style={{ marginTop: 6 }}>{pending} photo{pending === 1 ? '' : 's'} being made…</div> : null}
    </div>
  );
}

const MAX_BYTES = 5 * 1024 * 1024;

/** A photo chooser for the new-ornament form (inside the main form, so no nested form). Shows what was picked. */
export function ShotPicker({ name, label, hint }: { name: string; label: string; hint?: string }) {
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState('');
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const onChoose = (input: HTMLInputElement) => {
    const file = input.files?.[0];
    setError(''); setPreview(null);
    if (!file) return;
    if (file.size > MAX_BYTES) { input.value = ''; setError('That photo is over 5 MB. Please use a smaller one'); return; }
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { input.value = ''; setError('Please choose a JPG, PNG or WebP photo'); return; }
    setPreview(URL.createObjectURL(file));
  };
  return (
    <div className="bk-view">
      <strong>{label}</strong>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <div className="ph">{preview ? <img src={preview} alt={label} /> : 'Empty'}</div>
      <input name={name} type="file" accept="image/jpeg,image/png,image/webp" aria-label={`Photo for ${label}`} onChange={(e) => onChoose(e.target)} />
      {hint ? <div className="sub">{hint}</div> : null}
      {error ? <div className="sub" role="alert" style={{ color: 'var(--cb-bad, #b3261e)' }}>{error}</div> : null}
    </div>
  );
}
