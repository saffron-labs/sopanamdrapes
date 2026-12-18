'use client';
// "Make this look with AI" inside a style suggestion box: sends the saree photo plus each picked accessory's photo,
// quotes the wallet price first, and shows the result for Use / Dismiss. The page's view generator polls for results.
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { lookDecisionAction, quoteLookAction, startLookAction } from '../../../../intake-actions';
import { WalletLine } from '../../../wallet/wallet-line';

export type LookGen = { id: string; look: string; status: string; url?: string; error?: string };
type Quote = Extract<Awaited<ReturnType<typeof quoteLookAction>>, { ok: true }>['quote'];

const inr = (paise: number) => '₹' + (paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 });

export function LookAi({ sareeId, look, lookName, picked, gens, onUse }: {
  sareeId: string; look: string; lookName: string; picked: string[]; gens: LookGen[]; onUse: (url: string) => void;
}) {
  const router = useRouter();
  const [quote, setQuote] = useState<Quote | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, start] = useTransition();
  const mine = gens.filter((g) => g.look === look);
  const running = mine.some((g) => g.status === 'queued' || g.status === 'in_progress');

  const ask = () => start(async () => {
    setMsg(null);
    const r = await quoteLookAction(sareeId, look, picked);
    if (!r.ok) { setMsg({ ok: false, text: r.error }); return; }
    if (!r.quote.configured) { setMsg({ ok: false, text: 'Higgsfield is not set up on this server yet' }); return; }
    if (r.quote.problem) { setMsg({ ok: false, text: r.quote.problem }); return; }
    setQuote(r.quote);
  });
  const go = () => start(async () => {
    if (!quote) return;
    const r = await startLookAction(sareeId, look, picked, quote.wallet.totalPaise);
    setQuote(null);
    if (!r.ok) { setMsg({ ok: false, text: r.error }); return; }
    setMsg({ ok: true, text: `Started (${inr(r.paise)} from the wallet). The photo appears here in about a minute.` });
    router.refresh();
  });
  const decide = (id: string, decision: 'approve' | 'reject') => start(async () => {
    setMsg(null);
    const r = await lookDecisionAction(id, decision);
    if (!r.ok) { setMsg({ ok: false, text: r.error }); return; }
    if (decision === 'approve' && r.url) { onUse(r.url); setMsg({ ok: true, text: 'Photo used for this look' }); }
    router.refresh();
  });

  return (
    <div className="lk-ai">
      {mine.length ? (
        <div className="lk-ai-list">{mine.map((g) => (
          <div key={g.id} className="lk-ai-item">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <div className={g.url || g.status === 'failed' ? 'ph' : 'ph making'}>{g.url ? <img src={g.url} alt={`AI photo for ${lookName}`} /> : g.status === 'failed' ? 'Failed' : 'Being made…'}</div>
            <div className="sub">{g.status === 'ready' ? 'Made with AI: check it matches the saree and accessories' : g.status === 'failed' ? (g.error ?? 'Failed') : 'Running'}</div>
            {g.status === 'ready' || g.status === 'failed' ? (
              <div className="actions">
                {g.status === 'ready' ? <button type="button" className="btn sm" disabled={busy} onClick={() => decide(g.id, 'approve')}>Use this photo</button> : null}
                <button type="button" className="btn ghost sm" disabled={busy} onClick={() => decide(g.id, 'reject')}>Dismiss</button>
              </div>) : null}
          </div>))}
        </div>) : null}
      {!quote ? (
        <button type="button" className="btn ghost sm" onClick={ask} disabled={busy || running || !picked.length}>{busy ? 'Checking the price…' : 'Make this look with AI'}</button>
      ) : (
        <div className="bk-quote" role="dialog" aria-label={`Confirm AI photo for ${lookName}`}>
          <div><strong>1 photo</strong> of the saree worn with {quote.pieces.map((p) => p.name).join(', ')} ({quote.references} reference photos).</div>
          <WalletLine w={quote.wallet} count={1} cost={quote} />
          <div className="actions" style={{ marginTop: 8 }}>
            <button type="button" className="btn sm" onClick={go} disabled={busy || quote.overCap || !quote.wallet.enough}>{busy ? 'Starting…' : 'Make the photo'}</button>
            <button type="button" className="btn ghost sm" onClick={() => setQuote(null)} disabled={busy}>Cancel</button>
            {quote.overCap ? <span className="sub" style={{ color: 'var(--cb-down)' }}>Over today&apos;s AI photo limit</span> : null}
          </div>
        </div>)}
      {!picked.length && !mine.length ? <div className="sub">Pick the accessories below, then make the photo with AI.</div> : null}
      {msg ? <div className="sub" role={msg.ok ? 'status' : 'alert'} style={{ color: msg.ok ? 'var(--cb-up)' : 'var(--cb-down)' }}>{msg.text}</div> : null}
    </div>
  );
}
