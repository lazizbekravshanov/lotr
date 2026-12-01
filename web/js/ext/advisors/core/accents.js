// The accent colour of each Advisor, as plain #rrggbb strings built from the palette in theme.js.
// The emblems paint them into SVG presentation attributes, which take no var() or color-mix(), so they are resolved here.
import { COLOR } from "../../../theme.js";

// mix(a, p, b) is `color-mix(in srgb, a p%, b)` as #rrggbb.
export function mix(a, p, b) {
  const ch = (h, i) => parseInt(h.slice(i, i + 2), 16);
  return "#" + [1, 3, 5].map((i) => Math.round(ch(a, i) * p / 100 + ch(b, i) * (100 - p) / 100).toString(16).padStart(2, "0")).join("");
}

const dim = (c, p) => mix(c, p, COLOR.night);

// color is the accent; dark is the deep end of the emblem's gradient.
export const ACCENTS = {
  energy: { color: COLOR.oldGoldBright, dark: dim(COLOR.oldGoldBright, 20) },
  economy: { color: COLOR.oldGold, dark: dim(COLOR.oldGold, 22) },
  people: { color: COLOR.rubricOnDark, dark: dim(COLOR.rubricOnDark, 22) },
  prosperity: { color: COLOR.rise, dark: dim(COLOR.rise, 18) },
  knowledge: { color: COLOR.mithril, dark: dim(COLOR.mithril, 16) },
  land: { color: mix(COLOR.rise, 55, COLOR.oldGold), dark: dim(COLOR.rise, 16) },
  military: { color: COLOR.boneDim, dark: dim(COLOR.boneDim, 16) },
  commerce: { color: mix(COLOR.seaLake, 55, COLOR.mithril), dark: dim(COLOR.seaLake, 35) },
  culture: { color: mix(COLOR.fall, 55, COLOR.mithril), dark: dim(COLOR.fall, 16) },
  explorer: { color: COLOR.bone, dark: dim(COLOR.bone, 14) },
};
