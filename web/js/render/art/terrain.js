// Land-tile art: a painterly texture over the flat tile colours, then per-cell "stamps" for land cover (forests,
// farmland patchwork, pasture, prairie grass, desert scrub, marsh, suburbs, barren rock, ice) and relief (rolling
// hills, mountain ranges, snowy peaks, desert mesas), combined sensibly (forested hills, desert mountains...).
//
// Interface (used by render/map.js and web/dev/gallery.js):
//
//   drawTerrainGlyphs(ctx, cells, w, {Rpx, s, lod, bridges})
//     ctx    2D context in WORLD transform (1 unit = 1 km; s css px per km already applied, dpr included)
//     cells  iterable of cell indices to decorate (water cells are skipped; pass every visible cell)
//     w      prepared world (world.js prepareWorld) or anything with the same fields:
//              grid {R, cols, rows, size, cx(i), cy(i), corners, neighbour(i, d)}, cover[], relief[], water[],
//              pct? {forest[], ...}, raw.elev[], raw.owner[], raw.margin, raw.projection?, cityByCell: Map<cell, city>,
//              coverRGB? [id] → [r, g, b], mood? (moods.js moodOf)
//     Rpx    hex radius in css px (grid.R * s)
//     s      css px per km
//     lod    "far" | "mid" | "near" | "close" (render/art/lod.js lodFor(Rpx)); optional
//     bridges  join relief across neighbouring hexes (default: on, except when `cells` is a single cell)
//
//   Cells under a full city tile are skipped (render/art/city.js draws them); a city drawn as a dot keeps its
//   relief. Foreign land (owner -2) is painted at 40% opacity ("fog of war").
//
//   planStamps(w, i, {Rpx = 28, lod, bridges = true}) → [{name, arg, v, x, y, k, z, layer}]
//     what drawTerrainGlyphs would draw for cell i, planned without painting a sprite (tests and tools)
//   tileDpr(dev, s) → number   the DPR the pattern tiles are painted at and cached by: dev / s (device px per km over
//     css px per km) snapped to 1/1024, since a canvas transform is float32 and the plain quotient shifts with the zoom
//   SPRITE_BOXES   each sprite's box by name ({x0, y0, x1, y1}, R units around its anchor): a stamp's sprite is cached
//                  as `terrain:${name}:${arg}:${v}` in one canvas of ceil((x1 - x0) × upx) × ceil((y1 - y0) × upx)
//                  device px, upx = spriteUpx(name, bucketPx(Rpx × dpr, {min: 6, max: 256})) (sprites.js)
//   spriteUpx(name, upx) → number   the size bucket sprite `name` is painted at: the zoom's bucket, held at the
//                  sprite's ceiling where it has one (massifs: the 181 bucket); the sprite still draws full size
//   paintStamp(g, name, upx, v, arg)   paints sprite `name` (variant v) into g as the sprite cache does, g set to
//                  R units at upx device px per unit (tests and tools)
//   RELIEF_KINDS   the sprites that draw relief ("mtn", "mesa", "hill")
//   ROCK_STYLES    the massif styles; a massif's arg is `${style}|${rock palette}` (moods.js rockPalette), and
//                  `${style}|${rock palette}|${tree set}` for the styles with trees on their slopes (green, greensnow;
//                  the set is plain at the far tier)
//   TREE_SETS      the tree sets, each mood's woods (moods.js treeSet); a clump's or a single tree's arg is
//                  `${kind}@${set}`, kind decid, conif, mixed or conifsnow
//   BASE_FAMILIES  the texture families of plain country (grass, canopy, sand, rock, snowrock, marsh, snow)
//   TEXTURE_FAMILIES  every texture family: the base ones and the 14 the moods paint (moods.js moodTexture)
//   textureOf(w, i, lod) → family   the texture drawTextures paints cell i with at that tier
//   fieldGroups(w, cells, Rpx) → Map<key, {reg, style, cells}>   the field cells drawFields fills, by survey region
//     (reg = fieldRegion) and field style (moods.js fieldStyle); key `${reg.key}|${style}`, plus `|f` on foreign land
//
// How it is drawn (fast enough to re-render the static layer on every zoom settle):
//   1. Texture: one world-anchored repeating pattern per texture family (grass strokes, canopy dapples, sand
//      ripples, rock speckle, marsh streaks, snow), filled through one Path2D of hexes per family. From the mid tier
//      up a mood paints its own ground in place of a base family: turf (the Shire, the downs), a grass sea combed
//      toward the north-east (the Mark), tussocks (the Wild), near-black, gold, silver or snow-dusted canopy
//      (darkwood, goldwood, haven, snow), ash drifts and cinders (all of the ash-lands but snowy rock), salt crust,
//      sun-baked sand, snowfields, granite, limestone and slate. The far tier keeps the base families, so the first
//      draw of the whole map paints no new texture tile; the mood's tint carries it there.
//   2. Fields: cropland is one world-anchored patchwork pattern per field style, so fields run on across
//      neighbouring hexes: "plain" (big fields, furrows, windbreaks), "hedged" for the Shire (small fields of greens
//      and golds and a few pastures, every lane a hedgerow) and "snow" for Forochel (the plain fields, white, their
//      furrows showing through, under dark windbreaks). The styles show at every tier, since fields cover the tile.
//      Their orientation follows the survey grid, which no mood changes: west of ~82.5°W the fields are squared
//      to the meridians (the township-and-range grid), rotated per 3° band by the projection's convergence; in the
//      East each ~280 km region gets its own irregular direction.
//   3. Stamps: every piece of art is a sprite (render/art/sprites.js) painted once per (kind, variant, zoom
//      bucket) in "R units" (1 unit = the hex radius) and blitted with drawImage. Ground-level stamps (pastures,
//      marsh pools, centre pivots) go first; upright stamps (trees, hills, mountains, houses) are then sorted by
//      their base line so nearer things overlap farther ones, also across cells. The open lands' stamps and the small
//      painting helpers (softShadow, hexClip, treeLine...) live in render/art/stamps.js; SPRITES registers its STAMPS.
//   Relief is composed per cell, not stamped once: 1–3 jittered, rescaled massifs or mounds, plus "bridge"
//   stamps on the edges shared with neighbours of the same relief so ranges run on across hexes. Wooded hills
//   are earthy mounds strung along the local ridge direction (Appalachian Valley-and-Ridge) with single trees on
//   their crests and flanks; desert ranges are grey-brown fault-block mountains, lined up north–south and broken
//   by sage basins in the Great Basin; snow follows the highest sample (elev_max); mesas and buttes only appear on
//   the Colorado Plateau between 1,400 and 2,400 m.
//   Relief is drawn in a book-map hand; trees stay painted. A massif is an inked profile: an iron-gall outline
//   (theme.js COLOR.ironGall) that wobbles a little by hand, a flat wash on the lit face (left of the ridge line)
//   and another on the shade face, 4-12 ink hatch strokes running down the shade face (none under ~14 device px),
//   snow above a thin broken ink snow line; no gradient but the soft ground shadow. Its peaks and trees are the same
//   at every sprite size, so a massif keeps them through a zoom; only those marks come with the size. Hills: two
//   flat tones split along a soft terminator, a thinner ink crest, a few hatch strokes; a hill keeps its mounds
//   through a zoom as a massif does. Mesas keep their red strata, inked round.
//   The land's mood (moods.js) never moves the relief; it only repaints it. A massif takes the mood's rock
//   (rockPalette: granite, limestone, basalt, sunrock, slate or heavier snow; never on the plateau's red rock,
//   which is real); a hill takes its cover colour as the mood tints it (downs show chalk scars, stone hills grey
//   rocky facets, snow hills are white). The far tier keeps 4 variants of each relief sprite, so the first draw of
//   the whole map paints few of them.
//   Every tree grows in its mood's woods (moods.js treeSet): forest clumps and single trees, scattered trees,
//   foothills, wooded hills and the trees on wooded massifs. plain is the common woods; bright has rounder, lighter
//   crowns in warm greens (the Shire, the downs); dark is blue-black and deep in shade, its conifers 15% taller;
//   gold grows mallorns, our own tree, a straight silver-grey trunk under a broad crown of layered gold shelves, and
//   keeps evergreen cover evergreen, gold-green conifers with about 30% mallorns among them; silver has pale trunks
//   and silver-green crowns; snow lies on the conifers' tiers and leaves the broadleaves bare; ash is grey dead
//   snags; dry is dusty olive; slate is dark slate-green junipers. A set changes how the trees look, never where they
//   stand, but for two moods' flat forests: the dark woods have one more clump from the mid tier and, up close,
//   pale low mist on the floor of about 30% of their forest cells; the ash-lands have half the clumps (at least one).
//   The far tier keeps 3 variants of each clump and single tree, and its massifs keep plain trees: there they are a
//   few pixels wide, and the tint carries the mood.
//   The open lands' moods have stamps of their own (stamps.js paints them; planCell plans them; never on a city's
//   cell, and none at the far tier):
//     - the Shire: its farm-woods (forest cells, flat or hilly, whose crop and pasture together are 20% or more) and its
//       pastures lie in small hedged plots from the mid tier (hedges: the hedged field tile's fields over the hex); its
//       flat farm-woods stand one clump thinner (at least one), so the fields show between the woods;
//     - the Mark: sea-grass in place of tufts and meadow; herds of 3-7 horses on its grassland and pasture flats from
//       the near tier, one on about 45% of them, and up close herds on about 70%, a second one on two in five of those;
//     - the downs: standing stones on the top of about 20% of their hills from the near tier and a barrow on about 12%
//       more up close, a hill with either keeping nothing else on its tops; no woods on their hill tops;
//     - the Wild: tussocks in place of tufts and meadow, so no flowers; boulders on about 30% of its grassland cells and
//       a dark thicket on about 25% from the near tier.
//   The hard lands' moods have theirs too (stamps.js paints them; planCell, planMountains and planWoodedHills plan them;
//   never on a city's cell): what a mood plants in place of the plain sage, rocks, dry pan and marsh (HARD_STAMPS), and
//   landmarks of its own. A landmark on an open flat (scrub, grass, pasture, barren) takes the middle of the cell, the
//   small stamps keeping to the spots around it; a monument on a hill goes through atTop (a butte has no tops) and keeps
//   the tops from the small stamps, as the downs' do, but not from the woods.
//     - the ash-lands: leafless ash scrub in place of sage and of grass tufts (and of the tufts under their dead woods),
//       slag in place of boulders, an ash pan in place of the dry pan, in the Great Basin's basins too (whose layout
//       stays), ash dunes; no meadow, no cactus; a cinder cone on about 25% of their open flats and basins from the near
//       tier; their barns' yard tree is dead;
//     - the salt marsh: a salt pan (white crust, a dark brine pool) in place of the dry pan and of the marsh, with dead
//       reeds by it from the near tier, a clump of 2-4 tufts, two up close;
//     - the sun-lands: olive sage and red rocks; below 1,200 m about 55% of the scrub's small stamps are saguaros, on its
//       hill tops too (elsewhere about 30%, on flats below 800 m);
//     - the snow: wind drifts on its grassland and pasture flats from the mid tier, in place of tufts, meadow, flowers and
//       the green pasture; a frozen marsh; frosted sage and no saguaros; no tufts on its hills or under its bare
//       broadleaves, whose ground is the snowfield (textureOf); no centre pivots; snowy roofs and bare yard trees;
//     - the stone: granite boulders; a tor on the top of about 40% of its hills from the near tier, and up close on
//       about 60%, half of those with a second on a second top;
//     - the white stone: a limestone scar on about 35% of its hills from the near tier, and up close two on about 55%;
//       on a wooded hill the scar is on a mound's flank, drawn after the mound's trees so it shows through them;
//     - the Wizard's Vale: silver sage; a ring of cairns on about 15% of its open flats and hills, up close only.
//   The hill sprites' and arid massifs' scrub dots follow the mood too: grey in the ash-lands (basalt), silver in the
//   Wizard's Vale (slate).
//   Sprites are never mirrored: the light always comes from the upper left, so variety comes from variants,
//   jitter, scale and composition instead.
//   LOD: far = texture, fields, mountains, hills and one clump per forest; mid = + marsh, suburbs, sparse scrub, the
//   Shire's hedges, the snow's drifts; near = full composition, meadows, herds, standing stones, the Wild's boulders and
//   thickets, cinder cones, tors, scars, dead reeds; close = denser clusters, farmsteads, flowers, the dark woods' mist,
//   barrows, rings of cairns. Sprite detail (furrows, windows, cattails) also scales with the sprite's pixel size.
//   Everything is deterministic per cell (hash01(cell, salt)), so tiles never shimmer between renders.
//
// Geography: lon/lat come from the world projection (world.json `projection` {min_x, max_y, margin} when present,
// else the constants of the shipped grid). Worlds without one (the dev gallery) fall back to hash-based choices.
import { hash01 } from "../../hex.js";
import { COVER } from "../../terrain.js";
import { FOREIGN } from "../../world.js";
import { COLOR } from "../../theme.js";
import { css, mix, shade, parseHex } from "../../color.js";
import { cityIsDot, metroSpill, SUBURB_ART } from "./city.js";
import { lodFor, atLeast } from "./lod.js";
import { moodOf, moodRGB, rockPalette, moodTexture, fieldStyle, treeSet } from "./moods.js";
import { bucketPx, deviceScale, getSprite, drawSprite, makePattern, wrapDraw, rng, spriteStats } from "./sprites.js";
import {
  STAMPS, softShadow, hexClip, poly, blobPath, pickWeighted, treeLine, treeBands, GREEN_TREES, HEDGED_CROPS, HEDGED_W,
} from "./stamps.js";

/** Below this hex radius (css px) no terrain art is drawn at all (map.js checks it too). */
export const GLYPHS_MIN_RPX = 7;

/** The sprites that draw relief: massifs, mesas and buttes, hills. A mood changes only their `arg`. */
export const RELIEF_KINDS = ["mtn", "mesa", "hill"];

/** Sprite cache counters, for profiling ({count, pixels, hits, misses, painted ms}). */
export const terrainArtStats = spriteStats;

const TAU = Math.PI * 2;
const FOREIGN_ALPHA = 0.4;
const C = parseHex;
const WARM = [255, 241, 196], COOL = [38, 52, 86];

// --- entry point -------------------------------------------------------------------------------------------------

export function drawTerrainGlyphs(ctx, cells, w, { Rpx, s, lod, bridges } = {}) {
  const R = w.grid.R;
  s = s ?? Rpx / R;
  Rpx = Rpx ?? R * s;
  lod = lod ?? lodFor(Rpx);
  const dev = deviceScale(ctx); // device px per km
  const dpr = tileDpr(dev, s);
  const upx = bucketPx(R * dev, { min: 6, max: 256 });
  ctx.save();
  drawTextures(ctx, cells, w, s, dpr, lod, Rpx);
  drawFields(ctx, cells, w, s, dpr, lod, Rpx);
  const ground = [], upright = [];
  // Bridges join relief across neighbouring hexes; a lone specimen hex (the dev gallery) is drawn without them.
  bridges = bridges ?? !(Array.isArray(cells) && cells.length === 1);
  const env = { w, R, Rpx, lod, upx, bridges, ground: null, upright: null, memo: new Map() };
  env.resolve = (name, arg, v) => sprite(env, name, arg, v);
  const plans = planCache(w, `${lod}|${upx}|${Rpx}|${bridges}`);
  for (const i of cells) {
    let pl = plans.get(i);
    if (!pl) {
      env.ground = [];
      env.upright = [];
      planCell(env, i);
      pl = { g: env.ground.length ? env.ground : NONE, u: env.upright.length ? env.upright : NONE };
      plans.set(i, pl);
    }
    for (const st of pl.g) ground.push(st);
    for (const st of pl.u) upright.push(st);
  }
  upright.sort((a, b) => a.z - b.z);
  // Stamps wholly outside the canvas are skipped (the visible range includes a margin of cells).
  const vis = visibleBounds(ctx);
  let alpha = -1;
  for (const list of [ground, upright]) {
    for (const st of list) {
      const spr = st.spr, x0 = st.x + spr.x0 * st.k, y0 = st.y + spr.y0 * st.k;
      if (vis && (x0 > vis.x1 || y0 > vis.y1 || x0 + spr.w * st.k < vis.x0 || y0 + spr.h * st.k < vis.y0)) continue;
      if (st.a !== alpha) ctx.globalAlpha = alpha = st.a;
      drawSprite(ctx, spr, st.x, st.y, st.k);
    }
  }
  ctx.restore();
}

/**
 * The DPR the pattern tiles (textures and fields) are painted at and cached by, from the context's device scale `dev`
 * (device px per km) and the zoom `s` (css px per km). A canvas keeps its transform in float32, so dev / s comes back
 * as 1.9999999… for a DPR of 2, a little different at every zoom, and each zoom would cache a set of tiles of its own.
 * Snapped to 1/1024, every zoom shares one set.
 */
export function tileDpr(dev, s) {
  return Math.round((dev / s) * 1024) / 1024 || 1;
}

/**
 * What drawTerrainGlyphs would draw for cell i, planned without painting a sprite (tests and tools; the plan cache is
 * bypassed): [{name, arg, v, x, y, k, z, layer}], x and y in km, k = R × the stamp's size, layer "ground" or
 * "upright", in drawing order.
 */
export function planStamps(w, i, { Rpx = 28, lod = lodFor(Rpx), bridges = true } = {}) {
  const env = { w, R: w.grid.R, Rpx, lod, bridges, ground: [], upright: [], resolve: (name, arg, v) => ({ name, arg, v }) };
  planCell(env, i);
  const out = (list, layer) => list.map(({ spr, x, y, k, z }) => ({ ...spr, x, y, k, z, layer }));
  return [...out(env.ground, "ground"), ...out(env.upright.sort((a, b) => a.z - b.z), "upright")];
}

// Per-cell stamp plans depend only on the world, the cell and the zoom (lod, sprite bucket, Rpx for city tiles),
// so while the map pans at one zoom the static layer re-renders without re-planning the cells it has seen. A few
// zooms are kept (main.js warms sprites for the next zoom steps in idle time, which plans those too), least
// recently used first out, each capped at PLAN_CACHE_CELLS cells. Plans hold their sprites, so a palette change
// that clears the sprite cache (sprites.js clearSprites, unused today) would also need to clear this one.
const NONE = [];
const PLAN_CACHE_ZOOMS = 3, PLAN_CACHE_CELLS = 40000;
const planCaches = new WeakMap(); // world → Map<zoom key, Map<cell, {g, u}>> (Map order = recency)
function planCache(w, key) {
  let byKey = planCaches.get(w);
  if (!byKey) planCaches.set(w, (byKey = new Map()));
  let map = byKey.get(key);
  if (map) byKey.delete(key);
  if (!map || map.size > PLAN_CACHE_CELLS) map = new Map();
  byKey.set(key, map);
  while (byKey.size > PLAN_CACHE_ZOOMS) byKey.delete(byKey.keys().next().value);
  return map;
}

/** The canvas rectangle in ctx user units ({x0, y0, x1, y1}), or null when it cannot be worked out. */
function visibleBounds(ctx) {
  const cv = ctx.canvas;
  if (!cv || !(cv.width > 0) || !(cv.height > 0)) return null;
  const m = ctx.getTransform();
  if (!m.is2D || m.b || m.c) return null; // only plain scale + translate (the world transform)
  const inv = m.inverse();
  if (!Number.isFinite(inv.a) || !Number.isFinite(inv.d)) return null;
  const p = inv.transformPoint({ x: 0, y: 0 }), q = inv.transformPoint({ x: cv.width, y: cv.height });
  return { x0: Math.min(p.x, q.x), y0: Math.min(p.y, q.y), x1: Math.max(p.x, q.x), y1: Math.max(p.y, q.y) };
}

// --- 1. textures ---------------------------------------------------------------------------------------------------

const TEX_SIZE = 200; // css px per pattern tile
const TEX_ALPHA = { far: 0.55, mid: 0.8, near: 1, close: 1 };

/** The texture families of plain country (texFamily's results); the far tier keeps them in every mood. */
export const BASE_FAMILIES = ["grass", "canopy", "sand", "rock", "snowrock", "marsh", "snow"];

/**
 * The texture family drawTextures paints cell i with at tier `lod`: its base family at far, its mood's from mid up. The
 * snow's broadleaf woods stand bare, so their ground is the snowfield, not the snowy crowns of its evergreen woods.
 */
export function textureOf(w, i, lod) {
  const base = texFamily(w, i);
  if (!atLeast(lod, "mid")) return base;
  const mood = moodOf(w, i);
  if (mood === "snow" && base === "canopy" && w.cover[i] === COVER.DECIDUOUS) return "snowfield";
  return moodTexture(base, mood);
}

function texFamily(w, i) {
  const cv = w.cover[i], rel = w.relief[i];
  if (cv === COVER.ICE) return "snow";
  if (rel >= 2) return rel === 3 || w.raw.elev[i] > 2600 ? "snowrock" : "rock";
  switch (cv) {
    case COVER.DECIDUOUS: case COVER.EVERGREEN: case COVER.MIXED: return "canopy";
    case COVER.SCRUB: return "sand";
    case COVER.WETLAND: return "marsh";
    case COVER.URBAN: return "grass";
    case COVER.BARREN: return "rock";
    case COVER.NONE: return w.raw.elev[i] > 1500 ? "rock" : "grass";
    default: return "grass";
  }
}

function drawTextures(ctx, cells, w, s, dpr, lod, Rpx) {
  const owner = w.raw.owner;
  const groups = new Map(); // family key → cells
  for (const i of cells) {
    if (w.water[i] || isFieldCell(w, i, Rpx)) continue; // fields are opaque: no texture under them
    const key = textureOf(w, i, lod) + (owner[i] === FOREIGN ? "|f" : "");
    let list = groups.get(key);
    if (!list) groups.set(key, (list = []));
    list.push(i);
  }
  // Pattern pixels are device pixels at the nearest power-of-two zoom, so brush strokes keep roughly the same
  // screen size at every zoom while staying anchored to the ground.
  const sb = 2 ** Math.round(Math.log2(s));
  const m = new DOMMatrix([1 / (sb * dpr), 0, 0, 1 / (sb * dpr), 0, 0]);
  const base = TEX_ALPHA[lod] ?? 1;
  for (const [key, list] of groups) {
    const [fam, f] = key.split("|");
    // The LOD opacity is baked into the tile (see bakedAlpha), so the common case fills at globalAlpha 1.
    const pat = makePattern(ctx, `terrain-tex:${fam}@${base}`, TEX_SIZE, dpr, bakedAlpha(base, (g, size) => TEXTURES[fam](g, size)));
    pat.setTransform(m);
    ctx.globalAlpha = f ? FOREIGN_ALPHA : 1;
    ctx.fillStyle = pat;
    ctx.fill(hexRunsPath(w.grid, list));
  }
  ctx.globalAlpha = 1;
}

// Perf helpers for the big pattern fills (textures and fields), which dominate the static-layer cost at mid zoom.
// Both keep the output the same (within ±2 levels of 8-bit rounding):
//  - hexRunsPath outlines each horizontal run of neighbouring cells as one polygon instead of one hexagon per cell
//    (same union, a third fewer edges and far fewer contours for the rasterizer);
//  - bakedAlpha multiplies the tile's alpha by the LOD opacity once, since filling a complex path with a pattern at
//    globalAlpha < 1 is markedly slower in Chrome than at 1.

/** Path2D covering the hexes of `list`; consecutive same-row neighbours (i, i + 1, ...) become one polygon. */
function hexRunsPath(grid, list) {
  const K = grid.corners, cols = grid.cols, p = new Path2D();
  // Corners (pointy-top, y down): 0 upper right, 1 lower right, 2 bottom, 3 lower left, 4 upper left, 5 top.
  for (let a = 0; a < list.length; ) {
    let b = a;
    while (b + 1 < list.length && list[b + 1] === list[b] + 1 && list[b] % cols !== cols - 1) b++;
    let i = list[a];
    p.moveTo(grid.cx(i) + K[4][0], grid.cy(i) + K[4][1]);
    for (let k = a; k <= b; k++) {
      i = list[k];
      const x = grid.cx(i), y = grid.cy(i);
      p.lineTo(x + K[5][0], y + K[5][1]);
      p.lineTo(x + K[0][0], y + K[0][1]);
    }
    p.lineTo(grid.cx(i) + K[1][0], grid.cy(i) + K[1][1]);
    for (let k = b; k >= a; k--) {
      i = list[k];
      const x = grid.cx(i), y = grid.cy(i);
      p.lineTo(x + K[2][0], y + K[2][1]);
      p.lineTo(x + K[3][0], y + K[3][1]);
    }
    p.closePath();
    a = b + 1;
  }
  return p;
}

/** Wrap a pattern painter so the finished tile's alpha is multiplied by `a` (no-op for a = 1). */
function bakedAlpha(a, paint) {
  if (a >= 1) return paint;
  return (g, size) => {
    g.save();
    paint(g, size);
    g.restore();
    g.save();
    g.globalCompositeOperation = "destination-in";
    g.globalAlpha = 1;
    g.fillStyle = `rgba(0,0,0,${a})`;
    g.fillRect(-1, -1, size + 2, size + 2);
    g.restore();
  };
}

