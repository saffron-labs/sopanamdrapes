'use client';
// "Generate missing views with AI": quotes the wallet price first, runs only after the admin confirms,
// then polls until the photos are ready to approve.
import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { VIEW_LABELS, type ViewKey } from '@/lib/intake-grouping';
import { quoteViewsAction, refreshViewsAction, startViewsAction } from '../../../intake-actions';
import { WalletLine } from '../../wallet/wallet-line';

type Quote = Extract<Awaited<ReturnType<typeof quoteViewsAction>>, { ok: true }>['quote'];

const inr = (paise: number) => '₹' + (paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 });

/** `ids` fixed (saree page) or read from the queue's ticked rows (queue). `pending` running jobs turn polling on. */
/** `only` + `redo` remake those views even if they have a photo (the Full view's "Improve with AI"). */
export function GenerateViews({ ids, pending, pollFor, label = 'Generate missing views with AI', only, redo = false }: { ids?: string[]; pending: number; pollFor?: string; label?: string; only?: ViewKey[]; redo?: boolean }) {
  const router = useRouter();
  const [quote, setQuote] = useState<Quote | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, start] = useTransition();
  const chosen = useRef<string[]>([]);

  useEffect(() => {
    if (!pending) return;
    const until = Date.now() + 15 * 60_000;
    const t = setInterval(async () => {
      if (Date.now() > until) return clearInterval(t);
      const r = await refreshViewsAction(pollFor);
      if (r.ok && r.changed) router.refresh();
    }, 6000);
    return () => clearInterval(t);
  }, [pending, pollFor, router]);

  const pick = () => ids ?? [...document.querySelectorAll<HTMLInputElement>('input[name=sel]:checked')].map((i) => i.value);

  const ask = () => start(async () => {
    setMsg(null);
    chosen.current = pick();
    if (!chosen.current.length) { setMsg({ ok: false, text: 'Tick the sarees to generate views for' }); return; }
    const r = await quoteViewsAction(chosen.current, only, redo);
    if (!r.ok) { setMsg({ ok: false, text: r.error }); return; }
    if (!r.quote.configured) { setMsg({ ok: false, text: 'Higgsfield is not set up on this server yet (HIGGSFIELD_API_KEY_ID and HIGGSFIELD_API_KEY_SECRET)' }); return; }
    if (!r.quote.views) { setMsg({ ok: false, text: r.quote.sarees.find((s) => s.problem) ? `${r.quote.sarees.filter((s) => s.problem).map((s) => `${s.id} ${s.problem}`).join('; ')}` : redo ? 'A new photo for this view is already being made or waiting for you below' : 'Every view already has a photo or is being made' }); return; }
    setQuote(r.quote);
  });

  const go = () => start(async () => {
    if (!quote) return;
    const r = await startViewsAction(chosen.current, quote.wallet.totalPaise, only, redo);
    setQuote(null);
    if (!r.ok) { setMsg({ ok: false, text: r.error }); return; }
    setMsg({ ok: r.started > 0, text: `Started ${r.started} photo${r.started === 1 ? '' : 's'} (${inr(r.paise)} from the wallet). They appear for approval in about a minute.${r.skipped.length ? ` Skipped: ${r.skipped.slice(0, 3).join('; ')}` : ''}` });
    router.refresh();
  });

  const overCap = !!quote?.overCap;
  const short = !!quote && !quote.wallet.enough;
  return (
    <div className="bk-gen">
      {!quote ? (
        <button type="button" className="btn ghost sm" onClick={ask} disabled={busy}>{busy ? 'Checking the price…' : label}</button>
      ) : (
        <div className="bk-quote" role="dialog" aria-label="Confirm generation">
          <div><strong>{quote.views} photo{quote.views === 1 ? '' : 's'}</strong> for {quote.sarees.filter((s) => s.views.length).length} saree{quote.sarees.filter((s) => s.views.length).length === 1 ? '' : 's'}:{' '}
            {quote.sarees.filter((s) => s.views.length).slice(0, 4).map((s) => `${s.id} (${s.views.map((v) => VIEW_LABELS[v as ViewKey]).join(', ')})`).join('; ')}{quote.sarees.filter((s) => s.views.length).length > 4 ? '…' : ''}</div>
          <WalletLine w={quote.wallet} count={quote.views} cost={quote} />
          <div className="actions" style={{ marginTop: 8 }}>
            <button type="button" className="btn sm" onClick={go} disabled={busy || overCap || short}>{busy ? 'Starting…' : `Generate ${quote.views} photo${quote.views === 1 ? '' : 's'}`}</button>
            <button type="button" className="btn ghost sm" onClick={() => setQuote(null)} disabled={busy}>Cancel</button>
            {overCap ? <span className="sub" style={{ color: 'var(--cb-down)' }}>Over today&apos;s AI photo limit</span> : null}
          </div>
        </div>
      )}
      {msg ? <div className="sub" role={msg.ok ? 'status' : 'alert'} style={{ marginTop: 6, color: msg.ok ? 'var(--cb-up)' : 'var(--cb-down)' }}>{msg.text}</div> : null}
      {pending ? <div className="sub" style={{ marginTop: 6 }}>{pending} photo{pending === 1 ? '' : 's'} being made…</div> : null}
    </div>
  );
}
