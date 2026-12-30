import { ORN, SLOT_LABEL, saree, sareeSrc, ornSrc, soldOut } from '../../data/catalog';

/** What a bag line describes: its photo, title and detail line. */
export function describeItem(item) {
  if (item.kind === 'orn') {
    const o = ORN[item.oid] || { name: 'Accessory', slot: '' };
    return { id: item.oid, img: ornSrc(item.oid), title: o.name, detail: SLOT_LABEL[o.slot] || 'Accessory', isOrn: true, out: soldOut(o) };
  }
  const s = saree(item.sid) || { id: item.sid, name: 'Saree', tone: '' };
  return {
    id: s.id,
    img: sareeSrc(s.id),
    title: s.name + (s.tone ? ', ' + s.tone : ''),
    name: s.name,
    detail: item.names && item.names.length ? item.names.join(' · ') : 'Saree only',
    isOrn: false,
    out: soldOut(s) || (item.oids || []).some((id) => soldOut(ORN[id])),
  };
}