const TEXTURES = {
  grass(g, S) {
    const r = rng(11);
    blotches(g, S, r, 26, 10, 26, "rgba(255,250,210,.05)", "rgba(20,40,0,.05)");
    for (let k = 0; k < 260; k++) {
      const x = r() * S, y = r() * S, len = 3 + r() * 4, a = -1.1 + (r() - 0.5) * 0.7;
      g.strokeStyle = k % 2 ? "rgba(255,252,200,.13)" : "rgba(25,45,5,.13)";
      g.lineWidth = 0.9 + r() * 0.5;
      wrapDraw(S, (dx, dy) => {
        g.beginPath();
        g.moveTo(x + dx, y + dy);
        g.lineTo(x + dx + Math.cos(a) * len, y + dy + Math.sin(a) * len);
        g.stroke();
      });
    }
  },
  canopy(g, S) {
    const r = rng(23);
    blotches(g, S, r, 30, 8, 22, "rgba(200,230,120,.05)", "rgba(0,20,0,.07)");
    for (let k = 0; k < 170; k++) {
      const x = r() * S, y = r() * S, rr = 2 + r() * 3.5;
      wrapDraw(S, (dx, dy) => {
        g.beginPath();
        g.arc(x + dx, y + dy, rr, 0, TAU);
        g.fillStyle = "rgba(5,25,5,.13)";
        g.fill();
        g.beginPath();
        g.arc(x + dx - rr * 0.3, y + dy - rr * 0.35, rr * 0.55, 0, TAU);
        g.fillStyle = "rgba(220,240,150,.09)";
        g.fill();
      });
    }
  },
  sand(g, S) {
    const r = rng(37);
    blotches(g, S, r, 22, 12, 30, "rgba(255,240,200,.06)", "rgba(90,60,20,.05)");
    for (let k = 0; k < 70; k++) {
      const x = r() * S, y = r() * S, len = 9 + r() * 12;
      wrapDraw(S, (dx, dy) => {
        const X = x + dx, Y = y + dy;
        g.beginPath();
        g.moveTo(X - len, Y);
        g.quadraticCurveTo(X, Y - 4, X + len, Y);
        g.strokeStyle = "rgba(255,244,210,.16)";
        g.lineWidth = 1.1;
        g.stroke();
        g.beginPath();
        g.moveTo(X - len * 0.8, Y + 1.6);
        g.quadraticCurveTo(X, Y - 2.2, X + len * 0.8, Y + 1.6);
        g.strokeStyle = "rgba(110,70,25,.12)";
        g.lineWidth = 0.9;
        g.stroke();
      });
    }
    speckle(g, S, r, 220, "rgba(90,60,25,.16)", "rgba(255,245,215,.16)");
  },
  rock(g, S) {
    const r = rng(41);
    blotches(g, S, r, 26, 8, 24, "rgba(255,250,235,.05)", "rgba(30,20,10,.06)");
    speckle(g, S, r, 320, "rgba(40,30,20,.17)", "rgba(255,250,235,.15)");
    for (let k = 0; k < 16; k++) {
      let x = r() * S, y = r() * S;
      const pts = [[x, y]];
      for (let n = 0; n < 4; n++) pts.push([(x += (r() - 0.3) * 9), (y += (r() - 0.5) * 7)]);
      wrapDraw(S, (dx, dy) => {
        g.beginPath();
        pts.forEach(([px, py], n) => (n ? g.lineTo(px + dx, py + dy) : g.moveTo(px + dx, py + dy)));
        g.strokeStyle = "rgba(35,25,15,.12)";
        g.lineWidth = 0.8;
        g.stroke();
      });
    }
  },
  snowrock(g, S) {
    TEXTURES.rock(g, S);
    const r = rng(43);
    blotches(g, S, r, 18, 10, 24, "rgba(255,255,255,.08)", "rgba(80,100,140,.05)");
  },
  marsh(g, S) {
    const r = rng(53);
    blotches(g, S, r, 30, 8, 22, "rgba(170,210,200,.06)", "rgba(10,35,20,.08)");
    for (let k = 0; k < 120; k++) {
      const x = r() * S, y = r() * S, len = 4 + r() * 9;
      g.strokeStyle = k % 3 ? "rgba(185,225,230,.12)" : "rgba(15,40,25,.14)";
      g.lineWidth = 1;
      wrapDraw(S, (dx, dy) => {
        g.beginPath();
        g.moveTo(x + dx, y + dy);
        g.lineTo(x + dx + len, y + dy);
        g.stroke();
      });
    }
  },
  snow(g, S) {
    const r = rng(61);
    blotches(g, S, r, 24, 10, 28, "rgba(255,255,255,.12)", "rgba(110,140,190,.07)");
    for (let k = 0; k < 60; k++) {
      const x = r() * S, y = r() * S, len = 8 + r() * 14;
      wrapDraw(S, (dx, dy) => {
        g.beginPath();
        g.moveTo(x + dx - len, y + dy);
        g.quadraticCurveTo(x + dx, y + dy - 3, x + dx + len, y + dy);
        g.strokeStyle = "rgba(120,150,195,.12)";
        g.lineWidth = 1.2;
        g.stroke();
      });
    }
  },

  // The moods' grounds (moods.js moodTexture), from the mid tier up.
  turf(g, S) {
    // Short, fine, bright, close-cropped strokes.
    const r = rng(71);
    blotches(g, S, r, 30, 7, 18, "rgba(235,255,180,.09)", "rgba(25,55,0,.05)");
    const bright = [], dark = [];
    for (let k = 0; k < 1300; k++) {
      const x = r() * S, y = r() * S, len = 1.2 + r() * 1.5, a = -Math.PI / 2 + (r() - 0.5) * 1.2;
      (k % 3 ? bright : dark).push([x, y, x + Math.cos(a) * len, y + Math.sin(a) * len]);
    }
    strokeBatch(g, S, dark, "rgba(24,54,6,.15)", 0.7);
    strokeBatch(g, S, bright, "rgba(236,255,170,.26)", 0.7);
  },
  grasssea(g, S) {
    // Long grass combed one way (toward the north-east): gold-lit swathes with dark troughs between them.
    const r = rng(73);
    const A = -0.7, ux = Math.cos(A), uy = Math.sin(A);
    const lit = [], troughs = [];
    for (let k = 0; k < 40; k++) {
      const x = r() * S, y = r() * S, len = 40 + r() * 60;
      (k % 2 ? lit : troughs).push([x, y, x + ux * len, y + uy * len]);
    }
    strokeBatch(g, S, troughs, "rgba(66,54,12,.08)", 7);
    strokeBatch(g, S, lit, "rgba(255,226,128,.07)", 7);
    const gold = [], blades = [];
    for (let k = 0; k < 560; k++) {
      const x = r() * S, y = r() * S, len = 8 + r() * 12, a = A + (r() - 0.5) * 0.18;
      (k % 3 ? gold : blades).push([x, y, x + Math.cos(a) * len, y + Math.sin(a) * len]);
    }
    strokeBatch(g, S, blades, "rgba(62,54,8,.14)", 0.7);
    strokeBatch(g, S, gold, "rgba(255,222,112,.22)", 0.8);
  },
  tussock(g, S) {
    // Uneven coarse clumps with dark bases, and bare patches between them.
    const r = rng(79);
    blotches(g, S, r, 18, 8, 20, "rgba(204,176,116,.14)", "rgba(60,50,18,.05)");
    const bases = [], blades = [], tips = [];
    for (let k = 0; k < 110; k++) {
      // Clumps gather in loose groups around a few centres, so the ground is uneven.
      const c = Math.floor(r() * 9);
      const x = (hash01(c, 1) * S + (r() - 0.5) * 70 + S) % S, y = (hash01(c, 2) * S + (r() - 0.5) * 70 + S) % S;
      const rr = 2 + r() * 2.6;
      bases.push([x, y + rr * 0.2, rr * 1.2, rr * 0.55]);
      for (let b = 0, nb = 5 + Math.floor(r() * 5); b < nb; b++) {
        const a = -Math.PI / 2 + (r() - 0.5) * 2, len = rr * (1.2 + r()), x0 = x + (r() - 0.5) * rr * 1.2;
        (b % 2 ? blades : tips).push([x0, y, x0 + Math.cos(a) * len, y + Math.sin(a) * len]);
      }
    }
    dabBatch(g, S, bases, "rgba(46,36,12,.2)");
    strokeBatch(g, S, blades, "rgba(74,60,22,.22)", 0.8);
    strokeBatch(g, S, tips, "rgba(232,204,134,.26)", 0.8);
  },
  darkcanopy(g, S) {
    // Dense near-black dapples, very few dim highlights, a cold cast.
    const r = rng(83);
    blotches(g, S, r, 26, 10, 26, "rgba(50,80,100,.07)", "rgba(0,8,6,.12)");
    dapples(g, S, r, 260, 2, 5.5, ["rgba(0,10,6,.2)", "rgba(2,14,12,.18)"], "rgba(120,160,150,.07)", { every: 7 });
  },
  goldcanopy(g, S) {
    // Gold and amber dapples with pale lemon highlights.
    const r = rng(89);
    blotches(g, S, r, 28, 8, 22, "rgba(255,222,120,.08)", "rgba(90,58,0,.07)");
    dapples(g, S, r, 190, 2, 5.5, ["rgba(150,96,10,.17)", "rgba(206,150,32,.16)"], "rgba(255,246,170,.15)", { size: 0.45 });
  },
  silvercanopy(g, S) {
    // Grey-green dapples with silver highlights.
    const r = rng(97);
    blotches(g, S, r, 28, 8, 22, "rgba(205,218,220,.07)", "rgba(20,40,36,.07)");
    dapples(g, S, r, 180, 2, 5.5, ["rgba(40,62,58,.15)", "rgba(70,90,86,.13)"], "rgba(214,228,234,.17)");
  },
  snowcanopy(g, S) {
    // Dark green dapples under white dabs: snow lying on the crowns.
    const r = rng(101);
    blotches(g, S, r, 24, 10, 26, "rgba(236,243,248,.09)", "rgba(0,25,15,.08)");
    dapples(g, S, r, 200, 2, 5.5, ["rgba(4,30,16,.22)", "rgba(10,38,24,.2)"], "rgba(248,251,255,.42)", { size: 0.62, flat: 0.5 });
  },
  ash(g, S) {
    // Grey drifts, black cinder speckle, faint rust streaks.
    const r = rng(103);
    g.fillStyle = "rgba(124,120,116,.32)"; // a grey cast: the ash draws the colour out of the ground
    g.fillRect(0, 0, S, S);
    for (let k = 0; k < 28; k++) {
      const x = r() * S, y = r() * S, rx = 14 + r() * 22, ry = 2.5 + r() * 4.5, a = -0.12 + (r() - 0.5) * 0.4;
      g.fillStyle = k % 2 ? "rgba(204,200,194,.14)" : "rgba(36,34,32,.1)";
      wrapDraw(S, (dx, dy) => {
        g.beginPath();
        g.ellipse(x + dx, y + dy, rx, ry, a, 0, TAU);
        g.fill();
      });
    }
    const rust = [];
    for (let k = 0; k < 14; k++) {
      let x = r() * S, y = r() * S;
      for (let n = 0; n < 4; n++) rust.push([x, y, (x += 3 + r() * 5), (y += (r() - 0.5) * 3)]);
    }
    strokeBatch(g, S, rust, "rgba(150,72,30,.13)", 0.9);
    speckle(g, S, r, 400, "rgba(12,10,10,.4)", "rgba(222,216,206,.18)");
  },
  salt(g, S) {
    // White crust polygons with grey seams and pale stains: a honeycomb of jittered "bricks" (each brick touches six
    // others), periodic over the tile.
    const r = rng(107);
    blotches(g, S, r, 20, 10, 26, "rgba(226,212,160,.11)", "rgba(150,148,138,.06)");
    const M = 10, N = 9, hw = S / (2 * N), rh = S / M; // rows, bricks per row, half a brick, row height
    const jit = [];
    for (let k = 0; k < M * 2 * N; k++) jit.push([(r() - 0.5) * hw * 0.7, (r() - 0.5) * rh * 0.45]);
    const V = (row, c) => {
      const R0 = ((row % M) + M) % M, C0 = ((c % (2 * N)) + 2 * N) % (2 * N);
      const [jx, jy] = jit[R0 * 2 * N + C0];
      return [c * hw + jx, row * rh + jy];
    };
    const cells = [[], []];
    for (let row = 0; row < M; row++) {
      for (let c = row % 2; c < 2 * N + (row % 2); c += 2) {
        const p = [V(row, c), V(row, c + 1), V(row, c + 2), V(row + 1, c + 2), V(row + 1, c + 1), V(row + 1, c)];
        cells[r() < 0.45 ? 0 : 1].push(p);
      }
    }
    const polys = (list, fill, stroke, width, ox = 0, oy = 0) => wrapDraw(S, (dx, dy) => {
      g.beginPath();
      for (const p of list) {
        p.forEach(([x, y], k) => (k ? g.lineTo(x + dx + ox, y + dy + oy) : g.moveTo(x + dx + ox, y + dy + oy)));
        g.closePath();
      }
      if (fill) {
        g.fillStyle = fill;
        g.fill();
      }
      if (stroke) {
        g.strokeStyle = stroke;
        g.lineWidth = width;
        g.stroke();
      }
    });
    polys(cells[0], "rgba(255,255,252,.28)");
    polys(cells[1], "rgba(255,255,250,.14)");
    polys([...cells[0], ...cells[1]], null, "rgba(255,255,255,.26)", 1.3); // raised crust ridges
    polys([...cells[0], ...cells[1]], null, "rgba(104,102,94,.24)", 0.6, 0.4, 0.6); // the seam in their shadow
  },
  sunsand(g, S) {
    // Warm ripples, terracotta speckle, bleached highlights.
    const r = rng(109);
    blotches(g, S, r, 24, 12, 30, "rgba(255,246,222,.11)", "rgba(196,104,44,.08)");
    for (let k = 0; k < 90; k++) {
      const x = r() * S, y = r() * S, len = 7 + r() * 11;
      wrapDraw(S, (dx, dy) => {
        const X = x + dx, Y = y + dy;
        g.beginPath();
        g.moveTo(X - len, Y);
        g.quadraticCurveTo(X, Y - 3.5, X + len, Y);
        g.strokeStyle = "rgba(255,238,200,.2)";
        g.lineWidth = 1.1;
        g.stroke();
        g.beginPath();
        g.moveTo(X - len * 0.8, Y + 1.5);
        g.quadraticCurveTo(X, Y - 2, X + len * 0.8, Y + 1.5);
        g.strokeStyle = "rgba(168,80,32,.16)";
        g.lineWidth = 0.9;
        g.stroke();
      });
    }
    speckle(g, S, r, 300, "rgba(166,72,34,.28)", "rgba(255,249,232,.22)");
  },
  snowfield(g, S) {
    // White, with blue-grey drift shadows and wind-cut ridges.
    const r = rng(113);
    g.fillStyle = "rgba(246,249,252,.36)"; // the snow cover
    g.fillRect(0, 0, S, S);
    blotches(g, S, r, 22, 10, 28, "rgba(255,255,255,.1)", "rgba(120,140,178,.06)");
    for (let k = 0; k < 44; k++) {
      // A drift: a soft blue-grey crescent on its lee side under a bright, wind-cut crest.
      const x = r() * S, y = r() * S, len = 9 + r() * 16, b = 2 + r() * 2.5;
      wrapDraw(S, (dx, dy) => {
        const X = x + dx, Y = y + dy;
        g.beginPath();
        g.moveTo(X - len, Y + 1);
        g.quadraticCurveTo(X, Y - b + 2.4, X + len, Y + 1);
        g.strokeStyle = "rgba(108,132,172,.2)";
        g.lineWidth = 3;
        g.stroke();
        g.beginPath();
        g.moveTo(X - len, Y);
        g.quadraticCurveTo(X, Y - b, X + len, Y);
        g.strokeStyle = "rgba(255,255,255,.5)";
        g.lineWidth = 0.9;
        g.stroke();
      });
    }
  },
  granite(g, S) {
    // Grey blocky fracture lines and lichen spots. The rock is jointed into blocks: long, broken, near-level sheeting
    // joints, and short cross-joints that run from one down toward the next, each line with a pale lip above it.
    const r = rng(127);
    blotches(g, S, r, 24, 8, 22, "rgba(236,236,232,.08)", "rgba(40,42,48,.07)");
    speckle(g, S, r, 260, "rgba(40,40,46,.16)", "rgba(245,245,240,.14)");
    const joints = [];
    for (let k = 0; k < 16; k++) {
      const x = r() * S, y = r() * S, len = 28 + r() * 40, t = (r() - 0.5) * 0.1, gap = 5 + r() * 4;
      for (let u = 0; u < len; ) {
        const run = 5 + r() * 9;
        joints.push([x + u, y + u * t, x + u + run, y + (u + run) * t]);
        if (r() < 0.5) {
          const cx = x + u + run * r(), cy = y + (u + run / 2) * t, h = 4 + r() * 6;
          joints.push([cx, cy, cx + (r() - 0.5) * 1.5, cy + h]);
        }
        u += run + (r() < 0.3 ? gap : 1.5);
      }
    }
    strokeBatch(g, S, joints.map(([x0, y0, x1, y1]) => [x0 - 0.6, y0 - 0.6, x1 - 0.6, y1 - 0.6]), "rgba(255,255,250,.16)", 0.8);
    strokeBatch(g, S, joints, "rgba(34,35,42,.24)", 0.8);
    const lichen = [[], []];
    for (let k = 0; k < 50; k++) {
      const rr = 0.9 + r() * 1.3;
      lichen[k % 3 ? 0 : 1].push([r() * S, r() * S, rr, rr * 0.8]);
    }
    dabBatch(g, S, lichen[0], "rgba(168,176,78,.26)");
    dabBatch(g, S, lichen[1], "rgba(206,148,58,.24)");
  },
  limestone(g, S) {
    // Pale cream-grey with fine bedding lines.
    const r = rng(131);
    g.fillStyle = "rgba(244,240,226,.12)";
    g.fillRect(0, 0, S, S);
    blotches(g, S, r, 22, 10, 26, "rgba(255,252,240,.1)", "rgba(120,110,90,.05)");
    const beds = [], lips = [];
    for (let k = 0; k < 34; k++) {
      // A set of two or three near-level beds, each a long, gently waving line.
      const x0 = r() * S, y0 = r() * S, len = 26 + r() * 50, tilt = (r() - 0.5) * 0.08;
      for (let b = 0, nb = 2 + Math.floor(r() * 2); b < nb; b++) {
        const yb = y0 + b * (2.2 + r() * 1.6), ph = r() * TAU;
        for (let t = 0; t < len; t += 6) {
          const y = (u) => yb + u * tilt + Math.sin(ph + u * 0.12) * 0.7;
          beds.push([x0 + t, y(t), x0 + t + 6, y(t + 6)]);
          lips.push([x0 + t, y(t) - 0.8, x0 + t + 6, y(t + 6) - 0.8]);
        }
      }
    }
    strokeBatch(g, S, lips, "rgba(255,255,246,.18)", 0.6);
    strokeBatch(g, S, beds, "rgba(116,104,82,.15)", 0.6);
    speckle(g, S, r, 140, "rgba(110,100,80,.12)", "rgba(255,255,248,.16)");
  },
  slate(g, S) {
    // Blue-grey speckle with silver glints, and a faint violet cast.
    const r = rng(137);
    g.fillStyle = "rgba(92,100,126,.13)"; // the cold cast of slate country
    g.fillRect(0, 0, S, S);
    blotches(g, S, r, 22, 10, 26, "rgba(140,118,172,.07)", "rgba(40,46,68,.08)");
    const cleave = [];
    for (let k = 0; k < 120; k++) {
      // Fine cleavage: short strokes that all dip the same way.
      const x = r() * S, y = r() * S, len = 3 + r() * 6;
      cleave.push([x, y, x + len * 0.42, y + len]);
    }
    strokeBatch(g, S, cleave, "rgba(44,52,76,.14)", 0.6);
    speckle(g, S, r, 420, "rgba(40,48,70,.26)", "rgba(152,162,188,.18)");
    for (let k = 0; k < 70; k++) {
      g.fillStyle = "rgba(236,241,250,.55)";
      g.fillRect(r() * S, r() * S, 0.8, 0.8);
    }
  },
};

/** Every texture family: the base families, then the moods' own (moods.js moodTexture). */
export const TEXTURE_FAMILIES = Object.keys(TEXTURES);

/** One batch of strokes, all of one colour and width, wrapped: segs = [[x0, y0, x1, y1], ...] (tile px). */
function strokeBatch(g, S, segs, color, width) {
  g.strokeStyle = color;
  g.lineWidth = width;
  wrapDraw(S, (dx, dy) => {
    g.beginPath();
    for (const [x0, y0, x1, y1] of segs) {
      g.moveTo(x0 + dx, y0 + dy);
      g.lineTo(x1 + dx, y1 + dy);
    }
    g.stroke();
  });
}

/** One batch of filled ellipses, all of one colour, wrapped: dabs = [[x, y, rx, ry], ...] (tile px). */
function dabBatch(g, S, dabs, color) {
  g.fillStyle = color;
  wrapDraw(S, (dx, dy) => {
    g.beginPath();
    for (const [x, y, rx, ry] of dabs) {
      g.moveTo(x + dx + rx, y + dy);
      g.ellipse(x + dx, y + dy, rx, ry, 0, 0, TAU);
    }
    g.fill();
  });
}

/**
 * Crowns seen from above: n dapples (radius r0..r1) in the `dark` colours by turns, each lit on its upper left by a
 * smaller dab of `light`: on every `every`-th crown, `size` times the crown, `flat` = its height against its width
 * (a flat dab sits higher, like snow on top of the crown).
 */
function dapples(g, S, r, n, r0, r1, dark, light, { every = 1, size = 0.55, flat = 1 } = {}) {
  const crowns = dark.map(() => []), lights = [];
  for (let k = 0; k < n; k++) {
    const x = r() * S, y = r() * S, rr = r0 + r() * (r1 - r0);
    crowns[k % dark.length].push([x, y, rr, rr]);
    if (k % every === 0) lights.push([x - rr * 0.3, y - rr * (0.35 + (1 - flat) * 0.5), rr * size, rr * size * flat]);
  }
  crowns.forEach((list, k) => dabBatch(g, S, list, dark[k]));
  dabBatch(g, S, lights, light);
}

function blotches(g, S, r, n, r0, r1, light, dark) {
  for (let k = 0; k < n; k++) {
    const x = r() * S, y = r() * S, rr = r0 + r() * (r1 - r0);
    g.fillStyle = k % 2 ? light : dark;
    wrapDraw(S, (dx, dy) => {
      g.beginPath();
      g.ellipse(x + dx, y + dy, rr, rr * 0.7, 0, 0, TAU);
      g.fill();
    });
  }
}

function speckle(g, S, r, n, dark, light) {
  for (let k = 0; k < n; k++) {
    const x = r() * S, y = r() * S, rr = 0.5 + r() * 0.9;
    g.fillStyle = k % 2 ? dark : light;
    g.fillRect(x, y, rr, rr);
  }
}

// --- geography (lon/lat of a cell) ---------------------------------------------------------------------------------

// Albers equal-area conic of the pipeline (pipeline/core/geo.py Albers + MapProjection); keep in sync.
const RAD = Math.PI / 180;
const ALBERS = (() => {
  const RE = 6371.0088, p1 = 29.5 * RAD, p2 = 45.5 * RAD, p0 = 37.5 * RAD;
  const n = (Math.sin(p1) + Math.sin(p2)) / 2;
  const c = Math.cos(p1) ** 2 + 2 * n * Math.sin(p1);
  return { RE, n, c, rho0: (RE * Math.sqrt(c - 2 * n * Math.sin(p0))) / n, lon0: -96 };
})();
// The shipped grid's projection (data/interim/_world.json), used when world.json does not carry `projection`.
const SHIPPED_PROJ = { min_x: -2350.109311515341, max_y: 1559.2228881834299, margin: 200, grid: [25, 117, 90] };
const geoTables = new WeakMap();

function geoTable(w) {
  let t = geoTables.get(w);
  if (t === undefined) {
    const raw = w.raw, g = w.grid, sp = SHIPPED_PROJ;
    const p = raw.projection
      || (raw.margin === sp.margin && g.R === sp.grid[0] && g.cols === sp.grid[1] && g.rows === sp.grid[2] ? sp : null);
    t = p ? { p, lon: new Float32Array(g.size).fill(NaN), lat: new Float32Array(g.size) } : null;
    geoTables.set(w, t);
  }
  return t;
}

/** The geo table with cell i's lon/lat filled in, or null when the world has no known projection. */
function geo(w, i) {
  const t = geoTable(w);
  if (t && Number.isNaN(t.lon[i])) {
    const { RE, n, c, rho0, lon0 } = ALBERS;
    const X = w.grid.cx(i) + t.p.min_x - t.p.margin, Y = t.p.max_y + t.p.margin - w.grid.cy(i);
    const dy = rho0 - Y, rho = Math.hypot(X, dy);
    const s = (c - ((rho * n) / RE) ** 2) / (2 * n);
    t.lon[i] = lon0 + Math.atan2(X, dy) / n / RAD;
    t.lat[i] = Math.asin(Math.max(-1, Math.min(1, s))) / RAD;
  }
  return t;
}

/** Colorado Plateau (canyon country): the only place mesas and buttes are drawn. */
function onPlateau(w, i) {
  const e = w.raw.elev[i];
  if (e < 1400 || e > 2400) return false; // tablelands, not the high ranges or the low desert
  const t = geo(w, i);
  if (!t) return hash01(i, 97) < 0.5; // synthetic worlds (the dev gallery): some high desert
  const lon = t.lon[i], lat = t.lat[i];
  return lat > 35.8 && lat < 38.6 && lon > -112.6 && lon < -107.8;
}

/** The Great Basin (Nevada, western Utah, eastern Oregon and California): basin-and-range country. */
function inGreatBasin(w, i) {
  const t = geo(w, i);
  if (!t) return false;
  const lon = t.lon[i], lat = t.lat[i];
  return lat > 36.2 && lat < 43.6 && lon > -120.3 && lon < -111.8;
}

/** Centre-pivot irrigation belongs to the dry High Plains and the West (west of ~98°W). */
function pivotCountry(w, i) {
  const t = geo(w, i);
  return !t || t.lon[i] < -98;
}

// --- 2. cropland patchwork ----------------------------------------------------------------------------------------

const FIELD_T = 256; // km per pattern tile (about six hexes across, so the repeat is hard to spot)
const FIELD_TILE_MAX_PX = 2048;
const FIELD_ALPHA = { far: 0.6, mid: 0.9, near: 1, close: 1 };

/** Cells that get the field patchwork: cropland on flat or hilly ground, not under a full city tile. */
function isFieldCell(w, i, Rpx) {
  if (w.cover[i] !== COVER.CROP || w.relief[i] > 1 || w.water[i]) return false;
  const city = w.cityByCell.get(i);
  return !city || cityIsDot(city, Rpx);
}

/** Field orientation region of a cell: {key, ang (rad), ox, oy (km pattern offset)}. */
function fieldRegion(w, i) {
  const t = geo(w, i);
  if (t && t.lon[i] < -82.5) {
    // Township-and-range country: fields squared to the meridians. Rotating north by the Albers convergence
    // n·(lon − lon0) per 3° band keeps them aligned with the real section lines.
    const band = Math.floor((t.lon[i] + 130) / 3);
    const lonMid = band * 3 - 130 + 1.5;
    return { key: `p${band}`, ang: -ALBERS.n * (lonMid - ALBERS.lon0) * RAD, ox: band * 37.3, oy: band * 23.9 };
  }
  // Metes-and-bounds country (or no projection): an irregular direction per ~280 km region.
  const bx = Math.floor(w.grid.cx(i) / 280), by = Math.floor(w.grid.cy(i) / 280);
  const id = bx * 7919 + by * 104729;
  const ang = [-0.42, -0.2, 0.12, 0.3, 0.52, -0.08][Math.floor(hash01(id, 5) * 6)];
  return { key: `e${bx},${by}`, ang, ox: hash01(id, 6) * FIELD_T, oy: hash01(id, 7) * FIELD_T };
}

/**
 * The field groups drawFields fills: Map<key, {reg, style, cells}>. The key is the cell's survey region (reg =
 * fieldRegion, which no mood changes), then `|${style}` (moods.js fieldStyle of the cell's mood), then `|f` on
 * foreign land.
 */
export function fieldGroups(w, cells, Rpx) {
  const groups = new Map();
  for (const i of cells) {
    if (!isFieldCell(w, i, Rpx)) continue;
    const reg = fieldRegion(w, i);
    const style = fieldStyle(moodOf(w, i));
    const key = `${reg.key}|${style}${w.raw.owner[i] === FOREIGN ? "|f" : ""}`;
    let gr = groups.get(key);
    if (!gr) groups.set(key, (gr = { reg, style, cells: [] }));
    gr.cells.push(i);
  }
  return groups;
}

function drawFields(ctx, cells, w, s, dpr, lod, Rpx) {
  const groups = fieldGroups(w, cells, Rpx);
  if (!groups.size) return;
  // Pattern pixels per km: the power-of-two bucket of the zoom, capped so the tile canvas stays small.
  let sb = 2 ** Math.round(Math.log2(s));
  while (FIELD_T * sb * dpr > FIELD_TILE_MAX_PX && sb > 1 / 64) sb /= 2;
  const dpx = sb * dpr;
  const base = FIELD_ALPHA[lod] ?? 1;
  for (const [key, { reg, style, cells: list }] of groups) {
    const pat = makePattern(ctx, `terrain-fields:${style}@${base}`, FIELD_T * sb, dpr, bakedAlpha(base, (g, size) => {
      g.scale(size / FIELD_T, size / FIELD_T);
      paintFieldTile(g, dpx, style);
    }));
    pat.setTransform(new DOMMatrix().translateSelf(reg.ox, reg.oy).rotateSelf(reg.ang / RAD).scaleSelf(1 / dpx));
    ctx.globalAlpha = key.endsWith("|f") ? FOREIGN_ALPHA : 1;
    ctx.fillStyle = pat;
    ctx.fill(hexRunsPath(w.grid, list));
  }
  ctx.globalAlpha = 1;
}

// Crop colours (corn, soy, wheat, stubble, ploughed earth, hay) and their weights.
const CROPS = [
  ["#7f9f3c", 3], ["#94b04a", 2.5], ["#6c8c36", 2], ["#d8b84f", 2.5], ["#e2c86c", 1.5], ["#c9a446", 1.2],
  ["#d9cc98", 1], ["#a97f50", 1], ["#8d6a45", 0.8], ["#b4bf62", 1.2],
].map(([c, wgt]) => [C(c), wgt]);
const CROP_W = CROPS.map((c) => c[1]);

