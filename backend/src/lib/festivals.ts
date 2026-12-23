// Festivals a saree can be tagged for (the Festive page filters by them). They are kept in the saree's `tags`,
// so no new column is needed: "Onam" in tags means the saree shows under Onam. The shop reads the same names
// (src/data/catalog.js FESTIVALS), case-insensitively, with Diwali counted as Deepavali and Eid as Perunnal.
export const FESTIVALS = ['Onam', 'Vishu', 'Deepavali', 'Pongal', 'Christmas', 'Perunnal'] as const;
export type Festival = (typeof FESTIVALS)[number];

const ALIASES: Record<string, Festival> = { diwali: 'Deepavali', eid: 'Perunnal', ramzan: 'Perunnal', bakrid: 'Perunnal' };

/** "onam" → "Onam", "Diwali" → "Deepavali"; anything else → undefined. */
export function festivalOf(word: string): Festival | undefined {
  const w = word.trim().toLowerCase();
  return ALIASES[w] ?? FESTIVALS.find((f) => f.toLowerCase() === w);
}

export const festivalsOf = (tags: readonly string[]): Festival[] => [...new Set(tags.map(festivalOf).filter((f): f is Festival => !!f))];

/** The tags that are not festivals (shown in the plain Tags box). */
export const otherTags = (tags: readonly string[]): string[] => tags.filter((t) => !festivalOf(t));

/** Tags with the festivals replaced by `festivals`. */
export const withFestivals = (tags: readonly string[], festivals: readonly string[]): string[] =>
  [...new Set([...otherTags(tags), ...festivals.map(festivalOf).filter((f): f is Festival => !!f)])];
