// The only home of font lists and canvas colours. CSS reads the same font lists from the --font-* tokens in
// style.css (tests/test_look.py keeps the two in step); canvas code imports FONT and COLOR from here.
// FONT and COLOR are plain literals of single-quoted strings, so a Python test can read them with a regex.

export const FONT = {
  display: '"IM Fell English SC", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif',
  text: '"EB Garamond", "IM Fell English SC", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif',
  wordmark: '"Uncial Antiqua", "IM Fell English SC", Georgia, serif',
  sans: '-apple-system, "Segoe UI", system-ui, sans-serif',
  runic: '"Noto Sans Runic", "Segoe UI Historic", sans-serif',
};

export const COLOR = {
  night: '#0e1512',
  nightRaised: '#17221d',
  bone: '#e8e2cf',
  boneDim: '#b3ab92',
  oldGold: '#c8a252',
  oldGoldBright: '#ecd08e',
  rubric: '#b3331c',
  rubricOnDark: '#e2633f',
  mithril: '#c9d6dc',
  seaDeep: '#0b2030',
  seaCoast: '#1c4c63',
  seaLake: '#2a6884',
  paper: '#f2e8cf',
  paper2: '#e6d6ae',
  ironGall: '#1f1a17',
  sepia: '#3b2a1e',
  rise: '#8fc47a',
  fall: '#e58a6a',
};

// The pairs of text and ground, as [text, ground] COLOR keys, that must reach 4.5:1 (WCAG AA for body text).
// tests/test_look.py reads this list as text and checks every pair; the gallery's Palette sheet shows each ratio.
export const TEXT_PAIRS = [
  ['bone', 'night'], ['boneDim', 'night'], ['oldGold', 'night'], ['oldGoldBright', 'night'],
  ['rubricOnDark', 'night'], ['mithril', 'night'], ['rise', 'night'], ['fall', 'night'],
  ['bone', 'nightRaised'], ['boneDim', 'nightRaised'],
  ['ironGall', 'paper'], ['sepia', 'paper'], ['rubric', 'paper'],
];

// The faces the canvas draws with. Canvas text does not wait for a web font, so these are loaded up front.
export const CANVAS_FACES = [
  '400 16px "IM Fell English SC"',
  '400 16px "EB Garamond"',
  '600 16px "EB Garamond"',
  '400 16px "Uncial Antiqua"',
];

/**
 * Loads every face and says which loaded and which did not. A face fails when its load rejects, matches no
 * font, or is still pending after timeoutMs. Never rejects; without a font set it resolves at once.
 */
export async function fontsReady({ fonts = globalThis.document?.fonts ?? null, faces = CANVAS_FACES, timeoutMs = 2500 } = {}) {
  if (!fonts) return { loaded: [], failed: [] };
  const loaded = new Set();
  let timer;
  const timeout = new Promise((resolve) => { timer = setTimeout(resolve, timeoutMs); });
  const loading = Promise.all(faces.map(async (face) => {
    try {
      if ((await fonts.load(face))?.length) loaded.add(face);
    } catch {
      // A rejected load is a failed face; it is reported below.
    }
  }));
  await Promise.race([loading, timeout]);
  clearTimeout(timer);
  return { loaded: faces.filter((f) => loaded.has(f)), failed: faces.filter((f) => !loaded.has(f)) };
}

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The WCAG 2 contrast ratio of two #rrggbb colours, from 1 to 21. */
export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
