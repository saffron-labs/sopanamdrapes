'use client';
// Styling Room looks: three boxes (Classic pairing, Light touch, Full bridal). Each has a photo (uploaded by hand or made
// with AI from the saree and the picked accessories) and an
// accessory picker: chips for what is in the look, a search box and type filters to find more, one accessory per type.
import { useEffect, useMemo, useState } from 'react';
import { stylingLookAction } from '../../../../intake-actions';
import { LookAi, type LookGen } from './look-ai';

type PickerOrnament = { id: string; name: string; slot: string; rupees: number; img?: string };
type LookBoxData = { key: string; name: string; line: string; photo?: string; ornaments: string[] };

const MAX_BYTES = 5 * 1024 * 1024;
const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// Before Dec 2026 a look was kept in this browser only. One left here is offered once, ready to save.
type OldDraft = { photo?: string; ornaments: string[] };
const keyOf = (sareeId: string, look: string) => `sd-look-preview-${sareeId}-${look}`;
const readDraft = (k: string): OldDraft | null => { try { const v = JSON.parse(localStorage.getItem(k) ?? 'null') as OldDraft | null; return v && Array.isArray(v.ornaments) ? v : null; } catch { return null; } };
const forget = (k: string) => { try { localStorage.removeItem(k); } catch { /* storage blocked */ } };

/** Shrinks a big photo before it is uploaded. */
async function shrink(file: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('photo'))), 'image/jpeg', 0.86));
}

function Buttons({ dirty, hasSaved, saved, busy, onClear }: { dirty: boolean; hasSaved: boolean; saved: boolean; busy: boolean; onClear: () => void }) {
  return (
    <div className="actions">
      <button className="btn sm" type="submit" disabled={!dirty || busy}>{busy ? 'Saving…' : 'Save look'}</button>
      {hasSaved ? <button className="btn ghost sm" type="button" disabled={busy} onClick={onClear}>Clear this look</button> : null}
      {saved && !dirty ? <span className="sub" role="status">Saved. The Styling Room shows it within a minute</span> : !dirty ? <span className="sub">No changes</span> : null}
    </div>
  );
}

function LookBox({ sareeId, look: base, all, defaultIds, gens }: {
  sareeId: string; look: LookBoxData; all: PickerOrnament[]; defaultIds: string[]; gens: LookGen[];
}) {
  const [look, setLook] = useState<LookBoxData>(base);
  const [saved, setSaved] = useState(false);
  const [photoFile, setPhotoFile] = useState<Blob | null>(null);
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState(false);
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
    setError(''); setPreview(null); setPhotoFile(null);
    if (!file) return;
    if (file.size > MAX_BYTES) { setError('That photo is over 5 MB. Please use a smaller one'); return; }
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { setError('Please choose a JPG, PNG or WebP photo'); return; }
    setPreview(URL.createObjectURL(file)); setPhotoFile(file); setRemovePhoto(false);
  };
  const [fileKey, setFileKey] = useState(0);
  const storeKey = keyOf(sareeId, look.key);

  useEffect(() => {
    if (base.photo || base.ornaments.length) { forget(storeKey); return; }
    const d = readDraft(storeKey);
    if (!d) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- offers this browser's old draft once after mount
    setPicked(d.ornaments.filter((id) => byId.has(id)));
    setFound(true);
    if (d.photo?.startsWith('data:image/')) {
      fetch(d.photo).then((r) => r.blob()).then((b) => { setPhotoFile(b); setPreview(URL.createObjectURL(b)); }).catch(() => undefined);
    }
  }, [storeKey, byId, base]);

  const resetForm = () => { setPreview(null); setPhotoFile(null); setRemovePhoto(false); setFileKey((n) => n + 1); };

  const store = async (photo: Blob | string | undefined, ids: string[]) => {
    setError(''); setBusy(true);
    try {
      const f = new FormData();
      f.set('id', sareeId); f.set('look', look.key);
      if (typeof photo === 'string') f.set('photoUrl', photo);
      else if (photo) f.set('photo', await shrink(photo), 'look.jpg');
      ids.forEach((id) => f.append('ornament', id));
      const r = await stylingLookAction(f);
      if (!r.ok) { setError(r.error); return; }
      setLook((l) => ({ ...l, photo: r.look?.photo, ornaments: r.look?.ornaments ?? [] }));
      setPicked(r.look?.ornaments ?? []);
      setSaved(true); setFound(false);
      forget(storeKey);
      resetForm();
    } catch { setError('Could not save this look. Check your connection and try again'); } finally { setBusy(false); }
  };

  const save = (e: React.FormEvent) => { e.preventDefault(); void store(photoFile ?? (removePhoto ? undefined : look.photo), picked); };
  // An approved AI photo is saved for this look straight away, with the accessories it was made with.
  const keepAiPhoto = (url: string) => void store(url, picked);
  const clear = () => void store(undefined, []);

  const shown = preview ?? (removePhoto ? undefined : look.photo);
  const hasSaved = !!look.photo || initial.length > 0;

  return (
    <form onSubmit={save} className="lk-box">
      <div className="lk-head"><strong>{look.name}</strong><span className="sub">{look.line}</span></div>

      <div className="lk-photo">
        <div className="ph" style={{ position: 'relative' }}>
          {shown /* eslint-disable-next-line @next/next/no-img-element */ ? <img src={shown} alt={`${look.name} photo`} /> : 'No photo yet'}
          {preview ? <span className="lk-badge">Not saved yet</span> : null}
        </div>
        <input key={fileKey} type="file" accept="image/jpeg,image/png,image/webp" aria-label={`Photo for ${look.name}`} onChange={(e) => onChoose(e.target.files?.[0])} />
        {look.photo && !preview ? (
          <label className="lk-check"><input type="checkbox" checked={removePhoto} onChange={(e) => setRemovePhoto(e.target.checked)} /> Remove this photo</label>) : null}
        {found ? <div className="sub" role="status">Found from this browser. Press Save look to keep it for the shop.</div> : null}
        {error ? <div className="sub" role="alert" style={{ color: 'var(--cb-bad, #b3261e)' }}>{error}</div> : null}
        {!shown ? <div className="sub">Empty: the Styling Room shows the saree photo for this look</div> : null}
        <LookAi sareeId={sareeId} look={look.key} lookName={look.name} picked={picked} gens={gens} onUse={keepAiPhoto} />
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

      <div className="lk-foot"><Buttons dirty={dirty} hasSaved={hasSaved} saved={saved} busy={busy} onClear={clear} /></div>
    </form>
  );
}

export function LookSlots({ sareeId, looks, ornaments, defaultIds, gens = [] }: {
  sareeId: string; looks: LookBoxData[]; ornaments: PickerOrnament[]; defaultIds: string[]; gens?: LookGen[];
}) {
  return <div className="lk-grid">{looks.map((l) => <LookBox key={l.key} sareeId={sareeId} look={l} all={ornaments} defaultIds={defaultIds} gens={gens} />)}</div>;
}
