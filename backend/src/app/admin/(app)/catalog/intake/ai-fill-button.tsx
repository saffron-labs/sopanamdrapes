'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { intakeAutofill } from '../../../intake-actions';

/** Re-runs AI auto-fill for one draft from inside the queue form (a nested form is not allowed there). */
export function AiFillButton({ id }: { id: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState('');
  return (
    <>
      <button type="button" className="btn ghost sm" style={{ marginTop: 6 }} disabled={pending}
        onClick={() => start(async () => { setErr(''); const r = await intakeAutofill(id); if (!r.ok) setErr(r.error); router.refresh(); })}>
        {pending ? 'AI is writing…' : 'Fill with AI'}
      </button>
      {err ? <div className="sub" role="alert" style={{ color: 'var(--cb-down)', marginTop: 4, maxWidth: 260 }}>{err}</div> : null}
    </>
  );
}
