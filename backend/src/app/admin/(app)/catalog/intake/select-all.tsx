'use client';
// Ticks or unticks every draft in the list (the row checkboxes are plain inputs named "sel").
import { useState } from 'react';

export function SelectAll({ count }: { count: number }) {
  const [on, setOn] = useState(false);
  const flip = (v: boolean) => {
    setOn(v);
    document.querySelectorAll<HTMLInputElement>('input[name=sel]').forEach((i) => { i.checked = v; });
  };
  return (
    <label className="bk-check"><input type="checkbox" checked={on} onChange={(e) => flip(e.target.checked)} /> Tick all {count}</label>
  );
}
