'use client';
import { useEffect, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import { putBack, typedIn, type Typed } from '@/admin/typed';

/**
 * Every admin form saves, then lands on a page address with ?ok= or ?err=. React empties the form either way, so after
 * a refusal this puts back what was typed. It lives in memory only: nothing is stored in the browser.
 */
export function KeepTyped() {
  const params = useSearchParams();
  const typed = useRef<Typed | null>(null);

  useEffect(() => {
    const restore = () => { if (typed.current && new URLSearchParams(location.search).has('err')) putBack(document.forms, typed.current); };
    const onSubmit = (e: Event) => {
      const form = e.target as HTMLFormElement;
      if (form.getAttribute('method')?.toLowerCase() !== 'get') typed.current = typedIn(form);
    };
    // The same mistake twice leaves the address as it was, so the form's own reset is the only sign.
    const onReset = () => { setTimeout(restore); };
    document.addEventListener('submit', onSubmit, true);
    document.addEventListener('reset', onReset, true);
    return () => { document.removeEventListener('submit', onSubmit, true); document.removeEventListener('reset', onReset, true); };
  }, []);

  useEffect(() => {
    if (!params.has('err')) typed.current = null;
    else if (typed.current) putBack(document.forms, typed.current);
  }, [params]);

  return null;
}
