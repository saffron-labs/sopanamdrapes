import { describe, expect, it } from 'vitest';
import { keepTyped, typedIn } from '@/admin/typed';

const box = (name: string, value: string, defaultValue: string, type = 'text') => ({ name, type, value, defaultValue });
const tick = (name: string, checked: boolean, defaultChecked: boolean, value = 'on') => ({ name, type: 'checkbox', value, checked, defaultChecked });
const list = (name: string, value: string, stored: string) => ({ name, type: 'select-one', value, options: ['percent', 'flat'].map((v) => ({ value: v, defaultSelected: v === stored })) });
const form = (...elements: object[]) => ({ elements }) as unknown as HTMLFormElement;
const kept = (f: HTMLFormElement) => typedIn(f)?.boxes.map((b) => [b.name, b.value]);

describe('what was typed in an admin form', () => {
  it('is only the boxes that were changed, so an old page never brings back old values', () => {
    expect(kept(form(box('codLimit', '20000', '5000'), box('supportPhone', '1', '1'), tick('codEnabled', false, true), tick('reviewsOpen', true, true), list('kind', 'flat', 'percent')))).toEqual([['codLimit', '20000'], ['codEnabled', false], ['kind', 'flat']]);
  });
  it('leaves out passwords, chosen files and what the page itself sends', () => {
    expect(typedIn(form(box('next', 'secret', '', 'password'), box('photo', 'a.png', '', 'file'), box('shown', '{}', '', 'hidden')))).toBeNull();
  });
  it('knows two rows of the same form apart by their item', () => {
    const row = (id: string) => typedIn(form(box('id', id, id, 'hidden'), box('reply', 'Thank you', '')))?.form;
    expect(row('a')).not.toBe(row('b'));
  });
});

/** What Next does after a save: the form that was sent goes, and a new one with the stored values takes its place. */
class CodBox extends EventTarget {
  name = 'codLimit'; type = 'text'; defaultValue = '5000'; #v = '5000';
  get value() { return this.#v; }
  set value(v: string) { this.#v = v; }
}
class FakeForm extends EventTarget {
  isConnected = true; box = new CodBox(); elements = [this.box];
  getAttribute() { return null; }
}
class FakePage extends EventTarget {
  forms: FakeForm[] = [new FakeForm()]; refused = false; changed = () => {};
  get cod() { return this.forms[0]!.box; }
  send(refused: boolean) {
    const e = new Event('submit'); Object.defineProperty(e, 'target', { value: this.forms[0] }); this.dispatchEvent(e);
    this.forms[0]!.isConnected = false; this.forms = []; this.refused = refused; this.changed(); // a loading page may come first
    this.forms = [new FakeForm()]; this.changed();
  }
}
const open = () => { const p = new FakePage(); keepTyped(p as never, () => p.refused, (changed) => { p.changed = changed; return () => { p.changed = () => {}; }; }); return p; };

describe('a save that is refused', () => {
  it('keeps the typing however often the same mistake is sent, though the address stays the same', () => {
    const p = open(); p.cod.value = '24000';
    for (let i = 0; i < 3; i++) { p.send(true); expect(p.cod.value).toBe('24000'); }
  });
  it('is forgotten once a save goes through', () => {
    const p = open(); p.cod.value = '24000'; p.send(true); p.send(false);
    expect(p.cod.value).toBe('5000');
    p.send(true); expect(p.cod.value).toBe('5000');
  });
});
