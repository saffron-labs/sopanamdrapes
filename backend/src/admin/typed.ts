/** What someone typed in an admin form, so a save that is refused doesn't wipe it. */
type Box = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
export type Typed = { form: string; boxes: { at: number; name: string; tick: string; value: string | boolean }[] };

/** Chosen files can't be put back, passwords must not be, and hidden boxes belong to the page. */
const SKIP = new Set(['file', 'password', 'hidden', 'submit', 'button', 'reset', 'image']);
const boxesOf = (form: HTMLFormElement): Box[] => Array.from(form.elements).filter((e): e is Box => !!(e as Box).name && !SKIP.has((e as Box).type));

/** The same form on the page that comes back: the same boxes, for the same item. */
function signature(form: HTMLFormElement): string {
  const ids = Array.from(form.elements).filter((e): e is HTMLInputElement => (e as HTMLInputElement).type === 'hidden' && ['id', 'kind', 'code', 'stage', 'to', 'do'].includes((e as HTMLInputElement).name));
  return JSON.stringify([boxesOf(form).map((b) => b.name), ids.map((b) => [b.name, b.value])]);
}

const isTick = (b: Box): b is HTMLInputElement => b.type === 'checkbox' || b.type === 'radio';
/** Which of several boxes with one name this is, as in a list with a tick on each row. */
const tickOf = (b: Box): string => (isTick(b) ? b.value : '');
const now = (b: Box): string | boolean => (isTick(b) ? b.checked : b.value);
function atFirst(b: Box): string | boolean {
  if (isTick(b)) return b.defaultChecked;
  if ('options' in b) return (Array.from(b.options).find((o) => o.defaultSelected) ?? b.options[0])?.value ?? '';
  return b.defaultValue;
}

/** Only the boxes that were changed: the rest must show what is stored now, not what an older page showed. */
export function typedIn(form: HTMLFormElement): Typed | null {
  const boxes = boxesOf(form).flatMap((b, at) => (now(b) === atFirst(b) ? [] : [{ at, name: b.name, tick: tickOf(b), value: now(b) }]));
  return boxes.length ? { form: signature(form), boxes } : null;
}

/** Puts it back, the way a person would type it, so forms that keep their own state notice too. */
export function putBack(forms: Iterable<HTMLFormElement>, typed: Typed): boolean {
  const form = Array.from(forms).find((f) => signature(f) === typed.form);
  if (!form) return false;
  const boxes = boxesOf(form);
  for (const { at, name, tick, value } of typed.boxes) {
    const b = boxes[at];
    if (!b || b.name !== name || tickOf(b) !== tick || now(b) === value) continue;
    if (typeof value === 'boolean') { b.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); continue; }
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(b), 'value')!.set!.call(b, value);
    b.dispatchEvent(new Event('input', { bubbles: true }));
    b.dispatchEvent(new Event('change', { bubbles: true }));
  }
  return true;
}

type Page = Pick<Document, 'forms' | 'addEventListener' | 'removeEventListener'>;

/**
 * Watches the admin's forms. After a save Next builds the page again, so the form that was sent is gone and a new one is
 * in its place. That is the sign used here, and not the address, because the same mistake twice leaves the address
 * exactly as it was. `watch` calls back on every change to the page and returns a way to stop.
 */
export function keepTyped(page: Page, refused: () => boolean, watch: (changed: () => void) => () => void): () => void {
  let stop = () => {};
  const onSubmit = (e: Event) => {
    const form = e.target as HTMLFormElement;
    if (form.getAttribute('method')?.toLowerCase() === 'get') return;
    stop();
    const typed = typedIn(form);
    if (!typed) return;
    const unwatch = watch(() => { if (!form.isConnected && (!refused() || putBack(page.forms, typed))) stop(); });
    // A page that was not built again only empties the form.
    const onReset = (r: Event) => { if (r.target === form) setTimeout(() => { if (form.isConnected && refused()) putBack([form], typed); }); };
    page.addEventListener('reset', onReset, true);
    stop = () => { unwatch(); page.removeEventListener('reset', onReset, true); stop = () => {}; };
  };
  page.addEventListener('submit', onSubmit, true);
  return () => { stop(); page.removeEventListener('submit', onSubmit, true); };
}
