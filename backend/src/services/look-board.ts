// One clean reference sheet for a look's accessories. Image models keep small pieces far more faithfully from one
// image with every accessory on white than from five or six separate product photos with their own backgrounds.
import sharp, { type OverlayOptions } from 'sharp';

const TILE = 640;
const GAP = 24;
const INNER = TILE - 2 * 20;

/** Columns for n tiles: side by side up to 3, then a 2x2 or 3-wide grid. */
const columns = (n: number) => (n <= 3 ? n : n === 4 ? 2 : 3);

/**
 * Lays the photos out left to right, top to bottom, each trimmed of its plain border and centred on a white tile.
 * Returns a JPEG. Throws if a photo cannot be read, so the caller can fall back to sending the photos one by one.
 */
export async function accessoryBoard(photos: Uint8Array[]): Promise<Uint8Array> {
  if (!photos.length) throw new Error('No accessory photos');
  const cols = columns(photos.length);
  const rows = Math.ceil(photos.length / cols);
  const tiles = await Promise.all(photos.map(async (bytes) => {
    const flat = await sharp(bytes).rotate().flatten({ background: '#ffffff' }).toBuffer();
    // trim() fails on a photo that is all one colour; keep it untrimmed then.
    const trimmed = await sharp(flat).trim({ threshold: 18 }).toBuffer().catch(() => flat);
    return sharp(trimmed).resize(INNER, INNER, { fit: 'inside', withoutEnlargement: false }).toBuffer({ resolveWithObject: true });
  }));
  const width = cols * TILE + (cols + 1) * GAP;
  const height = rows * TILE + (rows + 1) * GAP;
  const layers: OverlayOptions[] = [];
  tiles.forEach(({ data, info }, i) => {
    const x = GAP + (i % cols) * (TILE + GAP);
    const y = GAP + Math.floor(i / cols) * (TILE + GAP);
    layers.push({ input: { create: { width: TILE, height: TILE, channels: 3, background: '#ffffff' } }, left: x, top: y });
    layers.push({ input: data, left: x + Math.round((TILE - info.width) / 2), top: y + Math.round((TILE - info.height) / 2) });
  });
  const out = await sharp({ create: { width, height, channels: 3, background: '#ececec' } }).composite(layers).jpeg({ quality: 92 }).toBuffer();
  return new Uint8Array(out);
}
