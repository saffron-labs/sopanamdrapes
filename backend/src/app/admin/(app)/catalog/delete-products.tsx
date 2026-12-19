'use client';

import { useRef, useState, type ReactNode, type RefObject } from 'react';
import { useFormStatus } from 'react-dom';

type Item = { id: string; name: string };
type Props = { action: (f: FormData) => Promise<void>; kind: 'saree' | 'ornament'; back: string; done: string };

const nounOf = (kind: Props['kind'], n: number) => (kind === 'saree' ? (n === 1 ? 'saree' : 'sarees') : n === 1 ? 'accessory' : 'accessories');

function ConfirmButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return <button className="btn danger" type="submit" disabled={pending}>{pending ? 'Deleting…' : label}</button>;
}

/** The confirmation names every item, says it can't be undone, and points to Archive for anything that was sold. */
function Confirm({ kind, items, dialog }: { kind: Props['kind']; items: Item[]; dialog: RefObject<HTMLDialogElement | null> }) {
  const noun = nounOf(kind, items.length);
  return (
    <dialog ref={dialog} className="pl-dialog" aria-labelledby="pl-del-title">
      <h2 id="pl-del-title">Delete {items.length === 1 ? `this ${noun}` : `${items.length} ${noun}`}?</h2>
      <ul>{items.map((i) => <li key={i.id}><b>{i.name || 'Untitled'}</b> <span className="sub">{i.id}</span></li>)}</ul>
      <p className="mute">This removes {items.length === 1 ? 'it' : 'them'} from the admin and the shop for good, with photos, AI photos and style suggestions. It can&rsquo;t be undone.</p>
      <p className="mute">Anything that is in an order or has ratings is kept. Archive those instead.</p>
      <div className="pl-dialog-actions">
        <button className="btn ghost" type="button" onClick={() => dialog.current?.close()}>Keep {items.length === 1 ? 'it' : 'them'}</button>
        <ConfirmButton label={`Delete ${items.length === 1 ? noun : `${items.length} ${noun}`}`} />
      </div>
    </dialog>
  );
}

/** Wraps the catalogue list: rows carry checkboxes (name="id"); a bar appears when any are ticked. */
export function SelectToDelete({ action, kind, back, done, children }: Props & { children: ReactNode }) {
  const form = useRef<HTMLFormElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [picked, setPicked] = useState<Item[]>([]);
  const read = () => {
    const boxes = form.current ? Array.from(form.current.querySelectorAll<HTMLInputElement>('input[name="id"]:checked')) : [];
    setPicked(boxes.map((b) => ({ id: b.value, name: b.dataset.name ?? '' })));
  };
  const clear = () => { form.current?.querySelectorAll<HTMLInputElement>('input[name="id"]').forEach((b) => { b.checked = false; }); setPicked([]); };
  return (
    <form ref={form} action={action} onChange={read}>
      <input type="hidden" name="kind" value={kind} /><input type="hidden" name="back" value={back} /><input type="hidden" name="done" value={done} />
      {children}
      {picked.length ? (
        <div className="pl-selbar" role="region" aria-label="Selected items">
          <span><b>{picked.length}</b> selected</span>
          <button className="btn ghost sm" type="button" onClick={clear}>Clear</button>
          <button className="btn danger sm" type="button" onClick={() => dialog.current?.showModal()}>Delete…</button>
        </div>
      ) : null}
      <Confirm kind={kind} items={picked} dialog={dialog} />
    </form>
  );
}

/** Delete button for one product's page. */
export function DeleteOne({ action, kind, back, done, item }: Props & { item: Item }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <form action={action}>
      <input type="hidden" name="kind" value={kind} /><input type="hidden" name="back" value={back} /><input type="hidden" name="done" value={done} />
      <input type="hidden" name="id" value={item.id} />
      <button className="btn ghost sm pl-del" type="button" onClick={() => dialog.current?.showModal()}>Delete</button>
      <Confirm kind={kind} items={[item]} dialog={dialog} />
    </form>
  );
}
