// Pick identifiers: a part id is written into the colour of the identifier pass as three bytes.
// 0 is «nothing here» (background); ids run from 1 to MAX_ID.
export const MAX_ID = 0xffffff;

/** The three colour bytes (red, green, blue) of an identifier. */
export function encodeId(id: number): [number, number, number] {
  if (!Number.isInteger(id) || id < 0 || id > MAX_ID) {
    throw new RangeError(`pick id ${String(id)} is outside 0..${String(MAX_ID)}`);
  }
  return [id & 0xff, (id >> 8) & 0xff, (id >> 16) & 0xff];
}

/** The identifier of three colour bytes read from the identifier pass. */
export function decodeId(red: number, green: number, blue: number): number {
  return red | (green << 8) | (blue << 16);
}

/**
 * Counts the pixels of every identifier in an RGBA buffer.
 * @param rgba the pixels read from the identifier target
 */
export function countIds(rgba: Uint8Array | Uint8ClampedArray): Map<number, number> {
  const counts = new Map<number, number>();
  for (let at = 0; at + 3 < rgba.length; at += 4) {
    const id = decodeId(rgba[at] ?? 0, rgba[at + 1] ?? 0, rgba[at + 2] ?? 0);
    if (id !== 0) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}

/** Share of the pixels of one part among all pixels of the buffer (the `visibleFraction` of ENG 17). */
export function visibleFraction(rgba: Uint8Array | Uint8ClampedArray, id: number): number {
  const pixels = Math.floor(rgba.length / 4);
  return pixels === 0 ? 0 : (countIds(rgba).get(id) ?? 0) / pixels;
}
