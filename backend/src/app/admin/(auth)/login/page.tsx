import { loginAction } from '../../actions';
import { Flash, one, type SP } from '../../ui';

export default async function Login({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  return (
    <div className="authwrap"><aside className="authart"><div className="brand"><svg width="34" height="34" viewBox="0 0 34 34" fill="none" aria-hidden="true"><path d="M3 31h28M7 31V23h6M13 23v-8h6M19 15V7h8" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"/></svg><div><b>Sopanam Drapes</b><small>Store admin</small></div></div><div><h2>Steps to a finer look</h2><p>Orders, sarees and customers, all in one place.</p></div><svg className="steps" width="360" height="300" viewBox="0 0 360 300" fill="none" aria-hidden="true"><path d="M0 296h360M40 296v-60h70M110 236v-60h70M180 176v-60h70M250 116v-60h110" stroke="currentColor" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round"/></svg></aside><div className="authpane"><div className="authcard">
      <h1>Sopanam Admin</h1><p className="sub">Sign in to manage orders and products.</p>
      <Flash err={one(sp.err)} />
      <form action={loginAction}>
        <div className="field"><label htmlFor="email">Email</label><input id="email" name="email" type="email" autoComplete="username" required maxLength={200} /></div>
        <div className="field"><label htmlFor="password">Password</label><input id="password" name="password" type="password" autoComplete="current-password" required maxLength={200} /></div>
        <button className="btn" type="submit">Continue</button>
      </form>
    </div></div></div>
  );
}
