// Self-test cases for the look: web/js/theme.js (waiting for the fonts, the contrast of the palette) and the icon
// set, which is redrawn in groups and checked against usaciv's, frozen in dev/usaciv/icons.js.
// Each case is [name, fn(assert)]; assert(cond, msg) and assert.equal(a, b, msg) (deep, by JSON).
import { fontsReady, contrast } from "../js/theme.js";
import { ACCENTS } from "../js/ext/advisors/core/accents.js";
import { ICONS, ICON_IDS, ALIASES, hasIcon, medallionColors } from "../js/icons.js";
import * as OLD from "./usaciv/icons.js";

const FACES = ['400 16px "A"', '400 16px "B"', '600 16px "B"'];

// Every usaciv drawing as a whole, so a glyph copied under another id is caught too.
const OLD_DRAWINGS = new Set(Object.values(OLD.ICONS).map((icon) => JSON.stringify(icon.paths)));

/**
 * The ids (aliases allowed) that are not yet our own: the drawing is missing, its whole paths list equals any usaciv
 * glyph's, or one of its path strings is still among those of usaciv's glyph with the same id. `icons` is the live
 * set unless a case passes another.
 */
export function stillUsaciv(ids, icons = ICONS) {
  return ids.filter((id) => {
    const icon = icons[id];
    if (!icon) return true;
    if (OLD_DRAWINGS.has(JSON.stringify(icon.paths))) return true;
    const old = new Set((OLD.ICONS[id]?.paths || []).map((p) => p.d));
    return icon.paths.some((p) => old.has(p.d));
  });
}

// The first group redrawn: the five yields, the seven lens groups and the interface glyphs. y-gdp, people, book and
// map are aliases of y-gold, pop, pedia and terrain, so the group holds 22 drawings under 26 ids.
const GROUP_1 = [
  "y-food", "y-production", "y-gold", "y-science", "y-culture", "y-gdp",
  "g-people", "g-prosperity", "g-knowledge", "g-life", "g-land", "g-faith", "g-hazards",
  "pop", "unemployment", "pedia", "search", "share", "help", "close", "resources", "terrain", "layers", "people", "book", "map",
];

// The second group: the 18 lenses, the 3 tile and trade glyphs and the 3 wonders, with the 6 aliases among them, so 24
// drawings under 30 ids. l-people and l-density alias pop, redrawn in the first group; t-port and t-airport alias the
// harbour and aerodrome districts, which are redrawn with the districts.
const GROUP_2 = [
  "l-income", "l-home", "l-poverty", "l-age", "l-foreign-born", "l-degrees", "l-broadband", "l-commute", "l-homeownership",
  "l-uninsured", "l-forest", "l-farmland", "l-developed", "l-faith", "l-faith-tradition", "l-amenities", "l-disasters", "l-veterans",
  "l-degree", "l-bachelors", "l-homeowner", "l-foreign_born", "l-faith_tradition",
  "t-road", "t-rail", "t-trade",
  "w-park", "w-university", "w-landmark", "w-natural",
];

// The third group: the 21 resources and the 6 strongholds, with the 9 aliases among them, so 27 drawings under 36 ids.
// i-mining also aliases r-coal_mine; it is an industry's id, so it belongs with the industries.
const GROUP_3 = [
  "r-nuclear", "r-hydro", "r-pumped_storage", "r-wind", "r-solar", "r-coal_plant", "r-gas_plant", "r-geothermal", "r-battery",
  "r-coal_mine", "r-gold", "r-silver", "r-copper", "r-iron", "r-platinum", "r-molybdenum", "r-lead_zinc", "r-rare_earths",
  "r-uranium", "r-oil", "r-gas",
  "r-coal", "r-coal-mine", "r-coal-plant", "r-gas-plant", "r-pumped-storage", "r-lead-zinc", "r-rare-earths",
  "m-army", "m-navy", "m-air-force", "m-marines", "m-guard", "m-range", "m-air_force", "m-fort",
];

// The fourth group: the 15 industries and the 10 districts, with the 6 aliases among them, so 25 drawings under 31 ids.
// i-agriculture, i-mining, i-real_estate, i-real-estate, i-education and i-arts alias glyphs from the earlier groups;
// t-port and t-airport alias the harbour and the aerodrome, so they are redrawn with them here.
const GROUP_4 = [
  "i-construction", "i-manufacturing", "i-wholesale", "i-retail", "i-transportation", "i-utilities", "i-information",
  "i-finance", "i-professional", "i-management", "i-admin", "i-health", "i-accommodation", "i-other", "i-public_admin",
  "d-campus", "d-commercial-hub", "d-industrial-zone", "d-harbor", "d-theater-square", "d-entertainment-complex",
  "d-aerodrome", "d-government-plaza", "d-encampment", "d-aqueduct",
  "i-public-admin", "d-commercial_hub", "d-industrial_zone", "d-theater_square", "d-entertainment_complex", "d-government_plaza",
];

