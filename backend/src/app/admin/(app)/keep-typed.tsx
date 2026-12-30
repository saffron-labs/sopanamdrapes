'use client';
import { useEffect } from 'react';
import { keepTyped } from '@/admin/typed';

/**
 * Every admin form saves, then lands on a page address with ?ok= or ?err=. The form is empty again either way, so after
 * a refusal this puts back what was typed. It lives in memory only: nothing is stored in the browser.
 */
export function KeepTyped() {
  useEffect(() => keepTyped(document, () => new URLSearchParams(location.search).has('err'), (changed) => {
    const o = new MutationObserver(changed);
    o.observe(document.body, { childList: true, subtree: true });
    return () => o.disconnect();
  }), []);
  return null;
}
