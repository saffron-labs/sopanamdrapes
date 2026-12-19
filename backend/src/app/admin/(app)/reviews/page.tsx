import { db } from '@/db/client';
import { requireAdmin } from '@/admin/session';
import { when } from '@/admin/format';
import { REVIEW_STATUSES, type ReviewStatus } from '@/db/schema';
import { listReviewsAdmin } from '@/services/reviews';
import { moderateReviewAction, replyReviewAction } from '../../actions';
import { Empty, Flash, Head, one, type SP } from '../../ui';

export const dynamic = 'force-dynamic';

const TABS: Record<ReviewStatus, string> = { pending: 'Waiting for approval', approved: 'Published', rejected: 'Not published' };
const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(5 - n);

export default async function ReviewsPage({ searchParams }: { searchParams: SP }) {
  const ctx = await requireAdmin('reviews.moderate');
  const sp = await searchParams;
  const st = (REVIEW_STATUSES as readonly string[]).includes(one(sp.status)) ? (one(sp.status) as ReviewStatus) : 'pending';
  const { counts, rows } = await listReviewsAdmin(db(), ctx, st);
  const back = `/admin/reviews?status=${st}`;
  return (
    <>
      <Head title="Ratings and reviews" sub="Only customers whose order was delivered can rate what they bought. A review shows on the site, and counts in the star rating, only after you publish it." />
      <Flash ok={one(sp.ok)} err={one(sp.err)} />
      <p style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {REVIEW_STATUSES.map((k) => (
          <a key={k} href={`/admin/reviews?status=${k}`} className={`btn ${k === st ? '' : 'ghost'} sm`}>{TABS[k]} ({counts[k]})</a>
        ))}
      </p>
      {rows.length === 0 ? <div className="card"><Empty>{st === 'pending' ? 'Nothing waiting. New reviews from customers appear here.' : 'None yet.'}</Empty></div> : rows.map((r) => (
        <div className="card" key={r.id}>
          <h2 style={{ marginBottom: 4 }}><span style={{ color: '#b7791f', letterSpacing: 2 }} aria-label={`${r.rating} out of 5`}>{stars(r.rating)}</span> {r.title || <span className="sub">No title</span>}</h2>
          <p className="sub">
            {r.productName} ({r.productId}) · by {r.customerName || r.authorName} {r.phone ? `(${r.phone})` : ''}, shown as &quot;{r.authorName}{r.city ? `, ${r.city}` : ''}&quot; · order <a href={`/admin/orders/${r.orderId}`}>{r.orderNumber}</a> · {when(r.createdAt)}
          </p>
          {r.body ? <p style={{ whiteSpace: 'pre-wrap' }}>{r.body}</p> : <p className="sub">Stars only, no written review.</p>}
          {r.status === 'rejected' && r.rejectReason ? <p className="sub">Reason kept: {r.rejectReason}</p> : null}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            {r.status !== 'approved' && (
              <form action={moderateReviewAction}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="do" value="approve" /><input type="hidden" name="back" value={back} />
                <button className="btn sm" type="submit">Publish</button></form>
            )}
            {r.status !== 'rejected' && (
              <form action={moderateReviewAction} style={{ display: 'flex', gap: 6 }}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="do" value="reject" /><input type="hidden" name="back" value={back} />
                <input name="reason" maxLength={200} placeholder="Reason, for your records (optional)" aria-label="Reason" />
                <button className="btn ghost sm" type="submit" style={{ whiteSpace: 'nowrap' }}>{r.status === 'approved' ? 'Unpublish' : 'Do not publish'}</button></form>
            )}
          </div>
          {r.status === 'approved' && (
            <form action={replyReviewAction} style={{ marginTop: 10 }}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={back} />
              <label htmlFor={`reply-${r.id}`} style={{ fontWeight: 400 }}>Public reply from Sopanam Drapes (optional)</label>
              <textarea id={`reply-${r.id}`} name="reply" rows={2} maxLength={600} defaultValue={r.reply} style={{ width: '100%' }} />
              <button className="btn ghost sm" type="submit">Save reply</button></form>
          )}
        </div>
      ))}
    </>
  );
}
