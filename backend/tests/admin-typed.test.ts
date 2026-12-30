import { describe, expect, it } from 'vitest';
import { typedIn } from '@/admin/typed';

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
