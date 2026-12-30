import { FESTIVALS, ORN, SAREES, SLOT_LABEL } from '../data/catalog.js';

/** Other spellings and everyday words, and the words the catalogue uses for them. */
const SAME = [
  [['kanjivaram'], 'kanchipuram kanchivaram kancheepuram kanjeevaram kanjeevaram kanjipuram kanchi pattu'],
  [['banarasi'], 'benarasi banaras benares varanasi'],
  [['tussar'], 'tussore tussor tasar tusser'],
  [['kasavu'], 'kerala mundu settu onam vishu'],
  [['silk'], 'pattu resham'],
  [['bridal'], 'bride wedding marriage muhurtham kalyanam shaadi'],
  [['parties'], 'party reception occasion occasions evening function'],
  [['everyday'], 'daily office work casual'],
  [['festive'], 'festival festivals pooja puja temple'],
  [['deepavali'], 'diwali'],
  [['maroon', 'wine', 'red'], 'red burgundy'],
  [['emerald', 'green'], 'green'],
  [['mustard', 'yellow', 'gold'], 'yellow golden'],
  [['peach', 'pink', 'rose'], 'pink'],
  [['rust', 'orange', 'copper'], 'orange brown'],
  [['ivory', 'cream', 'white'], 'white cream offwhite'],
  [['blue', 'navy'], 'navy'],
  [['jhumka'], 'jhumki jimikki jimki'],
  [['necklace'], 'haar mala chain choker'],
  [['bangle'], 'kada vala churi'],
  [['earring'], 'kammal stud jhumka'],
  [['anklet'], 'payal kolusu padasaram'],
  [['waistband'], 'belt vaddanam odyanam oddiyanam kamarbandh'],
  [['saree'], 'sari sarees saris'],
  [['accessor', 'jewel'], 'jewellery jewelry ornaments ornament accessories'],
];
const ALSO = {};
SAME.forEach(([words, others]) => others.split(' ').forEach((o) => (ALSO[o] = [...(ALSO[o] || []), ...words])));

const festivalName = (key) => FESTIVALS.find((f) => f.key === key)?.name || key;
const sareeText = (s) =>
  `saree ${s.name} ${s.fabric} ${s.fabricName || ''} ${s.tone} ${s.blouse} ${s.weave} ${s.worlds.join(' ')} ${(s.festivals || []).map(festivalName).join(' ')} ${s.id}`.toLowerCase();
const ornText = (o) => `accessories jewellery ${o.name} ${o.slot} ${SLOT_LABEL[o.slot] || ''} ${o.id}`.toLowerCase();

const hit = (text, word) => {
  const plain = word.length > 3 && word.endsWith('s') ? word.slice(0, -1) : word;
  return [word, plain, ...(ALSO[word] || []), ...(ALSO[plain] || [])].some((w) => text.includes(w));
};

/** Sarees and accessory ids that match every word typed. */
export function searchShop(query, filter = 'all') {
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const matches = (text) => words.every((w) => hit(text, w));
  const only = { silk: 'silk', cotton: 'cotton' }[filter];
  return {
    sarees: filter === 'ornaments' ? [] : SAREES.filter((s) => (!only || s.fabric.toLowerCase().includes(only)) && matches(sareeText(s))),
    ornaments: ['sarees', 'silk', 'cotton'].includes(filter) ? [] : Object.values(ORN).filter((o) => matches(ornText(o))).map((o) => o.id),
  };
}