/**
 * One seamless tile of fields in a style (moods.js fieldStyle), painted in km (dpx = device px per km). "plain": lanes
 * between big fields, furrows, windbreaks. "snow": the same fields under snow. "hedged": paintHedgedTile.
 */
function paintFieldTile(g, dpx, style = "plain") {
  if (style === "hedged") return paintHedgedTile(g, dpx);
  const snow = style === "snow";
  const r = rng(4021);
  const T = FIELD_T, px = 1 / dpx;
  g.fillStyle = snow ? "#b4bfc7" : "#a18f5d"; // lanes and field margins
  g.fillRect(0, 0, T, T);
  const lane = Math.max(0.35, px * 0.9);
  const furrows = dpx >= 1.6;
  const field = snow ? paintSnowField : paintField;
  const breaks = [];
  for (let x = 0; x < T; ) {
    let cw = 13 + r() * 15;
    if (T - x - cw < 9) cw = T - x;
    for (let y = 0; y < T; ) {
      let rh = 9 + r() * 19;
      if (T - y - rh < 8) rh = T - y;
      // Some fields are split into two strips along their long side.
      const split = r() < 0.28 ? 2 : 1;
      for (let k = 0; k < split; k++) {
        const vert = cw > rh;
        const fx = vert ? x + (cw / split) * k : x, fy = vert ? y : y + (rh / split) * k;
        const fw = vert ? cw / split : cw, fh = vert ? rh : rh / split;
        field(g, r, fx + lane / 2, fy + lane / 2, fw - lane, fh - lane, px, furrows);
      }
      if (r() < 0.07) breaks.push([x, y + rh, cw, true]);
      y += rh;
    }
    if (r() < 0.2) breaks.push([x + cw, r() * T * 0.6, 30 + r() * 60, false]);
    x += cw;
  }
  // Windbreaks: soft continuous tree lines along a few lanes (never across the tile edge); dark on the snow, where
  // they show once a km is half a device pixel (dpx: from about the mid tier on a DPR 1 screen, at the far tier too on
  // a DPR 2 one), as treeBands until their crowns are a device pixel.
  if (dpx >= (snow ? 0.5 : 1.2)) {
    const lines = [];
    for (const [x0, y0, len, horiz] of breaks) {
      const pts = [];
      for (let t = 0; t <= len; t += 0.5) {
        const p = horiz ? [x0 + t, y0] : [x0, y0 + t];
        if (p[0] > 1 && p[0] < T - 1 && p[1] > 1 && p[1] < T - 1) pts.push(p);
      }
      if (pts.length > 3) lines.push([pts, Math.floor(x0 * 31 + y0 * 17)]);
    }
    if (snow && 0.42 / px < 1) treeBands(g, lines.map(([pts]) => pts), 0.42, px, SNOW_TREES);
    else for (const [pts, seed] of lines) treeLine(g, pts, 0.42, px, rng(seed), snow ? SNOW_TREES : GREEN_TREES);
  }
}

/**
 * A field under snow: white with a breath of the crop beneath, its furrows showing through dark from the mid tier.
 * It draws from `r` exactly as paintField does, so the snow lies on the plain tile's own fields at every zoom.
 */
function paintSnowField(g, r, x, y, fw, fh, px, furrows) {
  const c = CROPS[pickWeighted(r, CROP_W)][0];
  const alongX = furrows ? (fw > fh ? r() < 0.8 : r() < 0.2) : fw > fh;
  g.fillStyle = css(mix(SNOW_WHITE, c, 0.1));
  g.fillRect(x, y, fw, fh);
  const gr = g.createLinearGradient(x, y, x + fw, y + fh);
  gr.addColorStop(0, "rgba(255,255,255,.3)");
  gr.addColorStop(0.6, "rgba(255,255,255,0)");
  gr.addColorStop(1, "rgba(70,95,130,.12)");
  g.fillStyle = gr;
  g.fillRect(x, y, fw, fh);
  if (px <= 2) {
    const step = Math.max(0.7, px * 3.2);
    g.strokeStyle = css(shade(c, -0.55), 0.44);
    g.lineWidth = Math.max(px * 0.9, step * 0.3);
    g.beginPath();
    if (alongX) for (let yy = y + step / 2; yy < y + fh; yy += step) { g.moveTo(x + 0.2, yy); g.lineTo(x + fw - 0.2, yy); }
    else for (let xx = x + step / 2; xx < x + fw; xx += step) { g.moveTo(xx, y + 0.2); g.lineTo(xx, y + fh - 0.2); }
    g.stroke();
  }
  g.lineWidth = Math.max(px, 0.15);
  g.strokeStyle = "rgba(255,255,255,.5)";
  g.beginPath();
  g.moveTo(x, y + fh); g.lineTo(x, y); g.lineTo(x + fw, y);
  g.stroke();
  g.strokeStyle = "rgba(60,80,105,.3)";
  g.beginPath();
  g.moveTo(x + fw, y); g.lineTo(x + fw, y + fh); g.lineTo(x, y + fh);
  g.stroke();
}

// The Shire's hedged fields take their crops from stamps.js (HEDGED_CROPS, HEDGED_W), which the hedges stamp shares.
const HEDGE_CR = 0.32; // km: the crown radius of a hedgerow

/**
 * One seamless tile of hedged fields, in km: columns 6-14 km wide cut into fields 6-14 km long by cross-lanes that
 * slant a little, so the fields are not a grid; every lane a hedgerow. The draws from `r` do not depend on the zoom.
 */