export const cases = [
  ["fontsReady resolves at once without a font set", async (assert) => {
    assert.equal(await fontsReady({ fonts: null }), { loaded: [], failed: [] });
  }],
  ["fontsReady gives up after its timeout", async (assert) => {
    const fonts = { load: () => new Promise(() => {}) };
    assert.equal(await fontsReady({ fonts, faces: FACES, timeoutMs: 30 }), { loaded: [], failed: FACES });
  }],
  ["fontsReady reports a face that fails", async (assert) => {
    const fonts = { load: (face) => (face === FACES[1] ? Promise.reject(new Error("no file")) : Promise.resolve([{}])) };
    assert.equal(await fontsReady({ fonts, faces: FACES }), { loaded: [FACES[0], FACES[2]], failed: [FACES[1]] });
  }],
  ["fontsReady reports a face that matches nothing", async (assert) => {
    const fonts = { load: (face) => Promise.resolve(face === FACES[0] ? [] : [{}]) };
    assert.equal(await fontsReady({ fonts, faces: FACES }), { loaded: [FACES[1], FACES[2]], failed: [FACES[0]] });
  }],
  ["contrast is the WCAG ratio", (assert) => {
    assert.equal(Math.round(contrast("#000000", "#ffffff")), 21);
    assert(contrast("#e2633f", "#0e1512") >= 4.5, "rubricOnDark reads on night");
    assert(contrast("#b3331c", "#0e1512") < 4.5, "rubric is for paper, not for night");
  }],
  ["every Advisor accent is a plain #rrggbb for the emblems' SVG attributes", (assert) => {
    const ids = ["energy", "economy", "people", "prosperity", "knowledge", "land", "military", "commerce", "culture", "explorer"];
    assert.equal(Object.keys(ACCENTS), ids);
    for (const [id, a] of Object.entries(ACCENTS)) {
      for (const k of ["color", "dark"]) assert(/^#[0-9a-f]{6}$/.test(a[k]), `${id}.${k} is ${a[k]}`);
    }
  }],
  ["stillUsaciv catches a missing, a copied and a kept drawing", (assert) => {
    const own = { d: "M1 1h2v2H1Z" };
    const icons = {
      mine: { paths: [own] },
      copied: OLD.ICONS["r-wind"], // usaciv's wind turbine under another id
      close: { paths: [own, OLD.ICONS.close.paths[0]] }, // one of usaciv's own strokes left in
    };
    assert.equal(stillUsaciv(["mine", "copied", "close", "gone"], icons), ["copied", "close", "gone"]);
  }],
  ["glyphs: yields, lens groups and interface are redrawn", (assert) => {
    assert.equal(stillUsaciv(GROUP_1), []);
  }],
  ["glyphs: lenses, tiles and wonders are redrawn", (assert) => {
    assert.equal(stillUsaciv(GROUP_2), []);
  }],
  ["glyphs: resources and strongholds are redrawn", (assert) => {
    assert.equal(stillUsaciv(GROUP_3), []);
  }],
  ["glyphs: industries and districts are redrawn", (assert) => {
    assert.equal(stillUsaciv(GROUP_4), []);
  }],
  // The whole-set proof: every id usaciv drew, aliases included, is now our own drawing.
  ["every icon is redrawn", (assert) => {
    assert.equal(stillUsaciv(OLD.ICON_IDS), []);
  }],
  // The glyphs the chrome needs that usaciv never had: the emblem, the up and down marks that replace the solid
  // triangles of the growth figures and the sorted columns, and the Names switch's own glyph (it once borrowed the
  // Almanac's book). None is a copy of a usaciv drawing.
  ["the new glyphs exist", (assert) => {
    const ids = ["brand", "delta-up", "delta-down", "names"];
    assert.equal(ids.filter((id) => !hasIcon(id)), []);
    assert.equal(stillUsaciv(ids), []);
    assert(!("names" in ALIASES), "the Names glyph is a drawing of its own, not an alias");
  }],
  // Graphics need 3:1 (WCAG 1.4.11). Each icon with a type colour is a medallion on the map, on a banner's crest or in
  // the gallery, so its glyph must reach 3:1 against its face, both as the painter picks them. The face is taken as
  // rgba() paints it, each channel cut to a whole number.
  ["every medallion's glyph reaches 3:1 on its face", (assert) => {
    const hex = (rgb) => `#${rgb.map((v) => (v | 0).toString(16).padStart(2, "0")).join("")}`;
    const faint = ICON_IDS.filter((id) => !(id in ALIASES) && ICONS[id].bg)
      .map((id) => { const { face, color } = medallionColors(id); return [id, contrast(color, hex(face))]; })
      .filter(([, ratio]) => ratio < 3)
      .map(([id, ratio]) => `${id} ${ratio.toFixed(2)}`);
    assert.equal(faint, []);
  }],
];
