'use client';
// One storefront photo: shows how it crops on a computer and on a phone, lets the owner click the part that must
// stay in frame, and uploads a new photo after shrinking it in the browser (big camera files become ~0.5–1.5 MB).
import { useRef, useState } from 'react';
import { uploadSitePhotoAction } from '../../site-content-actions';

const LONG_EDGE = 2560;
const ACCEPT = /^image\/(jpeg|png|webp)$/;

/** Shown in the admin: bundled photos live at the site root. */
const photoSrc = (v: string) => (v.startsWith('img/') ? `/${v}` : v);

async function shrink(file: File): Promise<{ blob: Blob; width: number; height: number }> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, LONG_EDGE / Math.max(bmp.width, bmp.height));
  const width = Math.round(bmp.width * scale); const height = Math.round(bmp.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, width, height);
  bmp.close();
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', 0.86));
  if (!blob) throw new Error('This browser could not read that photo');
  return { blob, width, height };
}

type Frame = 'wide' | 'banner' | 'phone' | 'square' | 'share';
const FRAMES: Record<Frame, { label: string; ratio: string }> = {
  wide: { label: 'Computer', ratio: '16 / 9' },
  banner: { label: 'Computer', ratio: '2048 / 720' },
  phone: { label: 'Phone', ratio: '9 / 16' },
  square: { label: 'Photo', ratio: '4 / 3' },
  share: { label: 'WhatsApp / Facebook preview', ratio: '1.91 / 1' },
};

export function PhotoField({ label, slot, value, fallback, onChange, focus, onFocus, frames = ['square'], minWidth = 1200, hint }: {
  label: string; slot: string; value: string; fallback?: string; onChange: (v: string) => void;
  focus?: string; onFocus?: (v: string) => void; frames?: Frame[]; minWidth?: number; hint?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const shown = value || fallback || '';

  const choose = async (file: File | undefined) => {
    setError(''); setNote('');
    if (!file) return;
    if (!ACCEPT.test(file.type)) { setError('Please choose a JPG, PNG or WebP photo'); return; }
    if (file.size > 25 * 1024 * 1024) { setError('That file is over 25 MB. Please export a smaller copy'); return; }
    setBusy(true);
    try {
      const { blob, width } = await shrink(file);
      const f = new FormData();
      f.set('slot', slot);
      f.set('photo', new File([blob], 'photo.jpg', { type: 'image/jpeg' }));
      const res = await uploadSitePhotoAction(f);
      if (res.error || !res.url) throw new Error(res.error || 'Upload failed');
      onChange(res.url);
      onFocus?.('50% 50%');
      setNote(width < minWidth ? `Uploaded, but it is only ${width}px wide, so it may look soft on large screens. A photo at least ${minWidth}px wide is best.` : 'Uploaded. Save the draft to keep it.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload failed');
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };

  const pick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!onFocus) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = Math.round(((e.clientX - r.left) / r.width) * 100); const y = Math.round(((e.clientY - r.top) / r.height) * 100);
    onFocus(`${Math.min(100, Math.max(0, x))}% ${Math.min(100, Math.max(0, y))}%`);
  };
  const [fx, fy] = (focus || '50% 50%').split(' ');

  return (
    <div className="sc-photo">
      <div className="sc-photo-head">
        <strong>{label}</strong>
        <div className="actions">
          <button className="btn sm" type="button" disabled={busy} onClick={() => input.current?.click()}>{busy ? 'Uploading…' : value && value !== fallback ? 'Replace photo' : 'Upload photo'}</button>
          {fallback && value !== fallback ? <button className="btn ghost sm" type="button" onClick={() => { onChange(fallback); onFocus?.('50% 50%'); }}>Use the original</button> : null}
        </div>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => choose(e.target.files?.[0])} aria-label={`Upload ${label}`} />
      </div>
      {hint ? <div className="sub">{hint}</div> : null}
      <div className="sc-frames">
        {onFocus ? (
          // eslint-disable-next-line jsx-a11y/click-events-have-key-events
          <div className="sc-source" onClick={pick} role="presentation" title="Click the part of the photo that must always stay in view">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {shown ? <img src={photoSrc(shown)} alt="" /> : <span>No photo</span>}
            <i className="sc-dot" style={{ left: fx, top: fy }} aria-hidden="true" />
            <span className="sc-tip">Click to set the centre</span>
          </div>
        ) : null}
        {frames.map((fr) => (
          <figure key={fr} className={`sc-frame sc-${fr}`}>
            <div style={{ aspectRatio: FRAMES[fr].ratio }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {shown ? <img src={photoSrc(shown)} alt={`${label}, ${FRAMES[fr].label} crop`} style={{ objectPosition: focus || '50% 50%' }} /> : <span>No photo</span>}
            </div>
            <figcaption>{FRAMES[fr].label}</figcaption>
          </figure>
        ))}
      </div>
      {note ? <div className="sub" role="status">{note}</div> : null}
      {error ? <div className="sub sc-err" role="alert">{error}</div> : null}
    </div>
  );
}