function paintHedgedTile(g, dpx) {
  const r = rng(4027);
  const T = FIELD_T, px = 1 / dpx;
  const fields = [];
  const hedges = [[[0, -1], [0, T + 1]]]; // the lane at x = 0 is also the one at x = T
  for (let x = 0; x < T; ) {
    let cw = 6 + r() * 8;
    if (T - x - cw < 5) cw = T - x;
    for (let yl = 0, yr = 0; yl < T; ) {
      let nl = yl + 6 + r() * 8, nr = nl + (r() - 0.5) * 3;
      if (T - Math.max(nl, nr) < 5) nl = nr = T;
      fields.push({ q: [[x, yl], [x + cw, yr], [x + cw, nr], [x, nl]], crop: pickWeighted(r, HEDGED_W), alongLane: r() < 0.5, mottle: Math.floor(r() * 1e6) });
      if (nl < T) hedges.push([[x, nl], [x + cw, nr]]);
      yl = nl;
      yr = nr;
    }
    hedges.push([[x + cw, -1], [x + cw, T + 1]], [[x, 0], [x + cw, 0]], [[x, T], [x + cw, T]]);
    x += cw;
  }
  g.fillStyle = GREEN_TREES.base;
  g.fillRect(0, 0, T, T);
  // The fields of each crop as one path: there are some 650 of them, a few pixels each at the far tier.
  HEDGED_CROPS.forEach(([c], k) => {
    g.beginPath();
    for (const f of fields) if (f.crop === k) f.q.forEach(([x, y], n) => (n ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.fillStyle = css(c);
    g.fill();
  });
  if (dpx >= 1) for (const f of fields) paintHedgedField(g, f, px, dpx >= 1.6);
  hedgerows(g, hedges, px);
}

/**
 * The light and the detail of a hedged field (from 1 device px per km): f.q is the quadrilateral [upper left, upper
 * right, lower right, lower left], its sides vertical and its top and bottom slanting. A crop gets furrows from 1.6
 * device px per km, a pasture a few grazed patches.
 */
function paintHedgedField(g, { q, crop, alongLane, mottle }, px, furrows) {
  const [c, , pasture] = HEDGED_CROPS[crop];
  g.beginPath();
  q.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  const gr = g.createLinearGradient(q[0][0], q[0][1], q[2][0], q[2][1]);
  gr.addColorStop(0, "rgba(255,248,215,.16)");
  gr.addColorStop(0.6, "rgba(255,248,215,0)");
  gr.addColorStop(1, "rgba(40,30,0,.12)");
  g.fillStyle = gr;
  g.fill();
  if (!pasture && !furrows) return;
  const [[x0, y0], [x1, y1], [, y2], [, y3]] = q;
  const top = (u) => y0 + (y1 - y0) * u, bottom = (u) => y3 + (y2 - y3) * u; // u: 0 on the west side, 1 on the east
  if (pasture) {
    // Grazed grass: a few soft darker patches, well inside the field.
    g.fillStyle = "rgba(40,70,10,.1)";
    g.beginPath();
    for (let k = 0; k < 3; k++) {
      const u = 0.25 + hash01(mottle, k) * 0.5, v = 0.25 + hash01(mottle, k + 3) * 0.5;
      const ex = x0 + (x1 - x0) * u, ey = top(u) + (bottom(u) - top(u)) * v;
      g.moveTo(ex + 1.4, ey);
      g.ellipse(ex, ey, 1.4, 1, 0, 0, TAU);
    }
    g.fill();
    return;
  }
  // Furrows, cut to the field: along the cross-lanes, or straight down the column.
  const step = Math.max(0.6, px * 3.2), m = 0.2;
  g.strokeStyle = css(shade(c, -0.28), 0.38);
  g.lineWidth = Math.max(px * 0.9, step * 0.28);
  g.beginPath();
  if (alongLane) {
    // The line y = top(u) + t is inside while it stays above the bottom: t + m <= bottom(u) - top(u), linear in u.
    const d0 = y3 - y0, d1 = y2 - y1;
    for (let t = step / 2; t + m < Math.max(d0, d1); t += step) {
      let ua = 0, ub = 1;
      if (d1 !== d0) {
        const u = (t + m - d0) / (d1 - d0);
        if (d1 > d0) ua = Math.max(ua, u);
        else ub = Math.min(ub, u);
      }
      if (ub - ua < 0.05) continue;
      g.moveTo(x0 + (x1 - x0) * ua, top(ua) + t);
      g.lineTo(x0 + (x1 - x0) * ub, top(ub) + t);
    }
  } else {
    for (let xx = x0 + step / 2; xx < x1; xx += step) {
      const u = (xx - x0) / (x1 - x0);
      g.moveTo(xx, top(u) + m);
      g.lineTo(xx, bottom(u) - m);
    }
  }
  g.stroke();
}

/** Hedgerows along polylines (km): a treeLine each once a crown is a device pixel or more in radius, else treeBands. */
function hedgerows(g, hedges, px) {
  const cr = HEDGE_CR;
  if (cr / px < 1) return treeBands(g, hedges, cr, px, GREEN_TREES);
  // Seeded by position (modulo the tile), so the copies of a hedge on opposite edges of the tile match.
  for (const pts of hedges) treeLine(g, pts, cr, px, rng(Math.floor((pts[0][0] % FIELD_T) * 131 + (pts[0][1] % FIELD_T) * 71)));
}

function paintField(g, r, x, y, fw, fh, px, furrows) {
  const c = CROPS[pickWeighted(r, CROP_W)][0];
  g.fillStyle = css(c);
  g.fillRect(x, y, fw, fh);
  // A soft within-field variation (wetter / drier ground), lit from the upper left.
  const gr = g.createLinearGradient(x, y, x + fw, y + fh);
  gr.addColorStop(0, "rgba(255,248,215,.16)");
  gr.addColorStop(0.6, "rgba(255,248,215,0)");
  gr.addColorStop(1, "rgba(40,30,0,.12)");
  g.fillStyle = gr;
  g.fillRect(x, y, fw, fh);
  if (furrows) {
    const step = Math.max(0.7, px * 3.2);
    const alongX = fw > fh ? r() < 0.8 : r() < 0.2;
    g.strokeStyle = css(shade(c, -0.28), 0.38);
    g.lineWidth = Math.max(px * 0.9, step * 0.28);
    g.beginPath();
    if (alongX) for (let yy = y + step / 2; yy < y + fh; yy += step) { g.moveTo(x + 0.2, yy); g.lineTo(x + fw - 0.2, yy); }
    else for (let xx = x + step / 2; xx < x + fw; xx += step) { g.moveTo(xx, y + 0.2); g.lineTo(xx, y + fh - 0.2); }
    g.stroke();
  }
  g.lineWidth = Math.max(px, 0.15);
  g.strokeStyle = "rgba(255,246,210,.3)";
  g.beginPath();
  g.moveTo(x, y + fh); g.lineTo(x, y); g.lineTo(x + fw, y);
  g.stroke();
  g.strokeStyle = "rgba(70,50,20,.3)";
  g.beginPath();
  g.moveTo(x + fw, y); g.lineTo(x + fw, y + fh); g.lineTo(x, y + fh);
  g.stroke();
}

// A tree line's colours under snow (stamps.js treeLine and treeBands; GREEN_TREES are the plain ones): the trees are
// darker and the light on them is snow.
const SNOW_TREES = { shadow: "rgba(30,45,70,.3)", base: "#18241d", crown: "#203227", lit: "rgba(236,242,247,.85)", glint: "rgba(255,255,255,.9)" };
const SNOW_WHITE = C("#e7edf0");

// --- 3. stamp planning ---------------------------------------------------------------------------------------------

// Candidate spots for small stamps (R units): centre, an inner ring and an outer ring.
const SPOTS = [[0, 0.05]]
  .concat([0, 1, 2, 3, 4, 5].map((k) => [Math.cos(k * (Math.PI / 3) + Math.PI / 6) * 0.38, Math.sin(k * (Math.PI / 3) + Math.PI / 6) * 0.34 + 0.08]))
  .concat([0, 1, 2, 3, 4, 5].map((k) => [Math.cos(k * (Math.PI / 3)) * 0.6, Math.sin(k * (Math.PI / 3)) * 0.46 + 0.1]));

// Forest clump layouts by count (R units, clump base points).
const CLUMPS = [
  [],
  [[0, 0.22]],
  [[-0.3, -0.02], [0.3, 0.32]],
  [[-0.32, -0.18], [0.34, -0.08], [0, 0.44]],
  [[-0.36, -0.28], [0.34, -0.26], [-0.3, 0.32], [0.36, 0.4]],
  [[-0.38, -0.3], [0.3, -0.38], [0.02, 0.08], [-0.38, 0.44], [0.42, 0.4]],
];

// Midpoints of the edges shared with the E, SE and SW neighbours (R units): where "bridge" stamps go, so a range
// runs on across hexes. Each pair of cells is bridged once (by the cell to the west / north).
const BRIDGE = [[Math.sqrt(3) / 2, 0], [Math.sqrt(3) / 4, 0.75], [-Math.sqrt(3) / 4, 0.75]];
const NV_MTN = 12, NV_HILL = 12, NV_RIDGE = 4, NV_MESA = 6;

// Ridge directions on screen (rad; 0 = east, negative = rising to the north-east), already foreshortened.
const RIDGE_ANG = [-0.9, -0.72, -0.54, -0.37, -0.2, -0.04, 0.12];
const RIDGE_BIAS = -0.45; // SW–NE, the trend of the Appalachians, used where the terrain gives no clear direction

// The hard lands' small stamps: what a mood plants in place of the plain sage, rocks, cracks (a dry pan) and marsh, as
// [name, arg]. Every other mood, and a kind a mood does not list, keeps the plain stamp.
const HARD_STAMPS = {
  ash: { sage: ["ashscrub", ""], rocks: ["slag", ""], cracks: ["ashpan", ""] },
  saltmarsh: { cracks: ["saltpan", ""], marsh: ["saltpan", ""] },
  snow: { sage: ["sage", "snow"], marsh: ["frozen", ""] },
  sun: { sage: ["sage", "olive"], rocks: ["rocks", "red"] },
  stone: { rocks: ["rocks", "granite"] },
  wizard: { sage: ["sage", "silver"] },
};

/** The stamp [name, arg] `mood` plants for the plain small stamp `kind` (sage, rocks, cracks or marsh). */
function hardStamp(mood, kind) {
  return (Object.hasOwn(HARD_STAMPS, mood) && HARD_STAMPS[mood][kind]) || [kind, ""];
}

// The covers of open ground, where a flat may hold a landmark (the ash-lands' cinder cones, the wizard's cairns).
const OPEN_COVERS = new Set([COVER.SCRUB, COVER.GRASS, COVER.PASTURE, COVER.BARREN]);

function planCell(env, i) {
  const { w, R, lod } = env;
  if (w.water[i]) return;
  const city = w.cityByCell.get(i);
  const spill = metroSpill(w).get(i);
  const tiled = (city && !cityIsDot(city, env.Rpx)) || (spill && !cityIsDot(spill, env.Rpx) && !cityIsDot(spill.of, env.Rpx));
  const x = w.grid.cx(i), y = w.grid.cy(i);
  const a = w.raw.owner[i] === FOREIGN ? FOREIGN_ALPHA : 1;
  const rel = w.relief[i], cv = w.cover[i];
  const elev = w.raw.elev[i];
  const h = (salt) => hash01(i, salt);
  const vary = (salt, n) => Math.floor(h(salt) * n) % n;
  // A relief or tree sprite's variant: the far tier keeps 4 of each relief sprite and 3 of each clump or tree (its
  // sprites are a few pixels tall), so the first draw of the whole map paints few of them, in every mood's woods. Only
  // the variant changes; where the relief or the tree stands does not.
  const variant = (salt, n, far = 4) => vary(salt, n) % (lod === "far" ? far : n);
  const put = (list, name, arg, v, px, py, f = 1, z = py) =>
    list.push({ spr: env.resolve(name, arg, v), x: x + px * R, y: y + py * R, k: R * f, a, z: y + z * R });
  const up = (name, arg, v, px, py, f, z) => put(env.upright, name, arg, v, px, py, f, z);
  const flat = (name, arg, v, px = 0, py = 0, f = 1) => put(env.ground, name, arg, v, px, py, f);
  if (tiled) {
    // A full city tile covers the middle of the cell; its feathered edge fades into suburban lawn and streets.
    if (cv === COVER.URBAN && atLeast(lod, "mid")) flat("suburbGround", "", vary(130, 8));
    return;
  }

  const isForest = cv === COVER.DECIDUOUS || cv === COVER.EVERGREEN || cv === COVER.MIXED;
  const forestPct = w.pct?.forest ? w.pct.forest[i] || 0 : isForest ? 70 : 0;
  const desert = cv === COVER.SCRUB || cv === COVER.BARREN;
  // Snow from absolute height: the highest sample in the hex (world.json elev_max) catches ranges like the Sierra
  // Nevada whose mean is held down by their valleys. Arid ranges stay bare below ~3200 m.
  const emax = w.raw.elev_max ? w.raw.elev_max[i] : elev;
  const snowy = cv === COVER.ICE || rel === 3 || (desert ? elev > 3000 || emax > 3200 : elev > 2400 || emax > 3000);
  const alpine = rel === 3 || (rel === 2 && emax > 3500); // the tallest summits get the big snow-capped peak
  const near = atLeast(lod, "near"), mid = atLeast(lod, "mid"), close = lod === "close";
  const mood = moodOf(w, i); // art only: it may change a relief stamp's arg, never where the relief stands
  const set = treeSet(mood); // the mood's woods: every tree stamp's arg is `${kind}@${set}`
  const stamp = (kind) => hardStamp(mood, kind); // the mood's [name, arg] for a plain small stamp
  const c = { w, i, h, vary, variant, up, rel, cv, elev, alpine, isForest, forestPct, desert, snowy, near, lod, city, mood, set, bridges: env.bridges };

  // The dark woods' mist: pale, low wisps on the floor of about 30% of their forest cells, up close (under the trees).
  if (close && mood === "darkwood" && isForest && forestPct >= 20 && !city && h(360) < 0.3) flat("mist", "", vary(361, 6));
  // The Shire's farm-woods: a forest cell whose fields (crop and pasture) are 20% or more of it lies in small hedged
  // plots from the mid tier, flat or hilly, never under a city; its flat woods stand one clump thinner (see below).
  const farm = w.pct ? (w.pct.crop?.[i] || 0) + (w.pct.pasture?.[i] || 0) : 0;
  const farmWoods = mood === "shire" && mid && isForest && rel <= 1 && !city && farm >= 20;
  if (farmWoods) flat("hedges", "", vary(500, 6));

  // Basin and range: in the Great Basin about a third of the "mountain" hexes are drawn as the basin between two
  // ranges (sage flats and a dry lake), so the ranges read as separate north–south ridges, not a carpet of peaks. A mood
  // keeps the layout and repaints the ground: in the ash-lands an ash pan, ash scrub and slag, and from the near tier a
  // cinder cone in about 25% of the basins.
  if (rel >= 2 && desert && !snowy && !city && inGreatBasin(w, i) && h(61) < 0.32) {
    flat(...stamp("cracks"), vary(62, 6), (h(63) - 0.5) * 0.3, (h(64) - 0.5) * 0.3, 0.7 + h(65) * 0.3);
    if (mid) {
      const n = lod === "mid" ? 2 : lod === "near" ? 4 : 6;
      for (let k = 0; k < n; k++) up(...stamp(h(66 + k) < 0.8 ? "sage" : "rocks"), vary(70 + k, 6), (h(80 + k) - 0.5) * 1.1, (h(90 + k) - 0.5) * 1.0, 0.8 + h(100 + k) * 0.3);
    }
    if (mood === "ash" && near && h(600) < 0.25) up("cinder", "", vary(601, 6), (h(602) - 0.5) * 0.7, -0.1 + (h(603) - 0.5) * 0.4, 0.85 + h(604) * 0.3);
    return;
  }
  if (rel >= 2) return planMountains(c);
  // tops: spots on the hills where small stamps can sit ([x, y, z, spread]); null on flat ground, and empty on a hill
  // drawn as a butte (the plateau), which has no top for a small stamp.
  const tops = rel === 1 ? planHills(c) : null;
  if (city || tops?.ridge) return; // a city dot keeps only its relief; forest ridges carry their own trees
  const onHill = !!tops;
  // Spot k on the hill tops ([x, y, z]), or null where there are none. Every hill-top stamp goes through it. Spot k
  // stands 0.001 R × (k + 1) in front of its mound (k is at most 4 here); a monument (front) stands in front of them
  // all, just above the highest, so the trees on its top never hide it.
  const hillSpot = (k, salt, front = false) => {
    if (!tops?.length) return null;
    const t = tops[k % tops.length];
    return [t[0] + (h(salt + k) - 0.5) * t[3], t[1] + (h(salt + 20 + k) - 0.5) * 0.05, t[2] + 0.001 * (front ? 6 : k + 1)];
  };
  // fn(x, y, z) at spot k, if the hill has tops; true when it ran. A monument passes front (see hillSpot).
  const atTop = (k, salt, fn, front = false) => {
    const s = hillSpot(k, salt, front);
    if (s) fn(...s);
    return !!s;
  };
  // A monument (the downs' stones or barrow, a tor, a scar, a ring of cairns) keeps the tops from the small stamps.
  let bareTops = false;
  const onTops = (n, salt, fn) => {
    if (!bareTops) for (let k = 0; k < n; k++) atTop(k, salt, (px, py, z) => fn(px, py, z, k));
  };

  const spots = (n, salt, start = 0) => {
    const idx = SPOTS.map((_, k) => k).slice(start);
    idx.sort((p, q) => hash01(i, salt + p) - hash01(i, salt + q));
    return idx.slice(0, n).map((k, j) => [SPOTS[k][0] + (hash01(i, salt + 40 + j) - 0.5) * 0.1, SPOTS[k][1] + (hash01(i, salt + 60 + j) - 0.5) * 0.08]);
  };

  // Forests on flat ground: clumps of trees, more and smaller as the zoom grows. The dark woods stand denser (one more
  // clump from the mid tier) and the ash-lands' dead woods sparser (half the clumps, at least one); the Shire's
  // farm-woods have one clump fewer (at least one), so their hedged fields show.
  if (isForest && forestPct >= 20 && !onHill) {
    const d = forestPct / 100;
    let n = lod === "far" ? (d >= 0.45 ? 1 : 0) : lod === "mid" ? (d >= 0.6 ? 3 : 2) : lod === "near" ? (d >= 0.6 ? 4 : d >= 0.4 ? 3 : 2) : d >= 0.6 ? 5 : 3;
    if (mood === "darkwood" && mid) n = Math.min(5, n + 1);
    if (mood === "ash" && n) n = Math.max(1, Math.floor(n / 2));
    if (farmWoods) n = Math.max(1, n - 1);
    const kind = cv === COVER.DECIDUOUS ? "decid" : cv === COVER.EVERGREEN ? (elev > 2200 ? "conifsnow" : "conif") : "mixed";
    const L = CLUMPS[n] || [];
    const f = lod === "far" ? 1.3 : 1;
    L.forEach(([px, py], k) => up("clump", `${kind}@${set}`, variant(20 + k, 8, 3), px + (h(30 + k) - 0.5) * 0.1, py + (h(40 + k) - 0.5) * 0.06, f * (0.88 + h(50 + k) * 0.22)));
    if (close) {
      spots(3, 300, 7).forEach(([px, py], k) => up("tree", `${kind === "decid" || (kind === "mixed" && k % 2) ? "decid" : "conif"}@${set}`, vary(60 + k, 6), px, py, 0.8 + h(70 + k) * 0.2));
    }
    // Tufts on the broadleaf woods' floor; ash scrub under the ash-lands' dead woods, and nothing green under the snow's.
    if (cv === COVER.DECIDUOUS && close && mood !== "snow") spots(2, 320).forEach(([px, py], k) => up(mood === "ash" ? "ashscrub" : "tuft", "", vary(80 + k, 6), px, py, 0.9));
    return;
  }

  if (!mid) return; // far: texture, fields, relief and forests only

  // The Mark's horses graze its grassland and pasture flats: one herd on about 45% of them at near; up close, herds on
  // about 70% (the same herd where there was one), with a smaller second herd in front on two in five of those.
  const herds = () => {
    if (!near || h(520) >= (close ? 0.7 : 0.45)) return;
    const hx = (h(521) - 0.5) * 0.4, hy = -0.12 + (h(522) - 0.5) * 0.24, v = vary(523, 6);
    up("herd", "", v, hx, hy, 0.9 + h(524) * 0.15);
    // The second herd: another variant, toward the other side and nearer the viewer.
    if (close && h(525) < 0.4) up("herd", "", (v + 1 + vary(526, 5)) % 6, (hx > 0 ? -1 : 1) * (0.1 + h(527) * 0.15), hy + 0.38, 0.75 + h(528) * 0.1);
  };

  // The downs: standing stones on the top of about 20% of their hills from the near tier, and a barrow on the top of
  // about 12% more up close (never both on one hill, and never among a suburb's houses). A hill with either keeps its
  // tops bare of everything else, tufts, bushes and barns, so the monument stands alone.
  if (onHill && mood === "downs" && near && cv !== COVER.URBAN) {
    const t = h(560);
    if (t < 0.2) bareTops = atTop(0, 561, (px, py, z) => up("stones", "", vary(562, 6), px, py, 1 + h(563) * 0.2, z));
    else if (close && t < 0.32) bareTops = atTop(0, 564, (px, py, z) => up("barrow", "", vary(565, 4), px, py + 0.02, 0.9 + h(566) * 0.2, z));
  }

  // The hard lands' monuments on their hill tops, from the near tier (never among a suburb's houses; through atTop, so a
  // hill drawn as a butte, which has no tops, raises none): the stone's tors on about 40% of its hills, and up close on
  // about 60%, half of those with a second on a second top; the white stone's limestone scars on about 35%, and up
  // close two on about 55% (the second on a second top, or on the other flank of a lone one); the Wizard's Vale's rings
  // of cairns on about 15%, up close only. Like the downs' monuments, each keeps the hill's tops from the cover's small
  // stamps; the woods still grow there, and each monument stands in front of the trees on its top (atTop's front).
  if (onHill && near && cv !== COVER.URBAN) {
    if (mood === "stone" && h(650) < (close ? 0.6 : 0.4)) {
      const v = vary(655, 6);
      bareTops = atTop(0, 651, (px, py, z) => up("tor", "", v, px, py + 0.01, 0.9 + h(656) * 0.25, z), true);
      if (close && tops.length > 1 && h(657) < 0.5) atTop(1, 651, (px, py, z) => up("tor", "", (v + 1 + vary(658, 5)) % 6, px, py + 0.01, 0.7 + h(659) * 0.2, z), true);
    } else if (mood === "whitestone" && h(700) < (close ? 0.55 : 0.35)) {
      const lone = tops.length < 2;
      const scar = (k, top, dx, f) => atTop(top, 701, (px, py, z) => up("outcrop", "", vary(705 + k, 6), px + dx, py + 0.04, f, z), true);
      bareTops = scar(0, 0, lone ? -0.08 : 0, 0.9 + h(707) * 0.2);
      if (close) scar(1, lone ? 0 : 1, lone ? 0.1 : 0, 0.7 + h(708) * 0.2);
    } else if (mood === "wizard" && close && h(750) < 0.15) {
      bareTops = atTop(0, 752, (px, py, z) => up("cairns", "", vary(751, 6), px, py + 0.02, 0.9 + h(756) * 0.2, z), true);
    }
  }

  // A landmark on an open flat (scrub, grass, pasture or barren ground) takes the middle of the cell, and the cover's
  // small stamps keep to the spots around it: a cinder cone on about 25% of the ash-lands' flats from the near tier, a
  // ring of cairns on about 15% of the Wizard's Vale's, up close only.
  let first = 0; // the first of SPOTS the small stamps may take (1 keeps the middle free)
  if (!onHill && near && OPEN_COVERS.has(cv)) {
    const jx = (h(602) - 0.5) * 0.16, jy = 0.04 + (h(603) - 0.5) * 0.08;
    if (mood === "ash" && h(600) < 0.25) {
      up("cinder", "", vary(601, 6), jx, jy, 0.85 + h(604) * 0.3);
      first = 1;
    } else if (mood === "wizard" && close && h(750) < 0.15) {
      up("cairns", "", vary(751, 6), jx, jy, 0.9 + h(756) * 0.2);
      first = 1;
    }
  }

  // The snow's grassland and pasture flats lie under wind drifts from the mid tier, on the tufts' spots (2, 3, then 4
  // up close), in place of the tufts, meadow and flowers, or of the green pasture.
  const drifts = () => spots(lod === "mid" ? 2 : lod === "near" ? 3 : 4, 280).forEach(([px, py], k) => up("drift", "", vary(880 + k, 6), px, py, 0.85 + h(890 + k) * 0.3));
  // The salt marsh's dead reeds by its pans, from the near tier: a clump of 2-4 tufts, and up close a second, on the
  // last of the spots `at` (the cover's small stamps take the first ones).
  const reeds = (at) => {
    if (near) for (let k = 0; k < (close ? 2 : 1); k++) up("reeds", "", vary(830 + k, 6), ...at[at.length - 1 - k], 0.85 + h(840 + k) * 0.3);
  };
  const barn = mood === "snow" || mood === "ash" ? mood : ""; // a snowy roof and a bare yard tree, or a dead tree

  // Ground cover.
  switch (cv) {
    case COVER.CROP: {
      // The fields themselves are the world-anchored patchwork (drawFields); here: pivots (none under the snow) and
      // farmsteads.
      if (!onHill && mood !== "snow" && pivotCountry(w, i) && h(105) < (elev > 700 ? 0.5 : 0.3)) {
        const two = h(106) < 0.35;
        const P = two ? [[-0.3, -0.16], [0.3, 0.24]] : [[0, 0.04]];
        P.forEach(([px, py], k) => flat("pivot", "", vary(107 + k, 6), px + (h(109 + k) - 0.5) * 0.3, py + (h(111 + k) - 0.5) * 0.24, 0.85 + h(113 + k) * 0.3));
      }
      if (near && h(101) < 0.3) {
        if (onHill) onTops(1, 115, (px, py, z) => up("barn", barn, vary(102, 4), px, py, 0.8, z));
        else up("barn", barn, vary(102, 4), (h(103) - 0.5) * 0.7, 0.1 + (h(104) - 0.5) * 0.5, 1);
      }
      break;
    }
    case COVER.PASTURE:
      if (onHill) break;
      // The Shire's pastures are hedged plots, as its farm-woods are; the snow's lie under drifts.
      if (mood === "shire") flat("hedges", "", vary(110, 6));
      else if (mood === "snow") drifts();
      else flat("pasture", "", vary(110, 8));
      if (near && h(111) < 0.22) up("barn", barn, vary(112, 4), (h(113) - 0.5) * 0.7, 0.1 + (h(114) - 0.5) * 0.5, 0.9);
      if (mood === "mark") herds();
      break;
    case COVER.WETLAND:
      // A marsh: frozen under the snow, a salt pan with dead reeds in the salt marsh.
      if (!onHill) {
        const [name, arg] = stamp("marsh");
        flat(name, arg, vary(120, name === "marsh" ? 8 : 6));
        if (mood === "saltmarsh") reeds(spots(13, 940));
      }
      break;
    case COVER.URBAN:
      // Suburbs (render/art/city.js SUBURB_ART): lawn, winding roads and cul-de-sacs, houses and tree clumps.
      if (!onHill) {
        flat("suburbGround", "", vary(130, 8));
        up("suburbBuild", "", vary(130, 8), 0, 0, 1, 0);
      } else if (near) onTops(1, 132, (px, py, z) => up("suburbBuild", "small", vary(130, 8), px, py + 0.1, 0.7, z));
      break;
    case COVER.ICE:
      if (!onHill) flat("ice", "", vary(140, 6));
      break;
    case COVER.BARREN:
      if (!onHill) {
        // A dry pan (of ash in the ash-lands, of salt in the salt marsh) and boulders; the salt marsh's reeds after them.
        flat(...stamp("cracks"), vary(150, 6));
        const at = spots(13, 160, first);
        at.slice(0, near ? (close ? 4 : 3) : 1).forEach(([px, py], k) => up(...stamp("rocks"), vary(170 + k, 6), px, py, 0.9 + h(180 + k) * 0.3));
        if (mood === "saltmarsh") reeds(at);
      } else onTops(near ? 2 : 1, 160, (px, py, z, k) => up(...stamp("rocks"), vary(170 + k, 6), px, py, 0.8 + h(180 + k) * 0.3, z));
      break;
    case COVER.SCRUB: {
      // Saguaros belong to the low desert: about 30% of the small stamps on the flats below 800 m, and in the sun-lands
      // about 55% below 1,200 m, on the hill tops too. None in the ash-lands or under the snow.
      const cacti = mood === "sun" ? (elev < 1200 ? 0.55 : 0) : mood === "ash" || mood === "snow" || elev >= 800 ? 0 : 0.3;
      const pick = (t, share, sage) => (t < share ? ["cactus", ""] : stamp(t < sage ? "sage" : "rocks"));
      if (onHill) {
        // The hill sprite already carries sage; add a bush or a boulder up close.
        if (near) onTops(close ? 3 : 2, 200, (px, py, z, k) => up(...pick(h(220 + k), mood === "sun" ? cacti : 0, 0.75), vary(240 + k, 6), px, py, 0.8 + h(260 + k) * 0.3, z));
        break;
      }
      const n = lod === "mid" ? 3 : lod === "near" ? 5 : 8;
      if (elev < 800 && h(190) < 0.35) up("dune", mood === "ash" ? "ash" : "", vary(191, 6), (h(192) - 0.5) * 0.3, 0.3 + (h(193) - 0.5) * 0.3, 1);
      spots(n, 200, first).forEach(([px, py], k) => up(...pick(h(220 + k), cacti, 0.82), vary(240 + k, 6), px, py, 0.85 + h(260 + k) * 0.3));
      break;
    }
    case COVER.GRASS: {
      // The snow's grassland lies under wind drifts (its hills bare): no tufts, meadow or flowers.
      if (mood === "snow") {
        if (!onHill) drifts();
        break;
      }
      // The Mark's grass is a sea of tall blades, the Wild's is tussocked and the ash-lands' is leafless ash scrub: each
      // grows its own in place of the tufts, with no meadow underlay and no flowers. The Wild's untilled ground also has
      // boulders on about 30% of its cells and a dark thicket on about 25%, from the near tier.
      const tuft = mood === "mark" ? "seagrass" : mood === "wild" ? "tussock" : mood === "ash" ? "ashscrub" : "tuft";
      const bloom = tuft === "tuft";
      const rough = mood === "wild" && near ? [h(540) < 0.3, h(543) < 0.25] : [false, false];
      if (onHill) {
        if (near) onTops(close ? 3 : 2, 280, (px, py, z, k) => up(tuft, bloom && close && k === 0 ? "flowers" : "", vary(290 + k, 6), px, py, 0.85 + h(300 + k) * 0.2, z));
        if (rough[0]) atTop(3, 546, (px, py, z) => up("rocks", "", vary(541, 6), px, py, 0.8 + h(542) * 0.3, z));
        if (rough[1]) atTop(4, 546, (px, py, z) => up("thicket", "", vary(544, 6), px, py, 0.75 + h(545) * 0.2, z));
        break;
      }
      // A meadow underlay (grass strokes, wildflower patches, a few stones), then tufts in little groups.
      if (near && bloom) flat("meadow", close ? "c" : "n", vary(270, 6));
      const groups = lod === "mid" ? 2 : lod === "near" ? 3 : 5;
      // The tufts' spots (the first `groups` of seven), then the Wild's boulders and thicket, on the same spots at every
      // tier: spots() keeps its order whatever the count.
      const at = spots(7, 280, first);
      at.slice(0, groups).forEach(([px, py], k) => {
        const m = lod === "mid" ? 1 : 1 + (h(310 + k) < 0.6) + (close && h(312 + k) < 0.5);
        for (let q = 0; q < m; q++) {
          const ox = q ? (h(320 + k * 3 + q) - 0.5) * 0.2 : 0, oy = q ? (h(340 + k * 3 + q) - 0.3) * 0.1 : 0;
          up(tuft, bloom && close && (k + q) % 3 === 0 ? "flowers" : "", vary(290 + k * 3 + q, 6), px + ox, py + oy, (q ? 0.72 : 0.92) + h(300 + k) * 0.2);
        }
      });
      if (rough[0]) up("rocks", "", vary(541, 6), ...at[5], 0.9 + h(542) * 0.3);
      if (rough[1]) up("thicket", "", vary(544, 6), ...at[6], 0.85 + h(545) * 0.3);
      if (mood === "mark") herds();
      break;
    }
    default:
      break;
  }

  // Scattered trees in non-forest cells (woodlots, hedgerows, riparian strips). The downs keep their hill tops bare;
  // elsewhere the woods still grow on the tops beside a monument (atTop, which bareTops does not stop).
  if (forestPct >= 20) {
    const kind = cv === COVER.SCRUB || elev > 1500 ? "conif" : "decid";
    if (onHill) {
      if (mood !== "downs") for (let k = 0, n = near && forestPct >= 30 ? 2 : 1; k < n; k++) atTop(k, 410, (px, py, z) => up("clump", `${kind === "conif" ? "conif" : "mixed"}@${set}`, vary(410 + k, 8), px, py + 0.04, 0.55 + h(430 + k) * 0.12, z));
    } else {
      const n = near ? Math.min(3, Math.round(forestPct / 18)) : 1;
      spots(n, 400, 7).forEach(([px, py], k) => up("tree", `${kind}@${set}`, vary(420 + k, 6), px, py, 0.8 + h(440 + k) * 0.25));
    }
  }
}

/**
 * Mountains and peaks: 1–3 massifs per cell (jittered, rescaled), bridges toward mountain neighbours, foothills.
 * The massif's arg is `${style}|${rock palette}` (the mood's rock), plus `|${tree set}` for the styles with trees: the
 * mood's woods from the mid tier up, plain at the far tier, where those trees are a few pixels wide and the tint
 * carries the mood. The far tier keeps 4 variants per arg.
 */
function planMountains(c) {
  const { w, i, h, vary, variant, up, cv, elev, desert, isForest, snowy, near, city, lod, mood, set, bridges } = c;
  const plateau = desert && !snowy && onPlateau(w, i);
  const hf = Math.min(1.14, Math.max(0.82, 0.8 + (elev - 1200) / 6000)); // higher ground, taller peaks
  if (plateau && h(3) < 0.34) {
    // Canyon country: a table mesa, sometimes with a butte standing off it.
    const jx = (h(1) - 0.5) * 0.4, jy = (h(2) - 0.5) * 0.16;
    up("mesa", "mesa", variant(4, NV_MESA), jx, 0.3 + jy, 0.9 + h(5) * 0.25);
    if (h(6) < 0.5) up("mesa", "butte", variant(7, NV_MESA), jx + (h(8) < 0.5 ? -0.62 : 0.64), 0.52 + (h(9) - 0.5) * 0.1, 0.62 + h(10) * 0.2);
  } else {
    const style = mtnStyle(c, plateau);
    const arg = `${style}|${rockPalette(style, mood)}${MTN[style].trees ? `|${lod === "far" ? "plain" : set}` : ""}`;
    const basin = desert && !snowy && inGreatBasin(w, i);
    const jx = (h(1) - 0.5) * 0.5, jy = (h(2) - 0.5) * 0.22;
    // Great Basin ranges vary more in size and line up north–south; elsewhere massifs cluster side by side.
    const f0 = basin ? 0.6 + h(5) * 0.55 : 0.8 + h(5) * 0.3;
    up("mtn", arg, variant(4, NV_MTN), jx * (basin ? 0.5 : 1), (basin ? 0.02 : 0.26) + jy, f0 * hf);
    const extra = lod === "far" ? 0 : h(8) < 0.3 ? 0 : h(8) < 0.78 ? 1 : 2;
    const side = h(9) < 0.5 ? -1 : 1;
    for (let k = 0; k < extra; k++) {
      const sd = k ? -side : side;
      const ex = basin ? jx * 0.5 + (h(10 + k) - 0.5) * 0.3 : jx * 0.4 + sd * (0.45 + h(10 + k) * 0.2);
      const ey = basin ? (k ? -0.42 : 0.52) + (h(12 + k) - 0.5) * 0.1
        : k ? 0.5 + (h(12 + k) - 0.5) * 0.1 : 0.02 + (h(12 + k) - 0.5) * 0.14;
      up("mtn", arg, variant(16 + k, NV_MTN), ex, ey, (basin ? 0.4 + h(14 + k) * 0.35 : 0.5 + h(14 + k) * 0.22) * hf);
    }
    for (let d = 0; d < (bridges ? 3 : 0); d++) {
      const j = w.grid.neighbour(i, d);
      if (j < 0 || w.water[j] || w.relief[j] < 2 || h(20 + d) > 0.8) continue;
      const [bx, by] = BRIDGE[d];
      up("mtn", arg, variant(24 + d, NV_MTN), bx + (h(27 + d) - 0.5) * 0.2, by + 0.2 + (h(30 + d) - 0.5) * 0.1, (0.55 + h(33 + d) * 0.2) * hf);
    }
  }
  if (!near || city) return;
  // Foothills: a stand of trees or some sage and boulders (as the mood plants them) at the foot of the range.
  const foot = (k) => [(h(40 + k) - 0.5) * 1.2, 0.6 + h(42 + k) * 0.14];
  if (isForest) {
    const kind = snowy ? "conifsnow" : cv === COVER.DECIDUOUS ? "mixed" : "conif";
    for (let k = 0, n = 1 + (h(44) < 0.5); k < n; k++) up("clump", `${kind}@${set}`, vary(45 + k, 8), ...foot(k), 0.5 + h(47 + k) * 0.15);
  } else if (desert) {
    up(...hardStamp(mood, "sage"), vary(45, 6), ...foot(0), 0.9);
    if (h(46) < 0.6) up(...hardStamp(mood, "rocks"), vary(47, 6), ...foot(1), 0.85);
  }
}

function mtnStyle({ alpine, cv, desert, snowy, isForest }, plateau) {
  if (alpine) return snowy ? "peak" : "arid";
  if (desert) return snowy ? "rocksnow" : plateau ? "desert" : "arid";
  if (isForest || cv === COVER.GRASS || cv === COVER.PASTURE || cv === COVER.CROP || cv === COVER.WETLAND) return snowy ? "greensnow" : "green";
  return snowy ? "rocksnow" : "rock";
}

/** Hills: forest ridges, plateau buttes, or 1–3 cover-tinted mounds plus bridges. Returns the spots on top. */
function planHills(c) {
  const { w, i, h, variant, up, cv, desert, isForest, forestPct, lod, mood, bridges } = c;
  const tops = [];
  if (isForest ? forestPct >= 20 : forestPct >= 40) {
    planWoodedHills(c);
    tops.ridge = true;
    return tops;
  }
  if (desert && onPlateau(w, i) && h(3) < 0.34) {
    up("mesa", "butte", variant(4, NV_MESA), (h(1) - 0.5) * 0.4, 0.3 + (h(2) - 0.5) * 0.16, 0.72 + h(5) * 0.25);
    return tops;
  }
  const tone = hillTone(w, cv, mood);
  const mound = (v, px, py, f) => {
    up("hill", tone, v, px, py, f, py);
    tops.push([px - 0.04 * f, py - 0.17 * f, py, 0.34 * f]);
  };
  const jx = (h(1) - 0.5) * 0.5, jy = (h(2) - 0.5) * 0.22;
  mound(variant(4, NV_HILL), jx, 0.22 + jy, 0.85 + h(5) * 0.3);
  const extra = lod === "far" ? 0 : h(8) < 0.35 ? 0 : h(8) < 0.8 ? 1 : 2;
  const side = h(9) < 0.5 ? -1 : 1;
  for (let k = 0; k < extra; k++) {
    const sd = k ? -side : side;
    mound(variant(16 + k, NV_HILL), jx * 0.4 + sd * (0.46 + h(10 + k) * 0.16), k ? 0.5 + (h(12 + k) - 0.5) * 0.1 : -0.06 + (h(12 + k) - 0.5) * 0.12, 0.55 + h(14 + k) * 0.25);
  }
  for (let d = 0; d < (bridges ? 3 : 0); d++) {
    const j = w.grid.neighbour(i, d);
    if (j < 0 || w.water[j] || w.relief[j] < 1 || h(20 + d) > 0.65) continue;
    const [bx, by] = BRIDGE[d];
    const py = by + 0.15 + (h(30 + d) - 0.5) * 0.1;
    up("hill", tone, variant(24 + d, NV_HILL), bx + (h(27 + d) - 0.5) * 0.2, py, 0.5 + h(33 + d) * 0.2, py);
  }
  return tops;
}

/**
 * Wooded hills: 1–3 earthy hill mounds strung along the local ridge direction (so the Appalachian Valley-and-Ridge
 * still runs SW–NE), then individual trees scattered over their crests and flanks, depth-sorted with them. Each
 * cell varies the count, size, spacing and tilt, so ranges never look stamped.
 */
function planWoodedHills(c) {
  const { w, i, h, vary, variant, up, cv, elev, isForest, forestPct, lod, near, city, mood, set, bridges } = c;
  const conif = cv === COVER.EVERGREEN || (!isForest && (cv === COVER.SCRUB || elev > 1500));
  const mixed = cv === COVER.MIXED;
  const base = (w.coverRGB && w.coverRGB[cv]) || [96, 120, 64];
  const tone = toneKey(cv, moodRGB(mix(base, [134, 124, 78], 0.5), mood, cv), mood); // earthier than the cover
  const ang = RIDGE_ANG[ridgeAngle(w, i)] + (h(7) - 0.5) * 0.35; // ±10° of tilt per cell
  const ux = Math.cos(ang), uy = Math.sin(ang);
  const n = lod === "far" ? 1 : h(8) < 0.28 ? 1 : h(8) < 0.8 ? 2 : 3;
  const spread = 0.62 + h(9) * 0.3;
  const mounds = [];
  for (let k = 0; k < n; k++) {
    const t = n === 1 ? (h(11) - 0.5) * 0.2 : (k / (n - 1) - 0.5) * spread + (h(11 + k) - 0.5) * 0.12;
    const f = (n === 1 ? 1.15 : k === 1 || (n === 2 && k === 0) ? 1.0 : 0.8) + h(14 + k) * 0.22;
    const px = ux * t + (h(17 + k) - 0.5) * 0.1, py = 0.16 + uy * t * 0.7 + (h(20 + k) - 0.5) * 0.1;
    up("hill", tone, variant(24 + k, NV_HILL), px, py, f, py);
    mounds.push([px, py, f]);
  }
  for (let d = 0; d < (bridges && lod !== "far" ? 3 : 0); d++) {
    const j = w.grid.neighbour(i, d);
    if (j < 0 || w.water[j] || w.relief[j] !== 1 || h(30 + d) > 0.55) continue;
    const [bx, by] = BRIDGE[d];
    const py = by + 0.15 + (h(33 + d) - 0.5) * 0.1, f = 0.48 + h(36 + d) * 0.18;
    up("hill", tone, variant(39 + d, NV_HILL), bx + (h(42 + d) - 0.5) * 0.2, py, f, py);
    mounds.push([bx, py, f]);
  }
  // Trees: more where the forest is denser and the zoom closer; each stands on a mound's profile.
  const dens = Math.max(0.45, Math.min(1, forestPct / 75));
  const total = Math.round((lod === "far" ? 4 : lod === "mid" ? 8 : lod === "near" ? 11 : 15) * dens);
  for (let k = 0; k < total; k++) {
    const [mx, my, f] = mounds[k % Math.min(mounds.length, n + 1)];
    const u = (h(100 + k) - 0.5) * 1.8; // -0.9 … 0.9 across the mound
    const hh = 0.26 * f * Math.max(0, 1 - u * u * 0.95);
    const tx = mx + u * 0.46 * f - 0.03 * f, ty = my - hh * (0.2 + h(120 + k) * 0.75);
    const kind = conif || (mixed && h(140 + k) < 0.5) ? "conif" : "decid";
    const ts = (0.46 + h(160 + k) * 0.16) * (0.7 + 0.3 * f);
    up("tree", `${kind}@${set}`, variant(180 + k, 6, 3), tx, ty, ts, my + 0.001 + (ty - my + 0.3) * 0.01);
  }
  // Gondor's white scars: a limestone outcrop on the flank of a mound on about 35% of the white stone's wooded hills
  // from the near tier (never under a city's dot), and up close two on about 55%, the second on the next mound or on
  // the other flank of a lone one. A scar is drawn after the trees on its mound (their z is at most my + 0.004), so it
  // shows white through the woods; the mounds and trees in front still cover it.
  if (mood === "whitestone" && near && !city && h(700) < (lod === "close" ? 0.55 : 0.35)) {
    for (let k = 0; k < (lod === "close" ? 2 : 1); k++) {
      const [mx, my, f] = mounds[k % n];
      const side = n > 1 ? (h(730 + k) < 0.5 ? -1 : 1) : k ? 1 : -1;
      const u = side * (0.2 + h(732 + k) * 0.3); // across the mound, as the trees' u
      const hh = 0.26 * f * (1 - u * u * 0.95);
      const ox = mx + u * 0.46 * f - 0.03 * f, oy = my - hh * (0.15 + h(734 + k) * 0.3);
      up("outcrop", "", vary(736 + k, 6), ox, oy, (1.1 + h(738 + k) * 0.25) * Math.min(1.1, 0.6 + f * 0.45), my + 0.0045 + k * 0.0001);
    }
  }
  // A few trees on the flat around the foot, so the hill stands in woods rather than on a lawn.
  if (lod !== "far") {
    for (let k = 0, m = lod === "mid" ? 2 : 4; k < m; k++) {
      const tx = (h(200 + k) - 0.5) * 1.3, ty = 0.42 + h(210 + k) * 0.22;
      const kind = conif || (mixed && h(220 + k) < 0.5) ? "conif" : "decid";
      up("tree", `${kind}@${set}`, vary(230 + k, 6), tx, ty, 0.6 + h(240 + k) * 0.2);
    }
  }
}

/** Ridge direction bucket: across the local elevation gradient, pulled toward SW–NE where the slope is gentle. */
function ridgeAngle(w, i) {
  const { grid } = w, e = w.raw.elev;
  // Elevation gradient (m per km, x east / y south) at a cell; smoothed over the cell and its ring so one noisy
  // neighbour cannot swing the direction and neighbouring ridges stay parallel.
  const grad = (c) => {
    const z = e[c];
    const E = (d) => {
      const j = grid.neighbour(c, d);
      return j < 0 || w.water[j] ? z : e[j];
    };
    return [(E(0) - E(3)) / (2 * grid.W), (E(1) + E(2) - E(4) - E(5)) / (6 * grid.R)]; // rows are 1.5 R apart
  };
  let [gx, gy] = grad(i);
  for (let d = 0; d < 6; d++) {
    const j = grid.neighbour(i, d);
    if (j < 0 || w.water[j]) continue;
    const [jx, jy] = grad(j);
    gx += jx * 0.5;
    gy += jy * 0.5;
  }
  gx /= 4;
  gy /= 4;
  const bx = Math.cos(RIDGE_BIAS), by = Math.sin(RIDGE_BIAS);
  let ax = -gy, ay = gx * 0.62; // across the gradient, foreshortened like the art
  const m = Math.hypot(ax, ay);
  let vx = bx, vy = by;
  if (m > 1e-6) {
    if (ax * bx + ay * by < 0) (ax = -ax), (ay = -ay);
    const wgt = Math.min(0.65, Math.hypot(gx, gy) / 8);
    vx = bx * (1 - wgt) + (ax / m) * wgt;
    vy = by * (1 - wgt) + (ay / m) * wgt;
  }
  const ang = Math.atan2(vy, vx) + (hash01(i, 77) - 0.5) * 0.1;
  let best = 0;
  for (let k = 1; k < RIDGE_ANG.length; k++) if (Math.abs(RIDGE_ANG[k] - ang) < Math.abs(RIDGE_ANG[best] - ang)) best = k;
  return best;
}

/** Hill tint key: the cover's own colour as the mood tints it, so hills sit naturally on their tile. */
function hillTone(w, cv, mood) {
  const c = (w.coverRGB && w.coverRGB[cv]) || (cv === COVER.NONE ? [138, 136, 110] : [150, 160, 100]);
  return toneKey(cv, moodRGB(c, mood, cv), mood);
}

/** A hill sprite's arg: `${cover}.${r}.${g}.${b}.${mood}` (paintHill reads it back). */
const toneKey = (cv, rgb, mood) => `${cv}.${rgb.map((v) => v | 0).join(".")}.${mood}`;

// --- sprite registry ----------------------------------------------------------------------------------------------

// Boxes are in R units around the stamp's anchor (base point for upright art, hex centre for ground art).
const HEX_BOX = { x0: -0.92, y0: -1.02, x1: 0.92, y1: 1.02 };
// A def's maxUpx is the finest size bucket its sprite is painted at (spriteUpx): deeper zooms draw that canvas larger.
// Massifs are the biggest sprites, so the deepest zooms (from about 197 device px per R: R 99 css px on a DPR 2 screen,
// R 66 on DPR 3) take theirs from the 181 bucket, which keeps one static render's terrain sprites within the cache's
// budget there.
const MTN_MAX_UPX = bucketPx(181);
const SPRITES = {
  clump: { box: { x0: -0.54, y0: -0.76, x1: 0.7, y1: 0.18 }, paint: paintClump },
  tree: { box: { x0: -0.2, y0: -0.6, x1: 0.32, y1: 0.1 }, paint: paintTree },
  mtn: { box: { x0: -1.0, y0: -1.46, x1: 1.12, y1: 0.26 }, paint: paintMountain, maxUpx: MTN_MAX_UPX },
  mesa: { box: { x0: -1.02, y0: -0.8, x1: 1.08, y1: 0.24 }, paint: paintMesa },
  hill: { box: { x0: -0.76, y0: -0.5, x1: 0.94, y1: 0.2 }, paint: paintHill },
  ridge: { box: { x0: -1.2, y0: -1.02, x1: 1.3, y1: 1.16 }, paint: paintRidge },
  tuft: { box: { x0: -0.17, y0: -0.26, x1: 0.2, y1: 0.06 }, paint: paintTuft },
  sage: { box: { x0: -0.17, y0: -0.17, x1: 0.26, y1: 0.07 }, paint: paintSage },
  cactus: { box: { x0: -0.1, y0: -0.32, x1: 0.2, y1: 0.06 }, paint: paintCactus },
  rocks: { box: { x0: -0.22, y0: -0.2, x1: 0.32, y1: 0.07 }, paint: paintRocks },
  dune: { box: { x0: -0.46, y0: -0.2, x1: 0.6, y1: 0.12 }, paint: paintDune },
  barn: { box: { x0: -0.3, y0: -0.36, x1: 0.42, y1: 0.09 }, paint: paintBarn },
  pivot: { box: { x0: -0.38, y0: -0.38, x1: 0.42, y1: 0.4 }, paint: paintPivot },
  pasture: { box: HEX_BOX, paint: paintPasture },
  meadow: { box: HEX_BOX, paint: paintMeadow },
  marsh: { box: HEX_BOX, paint: paintMarsh },
  suburbGround: SUBURB_ART.ground,
  suburbBuild: SUBURB_ART.build,
  ice: { box: HEX_BOX, paint: paintIce },
  cracks: { box: HEX_BOX, paint: paintCracks },
  mist: { box: HEX_BOX, paint: paintMist },
  // The open lands' stamps (stamps.js): hedges, herd, seagrass, stones, barrow, tussock, thicket; and the hard lands':
  // ashscrub, slag, ashpan, cinder, saltpan, reeds, drift, frozen, tor, outcrop, cairns.
  ...STAMPS,
};

/** Each sprite's box by name, read-only ({x0, y0, x1, y1} in R units around its anchor), for tests and tools. */
export const SPRITE_BOXES = Object.freeze(
  Object.fromEntries(Object.entries(SPRITES).map(([name, def]) => [name, Object.freeze({ ...def.box })])),
);

/**
 * The size bucket sprite `name` is painted at when the zoom's bucket is `upx`: upx itself, held at the sprite's own
 * ceiling where it has one (a def's maxUpx). getSprite keeps the sprite's size in R units, so it still draws full size.
 */
export function spriteUpx(name, upx) {
  const max = SPRITES[name]?.maxUpx;
  return max && upx > max ? max : upx;
}

/**
 * Paints sprite `name` (variant v, arg) into g, as the sprite cache does: g is set to R units, upx device px per unit,
 * the anchor at the origin (tests and tools; the draw path paints through getSprite).
 */
export function paintStamp(g, name, upx, v, arg) {
  SPRITES[name].paint(g, upx, v, arg);
}

function sprite(env, name, arg, v) {
  const key = `terrain:${name}:${arg}:${v}`;
  let spr = env.memo.get(key);
  if (!spr) {
    const def = SPRITES[name];
    spr = getSprite(key, spriteUpx(name, env.upx), def.box, (g, upx) => def.paint(g, upx, v, arg));
    env.memo.set(key, spr);
  }
  return spr;
}

// The painting helpers (all in R units; px = one device pixel) are stamps.js's: softShadow, hexClip, poly, blobPath.

// --- trees -------------------------------------------------------------------------------------------------------

/** The tree sets: each mood's woods (moods.js treeSet), the second part of a clump's or tree's arg `${kind}@${set}`. */
export const TREE_SETS = ["plain", "bright", "dark", "gold", "silver", "snow", "ash", "dry", "slate"];

// Tree palettes (deep, dark, mid, light, hi): five for broadleaves (the fifth grows only in mixed woods), three for
// conifers. DECID and CONIF are the plain woods.
const DECID = [
  { deep: "#203a17", dark: "#2f5220", mid: "#4f7d2e", light: "#80ab49", hi: "#bcd77d" },
  { deep: "#2a3f16", dark: "#3e5c22", mid: "#678c34", light: "#9bbd55", hi: "#d2e391" },
  { deep: "#1b3416", dark: "#2a4a1f", mid: "#3f6b2c", light: "#6b9a43", hi: "#a6c873" },
  { deep: "#3a3412", dark: "#5c5420", mid: "#8c8132", light: "#bfa54a", hi: "#e7cf82" },
  { deep: "#3c2410", dark: "#6a3c1a", mid: "#a35c2a", light: "#cf8a3e", hi: "#efc27a" },
];
const CONIF = [
  { deep: "#0d2318", dark: "#163423", mid: "#25523a", light: "#3e7650", hi: "#6e9e6e" },
  { deep: "#10281a", dark: "#1b3a26", mid: "#2f5f3a", light: "#4d8455", hi: "#82b078" },
  { deep: "#0c2420", dark: "#132e28", mid: "#1f4a3f", light: "#356c5a", hi: "#629682" },
];
// bright: warm, light greens (the Shire, the downs).
const BRIGHT_DECID = [
  { deep: "#2d4a16", dark: "#467222", mid: "#73a236", light: "#a8cc5e", hi: "#ddf09c" },
  { deep: "#355218", dark: "#527c26", mid: "#82ae40", light: "#b5d56a", hi: "#e8f5ac" },
  { deep: "#2a4614", dark: "#40681e", mid: "#679630", light: "#99c254", hi: "#d2e890" },
  { deep: "#3c5416", dark: "#5c8024", mid: "#8eae3a", light: "#c0d466", hi: "#f0f2a6" },
  { deep: "#4c5418", dark: "#727e28", mid: "#a2ac40", light: "#cdd26c", hi: "#f6f0b0" },
];
const BRIGHT_CONIF = [
  { deep: "#173a1e", dark: "#24502c", mid: "#3a7442", light: "#5e9c5c", hi: "#9ac88a" },
  { deep: "#1c3e1e", dark: "#2c5a2e", mid: "#468046", light: "#6ca862", hi: "#a8d292" },
  { deep: "#163a28", dark: "#225238", mid: "#367454", light: "#589c72", hi: "#92c6a0" },
];
// dark: blue-black greens (the dark woods).
const DARK_DECID = [
  { deep: "#060e0f", dark: "#0d1e1c", mid: "#19332e", light: "#294c43", hi: "#466b5f" },
  { deep: "#071110", dark: "#11231e", mid: "#1e3a31", light: "#305446", hi: "#507664" },
  { deep: "#050b10", dark: "#0b1a20", mid: "#162c34", light: "#26444f", hi: "#43636e" },
  { deep: "#09130f", dark: "#14291f", mid: "#22402f", light: "#365b43", hi: "#577d62" },
  { deep: "#0a0e12", dark: "#161f28", mid: "#243341", light: "#384c5b", hi: "#58707f" },
];
const DARK_CONIF = [
  { deep: "#030909", dark: "#071513", mid: "#102722", light: "#1c3b33", hi: "#37594d" },
  { deep: "#030a0d", dark: "#091619", mid: "#12282b", light: "#203d41", hi: "#3b5c60" },
  { deep: "#040c0a", dark: "#0b1a15", mid: "#152f24", light: "#244837", hi: "#426a55" },
];
// gold: the mallorns' crowns, and the gold-green conifers among them (the Golden Wood).
const GOLD = [
  { deep: "#4a3006", dark: "#8c6212", mid: "#c99a26", light: "#ebc650", hi: "#fbeaa2" },
  { deep: "#523206", dark: "#986614", mid: "#d6a22c", light: "#f2cf5e", hi: "#fdf0b4" },
  { deep: "#443008", dark: "#7e6018", mid: "#b8962e", light: "#dcc05a", hi: "#f6e6a6" },
  { deep: "#58340a", dark: "#a2681a", mid: "#dc9e34", light: "#f4c766", hi: "#fde8b0" },
  { deep: "#4e3a0c", dark: "#8e7020", mid: "#c8a63a", light: "#e8cc68", hi: "#faeeb8" },
];
const GOLD_CONIF = [
  { deep: "#2a300c", dark: "#4a5418", mid: "#76822a", light: "#a8ae44", hi: "#ddd67c" },
  { deep: "#2e320e", dark: "#505a1c", mid: "#7e8a2e", light: "#b0b44c", hi: "#e2da84" },
  { deep: "#262e10", dark: "#44521e", mid: "#6c8032", light: "#9cac4e", hi: "#d2d686" },
];
// silver: silver-green crowns, like beech and birch (Lindon).
const SILVER_DECID = [
  { deep: "#2b3a33", dark: "#4b5f55", mid: "#7b9187", light: "#aabeb4", hi: "#e0eae5" },
  { deep: "#2f3d2d", dark: "#516551", mid: "#809979", light: "#b0c5a5", hi: "#e4efdc" },
  { deep: "#293733", dark: "#465950", mid: "#6f867b", light: "#9db3a9", hi: "#d6e3dd" },
  { deep: "#35412f", dark: "#5b6b4d", mid: "#8d9d75", light: "#bdc9a1", hi: "#eff3d9" },
  { deep: "#3b3f37", dark: "#63695d", mid: "#959b8d", light: "#c3c9bb", hi: "#f1f4ed" },
];
const SILVER_CONIF = [
  { deep: "#152924", dark: "#23413a", mid: "#3b6158", light: "#65897f", hi: "#a7c3b9" },
  { deep: "#19292b", dark: "#273f43", mid: "#415d61", light: "#6b878b", hi: "#abc3c5" },
  { deep: "#1b2d25", dark: "#2b4539", mid: "#476757", light: "#718f7f", hi: "#b3cbbd" },
];
// dry: dusty olive (the sun-lands).
const DRY_DECID = [
  { deep: "#3a3a1d", dark: "#5a592d", mid: "#858145", light: "#ada569", hi: "#d7cd99" },
  { deep: "#36381f", dark: "#55572f", mid: "#7b7d49", light: "#a3a36d", hi: "#d0cd9d" },
  { deep: "#403a1f", dark: "#635b31", mid: "#8f854b", light: "#b7ab71", hi: "#ded3a1" },
  { deep: "#34361d", dark: "#50542c", mid: "#747b43", light: "#9ba267", hi: "#c9cd97" },
  { deep: "#47391d", dark: "#6b5731", mid: "#998149", light: "#c1a96f", hi: "#e5d3a1" },
];
const DRY_CONIF = [
  { deep: "#1f2719", dark: "#2f3b25", mid: "#4b5737", light: "#6d7951", hi: "#9ba57b" },
  { deep: "#23281a", dark: "#353d27", mid: "#535b3b", light: "#777f57", hi: "#a5aa83" },
  { deep: "#1d2a1d", dark: "#2c3f2c", mid: "#465c45", light: "#687f65", hi: "#97aa91" },
];
// slate: dark slate-green junipers (the Wizard's Vale).
const SLATE = [
  { deep: "#121e1c", dark: "#1d2f2b", mid: "#2e4540", light: "#4a6560", hi: "#7a948e" },
  { deep: "#131c20", dark: "#1f2d32", mid: "#31434a", light: "#4d6169", hi: "#7d9098" },
  { deep: "#141f19", dark: "#213126", mid: "#334838", light: "#506854", hi: "#809682" },
];

// A broadleaf's crown lobes ([dx, dy, radius] in crown radii): three bumps, or the rounder crown of the bright woods.
const LOBES = [[-0.5, 0.18, 0.72], [0.52, 0.22, 0.7], [0.02, -0.42, 0.78], [-0.22, 0.4, 0.66], [0.28, 0.42, 0.64], [0, 0.02, 0.9]];
const ROUND_LOBES = [[-0.4, 0.12, 0.74], [0.42, 0.16, 0.72], [0.02, -0.3, 0.78], [-0.2, 0.36, 0.7], [0.24, 0.38, 0.68], [0, 0.02, 1]];
const BARK = ["#4a3622", "#2a1e12"]; // [lit, shade]

// The sets. Each gives its broadleaves (decid) and its conifers a palette list or a form of its own (mallorn, bare,
// snag, juniper), and may add a crown shape (lobes), bark, shade under the crowns and the clump (under, shade),
// conifers taller by a factor (tall), snow on every conifer, or the share of mallorns among the conifers.
const WOODS = {
  plain: { decid: DECID, conif: CONIF },
  bright: { decid: BRIGHT_DECID, conif: BRIGHT_CONIF, lobes: ROUND_LOBES },
  dark: { decid: DARK_DECID, conif: DARK_CONIF, tall: 1.15, under: "rgba(0,8,10,.5)", shade: 0.22 },
  gold: { decid: "mallorn", conif: GOLD_CONIF, mallorns: 0.3 },
  silver: { decid: SILVER_DECID, conif: SILVER_CONIF, bark: ["#dfe2dc", "#9ea39b"] },
  snow: { decid: "bare", conif: CONIF, snow: true },
  ash: { decid: "snag", conif: "snag" },
  dry: { decid: DRY_DECID, conif: DRY_CONIF },
  slate: { decid: "juniper", conif: "juniper" },
};

/**
 * One tree of tree set `set` with its base at (x, y). t = {conif, h, pi, snow, u, maxH}: a conifer or a broadleaf of
 * height h, palette index pi (of five broadleaf or three conifer palettes), snow on a conifer's tiers, u in [0, 1)
 * (the gold woods make a conifer a mallorn when u < their share) and the tallest it may stand (its sprite's box). r:
 * random draws for the shapes of the sets' own forms.
 */
function setTree(g, set, x, y, t, px, shadow, r) {
  const W = WOODS[set] || WOODS.plain, form = t.conif ? W.conif : W.decid;
  const fit = (f) => Math.min(t.h * f, t.maxH ?? Infinity);
  if (form === "snag") return snagTree(g, x, y, fit(1), t.conif, r, px, shadow);
  if (form === "juniper") return juniperTree(g, x, y, fit(t.conif ? 0.8 : 0.95), SLATE[t.pi % SLATE.length], r, px, shadow);
  if (form === "mallorn" || (t.conif && t.u < (W.mallorns || 0))) return mallornTree(g, x, y, fit(t.conif ? 1 : 1.1), GOLD[t.pi % GOLD.length], r, px, shadow);
  if (t.conif) return conifTree(g, x, y, fit(W.tall || 1), form[t.pi], px, shadow, t.snow || !!W.snow, W.bark?.[0]);
  if (form === "bare") return bareTree(g, x, y, fit(1), r, px, shadow);
  return decidTree(g, x, y, fit(1), form[t.pi], px, shadow, W);
}

/**
 * Deciduous tree with its base at (x, y) and height h: trunk, a canopy of shaded lobes, highlight dabs. A set may give
 * it rounder lobes, its own bark ([lit, shade]) and deeper shade under the crown.
 */
function decidTree(g, x, y, h, pal, px, shadow = true, { lobes = LOBES, bark = BARK, under = "rgba(10,25,5,.32)" } = {}) {
  if (shadow) softShadow(g, x + h * 0.24, y - h * 0.01, h * 0.42, h * 0.13, 0.34);
  g.fillStyle = bark[0];
  g.fillRect(x - h * 0.035, y - h * 0.42, h * 0.07, h * 0.42);
  g.fillStyle = bark[1];
  g.fillRect(x + h * 0.005, y - h * 0.42, h * 0.03, h * 0.42);
  const r = h * 0.3, cx = x, cy = y - h * 0.64;
  const body = (grow) => {
    g.beginPath();
    for (const [dx, dy, f] of lobes) {
      g.moveTo(cx + dx * r + f * r + grow, cy + dy * r);
      g.arc(cx + dx * r, cy + dy * r, f * r + grow, 0, TAU);
    }
  };
  body(px * 1.1);
  g.fillStyle = "rgba(18,28,10,.8)";
  g.fill();
  body(0);
  g.fillStyle = pal.dark;
  g.fill();
  // Lobes back to front, each lit from the upper left; lobes on the lit side are brighter.
  for (const [dx, dy, f] of [...lobes].sort((p, q) => p[1] - q[1])) {
    const lx = cx + dx * r, ly = cy + dy * r, lr = f * r;
    const gr = g.createRadialGradient(lx - lr * 0.4, ly - lr * 0.45, lr * 0.05, lx, ly, lr * 1.05);
    const lit = dx + dy < -0.2;
    gr.addColorStop(0, lit ? pal.hi : pal.light);
    gr.addColorStop(0.45, lit ? pal.light : pal.mid);
    gr.addColorStop(1, pal.dark);
    g.fillStyle = gr;
    g.beginPath();
    g.arc(lx, ly, lr, 0, TAU);
    g.fill();
  }
  // Dark underside.
  g.save();
  body(0);
  g.clip();
  g.fillStyle = under;
  g.beginPath();
  g.ellipse(cx + r * 0.25, cy + r * 1.05, r * 1.1, r * 0.55, 0, 0, TAU);
  g.fill();
  g.restore();
  if (h / px > 18) {
    g.fillStyle = pal.hi;
    g.globalAlpha = 0.7;
    for (const [dx, dy, f] of [[-0.45, -0.25, 0.14], [-0.1, -0.7, 0.12], [-0.6, 0.15, 0.1]]) {
      g.beginPath();
      g.arc(cx + dx * r, cy + dy * r, f * r, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  }
}

/** Conifer with its base at (x, y) and height h: stacked two-tone tiers, optional snow on the tier tops. */
function conifTree(g, x, y, h, pal, px, shadow = true, snow = false, bark = "#3a2a1a") {
  if (shadow) softShadow(g, x + h * 0.26, y, h * 0.34, h * 0.1, 0.34);
  g.fillStyle = bark;
  g.fillRect(x - h * 0.025, y - h * 0.16, h * 0.05, h * 0.16);
  const tiers = 3;
  for (let t = 0; t < tiers; t++) {
    const yb = y - h * (0.1 + t * 0.24);
    const ya = t === tiers - 1 ? y - h : yb - h * (0.42 - t * 0.04);
    const wd = h * (0.25 - t * 0.055);
    const path = () => {
      g.beginPath();
      g.moveTo(x, ya);
      g.quadraticCurveTo(x - wd * 0.3, yb - (yb - ya) * 0.35, x - wd, yb);
      g.lineTo(x - wd * 0.45, yb - h * 0.025);
      g.lineTo(x, yb + h * 0.02);
      g.lineTo(x + wd * 0.45, yb - h * 0.025);
      g.lineTo(x + wd, yb);
      g.quadraticCurveTo(x + wd * 0.3, yb - (yb - ya) * 0.35, x, ya);
      g.closePath();
    };
    path();
    g.strokeStyle = pal.deep;
    g.lineWidth = px * 1.6;
    g.stroke();
    const gr = g.createLinearGradient(x - wd, 0, x + wd, 0);
    gr.addColorStop(0, pal.light);
    gr.addColorStop(0.46, pal.mid);
    gr.addColorStop(0.54, pal.dark);
    gr.addColorStop(1, pal.deep);
    g.fillStyle = gr;
    g.fill();
    if (snow) {
      g.fillStyle = "rgba(245,249,253,.92)";
      g.beginPath();
      g.moveTo(x, ya);
      g.quadraticCurveTo(x - wd * 0.2, ya + (yb - ya) * 0.3, x - wd * 0.55, ya + (yb - ya) * 0.62);
      g.lineTo(x - wd * 0.1, ya + (yb - ya) * 0.45);
      g.lineTo(x + wd * 0.2, ya + (yb - ya) * 0.35);
      g.closePath();
      g.fill();
    }
  }
  if (h / px > 20) {
    g.strokeStyle = pal.hi;
    g.globalAlpha = 0.55;
    g.lineWidth = px;
    g.beginPath();
    g.moveTo(x - h * 0.02, y - h * 0.95);
    g.lineTo(x - h * 0.09, y - h * 0.62);
    g.stroke();
    g.globalAlpha = 1;
  }
}

// A mallorn's crown: three shelves of leaf clusters, bottom to top: [height of the shelf (tree heights), the clusters'
// places across it (tree heights from the trunk), their radius (tree heights), the shelf's lean to one side]. The
// shelves lean to alternate sides, as layered boughs do, and each cluster varies a little in size and height per tree.
const MALLORN_SHELVES = [
  [0.46, [-0.15, 0, 0.15], 0.11, -0.03],
  [0.63, [-0.13, 0.01, 0.14], 0.108, 0.03],
  [0.8, [-0.09, 0.08], 0.105, -0.015],
];

/**
 * A mallorn, the Golden Wood's own tree, with its base at (x, y) and height h: a tall, straight silver-grey trunk that
 * forks into a broad crown of three layered shelves of gold leaf clusters, each cluster lit from the upper left and
 * each shelf shaded underneath, over one dark mass of leaves, so the shelves read as a single crown.
 */
function mallornTree(g, x, y, h, pal, r, px, shadow = true) {
  if (shadow) softShadow(g, x + h * 0.2, y, h * 0.32, h * 0.09, 0.32);
  const tw = Math.max(h * 0.055, px * 1.3), top = y - h * 0.62;
  poly(g, [[x - tw * 0.55, y], [x - tw * 0.32, top], [x + tw * 0.32, top], [x + tw * 0.55, y]]);
  g.fillStyle = "#aab2ae";
  g.fill();
  poly(g, [[x + tw * 0.06, y], [x + tw * 0.04, top], [x + tw * 0.32, top], [x + tw * 0.55, y]]);
  g.fillStyle = "#646d69";
  g.fill();
  if (h / px > 10) {
    // The trunk forks under the crown: two limbs sweep up and out into the lowest shelf.
    g.strokeStyle = "#8e9692";
    g.lineWidth = Math.max(px, tw * 0.5);
    g.beginPath();
    for (const s of [-1, 1]) {
      g.moveTo(x, y - h * 0.3);
      g.quadraticCurveTo(x + s * h * 0.1, y - h * 0.34, x + s * h * 0.16, y - h * 0.46);
    }
    g.stroke();
  }
  g.fillStyle = pal.deep;
  g.beginPath();
  g.ellipse(x, y - h * 0.63, h * 0.27, h * 0.2, 0, 0, TAU);
  g.fill();
  const fine = h / px > 14, side = r() < 0.5 ? -1 : 1;
  for (const [sy, places, cr, lean] of MALLORN_SHELVES) {
    const yc = y - h * sy;
    // Clusters: broad and flat, back (higher) to front.
    const lumps = places.map((dx) => [x + (dx + lean * side) * h, yc + (r() - 0.5) * cr * h * 0.4, cr * h * (0.85 + r() * 0.25)]);
    lumps.sort((p, q) => p[1] - q[1]);
    const body = (grow) => {
      g.beginPath();
      for (const [lx, ly, lr] of lumps) {
        g.moveTo(lx + lr * 1.35 + grow, ly);
        g.ellipse(lx, ly, lr * 1.35 + grow, lr * 0.78 + grow, 0, 0, TAU);
      }
    };
    body(px * 1.1);
    g.fillStyle = pal.deep;
    g.fill();
    body(0);
    if (!fine) {
      const gr = g.createLinearGradient(x - h * 0.3, yc - cr * h, x + h * 0.2, yc + cr * h);
      gr.addColorStop(0, pal.light);
      gr.addColorStop(0.5, pal.mid);
      gr.addColorStop(1, pal.dark);
      g.fillStyle = gr;
      g.fill();
      continue;
    }
    g.fillStyle = pal.dark;
    g.fill();
    for (const [lx, ly, lr] of lumps) {
      // Lit from the upper left: the light falls on the top of the shelf, the far edge dark.
      const lit = lx < x + h * 0.06;
      const gr = g.createRadialGradient(lx - lr * 0.55, ly - lr * 0.6, lr * 0.05, lx - lr * 0.2, ly - lr * 0.2, lr * 1.6);
      gr.addColorStop(0, lit ? pal.hi : pal.light);
      gr.addColorStop(0.4, lit ? pal.light : pal.mid);
      gr.addColorStop(0.8, pal.mid);
      gr.addColorStop(1, pal.dark);
      g.fillStyle = gr;
      g.beginPath();
      g.ellipse(lx, ly, lr * 1.35, lr * 0.78, 0, 0, TAU);
      g.fill();
    }
    // The shelf's shaded underside: the dark band between it and the shelf below.
    g.save();
    body(0);
    g.clip();
    g.fillStyle = "rgba(60,30,0,.42)";
    g.beginPath();
    g.ellipse(x + h * 0.03, yc + cr * h * 0.75, h * 0.36, cr * h * 0.45, 0, 0, TAU);
    g.fill();
    g.restore();
  }
}

/** A bare broadleaf in winter with its base at (x, y) and height h: grey-brown limbs and twigs in a haze of finer ones. */
function bareTree(g, x, y, h, r, px, shadow = true) {
  if (shadow) softShadow(g, x + h * 0.22, y - h * 0.01, h * 0.36, h * 0.11, 0.28);
  const cy = y - h * 0.62, cr = h * 0.3, fork = y - h * 0.4, lw = Math.max(px * 0.8, h * 0.045);
  // The twigs too fine to draw: a soft grey-brown haze in the crown's shape, denser when the tree is small.
  const ha = h / px < 12 ? 0.5 : 0.36;
  g.save();
  g.translate(x, cy);
  g.scale(cr * 1.15, cr * 1.2);
  const haze = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  haze.addColorStop(0, `rgba(104,96,92,${ha})`);
  haze.addColorStop(0.7, `rgba(104,96,92,${ha * 0.75})`);
  haze.addColorStop(1, "rgba(104,96,92,0)");
  g.fillStyle = haze;
  g.beginPath();
  g.arc(0, 0, 1, 0, TAU);
  g.fill();
  g.restore();
  g.strokeStyle = "#5a524c";
  g.lineWidth = lw * 1.3;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x, fork);
  g.stroke();
  // Limbs spread up and out from the fork, each ending in two twigs.
  const n = 4 + Math.floor(r() * 2), ends = [];
  g.lineWidth = lw * 0.8;
  g.beginPath();
  for (let k = 0; k < n; k++) {
    const a = -Math.PI / 2 + (k / (n - 1) - 0.5) * 2 + (r() - 0.5) * 0.3, len = cr * (0.85 + r() * 0.3);
    const sx = x, sy = fork - r() * h * 0.1, ex = sx + Math.cos(a) * len, ey = sy + Math.sin(a) * len * 1.1;
    g.moveTo(sx, sy);
    g.quadraticCurveTo(sx + Math.cos(a) * len * 0.3, sy + Math.sin(a) * len * 0.75, ex, ey);
    ends.push([ex, ey, a]);
  }
  g.stroke();
  // The twigs come with the size: they draw from a generator of their own, seeded from r at every size, so the trees
  // drawn after this one (a clump shares r) keep their shapes through a zoom.
  const rt = rng(Math.floor(r() * 2 ** 31));
  if (h / px < 12) return;
  g.strokeStyle = "#7c746d";
  g.lineWidth = Math.max(px * 0.6, h * 0.016);
  g.beginPath();
  for (const [ex, ey, a] of ends) {
    for (const s of [-0.5, 0.5]) {
      const b = a + s + (rt() - 0.5) * 0.2, l = cr * (0.2 + rt() * 0.12);
      g.moveTo(ex, ey);
      g.lineTo(ex + Math.cos(b) * l, ey + Math.sin(b) * l);
    }
  }
  g.stroke();
}

/**
 * A dead snag with its base at (x, y), at most h tall: a weathered grey or charred trunk snapped off at the top, inked,
 * with a dead conifer's broken stubs or a dead broadleaf's forked, broken limbs.
 */
function snagTree(g, x, y, h, conif, r, px, shadow = true) {
  const H = h * (conif ? 0.78 + r() * 0.22 : 0.64 + r() * 0.24), tw = Math.max(px * 1.7, h * 0.085);
  const [lit, shade] = r() < 0.4 ? ["#5d5650", "#2a2522"] : ["#a39b92", "#5a534d"];
  if (shadow) softShadow(g, x + H * 0.2, y, H * 0.26, H * 0.08, 0.34);
  // Limbs first, so the trunk covers their roots, each an ink stroke under a stroke of the bark.
  const limbs = [];
  for (let k = 0, m = conif ? 3 + Math.floor(r() * 3) : 3; k < m; k++) {
    const side = (k + (r() < 0.5 ? 0 : 1)) % 2 ? 1 : -1;
    const yy = y - H * (conif ? 0.32 + (k / m) * 0.58 : k < 2 ? 0.58 + k * 0.14 : 0.94);
    const len = H * (conif ? 0.07 + r() * 0.08 : k < 2 ? 0.26 + r() * 0.14 : 0.2 + r() * 0.08);
    const a = conif ? 0.15 + r() * 0.5 : k < 2 ? -0.75 - r() * 0.4 : -1.25 - r() * 0.15; // stubs droop; limbs reach up
    limbs.push([x, yy, x + side * Math.cos(a) * len, yy + Math.sin(a) * len]);
  }
  const lw = conif ? 0.75 : 1; // a conifer's stubs are thinner than a broadleaf's limbs
  for (const [col, wd] of [[css(INK, 0.85), Math.max(px * 1.9, tw * 0.62 * lw)], [shade, Math.max(px * 1.1, tw * 0.4 * lw)]]) {
    g.strokeStyle = col;
    g.lineWidth = wd;
    g.beginPath();
    for (const [x0, y0, x1, y1] of limbs) {
      g.moveTo(x0, y0);
      g.lineTo(x1, y1);
    }
    g.stroke();
  }
  // The trunk: tapering, its top a jagged break; lit on the left.
  const tip = y - H, jag = tw * (0.6 + r() * 0.8);
  poly(g, [[x - tw * 0.55, y], [x - tw * 0.32, tip + jag * 0.4], [x - tw * 0.05, tip], [x + tw * 0.12, tip + jag], [x + tw * 0.32, tip + jag * 0.5], [x + tw * 0.55, y]]);
  g.strokeStyle = css(INK, 0.85);
  g.lineWidth = Math.max(px, tw * 0.22);
  g.stroke();
  g.fillStyle = lit;
  g.fill();
  poly(g, [[x + tw * 0.05, y], [x + tw * 0.05, tip + jag * 0.6], [x + tw * 0.32, tip + jag * 0.5], [x + tw * 0.55, y]]);
  g.fillStyle = shade;
  g.fill();
}

// A juniper's crown: lumps [dx, height of the lump's middle, radius] in tree heights, top first (painted back to front).
const JUNIPER = [[0, 0.84, 0.13], [0.08, 0.7, 0.16], [-0.07, 0.68, 0.17], [0, 0.5, 0.24], [0.14, 0.42, 0.18], [-0.13, 0.4, 0.19]];

/** A juniper with its base at (x, y) and height h: a short trunk and a dense, lumpy, rounded cone of a crown. */
function juniperTree(g, x, y, h, pal, r, px, shadow = true) {
  if (shadow) softShadow(g, x + h * 0.24, y, h * 0.34, h * 0.1, 0.32);
  g.fillStyle = "#4b4038";
  g.fillRect(x - h * 0.03, y - h * 0.24, h * 0.06, h * 0.24);
  const lumps = JUNIPER.map(([dx, cy, lr]) => [x + (dx + (r() - 0.5) * 0.05) * h, y - cy * h, lr * h * (0.9 + r() * 0.2)]);
  g.beginPath();
  for (const [lx, ly, lr] of lumps) {
    g.moveTo(lx + lr + px * 1.1, ly);
    g.arc(lx, ly, lr + px * 1.1, 0, TAU);
  }
  g.fillStyle = pal.deep;
  g.fill();
  for (const [lx, ly, lr] of lumps) {
    const gr = g.createRadialGradient(lx - lr * 0.4, ly - lr * 0.45, lr * 0.05, lx, ly, lr * 1.05);
    gr.addColorStop(0, lx < x ? pal.hi : pal.light);
    gr.addColorStop(0.45, lx < x ? pal.light : pal.mid);
    gr.addColorStop(1, pal.dark);
    g.fillStyle = gr;
    g.beginPath();
    g.arc(lx, ly, lr, 0, TAU);
    g.fill();
  }
}

/** A clump of 5-7 trees; arg `${kind}@${tree set}`. Every set keeps the clump's layout: only how its trees look changes. */
function paintClump(g, upx, v, arg) {
  const [kind, set] = arg.split("@");
  const r = rng(v * 7919 + kind.length * 131 + 7);
  const px = 1 / upx;
  const n = 5 + Math.floor(r() * 3);
  const trees = [];
  for (let k = 0; k < n; k++) {
    const ang = (k / n) * TAU + r() * 0.6;
    const rad = k === 0 ? 0 : 0.6 + r() * 0.4;
    const conif = kind.startsWith("conif") || (kind === "mixed" && r() < 0.5);
    const y = Math.sin(ang) * 0.1 * rad;
    trees.push({
      x: Math.cos(ang) * 0.3 * rad, y, conif, snow: kind === "conifsnow", maxH: 0.75 + y, // the box's top, less an outline
      h: conif ? 0.44 + r() * 0.14 : 0.36 + r() * 0.1,
      pi: Math.floor(r() * (conif ? CONIF.length : kind === "mixed" ? 5 : 4)),
    });
  }
  trees.sort((p, q) => p.y - q.y);
  softShadow(g, 0.14, 0.03, 0.46, 0.14, 0.3);
  const shade = WOODS[set]?.shade;
  if (shade) softShadow(g, 0.1, 0.02, 0.52, 0.17, shade);
  for (const t of trees) softShadow(g, t.x + t.h * 0.24, t.y, t.h * 0.36, t.h * 0.1, 0.22);
  const r2 = rng(v * 7919 + kind.length * 131 + 8); // the set's own draws, after the layout's
  for (const t of trees) setTree(g, set, t.x, t.y, { ...t, u: r2() }, px, false, r2);
}

/** A single tree; arg `${kind}@${tree set}`, kind conif or decid. The gold woods make one conifer variant in three a mallorn. */
function paintTree(g, upx, v, arg) {
  const [kind, set] = arg.split("@");
  const conif = kind === "conif";
  const t = { conif, h: conif ? 0.5 : 0.44, pi: v % (conif ? CONIF.length : 4), u: ((v % 3) + 0.5) / 3, maxH: 0.58 };
  setTree(g, set, 0, 0, t, 1 / upx, true, rng(v * 337 + 5));
}

// The dark woods' mist (ground art, under the trees): a few long, pale, low wisps across the forest floor.
const MIST = C(COLOR.mithril);
function paintMist(g, upx, v) {
  const r = rng(v * 263 + 17);
  hexClip(g, 0.96);
  for (let k = 0, n = 3 + Math.floor(r() * 2); k < n; k++) {
    const y = -0.3 + ((k + 0.3 + r() * 0.4) / n) * 0.9, half = 0.36 + r() * 0.24; // low in the hex, inside it
    const x = (r() - 0.5) * (0.84 - half), th = 0.05 + r() * 0.035;
    g.save();
    g.translate(x, y);
    g.scale(half, th);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    gr.addColorStop(0, css(MIST, 0.6));
    gr.addColorStop(0.55, css(MIST, 0.3));
    gr.addColorStop(1, css(MIST, 0));
    g.fillStyle = gr;
    g.beginPath();
    g.arc(0, 0, 1, 0, TAU);
    g.fill();
    g.restore();
  }
}

// --- mountains ---------------------------------------------------------------------------------------------------

// Relief is drawn in a book-map hand (massifs here, mesas and hills below): an iron-gall ink outline that wobbles a
// little by hand, a flat wash on each face (lit left of the ridge line, shade right of it: the light comes from the
// upper left), a few ink hatch strokes running down the shade face, and no gradient but the soft ground shadow.
const INK = C(COLOR.ironGall);

// Rock by style (mtnStyle): the lit and shade washes, the snow line (a fraction of the peak's height, from the
// summit) and the peak's height (R units). arid = Great Basin fault-block ranges (grey-brown, sage on the lower
// slopes, no snow); desert = the red rock of the Colorado Plateau (faint bedding only); green = wooded ranges.
const MTN = {
  rock: { lit: "#bead93", sh: "#7d6e5e", snow: 0, h: 0.95 },
  rocksnow: { lit: "#b3ada4", sh: "#76716a", snow: 0.42, h: 1.02 },
  peak: { lit: "#b8b3ac", sh: "#77736d", snow: 0.6, h: 1.24 },
  arid: { lit: "#c6b598", sh: "#857868", snow: 0, h: 0.84, sage: true },
  desert: { lit: "#d09c6e", sh: "#8f593d", snow: 0, h: 0.82, strata: true, sage: true },
  green: { lit: "#aaa088", sh: "#686a54", snow: 0, h: 0.9, trees: true },
  greensnow: { lit: "#aea89e", sh: "#6d6e64", snow: 0.36, h: 1.02, trees: true },
};
const HAZE = [150, 170, 190];

/** The massif styles mtnStyle chooses from (the first part of a massif's arg). */
export const ROCK_STYLES = Object.keys(MTN);

// A mood's rock (moods.js rockPalette, the second part of a massif's arg) replaces the style's washes and adds its
// marks: granite breaks in blockier, straighter facets; limestone shows white cliffs; basalt's lit edges glow rust.
// Heavy snow lowers the snow line of a snowy style, but never brings snow to a style without any.
const ROCK = {
  granite: { lit: "#9a9a96", sh: "#5c5d5e", blocky: true },
  limestone: { lit: "#dedad0", sh: "#9d9a90", cliffs: true },
  basalt: { lit: "#6b625a", sh: "#2f2925", rust: "#8a4a2a" },
  sunrock: { lit: "#d49a6a", sh: "#8e5236" },
  slate: { lit: "#8d93a0", sh: "#484d5a" },
  snowheavy: { snowMore: 0.15 },
};

/**
 * One massif: a main peak, sometimes a hazy shoulder behind and a low spur in front. Base centre at (0, 0). arg
 * `${style}|${rock palette}`, plus `|${tree set}` for a style with trees on its slopes. Its shapes (the peaks and the
 * trees) draw from r alone, the same draws at every size, so a massif keeps them through a zoom; the marks that come
 * with the size (hatching, the snow line's ink, limestone's cliffs, the sage dots) draw from generators of their own.
 */
function paintMountain(g, upx, v, arg) {
  const [style, palette, set] = arg.split("|");
  const base = MTN[style] || MTN.rock, rock = ROCK[palette] || {};
  const S = { ...base, ...rock, snow: base.snow && base.snow + (rock.snowMore || 0) };
  const seed = v * 104729 + style.length * 977 + 3;
  const r = rng(seed);
  const px = 1 / upx;
  const H = S.h * (0.9 + r() * 0.16);
  const lean = r() < 0.5 ? -1 : 1;
  const peaks = [];
  if (r() < 0.65) peaks.push({ x: lean * (0.36 + r() * 0.1), h: H * (0.5 + r() * 0.2), wl: 0.34 + r() * 0.06, wr: 0.36 + r() * 0.06, haze: 0.24, y: -0.04 });
  peaks.push({ x: (r() - 0.5) * 0.1, h: H, wl: 0.48 + r() * 0.14, wr: 0.46 + r() * 0.14, haze: 0, y: 0 });
  if (r() < 0.45) peaks.push({ x: -lean * (0.36 + r() * 0.1), h: H * (0.3 + r() * 0.12), wl: 0.26, wr: 0.3, haze: 0, y: 0.07, foot: true });
  softShadow(g, 0.28, 0.04, 0.82, 0.17, 0.38);
  peaks.forEach((p, k) => drawPeak(g, p, S, r, rng(seed + 2 + k), px, upx)); // each peak's marks: seed + 2 to + 4
  if (S.sage && upx > 24) {
    // Sparse sagebrush and juniper dots on the lower slopes: grey ash scrub on basalt, silver sage on slate.
    const dots = palette === "basalt" ? SCRUB_DOTS.ash : palette === "slate" ? SCRUB_DOTS.wizard : ["#7d8656", "#5f6b45"];
    const rs = rng(seed + 5);
    for (let k = 0, n = 7 + Math.floor(rs() * 6); k < n; k++) {
      const x = (rs() - 0.5) * 1.05, y = -0.02 - rs() * 0.16 * (1 - Math.abs(x));
      const br = Math.max(px * 1.4, 0.014 + rs() * 0.01);
      g.fillStyle = "rgba(40,44,24,.55)";
      g.beginPath();
      g.arc(x + br * 0.4, y + br * 0.3, br, 0, TAU);
      g.fill();
      g.fillStyle = k % 3 ? dots[0] : dots[1];
      g.beginPath();
      g.arc(x, y, br, 0, TAU);
      g.fill();
    }
  }
  if (S.trees) {
    const n = 5 + Math.floor(r() * 3);
    const ts = [];
    for (let k = 0; k < n; k++) ts.push([(k / (n - 1) - 0.5) * 1.05 + (r() - 0.5) * 0.1, 0.03 + r() * 0.1, 0.17 + r() * 0.09]);
    ts.sort((p, q) => p[1] - q[1]);
    const r2 = rng(seed + 1); // the set's own draws, after the massif's
    for (const [tx, ty, th] of ts) {
      const pi = Math.floor(r() * CONIF.length), snow = S.snow > 0 && r() < 0.4;
      setTree(g, set, tx, ty, { conif: true, h: th, pi, snow, u: r2() }, px, true, r2);
    }
  }
}

/** x of a polyline that runs down the screen (y increasing) at height y, clamped to its ends. */
function xAt(pts, y) {
  for (let k = 1; k < pts.length; k++) {
    const [x0, y0] = pts[k - 1], [x1, y1] = pts[k];
    if (y <= y1 || k === pts.length - 1) return x0 + (x1 - x0) * Math.min(1, Math.max(0, (y - y0) / (y1 - y0 || 1)));
  }
  return pts[0][0];
}

/**
 * One peak in the book-map hand: the summit p.h above the base line p.y at p.x, half-widths p.wl (lit side) and p.wr.
 * A hazy peak behind (p.haze) is paler, unhatched and inked at half strength; a foot spur (p.foot) is never snowy.
 * r draws its shapes, the same draws at every size (the massif's r goes on to the next peak and the trees); rm draws
 * the marks drawn only from some size up: the hatching, the snow line's ink breaks and limestone's cliffs.
 */
function drawPeak(g, p, S, r, rm, px, upx) {
  const by = p.y, sx = p.x, sy = by - p.h, hpx = p.h * upx, lw = Math.max(px * 1.2, 0.016);
  const tone = (c) => css(p.haze ? mix(C(c), HAZE, p.haze) : C(c));
  // Silhouette: concave flanks, steep under the summit and flaring at the foot, one of them broken by a shoulder;
  // every point is nudged so the line wobbles a little by hand. Granite breaks in fewer, straighter facets with hard
  // corners between them, and some other summits are a little rounded.
  const steps = S.blocky ? 3 : 6, ex = S.blocky ? 1.7 : 1.5, wob = p.h * (S.blocky ? 0.045 : 0.03);
  const knee = r() < 0.5 ? -1 : 1, kneeAt = 1 + Math.floor(r() * (steps - 2)), kneeOut = p.h * (0.04 + r() * 0.06);
  const flank = (side, half) => {
    const pts = [[sx + side * half, by]];
    for (let k = 1; k < steps; k++) {
      const u = k / steps, bump = side === knee && k === kneeAt ? kneeOut : 0;
      pts.push([sx + side * (half * (1 - u) ** ex + bump) + (r() - 0.5) * wob, by - p.h * u - bump * 0.7 + (r() - 0.5) * wob]);
    }
    return pts;
  };
  const top = [sx + (r() - 0.5) * 0.03, sy];
  const pts = [...flank(-1, p.wl), top, ...flank(1, p.wr).reverse()];
  const round = !S.blocky && r() < 0.4;
  const line = new Path2D(); // open along the ground: filled as the silhouette, stroked as the outline
  pts.forEach(([x, y], k) => {
    if (k === steps && round) {
      const [ax, ay] = pts[k - 1], [cx, cy] = pts[k + 1];
      line.lineTo(x + (ax - x) * 0.28, y + (ay - y) * 0.28);
      line.quadraticCurveTo(x, y, x + (cx - x) * 0.28, y + (cy - y) * 0.28);
    } else if (k) line.lineTo(x, y);
    else line.moveTo(x, y);
  });
  const leftFlank = pts.slice(0, steps + 1).reverse(), rightFlank = pts.slice(steps); // summit → foot
  // Ridge line: from the summit it bows a little as it falls to the foot, right of centre, so the lit face is the
  // broader one; granite's runs straight. It stays inside the outline, so the shade face shows right up to the
  // summit: the line is taken at every corner of both flanks too, and at each of those heights it lies at most 55%
  // of the way from the summit's line to either flank. Between two such heights every line here is straight, so the
  // ridge cannot cross a flank there either.
  const foot = sx + p.wr * (0.1 + r() * 0.25), bow = S.blocky ? 0 : p.wr * (r() < 0.65 ? 0.08 + r() * 0.1 : -0.06);
  const want = [top];
  for (const t of S.blocky ? [0.45] : [0.25, 0.5, 0.75]) {
    want.push([sx + (foot - sx) * t + bow * Math.sin(Math.PI * t) + (r() - 0.5) * p.h * 0.04, sy + p.h * t]);
  }
  want.push([foot, by]);
  const heights = [...new Set([...want, ...leftFlank, ...rightFlank].map(([, y]) => y))].filter((y) => y > sy && y < by);
  const ridge = [top, ...heights.sort((a, b) => a - b).map((y) => {
    const lo = top[0] - (top[0] - xAt(leftFlank, y)) * 0.55, hi = top[0] + (xAt(rightFlank, y) - top[0]) * 0.55;
    return [Math.min(hi, Math.max(lo, xAt(want, y))), y];
  }), [foot, by]];
  const shadeFace = [...ridge, [sx + p.wr + 0.4, by + 0.1], [sx + p.wr + 0.4, sy - 0.2], [top[0], sy - 0.2]];
  const snowF = p.foot ? 0 : S.snow * (p.haze ? 0.85 : 1);

  // Flat washes: the whole silhouette lit, then the shade face over it; everything else stays inside the outline.
  g.fillStyle = tone(S.lit);
  g.fill(line);
  g.save();
  g.clip(line);
  poly(g, shadeFace);
  g.fillStyle = tone(S.sh);
  g.fill();
  if (S.strata) {
    // Desert rock: faint bedding across both faces.
    for (let yy = sy + p.h * 0.3, k = 0; yy < by - 0.04; yy += 0.09 + r() * 0.05, k++) {
      g.beginPath();
      g.moveTo(sx - p.wl - 0.1, yy);
      g.quadraticCurveTo(sx, yy + (r() - 0.5) * 0.05, sx + p.wr + 0.1, yy + 0.02);
      g.strokeStyle = k % 2 ? "rgba(255,214,160,.13)" : "rgba(90,36,14,.13)";
      g.lineWidth = 0.014;
      g.stroke();
    }
  }
  if (S.cliffs && hpx >= 24 && !p.haze) whiteCliffs(g, p, leftFlank, ridge, snowF, rm, px);
  if (S.rust && !p.haze) {
    // Basalt: the lit edges glow rust, just inside the outline (the left flank and summit, the upper ridge).
    g.beginPath();
    [...leftFlank].reverse().forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
    for (const [x, y] of ridge.slice(1)) {
      g.lineTo(x, y);
      if (y >= sy + p.h * 0.24) break; // down to the first ridge point a quarter of the way down
    }
    g.strokeStyle = S.rust;
    g.lineWidth = lw * 3.2;
    g.stroke();
  }
  if (!p.haze && hpx >= 14) {
    // Hatching: 4-12 ink strokes running down the shade face from the ridge line toward the far flank, so they grow
    // a little longer toward the foot. Drawn before the snow, so it stops at the snow line.
    const n = Math.max(4, Math.min(12, Math.round(4 + (hpx - 14) / 6)));
    const t0 = Math.max(0.08, snowF);
    g.beginPath();
    for (let k = 0; k < n; k++) {
      const t = t0 + ((0.97 - t0) * (k + 0.25 + rm() * 0.5)) / n;
      const y0 = sy + p.h * t, x0 = xAt(ridge, y0) + px * 1.5;
      const run = Math.max(px * 3, (xAt(rightFlank, y0) - x0) * (0.6 + rm() * 0.25)), fall = run * (1.05 + rm() * 0.25);
      const f = Math.min(1, (by - y0) / fall); // a stroke near the foot stops at the ground
      g.moveTo(x0, y0);
      g.lineTo(x0 + run * f, y0 + fall * f);
    }
    g.strokeStyle = css(INK, 0.5);
    g.lineWidth = px;
    g.stroke();
  }
  if (snowF > 0) {
    // Snow above a jagged snow line: white on the lit face, pale blue-grey in shade, a thin broken ink line below.
    const y0 = sy + p.h * snowF, n = 11, edge = [];
    for (let k = 0; k <= n; k++) {
      const xx = sx + p.wr + 0.1 - ((p.wl + p.wr + 0.2) * k) / n;
      const drip = k % 2 || r() < 0.3 ? p.h * (0.03 + r() * 0.1) : -p.h * (0.01 + r() * 0.04);
      edge.push([xx, y0 + drip - (xx - sx) * 0.12]);
    }
    const cap = new Path2D();
    cap.moveTo(sx - p.wl - 0.2, sy - 0.2);
    cap.lineTo(sx + p.wr + 0.2, sy - 0.2);
    cap.lineTo(sx + p.wr + 0.2, edge[0][1]);
    for (const [ex, ey] of edge) cap.lineTo(ex, ey);
    cap.lineTo(sx - p.wl - 0.2, edge[n][1]);
    cap.closePath();
    const snow = (c) => css(p.haze ? mix(C(c), HAZE, p.haze * 0.6) : C(c));
    g.fillStyle = snow("#f6f9fc");
    g.fill(cap);
    g.save();
    poly(g, shadeFace);
    g.clip();
    g.fillStyle = snow("#aebfd4");
    g.fill(cap);
    g.restore();
    if (!p.haze && hpx >= 12) {
      g.beginPath();
      for (let k = 1; k <= n; k++) {
        if (rm() < 0.3) continue;
        g.moveTo(edge[k - 1][0], edge[k - 1][1]);
        g.lineTo(edge[k][0], edge[k][1]);
      }
      g.strokeStyle = css(INK, 0.55);
      g.lineWidth = Math.max(px * 0.8, 0.007);
      g.stroke();
    }
  }
  g.restore();

  // Ink: the ridge line from just under the summit two thirds of the way down, then the outline over everything.
  if (!p.haze && hpx >= 10) {
    const y0 = sy + p.h * 0.04, y1 = sy + p.h * 0.68;
    g.beginPath();
    g.moveTo(xAt(ridge, y0), y0);
    for (const [x, y] of ridge) if (y > y0 && y < y1) g.lineTo(x, y);
    g.lineTo(xAt(ridge, y1), y1);
    g.strokeStyle = css(INK, 0.6);
    g.lineWidth = Math.max(px * 0.9, 0.008);
    g.stroke();
  }
  g.strokeStyle = css(INK, p.haze ? 0.42 : 0.85);
  g.lineWidth = lw;
  g.stroke(line);
}

/**
 * Limestone: white cliffs, the engraver's way: a few sheer walls standing on the lit face, each a white stroke with a
 * thin ink shadow line beside it, falling from under the snow toward the foot. r: the draws of the peak's marks
 * (drawPeak's rm).
 */
function whiteCliffs(g, p, leftFlank, ridge, snowF, r, px) {
  const sy = p.y - p.h, n = 3 + Math.floor(r() * 2), white = Math.max(px * 1.6, 0.018);
  for (let k = 0; k < n; k++) {
    const t = Math.max(snowF + 0.04, 0.3 + r() * 0.3), y0 = sy + p.h * t, len = p.h * (0.16 + r() * 0.16);
    const xl = xAt(leftFlank, y0), xr = xAt(ridge, y0);
    if (xr - xl < white * 3) continue;
    const x0 = xl + (xr - xl) * ((k + 0.6 + (r() - 0.5) * 0.5) / (n + 0.4)), x1 = x0 - len * 0.12;
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y0 + len);
    g.strokeStyle = "#fbfaf6";
    g.lineWidth = white;
    g.stroke();
    g.beginPath();
    g.moveTo(x0 + white * 0.75, y0 + white);
    g.lineTo(x1 + white * 0.75, y0 + len);
    g.strokeStyle = css(INK, 0.45);
    g.lineWidth = px;
    g.stroke();
  }
}

/**
 * Colorado Plateau tablelands. "mesa": a broad table (sometimes with a butte standing off it); "butte": a narrow
 * tower. Both: a flat caprock top, sheer cliffs (lit front face, shaded side face, vertical fluting, a dark caprock
 * lip) standing on a concave talus skirt that fans out onto the ground, inked like the massifs. The red rock is real:
 * no mood repaints it.
 */
function paintMesa(g, upx, v, kind) {
  const r = rng(v * 331 + kind.length * 17 + 5);
  const px = 1 / upx;
  const butte = kind === "butte";
  const forms = butte
    ? [{ x: (r() - 0.5) * 0.08, tw: 0.1 + r() * 0.04, h: 0.6 + r() * 0.1, y: 0 }]
    : v % 2
      ? [{ x: -0.16, tw: 0.27 + r() * 0.07, h: 0.5 + r() * 0.08, y: 0 }, { x: 0.56, tw: 0.075 + r() * 0.03, h: 0.52 + r() * 0.08, y: 0.07 }]
      : [{ x: (r() - 0.5) * 0.1, tw: 0.3 + r() * 0.08, h: 0.5 + r() * 0.08, y: 0 }];
  softShadow(g, 0.26, 0.05, butte ? 0.42 : 0.72, 0.15, 0.42);
  for (const f of forms) paintTable(g, f, r, px, upx);
}

// Bedding of the cliff, top to bottom: a cream caprock, then rust and ochre sandstone.
const STRATA = [["#efd3a2", "#a88a62"], ["#c8693c", "#7c3820"], ["#d8975a", "#8a5530"], ["#b9583a", "#6e301c"]];

/** The first part (t of 1) of a cubic Bézier, as its four control points (de Casteljau). */
function bezierHead(p0, p1, p2, p3, t) {
  const lerp = (a, b) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const a = lerp(p0, p1), b = lerp(p1, p2), c = lerp(p2, p3), d = lerp(a, b), e = lerp(b, c);
  return [p0, a, d, lerp(d, e)];
}

/**
 * A mesa or butte standing on its base line (0 = ground): a sheer banded cliff on top of a broad sloping talus
 * apron, a flat caprock with a ragged lip, lit from the upper left (front face lit, right face in shade).
 */
function paintTable(g, { x, tw, h, y: by }, r, px, upx) {
  const top = by - h, cliffB = by - h * 0.48; // the cliff is the upper half; the talus apron is the lower
  const out = 0.08 + h * 0.42; // how far the apron fans out beyond the cliff foot
  const lean = Math.min(0.02, tw * 0.08); // cliffs lean in slightly toward the top
  const split = x + tw * 0.38; // corner between the lit front and the shaded side
  const d = Math.min(0.055, tw * 0.28); // depth of the flat top seen from above
  const ink = Math.max(px * 1.1, 0.011);

  // Talus apron: a concave skirt from the cliff foot out onto the plain.
  const midY = cliffB + (by - cliffB) * 0.55;
  const tl = [[x - tw - 0.004, cliffB - 0.008], [x - tw - out * 0.25, midY], [x - tw - out * 0.6, by - 0.004], [x - tw - out, by]];
  const tr = [[x + tw + 0.01, cliffB - 0.008], [x + tw + out * 0.3, midY], [x + tw + out * 0.7, by - 0.004], [x + tw + out * 1.2, by]];
  const talus = new Path2D();
  talus.moveTo(...tl[0]);
  talus.bezierCurveTo(...tl[1], ...tl[2], ...tl[3]);
  talus.lineTo(...tr[3]);
  talus.bezierCurveTo(...tr[2], ...tr[1], ...tr[0]);
  talus.closePath();
  let gr = g.createLinearGradient(0, cliffB, 0, by);
  gr.addColorStop(0, "#a85f3a");
  gr.addColorStop(0.6, "#c48a5c");
  gr.addColorStop(1, "rgba(206,160,112,.0)");
  g.fillStyle = gr;
  g.fill(talus);
  g.save();
  g.clip(talus);
  // shade on the right of the apron, gullies and scree streaks fanning down it
  poly(g, [[split, cliffB - 0.02], [x + tw + out * 0.5, by + 0.02], [x + tw + out * 2, by + 0.02], [x + tw + 0.3, cliffB - 0.02]]);
  g.fillStyle = "rgba(78,32,14,.32)";
  g.fill();
  g.lineWidth = Math.max(px, 0.006);
  for (let k = 0, n = Math.round(tw * 26) + 4; k < n; k++) {
    const sx = x - tw + ((k + 0.5) / n) * tw * 2, ex = sx + (sx - x) * 0.9 + (r() - 0.5) * 0.04;
    g.strokeStyle = k % 2 ? "rgba(80,34,14,.28)" : "rgba(255,228,184,.2)";
    g.beginPath();
    g.moveTo(sx, cliffB);
    g.quadraticCurveTo(sx + (sx - x) * 0.2, (cliffB + by) / 2, ex, by - 0.01);
    g.stroke();
  }
  if (upx * h > 20) {
    for (let k = 0; k < 12; k++) {
      const t = r(), bx = x - tw - out * 0.5 + t * (tw * 2 + out * 1.4), byy = cliffB + (by - cliffB) * (0.25 + r() * 0.65);
      const br = Math.max(px * 1.1, 0.006 + r() * 0.008);
      g.fillStyle = "rgba(60,26,10,.5)";
      g.beginPath();
      g.arc(bx + br * 0.4, byy + br * 0.3, br, 0, TAU);
      g.fill();
      g.fillStyle = "#d9aa7c";
      g.beginPath();
      g.arc(bx, byy, br, 0, TAU);
      g.fill();
    }
  }
  g.restore();
  // Ink along the top of the talus: each flank from the cliff foot, fading out before it reaches the plain.
  g.beginPath();
  for (const f of [tl, tr]) {
    const [p0, p1, p2, p3] = bezierHead(...f, 0.55);
    g.moveTo(...p0);
    g.bezierCurveTo(...p1, ...p2, ...p3);
  }
  g.strokeStyle = css(INK, 0.6);
  g.lineWidth = Math.max(px, 0.008);
  g.stroke();

  // Cliff block: lit front face and shaded side face, leaning in a little; a ragged caprock edge.
  const xl = x - tw, xr = x + tw;
  const lip = [];
  for (let k = 0, n = Math.max(5, Math.round(tw * 30)); k <= n; k++) {
    const t = k / n, lx = xl + lean + (xr - xl - 2 * lean) * t;
    const notch = k > 0 && k < n && r() < 0.22 ? 0.012 + r() * 0.012 : (r() - 0.5) * 0.006;
    lip.push([lx, top + notch]);
  }
  const front = [[xl + lean, top], ...lip.filter(([lx]) => lx <= split), [split, top], [split + 0.004, cliffB], [xl - 0.004, cliffB]];
  const side = [[split, top], ...lip.filter(([lx]) => lx > split), [xr - lean, top], [xr + 0.01, cliffB], [split + 0.004, cliffB]];
  const block = new Path2D();
  [[xl + lean, top], ...lip, [xr - lean, top], [xr + 0.01, cliffB], [xl - 0.004, cliffB]].forEach(([qx, qy], k) => (k ? block.lineTo(qx, qy) : block.moveTo(qx, qy)));
  block.closePath();
  // Strata: horizontal bands across both faces (lit colour on the front, shade colour on the side).
  const bands = [0, 0.2 + r() * 0.06, 0.46 + r() * 0.08, 0.74 + r() * 0.06, 1];
  for (let b = 0; b < 4; b++) {
    const y0 = top + (cliffB - top) * bands[b], y1 = top + (cliffB - top) * bands[b + 1] + 0.002;
    const [lit, shd] = STRATA[b];
    g.save();
    g.beginPath();
    g.rect(xl - 0.05, y0, xr - xl + 0.1, y1 - y0);
    g.clip();
    poly(g, front);
    g.fillStyle = lit;
    g.fill();
    poly(g, side);
    g.fillStyle = shd;
    g.fill();
    g.restore();
  }
  g.save();
  g.clip(block);
  // soft vertical shading on the front (darker toward the corner), varnish streaks, a dark seam at each bed
  gr = g.createLinearGradient(xl, 0, split, 0);
  gr.addColorStop(0, "rgba(255,236,200,.12)");
  gr.addColorStop(1, "rgba(60,20,8,.18)");
  g.fillStyle = gr;
  g.fillRect(xl - 0.02, top - 0.03, split - xl + 0.02, cliffB - top + 0.04);
  g.lineWidth = Math.max(px, 0.006);
  for (let fx = xl + 0.012; fx < xr; fx += 0.02 + r() * 0.024) {
    g.strokeStyle = fx < split ? "rgba(92,36,14,.24)" : "rgba(30,10,4,.26)";
    g.beginPath();
    g.moveTo(fx, top + 0.015);
    g.lineTo(fx + (r() - 0.5) * 0.006, cliffB - r() * (cliffB - top) * 0.45);
    g.stroke();
  }
  for (let b = 1; b < 4; b++) {
    g.fillStyle = "rgba(50,18,6,.28)";
    g.fillRect(xl - 0.02, top + (cliffB - top) * bands[b] - Math.max(px * 0.6, 0.003), xr - xl + 0.05, Math.max(px, 0.005));
  }
  if (upx * tw > 16) {
    // Light ink hatching on the shaded side face.
    g.beginPath();
    for (let k = 0, n = Math.max(2, Math.min(6, Math.round((xr - split) / 0.03))); k < n; k++) {
      const hx = split + ((xr - split) * (k + 0.5 + (r() - 0.5) * 0.4)) / n;
      g.moveTo(hx, top + (cliffB - top) * (0.06 + r() * 0.1));
      g.lineTo(hx + (r() - 0.3) * 0.01, cliffB - (cliffB - top) * (0.1 + r() * 0.3));
    }
    g.strokeStyle = css(INK, 0.38);
    g.lineWidth = px;
    g.stroke();
  }
  g.restore();
  g.beginPath();
  g.moveTo(split, top);
  g.lineTo(split + 0.004, cliffB);
  g.strokeStyle = "rgba(255,226,186,.4)";
  g.lineWidth = Math.max(px, 0.006);
  g.stroke();
  g.strokeStyle = css(INK, 0.85);
  g.lineWidth = ink;
  g.stroke(block);

  // Flat caprock top seen from above, inked round, a little juniper.
  const capTop = [[xl + lean, top], [xl + lean + d * 0.6, top - d * 0.8], [x - tw * 0.1, top - d + (r() - 0.5) * 0.01], [xr - lean - d * 0.4, top - d * 0.75], [xr - lean, top], ...lip.slice().reverse()];
  poly(g, capTop);
  gr = g.createLinearGradient(xl, top - d, xr, top);
  gr.addColorStop(0, "#f3d2a0");
  gr.addColorStop(1, "#d2a06c");
  g.fillStyle = gr;
  g.fill();
  g.strokeStyle = css(INK, 0.8);
  g.lineWidth = ink;
  g.stroke();
  if (upx * tw > 16) {
    g.fillStyle = "#6f7a4c";
    for (let k = 0, n = Math.round(tw * 12); k < n; k++) {
      g.beginPath();
      g.arc(x - tw * 0.75 + r() * tw * 1.5, top - d * (0.25 + r() * 0.55), Math.max(px * 1.1, 0.009), 0, TAU);
      g.fill();
    }
  }
}

// --- hills -------------------------------------------------------------------------------------------------------

/**
 * Hill washes from the cover colour as the mood tints it: pulled toward olive (green covers) or ochre (dry ones)
 * and darkened, so a hill never reads as pale snow, then tinted by the mood again so the pull does not lead it out
 * of the mood's colours. Snow (ice, or any hill in the snow mood) is white with a blue shade.
 */
function hillPalette(cv, c, mood) {
  const dry = cv === COVER.SCRUB || cv === COVER.BARREN;
  if (cv === COVER.ICE || mood === "snow") {
    const lit = mood === "snow" ? [238, 243, 247] : shade(c, -0.04);
    return { lit, sh: mix(shade(lit, -0.22), [92, 120, 170], 0.32), dry: false, snow: true, mood };
  }
  // Unknown / foreign land keeps its own (elevation-ramp) hue, only darkened.
  const pull = cv === COVER.NONE ? 0 : 0.38;
  const base = moodRGB(shade(mix(c, dry ? [170, 128, 72] : [100, 116, 54], pull), -0.1), mood, cv);
  return { lit: mix(shade(base, 0.1), WARM, 0.12), sh: mix(shade(base, -0.28), COOL, 0.14), dry, snow: false, mood };
}

// The scrub dots on dry hills and arid massifs, [lit, dark]: plain sage and juniper, the ash-lands' grey ash scrub, the
// Wizard's Vale's silver sage (paintMound picks by mood, paintMountain by its rock: basalt is the ash-lands', slate the
// Wizard's Vale's).
const SCRUB_DOTS = {
  plain: ["#7a8352", "#5d6942"],
  ash: ["#79746d", "#4b4743"],
  wizard: ["#bcc3c9", "#8b939c"],
};

/** One hill (base centre at 0, 0): a main mound, sometimes a shoulder behind and a knoll in front. */
function paintHill(g, upx, v, tone) {
  const [cvStr, red, green, blue, mood] = tone.split("."); // `${cover}.${r}.${g}.${b}.${mood}`
  const cv = +cvStr;
  const T = hillPalette(cv, [+red, +green, +blue], mood);
  const seed = v * 613 + cv * 37 + 11;
  const r = rng(seed);
  const px = 1 / upx;
  const mounds = [];
  if (v % 3 === 0) mounds.push({ x: 0.3 + r() * 0.1, w: 0.3 + r() * 0.06, h: 0.16 + r() * 0.05, y: -0.04 });
  mounds.push({ x: (r() - 0.5) * 0.08, w: 0.46 + r() * 0.1, h: 0.26 + r() * 0.08, y: 0 });
  if (v % 4 === 1) mounds.push({ x: -0.36 - r() * 0.05, w: 0.24, h: 0.11 + r() * 0.04, y: 0.05 });
  for (const m of mounds) softShadow(g, m.x + m.w * 0.35, m.y + 0.02, m.w * 0.95, 0.11, 0.34);
  mounds.forEach((m, k) => paintMound(g, m, T, r, rng(seed + 1 + k), px, upx)); // each mound's marks: seed + 1 to + 3
}

/**
 * A mound in the book-map hand: two flat tones split along a soft terminator through the summit, a few short hatch
 * strokes on the shade flank, an ink line along the crest (thinner than a mountain's). Downs show chalk scars, stone
 * hills grey rocky facets. r draws its shape (where its summit leans), the same draw at every size, and goes on to the
 * hill's next mound; rm draws the marks that come with the size: surface dots or grass, scars, facets and hatching.
 */
function paintMound(g, { x, y, w, h }, T, r, rm, px, upx) {
  const top = x - w * 0.12 + (r() - 0.5) * 0.08;
  const crest = new Path2D();
  crest.moveTo(x - w, y);
  crest.bezierCurveTo(x - w * 0.62, y - h * 0.78, top - w * 0.28, y - h * 1.02, top, y - h);
  crest.bezierCurveTo(top + w * 0.36, y - h * 0.98, x + w * 0.72, y - h * 0.45, x + w, y);
  const body = new Path2D(crest);
  body.quadraticCurveTo(x, y + h * 0.12, x - w, y);
  g.fillStyle = css(T.lit);
  g.fill(body);
  g.save();
  g.clip(body);
  // The terminator runs from just past the summit down to the right of the foot; it is soft, not inked.
  const ax = top + w * 0.08, ay = y - h, tx = x + w * 0.42 - ax, ty = y - ay, tl = Math.hypot(tx, ty);
  const nx = ty / tl, ny = -tx / tl, soft = w * 0.12;
  const gr = g.createLinearGradient(ax - nx * soft, ay - ny * soft, ax + nx * soft, ay + ny * soft);
  gr.addColorStop(0, css(T.sh, 0));
  gr.addColorStop(1, css(T.sh));
  g.fillStyle = gr;
  g.fillRect(x - w, y - h * 1.2, w * 2.2, h * 1.4);
  // The crest's height above the base at xx (a rough fit of the two curves, for marks placed on the slopes).
  const rise = (xx) => (xx < top ? Math.sin(((xx - x + w) / (top - x + w)) * Math.PI * 0.5) : Math.max(0, Math.cos(((xx - top) / (x + w - top)) * Math.PI * 0.5)) ** 1.3);
  const big = upx * w;
  if (big > 20 && !T.snow) {
    // Surface: sage and juniper dots on dry hills (grey ash scrub in the ash-lands, silver sage in the Wizard's Vale),
    // grass strokes on green ones.
    if (T.dry) {
      const dots = SCRUB_DOTS[T.mood] || SCRUB_DOTS.plain;
      for (let k = 0, n = 6 + Math.floor(rm() * 6); k < n; k++) {
        const gx = x - w * 0.8 + rm() * w * 1.6, gy = y - h * (0.15 + rm() * 0.6) * rise(gx);
        const br = Math.max(px * 1.3, 0.016 + rm() * 0.012);
        g.fillStyle = css(T.sh, 0.7);
        g.beginPath();
        g.arc(gx + br * 0.5, gy + br * 0.35, br, 0, TAU);
        g.fill();
        g.fillStyle = k % 3 ? dots[0] : dots[1];
        g.beginPath();
        g.arc(gx, gy, br, 0, TAU);
        g.fill();
      }
    } else {
      g.lineWidth = Math.max(px, 0.01);
      for (let k = 0; k < 10; k++) {
        const gx = x - w * 0.8 + rm() * w * 1.6, gy = y - h * (0.1 + rm() * 0.7) * rise(gx);
        g.strokeStyle = k % 2 ? css(mix(T.lit, WARM, 0.4), 0.55) : css(T.sh, 0.45);
        g.beginPath();
        g.moveTo(gx, gy);
        g.lineTo(gx - 0.008, gy - 0.035);
        g.stroke();
      }
    }
  }
  if (big > 14 && T.mood === "downs") {
    // Chalk scars: pale gashes where the turf has broken, down the slope.
    for (let k = 0, n = 1 + Math.floor(rm() * 2.4); k < n; k++) {
      const cx = x - w * 0.6 + rm() * w * 1.1, cy = y - h * (0.45 + rm() * 0.3) * rise(cx), len = h * (0.22 + rm() * 0.16);
      const sw = Math.max(px * 1.6, w * 0.035);
      poly(g, [[cx - sw, cy], [cx + sw * 0.6, cy - sw * 0.3], [cx + sw * 0.9 + len * 0.18, cy + len], [cx - sw * 0.2 + len * 0.12, cy + len * 0.92]]);
      g.fillStyle = "#f1ecdc";
      g.fill();
      g.strokeStyle = css(INK, 0.3);
      g.lineWidth = px * 0.8;
      g.stroke();
    }
  }
  if (big > 14 && T.mood === "stone") {
    // Grey rocky facets: angular outcrops, a lit facet and a shaded one, inked.
    for (let k = 0, n = 2 + Math.floor(rm() * 2); k < n; k++) {
      const cx = x - w * 0.55 + ((k + 0.5) / n) * w * 1.1 + (rm() - 0.5) * w * 0.2, cy = y - h * (0.3 + rm() * 0.35) * rise(cx);
      const s = w * (0.09 + rm() * 0.06), peak = [cx + (rm() - 0.5) * s * 0.4, cy - s * 0.9];
      const L = [cx - s, cy + s * 0.25], B = [cx + s * 0.1, cy + s * 0.4], Rr = [cx + s * 0.9, cy + s * 0.2];
      poly(g, [L, peak, B]);
      g.fillStyle = "#b5b3ac";
      g.fill();
      poly(g, [peak, Rr, B]);
      g.fillStyle = "#6f6e6a";
      g.fill();
      poly(g, [L, peak, Rr, B]);
      g.strokeStyle = css(INK, 0.6);
      g.lineWidth = Math.max(px * 0.9, 0.006);
      g.stroke();
    }
  }
  if (big > 20) {
    // Hatching: 2-5 short ink strokes on the shade flank, down the slope.
    const n = Math.max(2, Math.min(5, Math.round(2 + (big - 20) / 12)));
    g.beginPath();
    for (let k = 0; k < n; k++) {
      const hx = ax + (x + w * 0.78 - ax) * ((k + 0.35 + rm() * 0.3) / n), hy = y - h * rise(hx) + h * 0.1;
      const len = h * (0.22 + 0.14 * (k / n)) * (0.85 + rm() * 0.3);
      g.moveTo(hx, hy);
      g.lineTo(hx + len * 0.42, hy + len * 0.9);
    }
    g.strokeStyle = css(INK, 0.45);
    g.lineWidth = px;
    g.stroke();
  }
  g.restore();
  g.strokeStyle = css(INK, 0.75);
  g.lineWidth = Math.max(px, 0.011);
  g.stroke(crest);
}

// --- forested ridges ---------------------------------------------------------------------------------------------

/**
 * A long, low, tree-crowned ridge centred on its base line at (0, 0), running along RIDGE_ANG[ai] (R units, about
 * 1.7 R long). The face toward the viewer grades from a lit crest to a dark foot with a clear shadow line along the
 * base; crowns of trees stand along the crest. arg = "kind|angle index|density" (kind: decid / conif / mixed;
 * density: d dense, s sparse).
 */
function paintRidge(g, upx, v, arg) {
  const [kind, ais, dens] = arg.split("|");
  const ai = +ais, ang = RIDGE_ANG[ai];
  const r = rng(v * 4241 + ai * 71 + kind.length * 13 + (dens === "d" ? 5 : 0) + 1);
  const px = 1 / upx;
  const ux = Math.cos(ang), uy = Math.sin(ang), nx = -uy, ny = ux; // n: toward the viewer (down the screen)
  const L = 0.82 + r() * 0.1, H = 0.2 + r() * 0.07, wf = 0.17 + r() * 0.04;
  const k1 = 5 + r() * 4, p1 = r() * TAU, k2 = 11 + r() * 5, p2 = r() * TAU;
  const pal = kind === "conif" ? CONIF[v % 2] : DECID[v % 3];
  const N = 30, crest = [], foot = [], envs = [];
  for (let k = 0; k <= N; k++) {
    const t = -1 + (2 * k) / N, env = Math.pow(1 - t * t, 0.55);
    const prof = env * (1 + 0.13 * Math.sin(t * k1 + p1) + 0.06 * Math.sin(t * k2 + p2));
    const bx = ux * t * L, by = uy * t * L, fw = wf * (0.35 + 0.65 * env);
    crest.push([bx, by - H * prof]);
    foot.push([bx + nx * fw, by + ny * fw]);
    envs.push(env);
  }
  // Cast shadow down-right of the whole ridge.
  g.save();
  g.translate(nx * wf * 0.9 + 0.06, ny * wf * 0.9 + 0.02);
  g.rotate(ang);
  softShadow(g, 0, 0, L * 1.05, wf * 0.95, 0.42);
  g.restore();
  const face = new Path2D();
  crest.forEach(([x, y], k) => (k ? face.lineTo(x, y) : face.moveTo(x, y)));
  for (let k = N; k >= 0; k--) face.lineTo(foot[k][0], foot[k][1]);
  face.closePath();
  g.strokeStyle = css(C(pal.deep), 0.85);
  g.lineWidth = px * 2.2;
  g.stroke(face);
  let gr = g.createLinearGradient(0, -H, nx * wf, ny * wf);
  gr.addColorStop(0, pal.light);
  gr.addColorStop(0.35, pal.mid);
  gr.addColorStop(0.75, pal.dark);
  gr.addColorStop(1, pal.deep);
  g.fillStyle = gr;
  g.fill(face);
  g.save();
  g.clip(face);
  // Light from the upper left: the western end brighter, the eastern end cooler.
  gr = g.createLinearGradient(-ux * L, -uy * L, ux * L, uy * L);
  gr.addColorStop(0, "rgba(255,240,190,.2)");
  gr.addColorStop(0.5, "rgba(255,240,190,0)");
  gr.addColorStop(1, "rgba(10,20,40,.22)");
  g.fillStyle = gr;
  g.fillRect(-1.3, -1.1, 2.6, 2.3);
  // Canopy texture on the face: dark dabs with lit tops, plus a few gullies running down.
  const dabs = Math.round((dens === "d" ? 90 : 55) * Math.min(1, upx / 40));
  for (let k = 0; k < dabs; k++) {
    const q = Math.floor(r() * N), s = 0.12 + r() * 0.85;
    const cx = crest[q][0] + (foot[q][0] - crest[q][0]) * s, cy = crest[q][1] + (foot[q][1] - crest[q][1]) * s;
    const br = Math.max(px * 1.2, 0.02 + r() * 0.015);
    g.fillStyle = css(C(pal.deep), 0.45);
    g.beginPath();
    g.arc(cx + br * 0.3, cy + br * 0.3, br, 0, TAU);
    g.fill();
    g.fillStyle = css(C(pal.light), 0.4);
    g.beginPath();
    g.arc(cx - br * 0.3, cy - br * 0.35, br * 0.6, 0, TAU);
    g.fill();
  }
  g.strokeStyle = css(C(pal.deep), 0.35);
  g.lineWidth = Math.max(px, 0.01);
  for (let k = 0; k < 4; k++) {
    const q = 4 + Math.floor(r() * (N - 8));
    g.beginPath();
    g.moveTo(crest[q][0], crest[q][1] + 0.02);
    g.quadraticCurveTo(crest[q][0] + 0.03, (crest[q][1] + foot[q][1]) / 2, foot[q][0] + 0.02, foot[q][1]);
    g.stroke();
  }
  g.restore();
  // Lit crest line (upper-left edge) and the shadow line along the foot.
  g.beginPath();
  for (let k = 1; k <= Math.round(N * 0.75); k++) (k > 1 ? g.lineTo : g.moveTo).call(g, crest[k][0], crest[k][1]);
  g.strokeStyle = css(C(pal.hi), 0.85);
  g.lineWidth = Math.max(px * 1.5, 0.012);
  g.stroke();
  g.beginPath();
  foot.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.strokeStyle = "rgba(12,20,8,.6)";
  g.lineWidth = Math.max(px * 1.5, 0.012);
  g.stroke();
  // Crowns along the crest, back to front.
  const step = dens === "d" ? 0.07 : 0.11;
  const crowns = [];
  for (let t = -0.94; t <= 0.94; t += step * (0.75 + r() * 0.5)) {
    const q = Math.round(((t + 1) / 2) * N), env = envs[q];
    if (env < 0.3 && r() < 0.5) continue;
    const conif = kind === "conif" || (kind === "mixed" && r() < 0.5);
    crowns.push({
      x: crest[q][0] + (r() - 0.5) * 0.02, y: crest[q][1] + 0.012 + r() * 0.025, s: (0.055 + r() * 0.028) * (0.6 + 0.4 * env), conif,
      pal: conif ? CONIF[Math.floor(r() * CONIF.length)] : DECID[Math.floor(r() * (kind === "mixed" ? 5 : 4))],
    });
  }
  crowns.sort((p, q) => p.y - q.y);
  for (const c of crowns) crown(g, c.x, c.y, c.s, c.pal, c.conif, px);
}

/** A small tree crown with its base at (x, y), height ~s: a two-tone spire or a round lit ball, outlined. */
function crown(g, x, y, s, pal, conif, px) {
  if (conif) {
    const w2 = s * 0.42, tip = y - s * 1.45;
    poly(g, [[x, tip], [x + w2, y], [x - w2, y]]);
    g.strokeStyle = pal.deep;
    g.lineWidth = px * 1.4;
    g.stroke();
    const gr = g.createLinearGradient(x - w2, 0, x + w2, 0);
    gr.addColorStop(0, pal.light);
    gr.addColorStop(0.48, pal.mid);
    gr.addColorStop(0.52, pal.dark);
    gr.addColorStop(1, pal.deep);
    g.fillStyle = gr;
    g.fill();
    return;
  }
  const cr = s * 0.62, cy = y - cr * 0.9;
  g.beginPath();
  g.arc(x, cy, cr + px * 1.1, 0, TAU);
  g.fillStyle = pal.deep;
  g.fill();
  const gr = g.createRadialGradient(x - cr * 0.4, cy - cr * 0.45, cr * 0.05, x, cy, cr);
  gr.addColorStop(0, pal.hi);
  gr.addColorStop(0.45, pal.mid);
  gr.addColorStop(1, pal.dark);
  g.fillStyle = gr;
  g.beginPath();
  g.arc(x, cy, cr, 0, TAU);
  g.fill();
}

// --- small cover stamps -----------------------------------------------------------------------------------------

function paintTuft(g, upx, v, kind) {
  const r = rng(v * 97 + kind.length * 13 + 3);
  const px = 1 / upx;
  softShadow(g, 0.05, 0.005, 0.13, 0.035, 0.26);
  const n = 11;
  const tips = [];
  for (let k = 0; k < n; k++) {
    const bx = (r() - 0.5) * 0.13, lean = bx * 0.9 + (r() - 0.5) * 0.1, hh = 0.11 + r() * 0.1;
    const wd = Math.max(0.011, px * 1.3);
    g.beginPath();
    g.moveTo(bx - wd, 0);
    g.quadraticCurveTo(bx + lean * 0.25, -hh * 0.6, bx + lean, -hh);
    g.quadraticCurveTo(bx + lean * 0.25 + wd * 0.6, -hh * 0.55, bx + wd, 0);
    g.closePath();
    g.fillStyle = k < n * 0.4 ? "#3f5a22" : k < n * 0.75 ? "#6f9238" : "#a8c660";
    g.fill();
    tips.push([bx + lean, -hh]);
  }
  if (kind === "flowers") {
    const cols = ["#f4dc5c", "#fbf6ea", "#c79ade", "#f0a04a"];
    for (let k = 0; k < 4; k++) {
      const [tx, ty] = tips[n - 1 - k];
      g.fillStyle = cols[(v + k) % cols.length];
      g.beginPath();
      g.arc(tx, ty, Math.max(0.014, px * 1.4), 0, TAU);
      g.fill();
    }
  }
}

// Sage by its arg: plain grey-green, the sun-lands' dusty olive, the Wizard's Vale's silver-grey, and under the snow a
// grey bush with snow lying on its upper side. [rim, lit, mid, shade].
const SAGE = {
  "": ["rgba(48,52,28,.75)", "#d2d6a4", "#97a06d", "#5c6743"],
  olive: ["rgba(56,50,18,.75)", "#ddd391", "#a39a4f", "#655d2a"],
  silver: ["rgba(62,68,76,.5)", "#e2e6e7", "#aab2b5", "#69727a"],
  snow: ["rgba(46,50,46,.7)", "#b3b7aa", "#83897a", "#53584c"],
};

function paintSage(g, upx, v, arg = "") {
  const r = rng(v * 151 + 9);
  const px = 1 / upx;
  const [rim, lit, mid, dark] = SAGE[arg] || SAGE[""];
  const blobs = [];
  const n = 3 + Math.floor(r() * 2);
  for (let k = 0; k < n; k++) blobs.push([(r() - 0.5) * 0.18, -(r() * 0.04), 0.035 + r() * 0.025]);
  blobs.sort((p, q) => p[1] - q[1]);
  for (const [bx, by, br] of blobs) softShadow(g, bx + br * 0.8, by + 0.005, br * 1.4, br * 0.45, 0.28);
  for (const [bx, by, br] of blobs) {
    const cy = by - br * 0.8;
    g.beginPath();
    g.arc(bx, cy, br + px * 1.1, 0, TAU);
    g.fillStyle = rim;
    g.fill();
    const gr = g.createRadialGradient(bx - br * 0.4, cy - br * 0.45, br * 0.05, bx, cy, br);
    gr.addColorStop(0, lit);
    gr.addColorStop(0.45, mid);
    gr.addColorStop(1, dark);
    g.fillStyle = gr;
    g.beginPath();
    g.arc(bx, cy, br, 0, TAU);
    g.fill();
    if (arg === "snow") {
      // Snow lying on the bush: a white cap over its upper side, blue where it overhangs.
      g.fillStyle = "rgba(120,146,186,.55)";
      g.beginPath();
      g.ellipse(bx - br * 0.05, cy - br * 0.22, br * 0.95, br * 0.5, 0, Math.PI, TAU);
      g.fill();
      g.fillStyle = "#fbfdff";
      g.beginPath();
      g.ellipse(bx - br * 0.1, cy - br * 0.32, br * 0.9, br * 0.55, 0, Math.PI, TAU);
      g.fill();
    }
  }
}

function paintCactus(g, upx, v) {
  const r = rng(v * 173 + 21);
  const px = 1 / upx;
  const H = 0.2 + r() * 0.07, W = 0.04;
  softShadow(g, 0.07, 0.0, 0.12, 0.03, 0.3);
  const armL = r() < 0.8, armR = r() < 0.8;
  const ya = -H * (0.45 + r() * 0.15), yb = -H * (0.55 + r() * 0.15);
  const stems = [[[0, 0], [0, -H]]];
  if (armR) stems.push([[0, ya], [0.065, ya], [0.065, ya - 0.07]]);
  if (armL) stems.push([[0, yb], [-0.055, yb], [-0.055, yb - 0.055]]);
  const strokeAll = (width, style) => {
    g.strokeStyle = style;
    g.lineWidth = width;
    for (const s of stems) {
      g.beginPath();
      s.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.stroke();
    }
  };
  strokeAll(W + px * 2.2, "#1f3518");
  const gr = g.createLinearGradient(-0.08, 0, 0.09, 0);
  gr.addColorStop(0, "#9cc777");
  gr.addColorStop(0.5, "#5f8f46");
  gr.addColorStop(1, "#365a2b");
  strokeAll(W, gr);
  g.save();
  g.translate(-W * 0.22, 0);
  strokeAll(Math.max(W * 0.18, px), "rgba(210,240,170,.6)");
  g.restore();
}

// Boulders by their arg: plain brown-grey, the sun-lands' red sandstone, the stone's granite (grey, flecked up close).
// [rim, body, lit facet].
const BOULDERS = {
  "": ["rgba(35,28,22,.8)", "#71675a", "#b9ad99"],
  red: ["rgba(56,22,10,.82)", "#8d4a2c", "#d48a5c"],
  granite: ["rgba(28,29,33,.82)", "#76777a", "#cbcac4"],
};

function paintRocks(g, upx, v, arg = "") {
  const r = rng(v * 199 + 31);
  const px = 1 / upx;
  const [rim, body, lit] = BOULDERS[arg] || BOULDERS[""];
  const n = 2 + Math.floor(r() * 2);
  const rocks = [];
  for (let k = 0; k < n; k++) rocks.push([(r() - 0.5) * 0.2, -r() * 0.04, 0.04 + r() * 0.04]);
  rocks.sort((p, q) => p[1] - q[1]);
  for (const [bx, by, br] of rocks) softShadow(g, bx + br * 0.7, by + 0.005, br * 1.4, br * 0.4, 0.3);
  for (const [bx, by, br] of rocks) {
    const pts = [];
    for (let k = 0; k < 7; k++) {
      const a = Math.PI + (k / 6) * Math.PI;
      const f = 0.8 + r() * 0.35;
      pts.push([bx + Math.cos(a) * br * f, by + Math.min(0, Math.sin(a) * br * 1.1 * f)]);
    }
    poly(g, pts);
    g.strokeStyle = rim;
    g.lineWidth = px * 2;
    g.stroke();
    g.fillStyle = body;
    g.fill();
    g.save();
    g.clip();
    poly(g, [[bx - br * 1.2, by - br * 1.3], [bx + br * 0.25, by - br * 1.3], [bx - br * 0.1, by - br * 0.3], [bx - br * 1.2, by - br * 0.1]]);
    g.fillStyle = lit;
    g.fill();
    if (arg === "granite" && upx * br > 3) {
      // The granite's dark mica flecks, from 3 device px across.
      g.fillStyle = "rgba(30,30,34,.55)";
      for (let k = 0; k < 5; k++) {
        const a = Math.PI * (1.1 + (((v + k) * 0.37) % 0.8)), d = br * (0.25 + ((k * 0.53) % 0.6));
        g.fillRect(bx + Math.cos(a) * d, by + Math.sin(a) * d * 0.8, px, px);
      }
    }
    g.restore();
  }
}

// Dunes by their arg: sand, or the ash-lands' grey ash. [back lit, back shade, slip face top, slip face foot, crest,
// ripples].
const DUNES = {
  "": ["#f2e1b0", "#d3b37a", "#a27c4a", "#c29d66", "rgba(255,250,228,.8)", "rgba(160,120,70,.35)"],
  ash: ["#cfcbc4", "#98938c", "#4a4642", "#6b6661", "rgba(240,238,234,.8)", "rgba(58,54,50,.35)"],
};

function paintDune(g, upx, v, arg = "") {
  const r = rng(v * 223 + 7);
  const px = 1 / upx;
  const [lit, back, slipTop, slipFoot, crest, ripple] = DUNES[arg] || DUNES[""];
  const w = 0.32 + r() * 0.08, h = 0.1 + r() * 0.04, cx = (r() - 0.5) * 0.08;
  softShadow(g, 0.1, 0.03, w * 1.1, 0.05, 0.18);
  const body = new Path2D();
  body.moveTo(-w, 0.02);
  body.quadraticCurveTo(cx - w * 0.4, -h * 1.1, cx + 0.04, -h);
  body.quadraticCurveTo(cx + w * 0.5, -h * 0.6, w, 0.03);
  body.quadraticCurveTo(0, 0.07, -w, 0.02);
  let gr = g.createLinearGradient(-w, -h, w * 0.3, 0.05);
  gr.addColorStop(0, lit);
  gr.addColorStop(1, back);
  g.fillStyle = gr;
  g.fill(body);
  // Slip face in shade.
  const slip = new Path2D();
  slip.moveTo(cx + 0.04, -h);
  slip.quadraticCurveTo(cx + w * 0.5, -h * 0.6, w, 0.03);
  slip.quadraticCurveTo(cx + w * 0.35, 0.02, cx + 0.1, -h * 0.25);
  slip.closePath();
  gr = g.createLinearGradient(cx, -h, w, 0);
  gr.addColorStop(0, slipTop);
  gr.addColorStop(1, slipFoot);
  g.fillStyle = gr;
  g.fill(slip);
  g.beginPath();
  g.moveTo(-w * 0.6, -h * 0.55);
  g.quadraticCurveTo(cx - w * 0.3, -h * 1.05, cx + 0.04, -h);
  g.quadraticCurveTo(cx + w * 0.5, -h * 0.6, w * 0.9, 0.02);
  g.strokeStyle = crest;
  g.lineWidth = Math.max(px * 1.2, 0.01);
  g.stroke();
  if (upx > 40) {
    g.strokeStyle = ripple;
    g.lineWidth = px;
    for (let k = 1; k <= 3; k++) {
      g.beginPath();
      g.moveTo(-w * 0.8 + k * 0.08, 0.01 - k * 0.012);
      g.quadraticCurveTo(-w * 0.4 + k * 0.05, -h * 0.4 - k * 0.01, cx - 0.05 + k * 0.02, -h * 0.5);
      g.stroke();
    }
  }
}

// --- farm buildings ------------------------------------------------------------------------------------------------

/**
 * A farmstead: a silo, a red barn with its gable to the viewer, and a yard tree. arg "snow": snow on the roofs and the
 * silo's dome, the yard tree bare; "ash": the yard tree a dead snag; otherwise a leafy one.
 */
function paintBarn(g, upx, v, arg = "") {
  const px = 1 / upx;
  const snow = arg === "snow";
  const roofs = ["#4b4a4f", "#5a3b2e", "#3f4b57", "#6b6a66"];
  softShadow(g, 0.1, 0.01, 0.28, 0.07, 0.34);
  // Silo behind.
  const sx = -0.2, sw = 0.055, sh = 0.24;
  let gr = g.createLinearGradient(sx - sw, 0, sx + sw, 0);
  gr.addColorStop(0, "#f2f0e8");
  gr.addColorStop(0.5, "#c9c7bd");
  gr.addColorStop(1, "#86857e");
  g.fillStyle = gr;
  g.fillRect(sx - sw, -0.02 - sh, sw * 2, sh);
  g.beginPath();
  g.ellipse(sx, -0.02 - sh, sw, sw * 0.9, 0, Math.PI, 0);
  g.fillStyle = snow ? "#f6f9fc" : "#9aa7b3";
  g.fill();
  g.strokeStyle = "rgba(40,40,40,.6)";
  g.lineWidth = px;
  g.strokeRect(sx - sw, -0.02 - sh, sw * 2, sh);
  // Barn: gable end facing the viewer (lit), long side going back to the right (shade), roof on top.
  const d = [0.15, -0.06];
  const A = [-0.13, 0], B = [0.03, 0], Cc = [0.03, -0.12], P = [-0.05, -0.2], D = [-0.13, -0.12];
  const add = (p) => [p[0] + d[0], p[1] + d[1]];
  const outline = (pts) => {
    poly(g, pts);
    g.strokeStyle = "rgba(30,14,8,.85)";
    g.lineWidth = px * 1.6;
    g.stroke();
  };
  outline([B, add(B), add(Cc), Cc]);
  g.fillStyle = "#7e2a1f";
  g.fill();
  outline([Cc, P, add(P), add(Cc)]);
  if (snow) {
    // Snow on the roof: white, a little blue toward the eaves, which it overhangs.
    gr = g.createLinearGradient(P[0], P[1], Cc[0] + d[0], Cc[1] + d[1]);
    gr.addColorStop(0, "#ffffff");
    gr.addColorStop(1, "#cbd7e6");
    g.fillStyle = gr;
  } else g.fillStyle = roofs[v % roofs.length];
  g.fill();
  gr = g.createLinearGradient(-0.13, -0.2, 0.03, 0);
  gr.addColorStop(0, "#d0563c");
  gr.addColorStop(1, "#a63a28");
  outline([A, B, Cc, P, D]);
  g.fillStyle = gr;
  g.fill();
  if (upx > 40) {
    g.strokeStyle = "rgba(255,245,230,.85)";
    g.lineWidth = Math.max(px, 0.008);
    g.strokeRect(-0.085, -0.075, 0.07, 0.075);
    g.beginPath();
    g.moveTo(-0.085, -0.075); g.lineTo(-0.015, 0);
    g.moveTo(-0.015, -0.075); g.lineTo(-0.085, 0);
    g.moveTo(D[0], D[1]); g.lineTo(P[0], P[1]); g.lineTo(Cc[0], Cc[1]);
    g.stroke();
  }
  if (snow) {
    // The snow's edge along the gable, and a drift banked at the barn's foot.
    g.strokeStyle = "#f8fbfe";
    g.lineWidth = Math.max(px * 1.4, 0.012);
    g.beginPath();
    g.moveTo(D[0] - 0.004, D[1] + 0.004);
    g.lineTo(P[0], P[1] - 0.004);
    g.lineTo(Cc[0] + 0.004, Cc[1] + 0.004);
    g.stroke();
    g.fillStyle = "rgba(244,248,252,.9)";
    g.beginPath();
    g.ellipse(-0.05, 0.004, 0.11, 0.018, 0, Math.PI, 0);
    g.fill();
  }
  const r = rng(v * 59 + 13); // the yard tree's own draws (bare and dead trees take theirs from it)
  if (snow) bareTree(g, 0.22, 0.03, 0.2, r, px);
  else if (arg === "ash") snagTree(g, 0.22, 0.03, 0.2, false, r, px);
  else decidTree(g, 0.22, 0.03, 0.2, DECID[v % 3], px);
}

// --- ground sprites (whole hex) -------------------------------------------------------------------------------------

/** A centre-pivot circle (High Plains irrigation) laid over the field patchwork: a green or ripening disc with
 *  wheel tracks and the sprinkler arm, a soft dark rim where it meets the surrounding dry corners. */
function paintPivot(g, upx, v) {
  const r = rng(v * 557 + 19);
  const px = 1 / upx;
  const pr = 0.3;
  const ripe = v % 3 === 2;
  g.beginPath();
  g.arc(0.012, 0.012, pr + Math.max(px, 0.008), 0, TAU);
  g.fillStyle = "rgba(60,48,20,.35)";
  g.fill();
  const gr = g.createRadialGradient(-pr * 0.35, -pr * 0.35, pr * 0.05, 0, 0, pr);
  gr.addColorStop(0, ripe ? "#e6cd72" : "#a8cc5e");
  gr.addColorStop(1, ripe ? "#c19c45" : "#5f8f35");
  g.fillStyle = gr;
  g.beginPath();
  g.arc(0, 0, pr, 0, TAU);
  g.fill();
  if (upx * pr > 10) {
    g.strokeStyle = ripe ? "rgba(110,80,20,.3)" : "rgba(30,60,10,.3)";
    g.lineWidth = Math.max(px, 0.005);
    for (const f of [0.3, 0.52, 0.74, 0.92]) {
      g.beginPath();
      g.arc(0, 0, pr * f, 0, TAU);
      g.stroke();
    }
    const a = r() * TAU;
    g.strokeStyle = "rgba(245,245,235,.75)";
    g.lineWidth = Math.max(px * 1.2, 0.007);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(Math.cos(a) * pr, Math.sin(a) * pr);
    g.stroke();
  }
  g.strokeStyle = "rgba(255,250,215,.3)";
  g.lineWidth = Math.max(px, 0.006);
  g.beginPath();
  g.arc(0, 0, pr, Math.PI * 0.9, Math.PI * 1.6);
  g.stroke();
}

/** Meadow underlay for grassland up close: dense grass strokes in mixed greens and straw, wildflower patches
 *  ("c" = close zoom only) and a few stones. Hex-clipped; strokes are short so the clip edge never shows. */
function paintMeadow(g, upx, v, kind) {
  const r = rng(v * 811 + 23);
  const px = 1 / upx;
  hexClip(g, 0.97);
  for (let k = 0; k < 6; k++) {
    blobPath(g, (r() - 0.5) * 1.4, (r() - 0.5) * 1.5, 0.18 + r() * 0.16, 0.1 + r() * 0.08, r);
    g.fillStyle = k % 2 ? "rgba(214,206,120,.16)" : "rgba(60,90,30,.14)";
    g.fill();
  }
  const cols = ["rgba(60,92,30,.5)", "rgba(110,146,52,.5)", "rgba(176,196,96,.55)", "rgba(206,196,128,.5)"];
  g.lineWidth = Math.max(px * 1.1, 0.008);
  const n = Math.round(Math.min(420, upx * 2.2));
  for (let k = 0; k < n; k++) {
    const x = (r() - 0.5) * 1.8, y = (r() - 0.5) * 2, len = 0.025 + r() * 0.035, lean = (r() - 0.6) * 0.5;
    g.strokeStyle = cols[k % cols.length];
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.sin(lean) * len, y - Math.cos(lean) * len);
    g.stroke();
  }
  if (kind === "c") {
    const flowers = ["#f4dc5c", "#fbf6ea", "#c79ade", "#f0a04a", "#e86a5a"];
    for (let p = 0; p < 3; p++) {
      const cx = (r() - 0.5) * 1.1, cy = (r() - 0.5) * 1.2, col = flowers[Math.floor(r() * flowers.length)];
      for (let k = 0; k < 9; k++) {
        const fx = cx + (r() - 0.5) * 0.2, fy = cy + (r() - 0.5) * 0.12;
        g.fillStyle = col;
        g.beginPath();
        g.arc(fx, fy, Math.max(px * 1.2, 0.01), 0, TAU);
        g.fill();
      }
    }
  }
  for (let k = 0, m = 1 + Math.floor(r() * 3); k < m; k++) {
    const x = (r() - 0.5) * 1.1, y = (r() - 0.5) * 1.2, br = 0.02 + r() * 0.015;
    softShadow(g, x + br * 0.6, y + br * 0.2, br * 1.5, br * 0.5, 0.3);
    g.fillStyle = "#8d877a";
    g.beginPath();
    g.ellipse(x, y - br * 0.3, br, br * 0.7, 0, 0, TAU);
    g.fill();
    g.fillStyle = "rgba(235,230,215,.7)";
    g.beginPath();
    g.ellipse(x - br * 0.3, y - br * 0.55, br * 0.45, br * 0.3, 0, 0, TAU);
    g.fill();
  }
}

function paintPasture(g, upx, v) {
  const r = rng(v * 389 + 17);
  const px = 1 / upx;
  hexClip(g, 0.94);
  const greens = ["rgba(176,204,104,.5)", "rgba(138,176,82,.5)", "rgba(196,210,120,.45)", "rgba(120,160,72,.45)"];
  g.fillStyle = greens[v % 4];
  g.fillRect(-1, -1.1, 2, 2.2);
  const lines = [];
  for (let k = 0; k < 2; k++) {
    const a = r() * Math.PI, ox = (r() - 0.5) * 0.5, oy = (r() - 0.5) * 0.5;
    lines.push({ a, ox, oy, dx: Math.cos(a), dy: Math.sin(a) });
  }
  // Half-plane patches in other greens, one of them mown in stripes.
  lines.forEach((L, k) => {
    const nx = -L.dy, ny = L.dx;
    poly(g, [[L.ox - L.dx * 3, L.oy - L.dy * 3], [L.ox + L.dx * 3, L.oy + L.dy * 3], [L.ox + L.dx * 3 + nx * 3, L.oy + L.dy * 3 + ny * 3], [L.ox - L.dx * 3 + nx * 3, L.oy - L.dy * 3 + ny * 3]]);
    g.fillStyle = greens[(v + k + 1) % 4];
    g.fill();
    if (k === 0) {
      g.save();
      g.clip();
      g.strokeStyle = "rgba(255,255,220,.1)";
      g.lineWidth = 0.05;
      for (let t = -1.4; t < 1.4; t += 0.1) {
        g.beginPath();
        g.moveTo(L.ox + nx * t - L.dx * 2, L.oy + ny * t - L.dy * 2);
        g.lineTo(L.ox + nx * t + L.dx * 2, L.oy + ny * t + L.dy * 2);
        g.stroke();
      }
      g.restore();
    }
  });
  // A hedgerow (a soft continuous tree line) along the first line, a fence along the second.
  const along = (L, step, fn) => {
    for (let t = -1.2; t <= 1.2; t += step) {
      const x = L.ox + L.dx * t, y = L.oy + L.dy * t;
      if (Math.hypot(x, y * 1.1) < 0.84) fn(x, y);
    }
  };
  const hedge = [];
  along(lines[0], 0.04, (x, y) => hedge.push([x, y]));
  if (hedge.length > 2) treeLine(g, hedge, 0.032, px, r);
  if (upx > 28) {
    const L = lines[1];
    g.strokeStyle = "rgba(110,80,45,.75)";
    g.lineWidth = Math.max(px, 0.007);
    g.beginPath();
    g.moveTo(L.ox - L.dx * 1.2, L.oy - L.dy * 1.2 - 0.025);
    g.lineTo(L.ox + L.dx * 1.2, L.oy + L.dy * 1.2 - 0.025);
    g.stroke();
    along(L, 0.08, (x, y) => {
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x, y - 0.04);
      g.stroke();
    });
  }
  // Hay bales or a few grazing cattle.
  const pts = [];
  for (let k = 0; k < 4; k++) pts.push([(r() - 0.5) * 1.0, (r() - 0.5) * 0.9]);
  pts.sort((p, q) => p[1] - q[1]);
  for (const [x, y] of pts) {
    if (v % 2) {
      softShadow(g, x + 0.03, y + 0.005, 0.05, 0.015, 0.3);
      g.beginPath();
      g.arc(x, y - 0.025, 0.028, 0, TAU);
      g.fillStyle = "#d9c27c";
      g.fill();
      g.strokeStyle = "rgba(120,90,40,.7)";
      g.lineWidth = Math.max(px, 0.005);
      g.stroke();
      g.beginPath();
      g.arc(x, y - 0.025, 0.013, 0, TAU);
      g.stroke();
    } else if (upx > 36) {
      const c = ["#f2ede2", "#3b2f25", "#8a5a34", "#2a2420"][Math.floor(r() * 4)];
      softShadow(g, x + 0.02, y + 0.004, 0.04, 0.012, 0.3);
      g.fillStyle = c;
      g.beginPath();
      g.ellipse(x, y - 0.018, 0.03, 0.016, 0, 0, TAU);
      g.fill();
      g.beginPath();
      g.ellipse(x - 0.032, y - 0.026, 0.011, 0.009, 0, 0, TAU);
      g.fill();
      g.strokeStyle = "rgba(20,15,10,.6)";
      g.lineWidth = px * 0.8;
      g.stroke();
    }
  }
  // Feather the patch out toward the hex edge, so neighbouring pastures blend instead of showing the grid.
  g.globalCompositeOperation = "destination-in";
  const fe = g.createRadialGradient(0, 0, 0.5, 0, 0, 0.98);
  fe.addColorStop(0, "rgba(0,0,0,1)");
  fe.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = fe;
  g.fillRect(-1, -1.1, 2, 2.2);
  g.globalCompositeOperation = "source-over";
}

