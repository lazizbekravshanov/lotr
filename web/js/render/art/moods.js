// The art direction of the land's moods (js/lore.js MOOD_IDS; pipeline/lore/moods.py decides where each lies).
// A mood is art: it changes how land is painted, never data, a label or a count. It reads US land only (water and
// foreign land are always `common`) and is the same in both tongues and every Age. A mood is a palette for the tiles
// (MOOD_TINT) and, for six moods, a rock for the mountains (rockPalette); later tasks add ground, woods and stamps.
//
//   common      the old-map warmth of plain country: a light sepia wash, nothing more.
//   shire       the Shire: bright turf green, rounded and kept.
//   mark        Rohan: pale straw-gold grass seas.
//   darkwood    Mirkwood's cousins: deep, cold green, near black under the canopy.
//   goldwood    Lothlorien: gold-leaved woods, warm light through them.
//   ash         Mordor: charcoal, slag and ash; the one mood that drains the land of colour. Rock: basalt, rust-lit.
//   stone       the Dwarf-realms: cool grey granite country. Rock: granite, blocky; hills with grey rocky facets.
//   snow        Forochel and the high peaks: white drifts, a blue shadow. Rock: heavier snow; white hills.
//   saltmarsh   the salt flats: bleached pale, glaring.
//   sun         Harondor: sun-baked orange earth. Rock: sun-baked sandstone.
//   downs       the Barrow-downs and Arnor's hills: bright green sward, short grass; chalk scars on the hills.
//   whitestone  Gondor's hills: pale limestone, white as bone. Rock: limestone with white cliffs.
//   wizard      Nan Curunir: cold slate-grey vale. Rock: slate.
//   haven       Lindon: silver-green, sea-washed.
//   wild        the Wilderland: tussocked, tawny, unkept plains.
import { MOOD_IDS } from "../../lore.js";
import { mix, shade, desaturate, parseHex } from "../../color.js";

export { MOOD_IDS };

// tint: the colour the land is mixed toward; amount: how far (forest covers, cover ids 1-3, use `forest` if given);
// desat: how much colour is drawn out afterwards; value: lighter (+) or darker (-) at the end.
export const MOOD_TINT = Object.freeze({
  common: { tint: "#a39469", amount: 0.08, desat: 0.06, value: 0 },
  shire: { tint: "#7aa040", amount: 0.22, desat: 0, value: 0.04 },
  mark: { tint: "#b5a24f", amount: 0.24, desat: 0, value: 0.02 },
  darkwood: { tint: "#1e3427", amount: 0.2, forest: 0.4, desat: 0.05, value: -0.04 },
  goldwood: { tint: "#b8902a", amount: 0.12, forest: 0.38, desat: 0, value: 0.02 },
  ash: { tint: "#4e4842", amount: 0.4, desat: 0.28, value: -0.06 },
  stone: { tint: "#85837c", amount: 0.22, desat: 0.1, value: 0 },
  snow: { tint: "#dde6ec", amount: 0.42, forest: 0.22, desat: 0.1, value: 0.03 },
  saltmarsh: { tint: "#c9c6b0", amount: 0.42, desat: 0.15, value: 0.02 },
  sun: { tint: "#c88a52", amount: 0.22, desat: 0, value: 0.03 },
  downs: { tint: "#8db35a", amount: 0.2, desat: 0, value: 0.03 },
  whitestone: { tint: "#c9c5b6", amount: 0.18, desat: 0.05, value: 0.02 },
  wizard: { tint: "#8a8f99", amount: 0.2, desat: 0.15, value: 0 },
  haven: { tint: "#8ea7a2", amount: 0.18, desat: 0.06, value: 0.03 },
  wild: { tint: "#9c8752", amount: 0.16, desat: 0.04, value: -0.03 },
});

const TINT_RGB = Object.fromEntries(Object.entries(MOOD_TINT).map(([id, p]) => [id, parseHex(p.tint)]));

/** The mood of cell i of a prepared world. Water, foreign land, a world without moods and a damaged code are `common`. */
export function moodOf(w, i) {
  if (!w.mood || w.water[i] || w.raw.owner[i] < 0) return "common";
  return MOOD_IDS[w.mood[i]] ?? "common";
}

/** A tile colour [r, g, b] as `mood` paints it: tint, then desaturate, then lighten or darken. */
export function moodRGB(rgb, mood, cover) {
  const p = MOOD_TINT[mood];
  if (!p) return rgb;
  const f = cover >= 1 && cover <= 3 ? p.forest ?? p.amount : p.amount;
  return shade(desaturate(mix(rgb, TINT_RGB[mood], f), p.desat), p.value);
}

// The rock a mood gives its mountains (render/art/terrain.js paints each; "" is the style's own rock).
export const ROCK_PALETTES = ["", "granite", "limestone", "basalt", "sunrock", "slate", "snowheavy"];
const MOOD_ROCK = {
  stone: "granite", whitestone: "limestone", ash: "basalt", sun: "sunrock", wizard: "slate", snow: "snowheavy",
};

/** The rock palette of a mountain style (terrain.js ROCK_STYLES) in `mood`; the plateau's red rock is real: none. */
export function rockPalette(style, mood) {
  return style !== "desert" && Object.hasOwn(MOOD_ROCK, mood) ? MOOD_ROCK[mood] : "";
}
