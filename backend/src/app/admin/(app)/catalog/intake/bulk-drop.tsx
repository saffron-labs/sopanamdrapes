'use client';
// Drop many photos, a folder or a zip → one draft saree per group → photos uploaded → AI fills the details.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { unzipSync } from 'fflate';
import { assignViews, groupPhotos, type ViewKey } from '@/lib/intake-grouping';
import { intakeAutofill, intakeCreateDraft, intakeUploadPhoto } from '../../../intake-actions';

const VIEWS: [ViewKey, string][] = [['model', 'Full view'], ['close', 'Close-up'], ['back', 'Back'], ['pallu', 'Pallu'], ['detail', 'The weave']];
const MAX_EDGE = 2200; // px; keeps each upload well under the hosting's 4.5 MB request limit
const PARALLEL = 3;

type Picked = { path: string; size: number; file: File; preview: string };
type Photo = { file: Picked; view: ViewKey | null };
type Group = { key: string; title: string; photos: Photo[]; pick: boolean };
type Status = { state: 'waiting' | 'uploading' | 'ai' | 'done' | 'error'; note?: string; id?: string };

// ───────── reading what was dropped ─────────

type Entry = { isFile: boolean; isDirectory: boolean; name: string; fullPath: string; file?: (ok: (f: File) => void, err: (e: unknown) => void) => void; createReader?: () => { readEntries: (ok: (es: Entry[]) => void, err: (e: unknown) => void) => void } };

async function walk(entry: Entry, out: { path: string; file: File }[]) {
  if (entry.isFile && entry.file) { const f = await new Promise<File>((ok, err) => entry.file!(ok, err)); out.push({ path: entry.fullPath.replace(/^\//, ''), file: f }); return; }
  if (entry.isDirectory && entry.createReader) {
    const reader = entry.createReader();
    for (;;) { // readEntries returns at most ~100 entries per call
      const batch = await new Promise<Entry[]>((ok, err) => reader.readEntries(ok, err));
      if (!batch.length) break;
      for (const e of batch) await walk(e, out);
    }
  }
}

function fromZip(zip: File, bytes: Uint8Array): { path: string; file: File }[] {
  const root = zip.name.replace(/\.zip$/i, '');
  const files = unzipSync(bytes, { filter: (f) => /\.(jpe?g|png|webp)$/i.test(f.name) && !/(^|\/)(__MACOSX|\.)/.test(f.name) });
  return Object.entries(files).map(([name, data]) => {
    const type = /\.png$/i.test(name) ? 'image/png' : /\.webp$/i.test(name) ? 'image/webp' : 'image/jpeg';
    const path = name.includes('/') ? name : `${root}/${name}`;
    return { path, file: new File([data as BlobPart], name.split('/').pop()!, { type }) };
  });
}

async function expand(list: { path: string; file: File }[]): Promise<{ path: string; file: File }[]> {
  const out: { path: string; file: File }[] = [];
  for (const it of list) {
    if (/\.zip$/i.test(it.file.name)) { if (it.file.size > 400 * 1024 * 1024) throw new Error(`${it.file.name} is over 400 MB. Split it into smaller zips`); out.push(...fromZip(it.file, new Uint8Array(await it.file.arrayBuffer()))); }
    else out.push(it);
  }
  return out;
}

/** Shrinks a photo to a web-ready JPEG in the browser. HEIC and other unreadable files are reported, not sent. */
async function shrink(file: File): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, MAX_EDGE / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.88));
    if (blob) return blob;
  } catch { /* fall through */ }
  if (/^image\/(jpeg|png|webp)$/.test(file.type) && file.size <= 4 * 1024 * 1024) return file;
  throw new Error(`${file.name} could not be read. Save it as JPG and try again`);
}

// ───────── component ─────────