function paintMarsh(g, upx, v) {
  const r = rng(v * 211 + 41);
  const px = 1 / upx;
  hexClip(g, 0.94);
  // Boggy vegetation mottling.
  for (let k = 0; k < 7; k++) {
    blobPath(g, (r() - 0.5) * 1.3, (r() - 0.5) * 1.4, 0.16 + r() * 0.12, 0.1 + r() * 0.08, r);
    g.fillStyle = k % 2 ? "rgba(30,64,34,.28)" : "rgba(140,170,90,.22)";
    g.fill();
  }
  // Pools: dark water with a shallow rim and sky glints.
  const pools = [];
  const n = 3 + Math.floor(r() * 3);
  for (let k = 0; k < n; k++) pools.push([(r() - 0.5) * 1.05, (r() - 0.5) * 1.1, 0.1 + r() * 0.12, 0.05 + r() * 0.05]);
  for (const [x, y, rx, ry] of pools) {
    const seed = Math.floor(r() * 1e6);
    const shape = () => blobPath(g, x, y, rx, ry, rng(seed), 10, 0.35);
    shape();
    g.strokeStyle = "rgba(124,150,96,.55)";
    g.lineWidth = Math.max(px * 2.5, 0.025);
    g.stroke();
    const gr = g.createLinearGradient(0, y - ry, 0, y + ry);
    gr.addColorStop(0, "#2c6170");
    gr.addColorStop(1, "#4a8c98");
    g.fillStyle = gr;
    g.fill();
    g.strokeStyle = "rgba(25,45,28,.6)";
    g.lineWidth = Math.max(px, 0.008);
    g.stroke();
    g.strokeStyle = "rgba(235,250,255,.75)";
    g.lineWidth = Math.max(px * 1.1, 0.01);
    g.beginPath();
    g.moveTo(x - rx * 0.5, y - ry * 0.25);
    g.lineTo(x - rx * 0.15, y - ry * 0.25);
    g.moveTo(x + rx * 0.05, y + ry * 0.15);
    g.lineTo(x + rx * 0.25, y + ry * 0.15);
    g.stroke();
    if (upx > 40) {
      g.fillStyle = "#6f9a48";
      for (let k = 0; k < 3; k++) {
        g.beginPath();
        g.arc(x + (r() - 0.5) * rx, y + (r() - 0.3) * ry * 0.8, 0.014, 0.4, TAU);
        g.fill();
      }
    }
  }
  // Reed and cattail clumps along the pool edges.
  const clumps = pools.flatMap(([x, y, rx, ry]) => [[x - rx * 0.9, y + ry * 0.6], [x + rx * 0.8, y + ry * 0.9]]);
  clumps.sort((p, q) => p[1] - q[1]);
  for (const [cx, cy] of clumps) {
    const m = 6 + Math.floor(r() * 4);
    const lw = Math.max(px * 1.1, 0.009);
    for (let k = 0; k < m; k++) {
      const bx = cx + (r() - 0.5) * 0.08, hh = 0.09 + r() * 0.09, lean = (r() - 0.5) * 0.05;
      g.strokeStyle = k % 3 ? "#5c7a36" : "#3c5626";
      g.lineWidth = lw;
      g.beginPath();
      g.moveTo(bx, cy);
      g.quadraticCurveTo(bx + lean * 0.3, cy - hh * 0.6, bx + lean, cy - hh);
      g.stroke();
      if (upx > 34 && k % 3 === 0) {
        g.fillStyle = "#6b4528";
        g.beginPath();
        g.ellipse(bx + lean * 0.9, cy - hh * 0.92, lw * 1.2, Math.max(0.022, px * 2.5), 0, 0, TAU);
        g.fill();
      }
    }
  }
}

