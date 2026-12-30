import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ORN, RULES, saree, sareeSrc, ornSrc } from '../../data/catalog';
import { useShop } from '../../context/ShopContext';
import { inr } from '../../lib/format';
import { readJson, writeJson } from '../../lib/storage';
import { cancelOrder, deleteAddress, fetchOrderDetail, requestReturn, saveAddress } from '../../lib/googleAuth';
import { readSavedLooks } from '../../lib/savedLooks';
import {
  BUDGETS,
  BUILDS,
  COLOURS,
  JEWELLERY,
  OCCASIONS,
  ORDER_STEPS,
  PROFILE_KEY,
  SKIN_TONES,
  UNDERTONES,
  orderAsk,
  orderDate,
  profileProgress,
  statusLabel,
  statusTone,
  stepIndex,
} from './accountData';
import { CheckGlyph, HeartGlyph, LooksGlyph, ParcelGlyph, PinGlyph, PleatMark, TruckGlyph } from './glyphs';
import { waLink } from '../../data/site';
import { RateItems } from '../trust/RateItems';

/* ---------- shared ---------- */

function EmptyState({ icon: Icon = PleatMark, title, body, children }) {
  return (
    <div className="acct-empty">
      <span className="acct-empty-mark">
        <Icon />
      </span>
      <h4>{title}</h4>
      <p>{body}</p>
      {children && <div className="acct-empty-actions">{children}</div>}
    </div>
  );
}

/* ---------- orders ---------- */

function Tracker({ status }) {
  const at = stepIndex(status);
  if (at === -1) return null;
  return (
    <ol className="acct-track" aria-label={`Order status: ${statusLabel(status)}`}>
      {ORDER_STEPS.map(([k, label], i) => (
        <li key={k} className={i < at ? 'done' : i === at ? 'now' : ''} aria-current={i === at ? 'step' : undefined}>
          <span className="dot">{i < at && <CheckGlyph />}</span>
          <span className="lbl">{label}</span>
        </li>
      ))}
    </ol>
  );
}

const ASK = {
  cancel: {
    open: 'Cancel order',
    title: 'Cancel this order?',
    reasons: ['Ordered by mistake', 'Want a different saree or size', 'Delivery takes too long', 'Found it elsewhere'],
    go: 'Yes, cancel it',
    keep: 'Keep my order',
    done: 'Your order is cancelled',
    send: cancelOrder,
  },
  return: {
    open: 'Return this order',
    title: 'Return this order?',
    reasons: ['Arrived damaged', 'Not the item I ordered', 'Looks different from the photos', 'Changed my mind'],
    go: 'Ask for a return',
    keep: 'Not now',
    done: 'Return requested. Our store will contact you about the pickup',
    send: requestReturn,
  },
};

