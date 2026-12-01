// The art gallery's two mood sections (dev/gallery.js hands over its helpers through useGallery):
//  * renderMoods: every mood's tile art as the full matrix, 11 covers x 7 rows (relief, forest, farm-woods), at the four
//    zoom tiers.
//  * renderMoodMap: every mood on the real map, a 16 x 10 hex crop around the mood's heart, at the mid and near tiers.
// ?mood=shire,ash keeps only those moods; ?only=moods,moodmap (gallery.js) keeps only these sections.
import { prepareWorld, applyLens, terrainColors } from "../js/world.js";
import { resolveTables } from "../js/terrain.js";
import { createLore, MOOD_IDS } from "../js/lore.js";
import { drawStatic } from "../js/render/map.js";
import { drawTerrainGlyphs, GLYPHS_MIN_RPX } from "../js/render/art/terrain.js";
import { lodFor } from "../js/render/art/lod.js";

let G = null;

export function useGallery(gallery) {
  G = gallery;
}

const fetchJSON = async (name) => {
  const r = await fetch(`../data/${name}.json`);
  if (!r.ok) throw new Error(`data/${name}.json: HTTP ${r.status}`);
  return r.json();
};

// The legendarium's mood names; the ids when the file is missing or has no moods.
async function moodNames() {
  const names = new Map(MOOD_IDS.map((id) => [id, id]));
  try {
    for (const m of (await fetchJSON("legendarium")).moods || []) if (names.has(m?.id) && m.name) names.set(m.id, m.name);
  } catch {
    // no legendarium: the ids stand in for the names
  }
  return names;
}

const shownMoods = () => MOOD_IDS.filter((id) => !G.moods || G.moods.includes(id));

export async function renderMoods() {
  const sec = G.section("moods", "Moods: cover × relief",
    "Every mood on every cover and relief, drawn by <code>drawTerrainGlyphs()</code> on the tile colour of <code>world.js</code>, " +
    "at the four zoom tiers. Each mood has a world of its own with every cell set to that mood. Hex shading is off. " +
    "Rows: flat, hills, mountains, peaks, then flat and hills that are 35% forest, then flat woods with 25% fields among " +
    "them (the Shire hedges these farm-woods; the cropland column shows each mood's fields among trees). " +
    "Filter with <code>?mood=shire,ash</code>.");
  const names = await moodNames();
  const covers = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const rowsSpec = [
    { name: "Flat", relief: 0 }, { name: "Hills", relief: 1 }, { name: "Mountains", relief: 2 }, { name: "Peaks", relief: 3 },
    { name: "Flat, 35% forest", relief: 0, forest: 35 }, { name: "Hills, 35% forest", relief: 1, forest: 35 },
    { name: "Woods, 25% fields", relief: 0, woods: 70, fields: 25 },
  ];
  const tables = resolveTables(null);
  const coverName = (c) => tables.cover.find((t) => t.id === c)?.name ?? `cover ${c}`;
  for (const id of shownMoods()) {
    const world = G.synthWorld(covers.length, rowsSpec.length, (c, r) => {
      const cv = covers[c], rs = rowsSpec[r];
      const pct = {};
      if (rs.fields) {
        // Woods with fields among them, whatever the cover: the farm-woods.
        pct.forest = rs.woods;
        pct.crop = rs.fields;
      } else {
        if (G.PCT_KEY[cv]) pct[G.PCT_KEY[cv]] = rs.forest ? 55 : 85;
        if (rs.forest && G.PCT_KEY[cv] !== "forest") pct.forest = rs.forest;
        if (rs.forest && G.PCT_KEY[cv] === "forest") pct.forest = 90;
      }
      return { owner: 0, cover: cv, relief: rs.relief, elev: G.RELIEF_ELEV[rs.relief], pct };
    });
    const mood = new Uint8Array(world.owner.length).fill(MOOD_IDS.indexOf(id));
    const w = prepareWorld(world, [], { mood });
    w.shadeK.fill(0); // even lighting for specimens
    w.terrainColors = terrainColors(w);
    applyLens(w, null);
    const { grid } = w;
    const block = G.tierBlock(sec, `${names.get(id)}`, id);
    for (const Rpx of G.TIERS) {
      const s = Rpx / G.R;
      const colW = Math.max(Math.sqrt(3) * Rpx + 26, 92), rowH = Math.max(2 * Rpx + 26, 44);
      const left = 120, top = 40;
      const cssW = left + colW * covers.length + 10, cssH = top + rowH * rowsSpec.length + 8;
      const ctx = G.makeCanvas(block, cssW, cssH);
      ctx.canvas.dataset.mood = id;
      ctx.canvas.dataset.tier = String(Rpx);
      G.text(ctx, `R ${Rpx}px`, 8, 12, { align: "left", color: G.dimColor() });
      covers.forEach((cv, c) => {
        const name = coverName(cv);
        const words = name.split(" ");
        const half = Math.ceil(words.length / 2);
        const lines = words.length > 1 && name.length > 12 ? [words.slice(0, half).join(" "), words.slice(half).join(" ")] : [name];
        lines.forEach((ln, k) => G.text(ctx, ln, left + colW * (c + 0.5), 12 + k * 13, {}));
      });
      rowsSpec.forEach((rs, r) => {
        G.text(ctx, rs.name, 8, top + rowH * (r + 0.5), { align: "left", color: G.dimColor() });
        covers.forEach((_, c) => {
          const i = r * grid.cols + c;
          const px = left + colW * (c + 0.5), py = top + rowH * (r + 0.5);
          G.worldAt(ctx, px, py, grid.cx(i), grid.cy(i), s);
          G.hexPathAt(ctx, grid, i);
          ctx.fillStyle = w.colors[i];
          ctx.fill();
          if (G.opts.outline || Rpx > 11) {
            ctx.strokeStyle = G.opts.outline ? "rgba(255,240,200,.5)" : "rgba(0,0,0,.14)";
            ctx.lineWidth = 1 / s;
            ctx.stroke();
          }
          if (Rpx > GLYPHS_MIN_RPX) drawTerrainGlyphs(ctx, [i], w, { Rpx, s, lod: lodFor(Rpx) });
        });
      });
    }
  }
}

