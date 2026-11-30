// The art direction of the land's moods (js/lore.js MOOD_IDS; pipeline/lore/moods.py decides where each lies).
// A mood is art: it changes how land is painted, never data, a label or a count. It reads US land only (water and
// foreign land are always `common`) and is the same in both tongues and every Age. A mood is a palette for the tiles
// (MOOD_TINT); for six moods, a rock for the mountains (rockPalette); a ground texture from the mid tier up
// (moodTexture: terrain.js paints one of its base families, grass, canopy, sand, rock, snowrock, marsh and snow, as
// the mood's own); for two moods, a field style for the cropland at every tier (fieldStyle); for nine moods, its woods
// (treeSet: the tree set terrain.js paints every tree of the mood in, from forest clumps to the trees on wooded hills
// and massifs; the rest grow plain woods); and, for the four moods of the open lands and the six of the hard lands,
// stamps of their own (terrain.js plans them, render/art/stamps.js paints them; never on a city's cell).
//
//   common      the old-map warmth of plain country: a light sepia wash, nothing more.
//   shire       the Shire: bright turf green, rounded and kept. Ground: turf. Fields: small, every lane a hedgerow.
//               Woods: bright, rounder crowns in warm, light greens. Stamps: its farm-woods and its pastures lie in
//               small hedged plots, the fields' own countryside, the farm-woods one clump thinner.
//   mark        Rohan: pale straw-gold grass seas. Ground: long grass combed toward the north-east, gold-lit.
//               Stamps: sea-grass, tall golden blades bowed by the wind, in place of tufts and meadow; herds of horses
//               (bay, chestnut, grey, dun; no riders) on its grassland and pasture.
//   darkwood    Mirkwood's cousins: deep, cold green, near black under the canopy. Ground: near-black dapples.
//               Woods: dark, blue-black and deep in shade, the conifers taller; one more clump from the mid tier,
//               and low mist on some of the forest floor up close.
//   goldwood    Lothlorien: gold-leaved woods, warm light through them. Ground: gold and amber dapples.
//               Woods: gold, mallorns (straight silver-grey trunks, broad layered gold crowns); evergreen cover keeps
//               its conifers, gold-green, with a few mallorns among them.
//   ash         Mordor: charcoal, slag and ash; the one mood that drains the land of colour. Rock: basalt, rust-lit.
//               Ground: ash drifts and cinders over everything but snowy rock. Woods: grey dead snags, half as many.
//               Stamps: dead ash scrub for sage and tufts, slag for boulders, crazed ash pans (in the Great Basin's
//               basins too), ash dunes; small cinder cones on some flats and basins (no fire, no glow).
//   stone       the Dwarf-realms: cool grey granite country. Rock: granite, blocky; hills with grey rocky facets.
//               Ground: granite on bare rock. Stamps: granite boulders; tors on the hill tops.
//   snow        Forochel and the high peaks: white drifts, a blue shadow. Rock: heavier snow; white hills.
//               Ground: snowfields, snow on the canopy (the bare broadleaves' ground is snowfield). Fields: white, the
//               furrows showing through. Woods: snow on the conifers' tiers; the broadleaves bare, grey-brown branches.
//               Stamps: wind drifts on the grass and pasture, a frozen marsh, frosted sage, snowy barns; nothing green.
//   saltmarsh   the salt flats: bleached pale, glaring. Ground: salt crust. Stamps: salt pans with a dark brine pool
//               for the dry pans and the marsh, and dead reeds by them.
//   sun         Harondor: sun-baked orange earth. Rock: sun-baked sandstone. Ground: warm rippled sand.
//               Woods: dry, dusty olive crowns. Stamps: olive sage, red rocks, saguaros crowding the low desert.
//   downs       the Barrow-downs and Arnor's hills: bright green sward, short grass; chalk scars on the hills.
//               Ground: turf. Woods: bright, as the Shire's. Stamps: standing stones in rows and rings and, up close,
//               barrows (grassy domes with a capstone; no doors) on the hill tops, which grow no woods.
//   whitestone  Gondor's hills: pale limestone, white as bone. Rock: limestone with white cliffs. Ground: limestone.
//               Stamps: white limestone scars on the hills, among the trees of the wooded ones.
//   wizard      Nan Curunir: cold slate-grey vale. Rock: slate. Ground: slate on rock and sand. Woods: slate, dark
//               slate-green junipers. Stamps: silver sage; rings of dark cairns, up close.
//   haven       Lindon: silver-green, sea-washed. Ground: silver-lit canopy. Woods: silver, pale trunks and
//               silver-green crowns, like beech and birch.
//   wild        the Wilderland: tussocked, tawny, unkept plains. Ground: tussocks and bare patches. Stamps: coarse
//               tussocks in place of tufts and meadow, so no wildflowers; boulders and dark thickets.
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

