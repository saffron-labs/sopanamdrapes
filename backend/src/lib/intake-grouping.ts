// Pure helpers for bulk upload, shared by the admin's browser code and the tests. No server imports here.

export type ViewKey = 'model' | 'close' | 'back' | 'pallu' | 'detail';
export const VIEW_LABELS: Record<ViewKey, string> = { model: 'Full view', close: 'Close-up', back: 'Back', pallu: 'Pallu', detail: 'The weave' };
export type IntakeFile = { path: string; size: number };
export type IntakeGroup<F extends IntakeFile = IntakeFile> = { key: string; title: string; photos: { file: F; view: ViewKey | null }[] };

const IMAGE_EXT = /\.(jpe?g|png|webp|heic|heif)$/i;

// Words in a filename that say which Styling Room view a photo is. Checked as whole words.
const VIEW_WORDS: [ViewKey, RegExp][] = [
  ['back', /^(back|rear|behind)$/],
  ['pallu', /^(pallu|pallav|pallavu|mundhi|munthi)$/],
  ['detail', /^(weave|detail|details|fabric|border|texture|zari|motif)$/],
  ['close', /^(close|closeup|zoom|face|portrait|half)$/],
  ['model', /^(front|full|model|main|hero|cover)$/],
];

const words = (stem: string) => stem.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

/** The view a filename names, if any ("maroon-banarasi_back.jpg" is the back view). "close-up" counts as close. */
export function viewFromName(fileName: string): ViewKey | null {
  const stem = fileName.replace(/\.[^.]+$/, '');
  const ws = words(stem);
  if (/close[\s_-]?up/i.test(stem)) return 'close';
  for (const w of ws) for (const [view, re] of VIEW_WORDS) if (re.test(w)) return view;
  return null;
}

/** "Maroon_Banarasi-back 2.jpg" → "maroon banarasi": the filename without view words, counters or camera noise. */
export function baseOf(fileName: string): string {
  const stem = fileName.replace(/\.[^.]+$/, '').replace(/close[\s_-]?up/gi, ' ');
  const ws = words(stem).filter((w) => !VIEW_WORDS.some(([, re]) => re.test(w)) && !/^\d{1,2}$/.test(w) && !/^(copy|final|edit|edited)$/.test(w));
  return ws.join(' ');
}

const titleCase = (s: string) => s.replace(/\b[a-z]/g, (c) => c.toUpperCase());

/** True for names a camera makes up (IMG_2034, DSC0001, PXL_2026…, WhatsApp Image …): they say nothing about the saree. */
export const isCameraName = (base: string) => /^(img|dsc|dscn|pxl|photo|image|whatsapp image|wa|screenshot|mvimg)( |$)/.test(base) || /^[\d ]+$/.test(base);

/**
 * One photo = one saree: the saree's name from its filename. "maroon_banarasi-silk.jpg" → "Maroon Banarasi Silk",
 * "Kanchi Pattu (2).JPG" → "Kanchi Pattu". Camera names (IMG_2034, WhatsApp Image …) give no name ('').
 * A name the admin typed with capitals is kept as typed.
 */
export function nameFromFile(fileName: string): string {
  const stem = (fileName.split('/').pop() ?? '').replace(/\.[^.]+$/, '');
  const clean = stem.replace(/[_\-.]+/g, ' ').replace(/\(\d+\)|\bcopy\b/gi, ' ').replace(/\s+/g, ' ').trim();
  if (!clean || isCameraName(words(clean).join(' ')) || /^(img|dsc|dscn|dcim|pxl|mvimg|gopr|sam|p)\d+\b/i.test(clean)) return '';
  const named = clean === clean.toLowerCase() || clean === clean.toUpperCase() ? titleCase(clean.toLowerCase()) : clean;
  return named.slice(0, 120);
}

/**
 * Groups dropped photos into one draft saree each.
 * - When everything sits in one dropped folder (or zip), that folder is the drop itself and is set aside.
 * - Photos inside a folder belong to that folder's saree ("Maroon Banarasi/back.jpg").
 * - Loose photos are grouped by filename without view words ("maroon-banarasi-1.jpg" + "maroon-banarasi-back.jpg").
 * - Loose camera names (IMG_2034.jpg) each become their own draft; the admin can merge them before uploading.
 *   Exception: one dropped folder of up to 8 camera-named photos is taken to be one saree.
 */
export function groupPhotos<F extends IntakeFile>(files: F[]): IntakeGroup<F>[] {
  const images = files.filter((f) => IMAGE_EXT.test(f.path) && !/(^|\/)(\.|__MACOSX\/)/.test(f.path));
  images.sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true }));
  const split = images.map((file) => ({ file, parts: file.path.split('/').filter(Boolean) }));
  const first = split[0]?.parts[0];
  const commonRoot = split.length > 0 && split.every((x) => x.parts.length >= 2 && x.parts[0] === first) ? first! : '';
  if (commonRoot) for (const x of split) x.parts = x.parts.slice(1);

  const loose = split.filter((x) => x.parts.length === 1);
  const oneSaree = commonRoot && loose.length === split.length && split.length <= 8 && split.every((x) => { const b = baseOf(x.parts[0]!); return !b || isCameraName(b); });

  const groups = new Map<string, IntakeGroup<F>>();
  for (const { file, parts } of split) {
    const name = parts[parts.length - 1]!;
    let key: string; let title: string;
    if (oneSaree) { key = `dir:${commonRoot.toLowerCase()}`; title = titleCase(baseOf(commonRoot) || commonRoot); }
    else if (parts.length >= 2) { const folder = parts[parts.length - 2]!; key = `dir:${parts.slice(0, -1).join('/').toLowerCase()}`; title = titleCase(baseOf(folder) || folder); }
    else {
      const base = baseOf(name);
      if (!base || isCameraName(base)) { key = `file:${file.path.toLowerCase()}`; title = ''; }
      else { key = `name:${base}`; title = titleCase(base); }
    }
    let g = groups.get(key);
    if (!g) { g = { key, title, photos: [] }; groups.set(key, g); }
    g.photos.push({ file, view: viewFromName(name) });
  }
  return [...groups.values()].map((g) => ({ ...g, photos: assignViews(g.photos) }));
}

/** Keeps the first photo named for each view; a second photo for a filled view becomes an extra (view null). */
export function assignViews<P extends { view: ViewKey | null }>(photos: P[]): P[] {
  const taken = new Set<ViewKey>();
  return photos.map((p) => {
    if (p.view && !taken.has(p.view)) { taken.add(p.view); return p; }
    return { ...p, view: null };
  });
}

// ───────── CSV ─────────

/** Minimal RFC 4180 parser: quoted fields, doubled quotes, commas and newlines inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = []; let field = ''; let q = false;
  const s = text.replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (q) {
      if (c === '"' && s[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') q = false;
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ',' || c === '\t') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(field); rows.push(row); row = []; field = ''; }
    else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.map((r) => r.map((v) => v.trim())).filter((r) => r.some((v) => v !== ''));
}
