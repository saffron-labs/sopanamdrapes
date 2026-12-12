import { ORN, SLOT_LABEL, saree } from '../../data/catalog';

/** What a bag line describes: its photo, title and detail line. */
export function describeItem(item) {
  if (item.kind === 'orn') {
    const o = ORN[item.oid] || { name: 'Accessory', slot: '' };
    return { img: `img/orn/${item.oid}-s.jpg`, title: o.name, detail: SLOT_LABEL[o.slot] || 'Accessory', isOrn: true };
  }
  const s = saree(item.sid) || { id: item.sid, name: 'Saree', tone: '' };
  return {
    img: `img/${s.id}.jpg`,
    title: s.name + (s.tone ? ', ' + s.tone : ''),
    name: s.name,
    detail: item.names && item.names.length ? item.names.join(' · ') : 'Saree only',
    isOrn: false,
  };
}