// The mountain styles that carry snow (terrain.js MTN): heavier snow lowers their snow line and leaves the others bare.
const SNOWY_STYLES = new Set(["rocksnow", "peak", "greensnow"]);

/**
 * The rock palette of a mountain style (terrain.js ROCK_STYLES) in `mood`. The plateau's red rock is real: none.
 * Heavier snow only on a style with snow, since it would paint any other just as its own rock does (one picture
 * cached twice).
 */
export function rockPalette(style, mood) {
  const rock = style !== "desert" && Object.hasOwn(MOOD_ROCK, mood) ? MOOD_ROCK[mood] : "";
  return rock === "snowheavy" && !SNOWY_STYLES.has(style) ? "" : rock;
}

// The ground each mood paints over a base texture family (terrain.js BASE_FAMILIES and TEXTURES); a base family a
// mood does not list keeps its own texture.
const MOOD_GROUND = {
  shire: { grass: "turf" },
  mark: { grass: "grasssea" },
  darkwood: { canopy: "darkcanopy" },
  goldwood: { canopy: "goldcanopy" },
  ash: { grass: "ash", canopy: "ash", sand: "ash", rock: "ash", marsh: "ash", snow: "ash" },
  stone: { rock: "granite" },
  snow: { grass: "snowfield", sand: "snowfield", rock: "snowfield", marsh: "snowfield", canopy: "snowcanopy" },
  saltmarsh: { grass: "salt", sand: "salt", rock: "salt", marsh: "salt" },
  sun: { sand: "sunsand", grass: "sunsand" },
  downs: { grass: "turf" },
  whitestone: { rock: "limestone" },
  wizard: { rock: "slate", sand: "slate" },
  haven: { canopy: "silvercanopy" },
  wild: { grass: "tussock" },
};

/** The texture family `mood` paints in place of base family `base` (terrain.js draws it from the mid tier up). */
export function moodTexture(base, mood) {
  const ground = Object.hasOwn(MOOD_GROUND, mood) ? MOOD_GROUND[mood] : null;
  return ground && Object.hasOwn(ground, base) ? ground[base] : base;
}

/** How a mood's cropland is drawn at every tier: the Shire's fields are hedged, Forochel's lie under snow. */
export function fieldStyle(mood) {
  return mood === "shire" ? "hedged" : mood === "snow" ? "snow" : "plain";
}

// The woods each mood grows (terrain.js TREE_SETS paints each set); a mood not listed grows plain woods.
const MOOD_WOODS = {
  shire: "bright", downs: "bright", darkwood: "dark", goldwood: "gold", haven: "silver", snow: "snow", ash: "ash",
  sun: "dry", wizard: "slate",
};

/** The tree set of `mood`'s woods (terrain.js TREE_SETS); plain for every other mood, an unknown one included. */
export function treeSet(mood) {
  return Object.hasOwn(MOOD_WOODS, mood) ? MOOD_WOODS[mood] : "plain";
}
