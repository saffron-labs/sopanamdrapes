'use client';
// Drop photos or a zip → one draft saree per photo, named from its filename → photos uploaded.
// Details, prices and the other Styling Room views are filled in the drafts list below.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { unzipSync } from 'fflate';
import { nameFromFile } from '@/lib/intake-grouping';
import { intakeCreateDraft, intakeUploadPhoto } from '../../../intake-actions';

const MAX_EDGE = 2200; // px; keeps each upload well under the hosting's 4.5 MB request limit
const PARALLEL = 3;

const IMAGE = /\.(jpe?g|png|webp|heic|heif)$/i;
const MAX_PHOTOS = 300;

/** One dropped photo = one saree. */
type Item = { key: string; path: string; file: File; preview: string; name: string };
type Status = { state: 'waiting' | 'uploading' | 'done' | 'error'; note?: string; id?: string };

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

export function BulkDrop() {
  const router = useRouter();
  const [items, setItems] = useState<Item[]>([]);
  const [status, setStatus] = useState<Record<string, Status>>({});
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [msg, setMsg] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const dirRef = useRef<HTMLInputElement>(null);
  const previews = useRef<string[]>([]);

  useEffect(() => () => previews.current.forEach((u) => URL.revokeObjectURL(u)), []);
  useEffect(() => { dirRef.current?.setAttribute('webkitdirectory', ''); }, []);

  const take = useCallback(async (list: { path: string; file: File }[]) => {
    setMsg('');
    try {
      const all = (await expand(list)).filter((x) => IMAGE.test(x.file.name) && !/(^|\/)(\.|__MACOSX\/)/.test(x.path));
      if (!all.length) { setMsg('No JPG, PNG or WebP photos found in that drop'); return; }
      all.sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true }));
      setItems((cur) => {
        const seen = new Set(cur.map((c) => c.key));
        const made: Item[] = [];
        for (const { path, file } of all) {
          const key = `${path.toLowerCase()}|${file.size}`;
          if (seen.has(key)) continue;
          seen.add(key);
          const preview = URL.createObjectURL(file); previews.current.push(preview);
          made.push({ key, path, file, preview, name: nameFromFile(file.name) });
        }
        const next = [...cur, ...made];
        if (next.length > MAX_PHOTOS) setMsg(`Up to ${MAX_PHOTOS} sarees at a time. The first ${MAX_PHOTOS} are kept`);
        return next.slice(0, MAX_PHOTOS);
      });
    } catch (e) { setMsg(e instanceof Error ? e.message : 'Could not read those files'); }
  }, []);

  const onDrop = async (ev: React.DragEvent) => {
    ev.preventDefault(); setOver(false);
    if (busy) return;
    const entries = [...ev.dataTransfer.items].map((i) => (i as DataTransferItem & { webkitGetAsEntry?: () => Entry | null }).webkitGetAsEntry?.()).filter(Boolean) as Entry[];
    if (entries.length) { const out: { path: string; file: File }[] = []; for (const e of entries) await walk(e, out); await take(out); }
    else await take([...ev.dataTransfer.files].map((f) => ({ path: f.name, file: f })));
  };
  const onPick = (files: FileList | null) => { if (files) void take([...files].map((f) => ({ path: (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name, file: f }))); };

  const rename = (key: string, name: string) => setItems((xs) => xs.map((x) => (x.key === key ? { ...x, name } : x)));
  const remove = (key: string) => setItems((xs) => xs.filter((x) => x.key !== key));
  const unnamed = useMemo(() => items.filter((x) => x.name.trim().length < 2).length, [items]);

  async function uploadOne(it: Item, batch: string) {
    const put = (s: Partial<Status>) => setStatus((cur) => ({ ...cur, [it.key]: { state: 'uploading', ...cur[it.key], ...s } }));
    put({ state: 'uploading', note: 'Creating draft' });
    const made = await intakeCreateDraft({ title: it.name.trim(), source: it.file.name, batch, ai: false });
    if (!made.ok) return put({ state: 'error', note: made.error });
    put({ id: made.id, note: 'Uploading photo' });
    try {
      const blob = await shrink(it.file);
      const fd = new FormData();
      fd.set('id', made.id); fd.set('view', ''); fd.set('photo', new File([blob], 'photo.jpg', { type: blob.type || 'image/jpeg' }));
      const r = await intakeUploadPhoto(fd);
      if (!r.ok) return put({ state: 'error', note: `Draft made, photo failed: ${r.error}` });
    } catch (e) { return put({ state: 'error', note: `Draft made, photo failed: ${e instanceof Error ? e.message : 'upload failed'}` }); }
    put({ state: 'done', note: 'Draft ready' });
  }

  async function start() {
    if (!items.length || busy) return;
    setBusy(true); setMsg('');
    const batch = `b${Date.now().toString(36)}`;
    const queue = [...items];
    setStatus(Object.fromEntries(queue.map((x) => [x.key, { state: 'waiting' as const }])));
    const worker = async () => { for (let x = queue.shift(); x; x = queue.shift()) { try { await uploadOne(x, batch); } catch (e) { setStatus((c) => ({ ...c, [x!.key]: { state: 'error', note: e instanceof Error ? e.message : 'failed' } })); } } };
    await Promise.all(Array.from({ length: PARALLEL }, worker));
    setBusy(false);
    router.refresh();
  }

  const sent = Object.values(status).length > 0;
  const finished = sent && !busy;
  const doneCount = Object.values(status).filter((s) => s.state === 'done').length;
  const clear = () => { setItems([]); setStatus({}); previews.current.forEach((u) => URL.revokeObjectURL(u)); previews.current = []; };

  return (
    <div className="card">
      <h2><span className="bk-step">1</span> Drop one photo per saree</h2>
      <div className={`bk-drop${over ? ' on' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={onDrop}>
        <strong>Drop photos or a .zip here</strong>
        <div className="sub">Each photo becomes one draft saree. The file name becomes the saree&apos;s name, so <em>Maroon_Banarasi.jpg</em> is named <b>Maroon Banarasi</b>. You can change any name before or after uploading.</div>
        <div className="actions" style={{ justifyContent: 'center', marginTop: 10 }}>
          <button type="button" className="btn sm" onClick={() => fileRef.current?.click()} disabled={busy}>Choose photos or zip</button>
          <button type="button" className="btn ghost sm" onClick={() => dirRef.current?.click()} disabled={busy}>Choose a folder</button>
        </div>
        <input ref={fileRef} type="file" multiple accept="image/jpeg,image/png,image/webp,.zip,application/zip" hidden onChange={(e) => { onPick(e.target.files); e.target.value = ''; }} />
        <input ref={dirRef} type="file" multiple hidden onChange={(e) => { onPick(e.target.files); e.target.value = ''; }} />
      </div>
      {msg ? <div className="flash err" role="alert" style={{ marginTop: 12 }}>{msg}</div> : null}

      {items.length ? (<>
        <div className="bk-bar">
          <span><strong>{items.length}</strong> saree{items.length === 1 ? '' : 's'}{!sent && unnamed ? ` · ${unnamed} without a name (you can name ${unnamed === 1 ? 'it' : 'them'} later)` : ''}{sent ? ` · ${doneCount} uploaded` : ''}</span>
          {!finished ? (<>
            <button type="button" className="btn ghost sm" onClick={clear} disabled={busy}>Clear</button>
            <button type="button" className="btn" onClick={start} disabled={busy}>{busy ? `Uploading ${doneCount + 1} of ${items.length}…` : `Make ${items.length} draft${items.length === 1 ? '' : 's'}`}</button>
          </>) : <button type="button" className="btn" onClick={clear}>Done, drop more</button>}
        </div>
        <div className="bk-cards">
          {items.map((it) => {
            const st = status[it.key];
            return (
              <figure key={it.key} className={`bk-card${st ? ' sent' : ''}`}>
                <div className="bk-card-ph">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={it.preview} alt="" loading="lazy" />
                  {!st ? <button type="button" className="bk-x" aria-label={`Leave out ${it.file.name}`} onClick={() => remove(it.key)}>×</button>
                    : <span className={`badge bk-card-st b-${st.state === 'done' ? 'active' : st.state === 'error' ? 'failed' : 'draft'}`}>{st.state === 'done' ? 'Done' : st.state === 'error' ? 'Problem' : st.state === 'waiting' ? 'Waiting' : 'Uploading'}</span>}
                </div>
                <input className="bk-in" value={it.name} placeholder="Saree name" disabled={!!st} maxLength={120} aria-label={`Name for ${it.file.name}`} onChange={(e) => rename(it.key, e.target.value)} />
                <figcaption className="sub" title={it.path}>{st?.id ? <><a href={`/admin/catalog/saree/${st.id}`}>{st.id}</a> · </> : null}{st?.note ?? it.file.name}</figcaption>
              </figure>);
          })}
        </div>
      </>) : null}
    </div>
  );
}
