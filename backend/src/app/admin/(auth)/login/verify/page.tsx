import { verifyAction } from '../../../actions';
import { Flash, one, type SP } from '../../../ui';

export default async function Verify({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  return (
    <div className="authwrap"><aside className="authart"><div className="brand"><svg width="34" height="34" viewBox="0 0 34 34" fill="none" aria-hidden="true"><path d="M3 31h28M7 31V23h6M13 23v-8h6M19 15V7h8" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"/></svg><div><b>Sopanam Drapes</b><small>Store admin</small></div></div><div><h2>Steps to a finer look</h2><p>Orders, sarees and customers, all in one place.</p></div><svg className="steps" width="360" height="300" viewBox="0 0 360 300" fill="none" aria-hidden="true"><path d="M0 296h360M40 296v-60h70M110 236v-60h70M180 176v-60h70M250 116v-60h110" stroke="currentColor" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round"/></svg></aside><div className="authpane"><div className="authcard">
      <h1>Two-step check</h1><p className="sub">Enter the 6-digit code from your authenticator app.</p>
      <Flash err={one(sp.err)} />
      <form action={verifyAction}>
        <div className="field"><label htmlFor="code">Code</label><input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} required autoFocus /></div>
        <div className="actions"><button className="btn" type="submit">Sign in</button><a className="btn ghost" href="/admin/login">Start over</a></div>
      </form>
    </div></div></div>
  );
}
