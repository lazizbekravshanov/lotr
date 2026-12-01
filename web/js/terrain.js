// Terrain tables. world.json v2 ships its own `tables` (water / relief / cover); these are the fallbacks used
// when a field is missing, and the v1 `terrain` codes, which are translated into the v2 arrays.
// The sea is painted in the palette (theme.js COLOR), not in the water table's colours: see the end of this file.
import { mix, parseHex } from "./color.js";
import { COLOR } from "./theme.js";

// v1 terrain codes (pipeline/build/world.py before v2). Only used to derive water/relief from old files.
export const V1_TERRAIN = [
  { id: 0, name: "Ocean", water: 1 }, { id: 1, name: "Coast", water: 2 }, { id: 2, name: "Lake", water: 3 },
  { id: 3, name: "Lowlands" }, { id: 4, name: "Plains" }, { id: 5, name: "High plains" }, { id: 6, name: "Plateau" },
  { id: 7, name: "Hills", relief: 1 }, { id: 8, name: "Mountains", relief: 2 }, { id: 9, name: "Alpine", relief: 3 },
];

export const DEFAULT_TABLES = {
  water: [
    { id: 0, name: "Land" },
    { id: 1, name: "Ocean", color: "#1b4266", rule: "Water deeper than ~200 m, away from land." },
    { id: 2, name: "Coast", color: "#2d6d97", rule: "Water next to land or shallower than 200 m." },
    { id: 3, name: "Lake", color: "#3a80b0", rule: "Hex centre inside a Natural Earth lake." },
  ],
  relief: [
    { id: 0, name: "Flat", rule: "Gentle terrain." },
    { id: 1, name: "Hills", rule: "Rough terrain inside the hex." },
    { id: 2, name: "Mountains", rule: "Very rough or high terrain." },
    { id: 3, name: "Peaks", rule: "Alpine heights." },
  ],
  cover: [
    { id: 0, key: "none", name: "Unknown" },
    { id: 1, key: "forest_deciduous", name: "Deciduous forest", color: "#4f7a35" },
    { id: 2, key: "forest_evergreen", name: "Evergreen forest", color: "#2f5f3a" },
    { id: 3, key: "forest_mixed", name: "Mixed forest", color: "#436d36" },
    { id: 4, key: "scrub", name: "Scrub & desert", color: "#b8a26a" },
    { id: 5, key: "grassland", name: "Grassland", color: "#9fb35a" },
    { id: 6, key: "pasture", name: "Pasture & hay", color: "#a8b862" },
    { id: 7, key: "cropland", name: "Cropland", color: "#c2b65c" },
    { id: 8, key: "wetland", name: "Wetland", color: "#4f7f68" },
    { id: 9, key: "urban", name: "Urban", color: "#8c8780" },
    { id: 10, key: "barren", name: "Barren", color: "#b9ab94" },
    { id: 11, key: "ice", name: "Ice & snow", color: "#e8eef2" },
  ],
};

// Cover ids (fixed by the data contract).
export const COVER = {
  NONE: 0, DECIDUOUS: 1, EVERGREEN: 2, MIXED: 3, SCRUB: 4, GRASS: 5, PASTURE: 6, CROP: 7, WETLAND: 8, URBAN: 9,
  BARREN: 10, ICE: 11,
};

// The water rows' colours: the palette's sea, the one the map paints (see the end of this file), so the Almanac's
// legend matches the map whatever the data file says. world.json keeps usaciv's colours on disk.
const SEA_LEGEND = { 1: COLOR.seaDeep, 2: COLOR.seaCoast, 3: COLOR.seaLake };

// Merge the file's tables over the defaults (by id), so a missing colour or name never breaks rendering; the water
// rows then take the palette's sea (SEA_LEGEND).
export function resolveTables(tables) {
  const out = {};
  for (const key of ["water", "relief", "cover"]) {
    const byId = new Map(DEFAULT_TABLES[key].map((t) => [t.id, { ...t }]));
    for (const t of tables?.[key] || []) byId.set(t.id, { ...(byId.get(t.id) || {}), ...t });
    out[key] = [...byId.values()].sort((a, b) => a.id - b.id);
  }
  for (const t of out.water) if (SEA_LEGEND[t.id]) t.color = SEA_LEGEND[t.id];
  return out;
}

// Elevation colour ramp for land without land-cover data (Canada, Mexico, v1 files).
const ELEV_STOPS = [
  [-100, "#5d8a39"], [250, "#7c9744"], [700, "#a39c58"], [1400, "#b09366"], [2200, "#9a8068"], [3000, "#8c8078"],
  [3800, "#d8dde0"],
].map(([e, c]) => [e, parseHex(c)]);

export function elevColor(elev) {
  if (elev <= ELEV_STOPS[0][0]) return ELEV_STOPS[0][1];
  for (let k = 1; k < ELEV_STOPS.length; k++) {
    const [e1, c1] = ELEV_STOPS[k];
    if (elev <= e1) {
      const [e0, c0] = ELEV_STOPS[k - 1];
      const t = (elev - e0) / (e1 - e0);
      return [c0[0] + (c1[0] - c0[0]) * t, c0[1] + (c1[1] - c0[1]) * t, c0[2] + (c1[2] - c0[2]) * t];
    }
  }
  return ELEV_STOPS[ELEV_STOPS.length - 1][1];
}

// The sea's tile colours, [r, g, b] from the palette (world.js terrainRGB): open ocean grades from the shelf tone
// to the deep with depth, coast cells are the coastal teal and lakes the lake blue. Only DEFAULT_TABLES above and
// world.json on disk keep usaciv's water colours: resolveTables gives the water rows the palette's sea (SEA_LEGEND),
// so neither the map nor the Almanac's legend paints with them.
export const OCEAN_DEEP = parseHex(COLOR.seaDeep);
export const OCEAN_DEEP_CSS = COLOR.seaDeep;
export const SEA_COAST = parseHex(COLOR.seaCoast);
export const SEA_LAKE = parseHex(COLOR.seaLake);
export const SEA_SHELF = mix(SEA_COAST, OCEAN_DEEP, 0.45);