// The land cell of mood `id` with the most cells of its mood within two rings (itself counts); ties to the lowest index.
function heartOf(w, moodCells, k) {
  const { grid } = w;
  const n = grid.size;
  const isMood = (i) => moodCells[i] === k && !w.water[i] && w.raw.owner[i] >= 0;
  let best = -1, bestCount = 0;
  for (let i = 0; i < n; i++) {
    if (!isMood(i)) continue;
    const ring = new Set([i]);
    let edge = [i];
    for (let depth = 0; depth < 2; depth++) {
      const next = [];
      for (const a of edge) {
        for (let d = 0; d < 6; d++) {
          const j = grid.neighbour(a, d);
          if (j >= 0 && !ring.has(j)) { ring.add(j); next.push(j); }
        }
      }
      edge = next;
    }
    let count = 0;
    for (const j of ring) if (isMood(j)) count++;
    if (count > bestCount) { best = i; bestCount = count; }
  }
  return best;
}

export async function renderMoodMap() {
  const sec = G.section("moodmap", "Moods on the real map",
    "Each mood where it lies: a 16 × 10 hex crop of the real map around the mood's heart (the land cell with the most cells " +
    "of its mood within two rings), drawn by <code>drawStatic()</code> at the mid and near tiers, with labels, edge fog and resources off.");
  const [world, cities, legendarium] = await Promise.all([fetchJSON("world"), fetchJSON("cities"), fetchJSON("legendarium").catch(() => null)]);
  const lore = createLore(legendarium, { world, states: null, cities, nation: { yields: [] } });
  try {
    lore.apply();
  } catch (err) {
    console.error("legendarium.json ignored", err);
  }
  const moodCells = lore.moodCells();
  const w = prepareWorld(world, cities, { mood: moodCells });
  lore.applyColors(w);
  applyLens(w, null);
  const names = await moodNames();
  const { grid } = w;
  const counts = new Array(MOOD_IDS.length).fill(0);
  for (let i = 0; i < grid.size; i++) if (!w.water[i] && w.raw.owner[i] >= 0) counts[moodCells[i]]++;
  for (const id of shownMoods()) {
    const k = MOOD_IDS.indexOf(id);
    const heart = heartOf(w, moodCells, k);
    if (heart < 0) {
      G.tierBlock(sec, names.get(id), `${id}: no cell on the map`);
      continue;
    }
    const state = w.raw.states[w.raw.owner[heart]];
    const real = lore.realName(state);
    const land = state.name;
    const block = G.tierBlock(sec, names.get(id),
      `${id} · ${counts[k]} cells · heart in ${real}${land !== real ? ` (${land})` : ""}`);
    const cx = grid.cx(heart), cy = grid.cy(heart);
    for (const Rpx of [14, 28]) {
      const s = Rpx / G.R;
      const crop = { x0: cx - 8 * grid.W, x1: cx + 8 * grid.W, y0: cy - 5 * grid.H, y1: cy + 5 * grid.H };
      const cssW = Math.ceil((crop.x1 - crop.x0) * s), cssH = Math.ceil((crop.y1 - crop.y0) * s);
      const ctx = G.makeCanvas(block, cssW, cssH);
      ctx.canvas.dataset.mood = id;
      ctx.canvas.dataset.map = String(Rpx);
      drawStatic(ctx, { ...crop, s, dpr: Math.min(2, window.devicePixelRatio || 1), cssW, cssH }, w,
        { lens: null, showResources: false, edgeFog: false, labels: false });
    }
  }
}
