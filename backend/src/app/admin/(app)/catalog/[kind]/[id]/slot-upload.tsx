'use client';
// One Styling Room slot: shows the saved photo, or a local preview the moment a file is chosen
// (marked "not saved yet" until Upload is pressed).
import { useEffect, useState } from 'react';
import { useFormStatus } from 'react-dom';

const MAX_BYTES = 5 * 1024 * 1024;

function UploadButton({ label, hasFile }: { label: string; hasFile: boolean }) {
  const { pending } = useFormStatus();
  return <button className="btn sm" type="submit" disabled={pending || !hasFile}>{pending ? 'Uploading…' : label}</button>;
}

export function SlotUpload({ id, view, label, savedUrl, fallbackUrl, making, action }: {
  id: string; view: string; label: string; savedUrl?: string; fallbackUrl?: string; making?: boolean;
  action: (f: FormData) => void | Promise<void>;
}) {
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState('');
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const onChoose = (file: File | undefined) => {
    setError('');
    setPreview(null);
    if (!file) return;
    if (file.size > MAX_BYTES) { setError('That photo is over 5 MB. Please use a smaller one'); return; }
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { setError('Please choose a JPG, PNG or WebP photo'); return; }
    setPreview(URL.createObjectURL(file));
  };

  const shown = preview ?? savedUrl ?? fallbackUrl;
  return (
    <>
      <div className={making && !preview && !savedUrl ? 'ph making' : 'ph'} style={{ position: 'relative' }}>
        {shown /* eslint-disable-next-line @next/next/no-img-element */
          ? <img src={shown} alt={label} style={!preview && !savedUrl ? { opacity: .75 } : undefined} /> : making ? 'Being made…' : 'Empty'}
        {preview ? <span style={{ position: 'absolute', left: 6, right: 6, bottom: 6, padding: '4px 8px', borderRadius: 8, background: 'rgba(0,0,0,.7)', color: '#fff', fontSize: 12, textAlign: 'center' }}>Not saved yet. Press {savedUrl ? 'Replace' : 'Upload'}</span> : null}
      </div>
      {!preview && !savedUrl && fallbackUrl ? <div className="sub">Using the first extra photo until you choose one</div> : null}
      <form action={action} className="actions">
        <input type="hidden" name="id" value={id} /><input type="hidden" name="view" value={view} />
        <input name="photo" type="file" accept="image/jpeg,image/png,image/webp" required aria-label={`Photo for ${label}`} onChange={(e) => onChoose(e.target.files?.[0])} />
        <UploadButton label={savedUrl ? 'Replace' : 'Upload'} hasFile={!!preview} />
      </form>
      {error ? <div className="sub" role="alert" style={{ color: 'var(--cb-bad, #b3261e)' }}>{error}</div> : null}
    </>
  );
}