/** Cancel or return, with a reason and a second press, so one stray tap never cancels anything. */
function AskForm({ kind, order, onClose, onDone }) {
  const { toast } = useShop();
  const a = ASK[kind];
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const other = reason === 'Other';
  const text = other ? note.trim() : reason;

  async function submit(e) {
    e.preventDefault();
    if (text.length < 3) return setError(other ? 'Tell us the reason in a few words' : 'Choose a reason');
    setBusy(true);
    setError('');
    try {
      await a.send(order.serverId, text.slice(0, 300));
      toast(a.done);
      onDone();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <form className="acct-ask" onSubmit={submit} noValidate>
      <h5>{a.title}</h5>
      <label>
        Reason
        <select value={reason} onChange={(e) => (setReason(e.target.value), setError(''))}>
          <option value="">Choose one</option>
          {[...a.reasons, 'Other'].map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
      </label>
      {other && (
        <label>
          What went wrong?
          <input type="text" value={note} maxLength={300} onChange={(e) => (setNote(e.target.value), setError(''))} />
        </label>
      )}
      {order.paid && <p className="acct-muted">Your money goes back to the way you paid.</p>}
      {error && <p className="acct-ask-err" role="alert">{error}</p>}
      <div className="acct-order-actions">
        <button type="submit" className="acct-primary small" disabled={busy}>
          {busy ? 'Please wait…' : a.go}
        </button>
        <button type="button" className="acct-link" onClick={onClose}>
          {a.keep}
        </button>
      </div>
    </form>
  );
}

export function OrderCard({ order, compact = false, onChanged }) {
  const [asking, setAsking] = useState(false);
  const ask = orderAsk(order, RULES.returnWindowDays);
  const [detail, setDetail] = useState(null);
  const [open, setOpen] = useState(false);
  const tone = statusTone(order.status);

  useEffect(() => {
    if (!open || !order.serverId || detail) return;
    fetchOrderDetail(order.serverId)
      .then(setDetail)
      .catch(() => setDetail({ failed: true }));
  }, [open, order.serverId, detail]);

  const tracking = detail?.tracking;
  return (
    <article className="acct-order">
      <div className="acct-order-head">
        <div className="acct-order-thumbs" aria-hidden="true">
          {order.thumbs.length ? (
            order.thumbs.slice(0, 3).map((sid, i) => <img key={sid + i} src={sareeSrc(sid)} alt="" loading="lazy" />)
          ) : (
            <span className="acct-order-ph">
              <ParcelGlyph />
            </span>
          )}
        </div>
        <div className="acct-order-meta">
          <span className={'acct-pill ' + tone}>{statusLabel(order.status)}</span>
          <h4>{order.names.slice(0, 2).join(', ') + (order.names.length > 2 ? ` +${order.names.length - 2}` : '')}</h4>
          <p>
            #{order.ref} · {orderDate(order)}
          </p>
        </div>
        <b className="acct-order-total">{inr(order.total)}</b>
      </div>
      <Tracker status={order.status} />
      {!compact && (
        <>
          {open && (
            <div className="acct-order-more">
              {order.eta && (
                <p>
                  <TruckGlyph /> Arrives in {order.eta}
                </p>
              )}
              {tracking && (
                <p>
                  <TruckGlyph /> {tracking.carrier || 'Courier'} · AWB <b>{tracking.awb}</b>
                </p>
              )}
              {detail?.address && (
                <p>
                  <PinGlyph /> {[detail.address.name, detail.address.city, detail.address.pincode].filter(Boolean).join(', ')}
                </p>
              )}
              {order.serverId && !detail && <p className="acct-muted">Loading details…</p>}
              {detail?.failed && <p className="acct-muted">We could not load the details. Close this and open it again in a moment.</p>}
              {detail?.returnRequest && <p className="acct-muted">Return: {{ requested: 'waiting for the store', approved: 'approved', rejected: 'not accepted', received: 'received by the store' }[detail.returnRequest.status] || detail.returnRequest.status}</p>}
              {order.payment && <p className="acct-muted">Paid by {order.payment}</p>}
              {detail?.items && ['delivered', 'closed'].includes(detail.status) && <RateItems productIds={detail.items.map((i) => i.productId)} />}
            </div>
          )}
          {asking && ask && (
            <AskForm
              kind={ask}
              order={order}
              onClose={() => setAsking(false)}
              onDone={() => {
                setAsking(false);
                setDetail(null);
                onChanged?.();
              }}
            />
          )}
          <div className="acct-order-actions">
            <button type="button" className="acct-link" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
              {open ? 'Hide details' : 'Track and details'}
            </button>
            {!open && order.serverId && ['delivered', 'closed'].includes(order.status) && (
              <button type="button" className="acct-link" onClick={() => setOpen(true)}>
                Rate and review
              </button>
            )}
            <a
              className="acct-link"
              href={waLink(`Hello Sopanam Drapes, I have a question about my order #${order.ref}`) || undefined}
              target="_blank"
              rel="noopener noreferrer"
            >
              Help with this order
            </a>
            {ask && !asking && (
              <button type="button" className="acct-link quiet" onClick={() => setAsking(true)}>
                {ASK[ask].open}
              </button>
            )}
          </div>
        </>
      )}
    </article>
  );
}

export function OrdersView({ orders, onClose, onChanged }) {
  if (!orders.length) {
    return (
      <EmptyState icon={ParcelGlyph} title="Your first drape is waiting" body="Every order you place shows here, with live tracking from our atelier to your door.">
        <Link className="acct-primary" to="/occasions.html" onClick={onClose}>
          Explore the collection
        </Link>
      </EmptyState>
    );
  }
  return (
    <div className="acct-stack">
      {orders.map((o) => (
        <OrderCard key={o.key} order={o} onChanged={onChanged} />
      ))}
    </div>
  );
}

/* ---------- favourites ---------- */

export function FavouritesView({ onClose }) {
  const { wish, toggleWish, addSareeOnly } = useShop();
  const list = [...wish].map(saree).filter(Boolean);
  if (!list.length) {
    return (
      <EmptyState icon={HeartGlyph} title="Nothing saved yet" body="Tap the heart on any saree and it waits for you here, ready when you are.">
        <Link className="acct-primary" to="/occasions.html" onClick={onClose}>
          Browse sarees
        </Link>
      </EmptyState>
    );
  }
  return (
    <ul className="acct-fav-grid">
      {list.map((s) => (
        <li key={s.id} className="acct-fav">
          <Link to={`/saree.html?id=${s.id}`} onClick={onClose} className="acct-fav-img">
            <img src={sareeSrc(s.id)} alt={`${s.name}, ${s.tone}`} loading="lazy" />
          </Link>
          <button type="button" className="acct-fav-heart" aria-label={`Remove ${s.name} from favourites`} onClick={() => toggleWish(s.id)}>
            <HeartGlyph />
          </button>
          <div className="acct-fav-body">
            <h4>{s.name}</h4>
            <p>{s.tone}</p>
            <div className="acct-fav-row">
              <b>{inr(s.eff)}</b>
              <button type="button" className="acct-link" onClick={() => addSareeOnly(s.id)}>
                Add to bag
              </button>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

/* ---------- saved looks (from Sakhi and the Styling Room) ---------- */

export function LooksView({ onClose }) {
  const { addLook } = useShop();
  const [looks, setLooks] = useState(readSavedLooks);
  const remove = (key) => {
    const next = readJson('sd-sakhi-saved', []).filter((l) => l.key !== key);
    writeJson('sd-sakhi-saved', next);
    setLooks(next.filter((l) => saree(l.sid)));
  };
  if (!looks.length) {
    return (
      <EmptyState icon={LooksGlyph} title="Your looks live here" body="Style a saree with accessories in the Styling Room, or ask Sakhi for ideas, and save the looks you love.">
        <Link className="acct-primary" to="/styling-room.html" onClick={onClose}>
          Visit the Styling Room
        </Link>
      </EmptyState>
    );
  }
  return (
    <div className="acct-stack">
      {looks.map((l) => {
        const ids = Object.values(l.sel || {}).filter((id) => ORN[id]);
        return (
          <article key={l.key} className="acct-look">
            <img src={sareeSrc(l.sid)} alt="" loading="lazy" />
            <div className="acct-look-body">
              <h4>{l.title}</h4>
              <p>
                {l.n || ids.length + 1} pieces · <b>{inr(l.total)}</b>
              </p>
              <div className="acct-look-orn" aria-label="Accessories in this look">
                {ids.slice(0, 5).map((id) => (
                  <img key={id} src={ornSrc(id)} alt={ORN[id].name} title={ORN[id].name} loading="lazy" />
                ))}
              </div>
              <div className="acct-look-actions">
                <button type="button" className="acct-primary small" onClick={() => addLook(l.sid, l.sel || {})}>
                  Add look to bag
                </button>
                <Link className="acct-link" to={`/styling-room.html?style=${l.sid}&sel=${ids.join(',')}`} onClick={onClose}>
                  Open in Styling Room
                </Link>
                <button type="button" className="acct-link quiet" onClick={() => remove(l.key)}>
                  Remove
                </button>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}

/* ---------- style profile (Sakhi reads the same storage) ---------- */

function Chips({ name, options, value, onPick, multi = false }) {
  return (
    <div className="acct-chips" role={multi ? 'group' : 'radiogroup'} aria-label={name}>
      {options.map(([k, label, extra]) => {
        const on = multi ? (value || []).includes(k) : value === k;
        return (
          <button
            key={String(k)}
            type="button"
            role={multi ? undefined : 'radio'}
            aria-checked={multi ? undefined : on}
            aria-pressed={multi ? on : undefined}
            className={'acct-chip' + (on ? ' on' : '')}
            onClick={() => onPick(k)}
          >
            {label}
            {extra && !extra.startsWith('#') && <small>{extra}</small>}
          </button>
        );
      })}
    </div>
  );
}

function Swatches({ name, options, value, onPick, multi = false }) {
  return (
    <div className="acct-swatches" role={multi ? 'group' : 'radiogroup'} aria-label={name}>
      {options.map(([k, label, hex]) => {
        const on = multi ? (value || []).includes(k) : value === k;
        return (
          <button
            key={k}
            type="button"
            role={multi ? undefined : 'radio'}
            aria-checked={multi ? undefined : on}
            aria-pressed={multi ? on : undefined}
            className={'acct-swatch' + (on ? ' on' : '')}
            onClick={() => onPick(k)}
          >
            <span style={{ background: hex }} />
            <small>{label}</small>
          </button>
        );
      })}
    </div>
  );
}

export function StyleProfileView() {
  const [p, setP] = useState(() => readJson(PROFILE_KEY, {}));
  const [saved, setSaved] = useState(false);
  const set = (patch) => {
    const next = { ...readJson(PROFILE_KEY, {}), ...patch };
    Object.keys(patch).forEach((k) => patch[k] === undefined && delete next[k]);
    writeJson(PROFILE_KEY, next);
    setP(next);
    setSaved(true);
  };
  const pick = (key) => (v) => set({ [key]: p[key] === v ? undefined : v });
  const toggleColour = (c) => {
    const cur = p.colours || [];
    set({ colours: cur.includes(c) ? cur.filter((x) => x !== c) : [...cur, c] });
  };
  useEffect(() => {
    if (!saved) return undefined;
    const t = setTimeout(() => setSaved(false), 1600);
    return () => clearTimeout(t);
  }, [saved, p]);

  const { done, total } = profileProgress(p);
  const feet = p.heightCm ? `${Math.floor(p.heightCm / 30.48)}′${Math.round((p.heightCm / 2.54) % 12)}″` : '';

  return (
    <div className="acct-profile">
      <div className="acct-profile-intro">
        <div className="acct-ring" style={{ '--p': done / total }} aria-hidden="true">
          <span>
            {done}/{total}
          </span>
        </div>
        <p>
          Sakhi uses this to suggest sarees, colours and accessories that suit you, so she never has to ask twice.{' '}
          <span className="acct-saved" aria-live="polite">
            {saved ? 'Saved' : ''}
          </span>
        </p>
      </div>

      <fieldset>
        <legend>Colours you love</legend>
        <Swatches name="Colours you love" options={COLOURS} value={p.colours} onPick={toggleColour} multi />
      </fieldset>
      <fieldset>
        <legend>Skin tone</legend>
        <Swatches name="Skin tone" options={SKIN_TONES} value={p.skinTone} onPick={pick('skinTone')} />
      </fieldset>
      <fieldset>
        <legend>Undertone</legend>
        <Chips name="Undertone" options={UNDERTONES} value={p.undertone} onPick={pick('undertone')} />
      </fieldset>
      <fieldset>
        <legend>
          Height <span className="acct-muted">{p.heightCm ? `${p.heightCm} cm · ${feet}` : 'Not set'}</span>
        </legend>
        <input
          className="acct-range"
          type="range"
          min="140"
          max="190"
          step="1"
          value={p.heightCm || 160}
          aria-label="Height in centimetres"
          onChange={(e) => set({ heightCm: +e.target.value })}
        />
      </fieldset>
      <fieldset>
        <legend>Build</legend>
        <Chips name="Build" options={BUILDS} value={p.build} onPick={pick('build')} />
      </fieldset>
      <fieldset>
        <legend>Jewellery style</legend>
        <Chips name="Jewellery style" options={JEWELLERY} value={p.jewellery} onPick={pick('jewellery')} />
      </fieldset>
      <fieldset>
        <legend>Usually dressing for</legend>
        <Chips name="Occasion" options={OCCASIONS} value={p.occasion} onPick={pick('occasion')} />
      </fieldset>
      <fieldset>
        <legend>Budget for a look</legend>
        <Chips name="Budget" options={BUDGETS} value={p.budget} onPick={pick('budget')} />
      </fieldset>
      <p className="acct-fine">Kept on this device. Your selfie, if you use Sakhi&apos;s skin-tone reader, never leaves your phone.</p>
    </div>
  );
}

/* ---------- addresses ---------- */

const BLANK = { label: 'Home', name: '', phone: '', line1: '', line2: '', city: '', state: 'Kerala', pincode: '', isDefault: false };

function AddressForm({ initial, onSaved, onCancel }) {
  const [a, setA] = useState({ ...BLANK, ...initial });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const field = (k, label, props = {}) => (
    <label className="acct-field">
      <span>{label}</span>
      <input value={a[k] ?? ''} onChange={(e) => setA({ ...a, [k]: e.target.value })} {...props} />
    </label>
  );
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const body = a;
      await saveAddress(
        { label: body.label, name: body.name, phone: body.phone, line1: body.line1, line2: body.line2, city: body.city, state: body.state, pincode: body.pincode, isDefault: !!body.isDefault },
        initial?.id
      );
      onSaved();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }
  return (
    <form className="acct-addr-form" onSubmit={submit}>
      <Chips name="Address label" options={[['Home', 'Home'], ['Work', 'Work'], ['Family', 'Family']]} value={a.label} onPick={(v) => setA({ ...a, label: v })} />
      {field('name', 'Full name', { autoComplete: 'name', required: true })}
      {field('phone', 'Mobile number', { autoComplete: 'tel-national', inputMode: 'numeric', required: true })}
      {field('line1', 'House, street', { autoComplete: 'address-line1', required: true })}
      {field('line2', 'Area, landmark (optional)', { autoComplete: 'address-line2' })}
      <div className="acct-field-row">
        {field('city', 'City', { autoComplete: 'address-level2', required: true })}
        {field('pincode', 'Pincode', { autoComplete: 'postal-code', inputMode: 'numeric', maxLength: 6, required: true })}
      </div>
      {field('state', 'State', { autoComplete: 'address-level1', required: true })}
      <label className="acct-check">
        <input type="checkbox" checked={!!a.isDefault} onChange={(e) => setA({ ...a, isDefault: e.target.checked })} />
        Use as my default address
      </label>
      {error && (
        <p className="acct-err" role="alert">
          {error}
        </p>
      )}
      <div className="acct-look-actions">
        <button className="acct-primary small" type="submit" disabled={busy}>
          {busy ? 'Saving…' : 'Save address'}
        </button>
        <button className="acct-link" type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export function AddressesView({ addresses, reload }) {
  const [editing, setEditing] = useState(null);
  if (editing) return <AddressForm initial={editing === 'new' ? null : editing} onCancel={() => setEditing(null)} onSaved={() => (setEditing(null), reload())} />;
  return (
    <div className="acct-stack">
      {addresses.length === 0 ? (
        <EmptyState icon={PinGlyph} title="No saved addresses" body="Save where your sarees should arrive and checkout takes seconds." />
      ) : (
        addresses.map((a) => (
          <article key={a.id} className="acct-addr">
            <div className="acct-addr-head">
              <b>{a.label || 'Home'}</b>
              {a.isDefault && <span className="acct-pill done">Default</span>}
            </div>
            <p>
              {a.name}
              <br />
              {[a.line1, a.line2].filter(Boolean).join(', ')}
              <br />
              {a.city}, {a.state} {a.pincode}
            </p>
            <div className="acct-look-actions">
              <button type="button" className="acct-link" onClick={() => setEditing(a)}>
                Edit
              </button>
              <button type="button" className="acct-link quiet" onClick={() => deleteAddress(a.id).then(reload, reload)}>
                Remove
              </button>
            </div>
          </article>
        ))
      )}
      <button type="button" className="acct-ghost" onClick={() => setEditing('new')}>
        + Add a new address
      </button>
    </div>
  );
}
