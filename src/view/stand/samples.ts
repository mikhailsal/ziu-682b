// Samples of a comparison sheet: the drawing and the photographs that npm run shots -- --compare
// copied next to the page for the run. A missing file is not an error: its panel says so.

export type LoadedSample =
  | {
      readonly file: string;
      readonly found: true;
      /** The first 12 hex digits of the SHA-256 of the file, or null when the browser cannot hash. */
      readonly sha12: string | null;
      readonly image: ImageBitmap;
    }
  | { readonly file: string; readonly found: false };

export const MISSING_SAMPLE = 'образец не найден';

async function sha12(bytes: ArrayBuffer): Promise<string | null> {
  // crypto.subtle exists in a secure context only; the stand is served from the loopback address
  if (typeof crypto === 'undefined' || typeof crypto.subtle === 'undefined') return null;
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(digest.slice(0, 6), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Reads one sample; a file that is absent or cannot be decoded counts as not found. */
export async function loadSample(base: string, file: string): Promise<LoadedSample> {
  try {
    const response = await fetch(`${base}${encodeURIComponent(file)}`, { cache: 'no-store' });
    if (!response.ok) return { file, found: false };
    const bytes = await response.arrayBuffer();
    const image = await createImageBitmap(new Blob([bytes]));
    return { file, found: true, sha12: await sha12(bytes), image };
  } catch {
    return { file, found: false };
  }
}

/** The caption line of a sample: its file name and checksum, or the mark of a missing file. */
export function sampleLabel(sample: LoadedSample): string {
  if (!sample.found) return `${sample.file}: ${MISSING_SAMPLE}`;
  return `${sample.file}, SHA-256 ${sample.sha12 ?? 'не посчитана'}`;
}