function paintIce(g, upx, v) {
  const r = rng(v * 541 + 3);
  const px = 1 / upx;
  hexClip(g, 0.94);
  for (let k = 0; k < 7; k++) {
    const x = (r() - 0.5) * 1.4, y = (r() - 0.5) * 1.6, w = 0.25 + r() * 0.25;
    g.beginPath();
    g.moveTo(x - w, y);
    g.quadraticCurveTo(x, y - 0.08, x + w, y);
    g.strokeStyle = "rgba(255,255,255,.75)";
    g.lineWidth = Math.max(px * 1.5, 0.014);
    g.stroke();
    g.beginPath();
    g.moveTo(x - w * 0.9, y + 0.02);
    g.quadraticCurveTo(x, y - 0.05, x + w * 0.9, y + 0.02);
    g.strokeStyle = "rgba(110,145,190,.35)";
    g.lineWidth = Math.max(px * 1.5, 0.016);
    g.stroke();
  }
  for (let k = 0; k < 3; k++) {
    let x = (r() - 0.5) * 1.2, y = (r() - 0.5) * 1.2;
    const pts = [[x, y]];
    for (let n = 0; n < 4; n++) pts.push([(x += 0.08 + r() * 0.06), (y += (r() - 0.5) * 0.1)]);
    for (const [col, off] of [["rgba(255,255,255,.8)", -px], ["rgba(60,95,140,.6)", 0]]) {
      g.beginPath();
      pts.forEach(([px2, py2], n) => (n ? g.lineTo(px2, py2 + off) : g.moveTo(px2, py2 + off)));
      g.strokeStyle = col;
      g.lineWidth = Math.max(px, 0.01);
      g.stroke();
    }
  }
  if (upx > 40) {
    g.fillStyle = "rgba(255,255,255,.95)";
    for (let k = 0; k < 6; k++) {
      const x = (r() - 0.5) * 1.3, y = (r() - 0.5) * 1.5, s = 0.02 + r() * 0.015;
      poly(g, [[x, y - s], [x + s * 0.25, y - s * 0.25], [x + s, y], [x + s * 0.25, y + s * 0.25], [x, y + s], [x - s * 0.25, y + s * 0.25], [x - s, y], [x - s * 0.25, y - s * 0.25]]);
      g.fill();
    }
  }
}

