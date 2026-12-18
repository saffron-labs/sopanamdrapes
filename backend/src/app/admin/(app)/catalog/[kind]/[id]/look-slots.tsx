'use client';
// Styling Room looks: three boxes (Classic pairing, Light touch, Full bridal). Each has a photo (uploaded by hand or made
// with AI from the saree and the picked accessories) and an
// PREVIEW MODE: looks are saved in this browser only (localStorage). To connect the database again, restore the reverted
// commit (sarees.styling_looks, services/styling-looks.ts, stylingLookAction) and post the form instead.
// accessory picker: chips for what is in the look, a search box and type filters to find more, one accessory per type.
import { useEffect, useMemo, useState } from 'react';
import { LookAi, type LookGen } from './look-ai';

export type PickerOrnament = { id: string; name: string; slot: string; rupees: number; img?: string };
export type LookBoxData = { key: string; name: string; line: string; photo?: string; ornaments: string[] };

const MAX_BYTES = 5 * 1024 * 1024;
const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// Preview mode: a look is kept in this browser (localStorage) until the database column exists.
type Draft = { photo?: string; ornaments: string[] };
const keyOf = (sareeId: string, look: string) => `sd-look-preview-${sareeId}-${look}`;
const readDraft = (k: string): Draft | null => { try { const v = JSON.parse(localStorage.getItem(k) ?? 'null') as Draft | null; return v && Array.isArray(v.ornaments) ? v : null; } catch { return null; } };

/** Shrinks the chosen photo so it fits in browser storage. */
async function shrink(file: File): Promise<string> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 900 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.82);
}

function Buttons({ dirty, hasSaved, saved, onClear }: { dirty: boolean; hasSaved: boolean; saved: boolean; onClear: () => void }) {
  return (
    <div className="actions">
      <button className="btn sm" type="submit" disabled={!dirty}>Save look</button>
      {hasSaved ? <button className="btn ghost sm" type="button" onClick={onClear}>Clear this look</button> : null}
      {saved && !dirty ? <span className="sub" role="status">Saved in this browser</span> : !dirty ? <span className="sub">No changes</span> : null}
    </div>
  );
}

function LookBox({ sareeId, look: base, all, defaultIds, gens }: {
  sareeId: string; look: LookBoxData; all: PickerOrnament[]; defaultIds: string[]; gens: LookGen[];
}) {
  const [look, setLook] = useState<LookBoxData>(base);
  const [saved, setSaved] = useState(false);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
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
    const d = readDraft(storeKey);
    if (!d) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads this browser's saved preview once after mount
    setLook((l) => ({ ...l, photo: d.photo, ornaments: d.ornaments }));
    setPicked(d.ornaments.filter((id) => byId.has(id)));
    setSaved(true);
  }, [storeKey, byId]);

  const resetForm = () => { setPreview(null); setPhotoFile(null); setRemovePhoto(false); setFileKey((n) => n + 1); };

  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setError('');
    try {
      const photo = photoFile ? await shrink(photoFile) : removePhoto ? undefined : look.photo;
      if (!photo && !picked.length) { localStorage.removeItem(storeKey); setSaved(false); } else { localStorage.setItem(storeKey, JSON.stringify({ photo, ornaments: picked } satisfies Draft)); setSaved(true); }
      setLook((l) => ({ ...l, photo, ornaments: picked }));
      resetForm();
    } catch { setError('Could not keep this look in the browser. Try a smaller photo'); }
  };
  // An approved AI photo is kept for this look straight away, with the accessories it was made with.
  const keepAiPhoto = (url: string) => {
    try { localStorage.setItem(storeKey, JSON.stringify({ photo: url, ornaments: picked } satisfies Draft)); setSaved(true); } catch { setError('Could not keep this look in the browser'); }
    setLook((l) => ({ ...l, photo: url, ornaments: picked }));
    resetForm();
  };
  const clear = () => { localStorage.removeItem(storeKey); setLook((l) => ({ ...l, photo: undefined, ornaments: [] })); setPicked([]); setSaved(false); resetForm(); };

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

      <div className="lk-foot"><Buttons dirty={dirty} hasSaved={hasSaved} saved={saved} onClear={clear} /></div>
    </form>
  );
}

export function LookSlots({ sareeId, looks, ornaments, defaultIds, gens = [] }: {
  sareeId: string; looks: LookBoxData[]; ornaments: PickerOrnament[]; defaultIds: string[]; gens?: LookGen[];
}) {
  return <div className="lk-grid">{looks.map((l) => <LookBox key={l.key} sareeId={sareeId} look={l} all={ornaments} defaultIds={defaultIds} gens={gens} />)}</div>;
}
