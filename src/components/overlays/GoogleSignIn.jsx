import { useEffect, useRef, useState } from 'react';
import { GOOGLE_CLIENT_ID, googleEnabled, loadGsi } from '../../lib/googleAuth';

/** Google's own button. Renders nothing when sign-in is switched off. */
export function GoogleSignIn({ onCredential }) {
  const box = useRef(null);
  const latest = useRef(onCredential);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    latest.current = onCredential;
  });

  useEffect(() => {
    if (!googleEnabled) return undefined;
    let gone = false;
    loadGsi()
      .then((google) => {
        if (gone || !box.current) return;
        google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: (r) => latest.current(r.credential),
          use_fedcm_for_prompt: true,
        });
        google.accounts.id.renderButton(box.current, { theme: 'outline', size: 'large', shape: 'rectangular', text: 'continue_with', width: 280 });
      })
      .catch(() => !gone && setFailed(true));
    return () => {
      gone = true;
    };
  }, []);

  if (!googleEnabled) return null;
  return (
    <div className="google-signin" style={{ padding: '4px 20px 12px' }}>
      <div ref={box} style={{ minHeight: 44 }} />
      {failed && <p style={{ fontSize: 12, color: 'var(--muted)', margin: 0 }}>Google sign-in could not load. Check your connection and try again.</p>}
    </div>
  );
}