function paintCracks(g, upx, v) {
  const r = rng(v * 467 + 13);
  const px = 1 / upx;
  hexClip(g, 0.92);
  const gr = g.createRadialGradient(-0.2, -0.2, 0.05, 0, 0, 0.9);
  gr.addColorStop(0, "rgba(255,250,236,.22)");
  gr.addColorStop(1, "rgba(255,250,236,0)");
  g.fillStyle = gr;
  g.fillRect(-1, -1.1, 2, 2.2);
  const walk = (x, y, a, n, depth) => {
    const pts = [[x, y]];
    for (let k = 0; k < n; k++) {
      a += (r() - 0.5) * 1.1;
      pts.push([(x += Math.cos(a) * 0.09), (y += Math.sin(a) * 0.09)]);
      if (depth < 2 && r() < 0.25) walk(x, y, a + (r() < 0.5 ? 1.2 : -1.2), 3, depth + 1);
    }
    for (const [col, off] of [["rgba(255,250,235,.3)", px], ["rgba(80,64,48,.4)", 0]]) {
      g.beginPath();
      pts.forEach(([px2, py2], k) => (k ? g.lineTo(px2 + off, py2 + off) : g.moveTo(px2 + off, py2 + off)));
      g.strokeStyle = col;
      g.lineWidth = Math.max(px, 0.008);
      g.stroke();
    }
  };
  for (let k = 0; k < 5; k++) walk((r() - 0.5) * 1.4, (r() - 0.5) * 1.6, r() * TAU, 7, 0);
}
