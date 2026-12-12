'use client';
// Styling Room looks: three boxes (Classic pairing, Light touch, Full bridal). Each has a photo uploaded by hand and an
// accessory picker: chips for what is in the look, a search box and type filters to find more, one accessory per type.
import { useEffect, useMemo, useState } from 'react';
import { useFormStatus } from 'react-dom';

export type PickerOrnament = { id: string; name: string; slot: string; rupees: number; img?: string };
export type LookBoxData = { key: string; name: string; line: string; photo?: string; ornaments: string[] };

const MAX_BYTES = 5 * 1024 * 1024;
const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function Buttons({ dirty, hasSaved }: { dirty: boolean; hasSaved: boolean }) {
  const { pending } = useFormStatus();
  return (
    <div className="actions">
      <button className="btn sm" type="submit" disabled={pending || !dirty}>{pending ? 'Saving…' : 'Save look'}</button>
      {hasSaved ? <button className="btn ghost sm" type="submit" name="clear" value="1" disabled={pending}>Clear this look</button> : null}
      {!dirty && !pending ? <span className="sub">No changes</span> : null}
    </div>
  );
}

function LookBox({ sareeId, look, all, defaultIds, action }: {
  sareeId: string; look: LookBoxData; all: PickerOrnament[]; defaultIds: string[]; action: (f: FormData) => void | Promise<void>;
}) {
  const byId = useMemo(() => new Map(all.map((o) => [o.id, o])), [all]);
  const initial = useMemo(() => look.ornaments.filter((id) => byId.has(id)), [look.ornaments, byId]);
  const [picked, setPicked] = useState<string[]>(initial);
  const [q, setQ] = useState('');
  const [type, setType] = useState('all');
  const [preview, setPreview] = useState<string | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const types = useMemo(() => [...new Set(all.map((o) => o.slot))], [all]);
  const slotOf = (id: string) => byId.get(id)?.slot;
  const pickedBySlot = (slot: string) => picked.find((id) => slotOf(id) === slot);
  const total = picked.reduce((n, id) => n + (byId.get(id)?.rupees ?? 0), 0);
  const dirty = preview !== null || removePhoto || picked.length !== initial.length || picked.some((id) => !initial.includes(id));

  const matches = all.filter((o) => (type === 'all' || o.slot === type) && (!q.trim() || `${o.name} ${o.slot} ${o.id}`.toLowerCase().includes(q.trim().toLowerCase())));

  const toggle = (o: PickerOrnament) => setPicked((cur) => (cur.includes(o.id) ? cur.filter((x) => x !== o.id) : [...cur.filter((x) => slotOf(x) !== o.slot), o.id]));

  const onChoose = (file: File | undefined) => {
    setError(''); setPreview(null);
    if (!file) return;
    if (file.size > MAX_BYTES) { setError('That photo is over 5 MB. Please use a smaller one'); return; }
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { setError('Please choose a JPG, PNG or WebP photo'); return; }
    setPreview(URL.createObjectURL(file)); setRemovePhoto(false);
  };
  const shown = preview ?? (removePhoto ? undefined : look.photo);
  const hasSaved = !!look.photo || initial.length > 0;

  return (
    <form action={action} className="lk-box" encType="multipart/form-data">
      <input type="hidden" name="id" value={sareeId} /><input type="hidden" name="look" value={look.key} />
      {picked.map((id) => <input key={id} type="hidden" name="ornaments" value={id} />)}
      {removePhoto ? <input type="hidden" name="removePhoto" value="1" /> : null}
      <div className="lk-head"><strong>{look.name}</strong><span className="sub">{look.line}</span></div>

      <div className="lk-photo">
        <div className="ph" style={{ position: 'relative' }}>
          {shown /* eslint-disable-next-line @next/next/no-img-element */ ? <img src={shown} alt={`${look.name} photo`} /> : 'No photo yet'}
          {preview ? <span className="lk-badge">Not saved yet</span> : null}
        </div>
        <input name="photo" type="file" accept="image/jpeg,image/png,image/webp" aria-label={`Photo for ${look.name}`} onChange={(e) => onChoose(e.target.files?.[0])} />
        {look.photo && !preview ? (
          <label className="lk-check"><input type="checkbox" checked={removePhoto} onChange={(e) => setRemovePhoto(e.target.checked)} /> Remove this photo</label>) : null}
        {error ? <div className="sub" role="alert" style={{ color: 'var(--cb-bad, #b3261e)' }}>{error}</div> : null}
        {!shown ? <div className="sub">Empty: the Styling Room shows the saree photo for this look</div> : null}
      </div>

      <div className="lk-pick">
        <div className="lk-sel" aria-live="polite">
          {picked.length ? picked.map((id) => { const o = byId.get(id)!; return (
            <span key={id} className="lk-chip">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {o.img ? <img src={o.img} alt="" /> : null}
              <span><b>{o.name}</b><i>{cap(o.slot)} · {inr(o.rupees)}</i></span>
              <button type="button" aria-label={`Remove ${o.name}`} onClick={() => setPicked((c) => c.filter((x) => x !== id))}>×</button>
            </span>); }) : <span className="sub">No accessories picked. The Styling Room uses its own pairing</span>}
        </div>
        <div className="lk-sum">
          <span>{picked.length} {picked.length === 1 ? 'accessory' : 'accessories'}{picked.length ? ` · ${inr(total)}` : ''}</span>
          <span className="actions">
            {defaultIds.length && look.key === 'default' ? <button type="button" className="btn ghost sm" onClick={() => setPicked(defaultIds.filter((id) => byId.has(id)))}>Start from Default look</button> : null}
            {picked.length ? <button type="button" className="btn ghost sm" onClick={() => setPicked([])}>Remove all</button> : null}
          </span>
        </div>

        <input className="lk-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search accessories by name" aria-label={`Search accessories for ${look.name}`} />
        <div className="lk-types" role="group" aria-label="Accessory type">
          <button type="button" className="lk-type" aria-pressed={type === 'all'} onClick={() => setType('all')}>All</button>
          {types.map((t) => (
            <button key={t} type="button" className="lk-type" aria-pressed={type === t} onClick={() => setType(t)}>
              {cap(t)}{pickedBySlot(t) ? <i aria-label="one picked">●</i> : null}
            </button>))}
        </div>
        <ul className="lk-list">
          {matches.length ? matches.map((o) => {
            const on = picked.includes(o.id); const other = !on && pickedBySlot(o.slot);
            return (
              <li key={o.id}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <span className="lk-th">{o.img ? <img src={o.img} alt="" loading="lazy" /> : null}</span>
                <span className="lk-nm"><b>{o.name}</b><i>{cap(o.slot)} · {inr(o.rupees)}</i></span>
                <button type="button" className={on ? 'btn sm' : 'btn ghost sm'} aria-pressed={on} onClick={() => toggle(o)}>{on ? 'Added ✓' : other ? 'Swap in' : 'Add'}</button>
              </li>); }) : <li className="sub">No accessories match</li>}
        </ul>
        <div className="sub">One accessory per type. Picking another of the same type swaps it.</div>
      </div>

      <div className="lk-foot"><Buttons dirty={dirty} hasSaved={hasSaved} /></div>
    </form>
  );
}

export function LookSlots({ sareeId, looks, ornaments, defaultIds, action }: {
  sareeId: string; looks: LookBoxData[]; ornaments: PickerOrnament[]; defaultIds: string[]; action: (f: FormData) => void | Promise<void>;
}) {
  return <div className="lk-grid">{looks.map((l) => <LookBox key={`${l.key}:${l.photo ?? ''}:${l.ornaments.join(',')}`} sareeId={sareeId} look={l} all={ornaments} defaultIds={defaultIds} action={action} />)}</div>;
}
