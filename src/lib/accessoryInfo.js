import { ORN, SAREES } from '../data/catalog';

/** One line on each kind of accessory. */
export const SLOT_NOTE = {
  necklace: 'A statement piece for the neckline, made to sit well over a silk saree and a fitted blouse.',
  bangles: 'Stacks easily and catches the light with every movement. Wear them on both wrists or one.',
  earrings: 'Frames the face and finishes the look. Light enough for a full day of wear.',
  ring: 'A small, finishing detail for the hand, easy to wear with every saree.',
  anklet: 'A quiet sound and a flash of gold at the ankle, in the classic South Indian way.',
  bracelet: 'A slim, light piece for the wrist. Wear it alone or layered with bangles.',
  waistband: 'Defines the drape at the waist and holds the pleats in place.',
};

export const CARE =
  'Keep dry and store in the pouch it comes in. Put it on after perfume and powder, and wipe with a soft cloth after wearing.';

/** Sarees our stylists already pair this accessory with first, then the rest, with the Styling Room link for each. */
export function pairings(id, limit = 4) {
  const paired = SAREES.filter((s) => Object.values(s.combo || {}).includes(id));
  const rest = SAREES.filter((s) => !paired.includes(s));
  return [...paired, ...rest].slice(0, limit).map((s) => ({ saree: s, to: `/styling-room.html?style=${s.id}&sel=${id}` }));
}

/** Other accessories of the same type, then the rest. */
export function related(id, limit = 4) {
  const o = ORN[id];
  const all = Object.values(ORN).filter((x) => x.id !== id);
  return [...all.filter((x) => x.slot === o.slot), ...all.filter((x) => x.slot !== o.slot)].slice(0, limit);
}
