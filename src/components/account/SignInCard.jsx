import { useEffect, useRef, useState } from 'react';
import { GOOGLE_CLIENT_ID, googleEnabled, loadGsi, requestOtpCode, verifyOtpCode } from '../../lib/googleAuth';
import { useShop } from '../../context/ShopContext';
import { WhatsAppGlyph } from './glyphs';

/**
 * Google's own button, shaped to sit beside the WhatsApp button: pill, full card width.
 * Google draws it inside an iframe (so it can say "Continue as Anjali"), which is why it
 * is framed here rather than redrawn.
 */
function GoogleButton({ onCredential }) {
  const box = useRef(null);
  const latest = useRef(onCredential);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    latest.current = onCredential;
  });

  useEffect(() => {
    let gone = false;
    loadGsi()
      .then((google) => {
        if (gone || !box.current) return;
        google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: (r) => latest.current(r.credential),
          use_fedcm_for_prompt: true,
        });
        const width = Math.min(400, Math.max(220, Math.round(box.current.getBoundingClientRect().width)));
        google.accounts.id.renderButton(box.current, {
          theme: 'outline',
          size: 'large',
          shape: 'pill',
          text: 'continue_with',
          logo_alignment: 'left',
          width,
        });
      })
      .catch(() => !gone && setFailed(true));
    return () => {
      gone = true;
    };
  }, []);

  return (
    <div className="acct-google">
      <div ref={box} className="acct-google-slot" />
      {failed && <p className="acct-note">Google sign-in could not load. Check your connection, or use WhatsApp below.</p>}
    </div>
  );
}

const fmtPhone = (p) => '+91 ' + p.replace(/(\d{5})(\d{5})/, '$1 $2');

/** WhatsApp OTP in two steps: number, then the 6-digit code. */
function WhatsAppSignIn({ onDone, defaultPhone }) {
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState(defaultPhone || '');
  const [code, setCode] = useState('');
  const [step, setStep] = useState('phone');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [wait, setWait] = useState(0);
  const phoneRef = useRef(null);
  const codeRef = useRef(null);

  useEffect(() => {
    if (wait <= 0) return undefined;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  useEffect(() => {
    if (!open) return;
    (step === 'phone' ? phoneRef : codeRef).current?.focus();
  }, [open, step]);

  async function send(e) {
    e?.preventDefault();
    if (!/^[6-9]\d{9}$/.test(phone)) {
      setError('Enter the 10-digit number you use on WhatsApp.');
      phoneRef.current?.focus();
      return;
    }
    setBusy(true);
    setError('');
    try {
      const r = await requestOtpCode(phone);
      setWait(r?.resendInSec || 30);
      setCode('');
      setStep('code');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function verify(e) {
    e?.preventDefault();
    if (!/^\d{6}$/.test(code)) {
      setError('Enter the 6-digit code from WhatsApp.');
      codeRef.current?.focus();
      return;
    }
    setBusy(true);
    setError('');
    try {
      const customer = await verifyOtpCode(phone, code);
      onDone(customer);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button type="button" className="acct-wa-btn" onClick={() => setOpen(true)}>
        <WhatsAppGlyph />
        <span>Continue with WhatsApp</span>
      </button>
    );
  }

  if (step === 'phone') {
    return (
      <form className="acct-otp" onSubmit={send} noValidate>
        <label htmlFor="acctPhone">WhatsApp number</label>
        <div className={'acct-tel' + (error ? ' bad' : '')}>
          <span>+91</span>
          <input
            ref={phoneRef}
            id="acctPhone"
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            maxLength={10}
            placeholder="10-digit mobile"
            value={phone}
            aria-invalid={!!error}
            aria-describedby={error ? 'acctOtpErr' : undefined}
            onChange={(e) => {
              setPhone(e.target.value.replace(/\D/g, '').slice(0, 10));
              setError('');
            }}
          />
        </div>
        {error && (
          <p className="acct-err" id="acctOtpErr" role="alert">
            {error}
          </p>
        )}
        <button className="acct-primary" type="submit" disabled={busy}>
          {busy ? 'Sending…' : 'Send code on WhatsApp'}
        </button>
      </form>
    );
  }

  return (
    <form className="acct-otp" onSubmit={verify} noValidate>
      <label htmlFor="acctCode">
        Code sent to <b>{fmtPhone(phone)}</b>
      </label>
      <input
        ref={codeRef}
        id="acctCode"
        className={'acct-code' + (error ? ' bad' : '')}
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        placeholder="••••••"
        value={code}
        aria-invalid={!!error}
        aria-describedby={error ? 'acctOtpErr' : undefined}
        onChange={(e) => {
          const v = e.target.value.replace(/\D/g, '').slice(0, 6);
          setCode(v);
          setError('');
        }}
      />
      {error && (
        <p className="acct-err" id="acctOtpErr" role="alert">
          {error}
        </p>
      )}
      <button className="acct-primary" type="submit" disabled={busy}>
        {busy ? 'Checking…' : 'Verify and sign in'}
      </button>
      <div className="acct-otp-links">
        <button type="button" className="acct-link" onClick={() => setStep('phone')}>
          Change number
        </button>
        <button type="button" className="acct-link" disabled={wait > 0 || busy} onClick={send}>
          {wait > 0 ? `Resend in ${wait}s` : 'Resend code'}
        </button>
      </div>
    </form>
  );
}

/** The sign-in card that sits under the welcome band. */
export function SignInCard() {
  const { signInWithGoogle, signedIn, lead } = useShop();
  return (
    <div className="acct-signin" role="region" aria-labelledby="acctSignInTitle">
      <h3 id="acctSignInTitle" className="acct-signin-title">
        Sign in or create your account
      </h3>
      {googleEnabled && <GoogleButton onCredential={signInWithGoogle} />}
      <div className="acct-or" aria-hidden="true">
        <span>or</span>
      </div>
      <WhatsAppSignIn onDone={signedIn} defaultPhone={lead?.phone} />
      <p className="acct-fine">One account for orders, favourites and looks. We only message you about your orders.</p>
    </div>
  );
}
