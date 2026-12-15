// The price line in the "Generate with AI" confirm box: what comes out of the wallet, and what is left after.
import type { WalletQuote } from '@/services/ai-wallet';

const inr = (paise: number) => '₹' + (paise / 100).toLocaleString('en-IN', { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 });
const usd = (n: number) => `$${n < 1 ? n.toFixed(3).replace(/0$/, '') : n.toFixed(2)}`;

type Cost = { showCost: boolean; usdEach: number | null; usdTotal: number | null; spentTodayUsd: number; capUsd: number; model: string };

export function WalletLine({ w, count, cost }: { w: WalletQuote; count: number; cost: Cost }) {
  return (
    <>
      <div className="sub">
        <b>{inr(w.eachPaise)}</b> a photo, <b>{inr(w.totalPaise)}</b> from the AI photo wallet.{' '}
        {w.enough
          ? <>Balance {inr(w.balancePaise)}, {inr(w.balancePaise - w.totalPaise)} left after.{w.low ? <> <span style={{ color: 'var(--cb-warn)' }}>Running low.</span></> : null}</>
          : <span style={{ color: 'var(--cb-down)' }}>The wallet has only {inr(w.balancePaise)}. <a href="/admin/wallet">Recharge the wallet</a> to make {count === 1 ? 'this photo' : 'these photos'}.</span>}
        {' '}If a photo fails, its price goes back to the wallet.
      </div>
      {cost.showCost ? (
        <div className="sub" style={{ marginTop: 2 }}>
          Saffron Labs only: Higgsfield {cost.usdTotal != null ? <>about {usd(cost.usdEach!)} each, {usd(cost.usdTotal)} in all</> : 'gave no estimate'}. Today {usd(cost.spentTodayUsd)} of the {usd(cost.capUsd)} daily limit. Model {cost.model}.
        </div>
      ) : null}
    </>
  );
}