export function BulkDrop({ aiReady }: { aiReady: boolean }) {
  const router = useRouter();
  const [groups, setGroups] = useState<Group[]>([]);
  const [status, setStatus] = useState<Record<string, Status>>({});
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [useAi, setUseAi] = useState(aiReady);
  const [msg, setMsg] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const dirRef = useRef<HTMLInputElement>(null);
  const previews = useRef<string[]>([]);

  useEffect(() => () => previews.current.forEach((u) => URL.revokeObjectURL(u)), []);
  useEffect(() => { dirRef.current?.setAttribute('webkitdirectory', ''); }, []);

  const take = useCallback(async (list: { path: string; file: File }[]) => {
    setMsg('');
    try {
      const all = await expand(list);
      const picked: Picked[] = all.map(({ path, file }) => { const preview = URL.createObjectURL(file); previews.current.push(preview); return { path, size: file.size, file, preview }; });
      const made = groupPhotos(picked).map((g) => ({ key: g.key, title: g.title, photos: g.photos, pick: false }));
      if (!made.length) { setMsg('No JPG, PNG or WebP photos found in that drop'); return; }
      setGroups((cur) => [...cur, ...made.filter((m) => !cur.some((c) => c.key === m.key))]);
    } catch (e) { setMsg(e instanceof Error ? e.message : 'Could not read those files'); }
  }, []);

  const onDrop = async (ev: React.DragEvent) => {
    ev.preventDefault(); setOver(false);
    const items = [...ev.dataTransfer.items].map((i) => (i as DataTransferItem & { webkitGetAsEntry?: () => Entry | null }).webkitGetAsEntry?.()).filter(Boolean) as Entry[];
    if (items.length) { const out: { path: string; file: File }[] = []; for (const e of items) await walk(e, out); await take(out); }
    else await take([...ev.dataTransfer.files].map((f) => ({ path: f.name, file: f })));
  };
  const onPick = (files: FileList | null) => { if (files) void take([...files].map((f) => ({ path: (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name, file: f }))); };

  const setView = (gi: number, pi: number, view: ViewKey | null) => setGroups((gs) => gs.map((g, i) => {
    if (i !== gi) return g;
    const photos = g.photos.map((p, j) => (j === pi ? { ...p, view } : p.view === view && view ? { ...p, view: null } : p));
    return { ...g, photos };
  }));
  const dropPhoto = (gi: number, pi: number) => setGroups((gs) => gs.map((g, i) => (i === gi ? { ...g, photos: g.photos.filter((_, j) => j !== pi) } : g)).filter((g) => g.photos.length));
  const merge = () => setGroups((gs) => {
    const sel = gs.filter((g) => g.pick);
    if (sel.length < 2) return gs;
    const into: Group = { key: sel[0]!.key, title: sel.find((g) => g.title)?.title ?? '', pick: false, photos: assignViews(sel.flatMap((g) => g.photos)).slice(0, 8) };
    return gs.flatMap((g) => (g === sel[0] ? [into] : g.pick ? [] : [g]));
  });
  const split = (gi: number) => setGroups((gs) => gs.flatMap((g, i) => (i === gi ? g.photos.map((p, j) => ({ key: `${g.key}#${j}`, title: j === 0 ? g.title : '', photos: [{ ...p, view: null }], pick: false })) : [g])));

  const picked = groups.filter((g) => g.pick).length;
  const photoCount = useMemo(() => groups.reduce((n, g) => n + g.photos.length, 0), [groups]);
  const tooMany = groups.filter((g) => g.photos.length > 8);

  async function uploadOne(g: Group, batch: string) {
    const put = (s: Partial<Status>) => setStatus((cur) => ({ ...cur, [g.key]: { state: "uploading", ...cur[g.key], ...s } }));
    put({ state: 'uploading', note: 'Creating draft' });
    const made = await intakeCreateDraft({ title: g.title, source: g.title || g.photos[0]!.file.path.split('/').pop()!, batch });
    if (!made.ok) return put({ state: 'error', note: made.error });
    put({ id: made.id, state: 'uploading' });
    // The full view goes first so it becomes the main photo even if a later upload fails.
    const ordered = [...g.photos].sort((a, b) => (a.view === 'model' ? -1 : b.view === 'model' ? 1 : 0));
    let done = 0; const errors: string[] = [];
    for (const p of ordered) {
      put({ note: `Photo ${done + 1} of ${ordered.length}` });
      try {
        const blob = await shrink(p.file.file);
        const fd = new FormData();
        fd.set('id', made.id); fd.set('view', p.view ?? ''); fd.set('photo', new File([blob], 'photo.jpg', { type: blob.type || 'image/jpeg' }));
        const r = await intakeUploadPhoto(fd);
        if (!r.ok) errors.push(r.error);
      } catch (e) { errors.push(e instanceof Error ? e.message : 'upload failed'); }
      done++;
    }
    if (errors.length === ordered.length) return put({ state: 'error', note: errors[0] });
    if (useAi) {
      put({ state: 'ai', note: 'AI is writing the details' });
      const r = await intakeAutofill(made.id);
      if (!r.ok) return put({ state: 'error', note: `Photos saved. ${r.error}` });
    }
    put({ state: 'done', note: errors.length ? `${errors.length} photo(s) skipped: ${errors[0]}` : useAi ? 'Ready to review' : 'Photos saved' });
  }

  async function start() {
    if (!groups.length || busy) return;
    setBusy(true); setMsg('');
    const batch = `b${Date.now().toString(36)}`;
    const queue = [...groups];
    setStatus(Object.fromEntries(queue.map((g) => [g.key, { state: 'waiting' as const }])));
    const worker = async () => { for (let g = queue.shift(); g; g = queue.shift()) { try { await uploadOne(g, batch); } catch (e) { setStatus((c) => ({ ...c, [g!.key]: { state: 'error', note: e instanceof Error ? e.message : 'failed' } })); } } };
    await Promise.all(Array.from({ length: PARALLEL }, worker));
    setBusy(false);
    router.refresh();
  }

  const finished = Object.values(status).length > 0 && !busy;
  const clear = () => { setGroups([]); setStatus({}); previews.current.forEach((u) => URL.revokeObjectURL(u)); previews.current = []; };

  return (
    <div className="card">
      <h2>Bulk upload</h2>
      <div className={`bk-drop${over ? ' on' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={onDrop}>
        <strong>Drop photos, folders or a .zip here</strong>
        <div className="sub">One folder per saree works best. Loose photos are grouped by filename, and words like <em>back</em>, <em>pallu</em>, <em>close</em> or <em>weave</em> in a filename put that photo in the matching Styling Room view.</div>
        <div className="actions" style={{ justifyContent: 'center', marginTop: 10 }}>
          <button type="button" className="btn sm" onClick={() => fileRef.current?.click()} disabled={busy}>Choose photos or zip</button>
          <button type="button" className="btn ghost sm" onClick={() => dirRef.current?.click()} disabled={busy}>Choose a folder</button>
        </div>
        <input ref={fileRef} type="file" multiple accept="image/jpeg,image/png,image/webp,.zip,application/zip" hidden onChange={(e) => { onPick(e.target.files); e.target.value = ''; }} />
        <input ref={dirRef} type="file" multiple hidden onChange={(e) => { onPick(e.target.files); e.target.value = ''; }} />
      </div>
      {msg ? <div className="flash err" role="alert" style={{ marginTop: 12 }}>{msg}</div> : null}

      {groups.length ? (<>
        <div className="bk-bar">
          <span><strong>{groups.length}</strong> saree{groups.length === 1 ? '' : 's'} from <strong>{photoCount}</strong> photo{photoCount === 1 ? '' : 's'}</span>
          {!finished ? (<>
            <button type="button" className="btn ghost sm" onClick={merge} disabled={busy || picked < 2}>Merge selected{picked >= 2 ? ` (${picked})` : ''}</button>
            <label className="bk-check"><input type="checkbox" checked={useAi} disabled={!aiReady || busy} onChange={(e) => setUseAi(e.target.checked)} /> Fill details with AI{aiReady ? '' : ' (not set up)'}</label>
            <button type="button" className="btn ghost sm" onClick={clear} disabled={busy}>Clear</button>
            <button type="button" className="btn" onClick={start} disabled={busy || tooMany.length > 0}>{busy ? 'Uploading…' : `Upload ${groups.length} saree${groups.length === 1 ? '' : 's'}`}</button>
          </>) : <button type="button" className="btn" onClick={clear}>Done, upload more</button>}
        </div>
        {tooMany.length ? <div className="flash err" role="alert">{tooMany.map((g) => g.title || 'A group').join(', ')} has more than 8 photos. Remove some or split the group.</div> : null}
        <div className="bk-groups">
          {groups.map((g, gi) => {
            const st = status[g.key];
            return (
              <div key={g.key} className={`bk-group${g.pick ? ' picked' : ''}${st ? ' sent' : ''}`}>
                <div className="bk-ghead">
                  {!st ? <input type="checkbox" aria-label="Select to merge" checked={g.pick} onChange={(e) => setGroups((gs) => gs.map((x, i) => (i === gi ? { ...x, pick: e.target.checked } : x)))} /> : null}
                  <input className="bk-title" value={g.title} placeholder={useAi ? 'Name (AI will suggest one)' : 'Saree name'} disabled={!!st} maxLength={120} aria-label="Saree name"
                    onChange={(e) => setGroups((gs) => gs.map((x, i) => (i === gi ? { ...x, title: e.target.value } : x)))} />
                  {st ? <span className={`badge b-${st.state === 'done' ? 'active' : st.state === 'error' ? 'failed' : 'draft'}`}>{st.state === 'done' ? 'Done' : st.state === 'error' ? 'Problem' : st.state === 'waiting' ? 'Waiting' : st.state === 'ai' ? 'AI' : 'Uploading'}</span>
                    : g.photos.length > 1 ? <button type="button" className="btn ghost sm" onClick={() => split(gi)}>Split</button> : null}
                </div>
                {st?.note || st?.id ? <div className="sub" style={{ margin: '0 0 8px' }}>{st.id ? <a href={`/admin/catalog/saree/${st.id}`}>{st.id}</a> : null}{st.id && st.note ? ' · ' : ''}{st.note}</div> : null}
                <div className="bk-photos">
                  {g.photos.map((p, pi) => (
                    <figure key={p.file.path} className="bk-photo">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={p.file.preview} alt="" loading="lazy" />
                      {!st ? (<>
                        <select aria-label="Styling Room view" value={p.view ?? ''} onChange={(e) => setView(gi, pi, (e.target.value || null) as ViewKey | null)}>
                          <option value="">{useAi ? 'AI decides' : 'Extra photo'}</option>
                          {VIEWS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                        </select>
                        <button type="button" className="bk-x" aria-label="Leave this photo out" onClick={() => dropPhoto(gi, pi)}>×</button>
                      </>) : <figcaption>{VIEWS.find(([k]) => k === p.view)?.[1] ?? 'Extra'}</figcaption>}
                    </figure>))}
                </div>
              </div>);
          })}
        </div>
      </>) : null}
    </div>
  );
}
