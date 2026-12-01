// Pure helpers for the social card renderer, shared by card.mjs (node) and the self-test (node and browser).
// No DOM and no node APIs: only atob, which both have.

// The card is 1200x630. The share composer draws 1600 wide, and 1600x840 scaled by 0.75 is exactly 1200x630.
export const CARD = { w: 1200, h: 630, composeH: 840, icon: 180 };

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** The bytes of the PNG held, as a data URL, in the text of <output id="{id}"> in a dumped page; null if none. */
export function pngFromDump(html, id) {
  const open = new RegExp(`<output\\b[^>]*\\bid="${id}"[^>]*>([^<]*)</output>`).exec(String(html));
  const url = /^\s*data:image\/png;base64,([A-Za-z0-9+/=\s]+?)\s*$/.exec(open?.[1] ?? "");
  if (!url) return null;
  try {
    return Uint8Array.from(atob(url[1].replace(/\s+/g, "")), (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

/** { width, height } from a PNG's IHDR (big-endian, bytes 16 to 23), or null when the bytes are not a PNG. */
export function pngSize(bytes) {
  if (!bytes || bytes.length < 24 || SIGNATURE.some((b, i) => bytes[i] !== b)) return null;
  const word = (at) => ((bytes[at] << 24) | (bytes[at + 1] << 16) | (bytes[at + 2] << 8) | bytes[at + 3]) >>> 0;
  return { width: word(16), height: word(20) };
}

/** The text of <output id="error"> in a dumped page (what card.js caught), or null when there is none. */
export function errorFromDump(html) {
  const found = /<output\b[^>]*\bid="error"[^>]*>([^<]*)<\/output>/.exec(String(html));
  return found ? found[1].trim() || "unknown error" : null;
}
