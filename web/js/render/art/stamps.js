// Stamps of the open lands (the Shire, the Mark, the downs and the Wild) and of the hard lands (the ash-lands, the salt
// marsh, the snow, the stone, the white stone and the Wizard's Vale), and the painting helpers they share with
// terrain.js. terrain.js registers STAMPS in its SPRITES and plans where each stamp goes (planCell and its helpers); this
// module only paints. It is pure: it imports theme.js, color.js and sprites.js's rng and touches no DOM at module level,
// so node can import it.
//
// A painter has terrain.js's sprite signature paint(g, upx, v, arg): g is set to R units (1 unit = the hex radius; the
// anchor (0, 0) is the base line of an upright stamp, the hex centre of a ground one), px = 1 / upx is one device
// pixel and v the variant. The light comes from the upper left. Every shape is drawn from rng(v) before any detail that
// depends on the size, so a variant keeps its layout at every zoom; outlines, furrows, eyes and lichen come as the
// sprite's pixel size allows. Like the barns and pivots, these stamps are drawn larger than life, so they read at the
// tiers they are planned for.
//
//   STAMPS = {name: {box, paint}}, box in R units around the anchor:
//     hedges    ground   the Shire's hedged plots over a hex: the hedged field tile's small fields (terrain.js
//                        paintHedgedTile; its crops, plot sizes and hedgerows), turned to the variant's own direction,
//                        with a few plots left open to the ground below; every edge a hedgerow; feathered at the rim
//     herd      upright  3-7 horses grazing, standing or walking, a body 0.2 R long (about 0.3 R nose to tail, 0.3 R
//                        to the ears): bay, chestnut, grey and dun; no riders
//     seagrass  upright  the Mark's long grass: a swath of golden blades bowed toward the north-east by the wind
//     stones    upright  3-5 grey standing stones, 0.13-0.27 R tall, in a short row or a ring, inked like the relief
//     barrow    upright  a grassy dome with a capstone on its crown, inked like the hills; landscape, no door
//     tussock   upright  a coarse clump of tawny grass, its outer blades arching over
//     thicket   upright  3-5 dark, low, lumpy bushes run together
//     ashscrub  upright  a dead, leafless bush of charcoal stems, about 0.24 R across, its twig tips bleached
//     slag      upright  a heap of dark clinker, 0.26 R across, with a smaller one beside it, a few lumps dull rust
//     ashpan    ground   a pale grey playa of ash crazed into polygons, cinders strewn on it; feathered at the rim
//     cinder    upright  a small black cinder cone, 0.45 R across and 0.14 R high, inked, its crater rimmed in rust;
//                        no fire, glow or smoke
//     saltpan   ground   a white crust of salt polygons over the hex, dried stains and a dark brine pool
//     reeds     upright  2-4 tufts of bleached dead reeds, 0.3 R across, some snapped, a few seed heads
//     drift     upright  a wind drift 0.45 R long, its long back white, its short lee in blue shade, often a second
//     frozen    ground   the snow's marsh: drifted snow, pools of pale ice with snow rims, dead reeds by them
//     tor       upright  2-3 side-by-side stacks of jointed granite slabs, about 0.32 R across
//     outcrop   upright  a white limestone crag 0.32 R across, ragged and fissured, with white scree below
//     cairns    upright  a low ring of 6-9 piles of dark slate stones, about 0.3 R across
//   The hard lands' rust (RUST) is a dull brown, never an ember's orange, and their snow's shadow is blue (SNOW_SHADE).
//
//   Shared with terrain.js: softShadow, hexClip, poly, blobPath, pickWeighted, treeLine and treeBands (tree lines),
//   GREEN_TREES (a tree line's colours), and HEDGED_CROPS and HEDGED_W (the Shire's crops and their weights).
import { COLOR } from "../../theme.js";
import { css, mix, shade, parseHex } from "../../color.js";
import { rng } from "./sprites.js";

const TAU = Math.PI * 2;
const C = parseHex;
const INK = C(COLOR.ironGall);

// --- painting helpers (terrain.js uses them too) -------------------------------------------------------------------

/** A soft elliptical shadow on the ground, centred at (x, y), rx by ry, opacity a at its middle. */
export function softShadow(g, x, y, rx, ry, a) {
  g.save();
  g.translate(x, y);
  g.scale(1, ry / rx);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx);
  gr.addColorStop(0, `rgba(12,16,6,${a})`);
  gr.addColorStop(0.55, `rgba(12,16,6,${a * 0.55})`);
  gr.addColorStop(1, "rgba(12,16,6,0)");
  g.fillStyle = gr;
  g.beginPath();
  g.arc(0, 0, rx, 0, TAU);
  g.fill();
  g.restore();
}

/** Clip to the hex (pointy-top) of radius f around the origin. */
export function hexClip(g, f) {
  g.beginPath();
  for (let k = 0; k < 6; k++) {
    const a = ((60 * k - 30) * Math.PI) / 180;
    k ? g.lineTo(Math.cos(a) * f, Math.sin(a) * f) : g.moveTo(Math.cos(a) * f, Math.sin(a) * f);
  }
  g.closePath();
  g.clip();
}

export function poly(g, pts) {
  g.beginPath();
  pts.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
}

/** A smooth irregular closed blob (quadratic curves through edge midpoints). */
export function blobPath(g, x, y, rx, ry, r, n = 9, wob = 0.3) {
  const pts = [];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU, f = 1 - wob / 2 + r() * wob;
    pts.push([x + Math.cos(a) * rx * f, y + Math.sin(a) * ry * f]);
  }
  g.beginPath();
  const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  const m0 = mid(pts[n - 1], pts[0]);
  g.moveTo(m0[0], m0[1]);
  for (let k = 0; k < n; k++) {
    const p = pts[k], m = mid(p, pts[(k + 1) % n]);
    g.quadraticCurveTo(p[0], p[1], m[0], m[1]);
  }
  g.closePath();
}

/** An index into `weights`, drawn from r() with those weights. */
export function pickWeighted(r, weights) {
  let t = r() * weights.reduce((p, q) => p + q, 0);
  for (let k = 0; k < weights.length; k++) if ((t -= weights[k]) <= 0) return k;
  return weights.length - 1;
}

// A tree line's colours: its shadow, its dark mass, the crowns, their lit sides and glints (terrain.js has the snowy
// ones).
export const GREEN_TREES = { shadow: "rgba(20,30,10,.25)", base: "#2b4520", crown: "#3a5e27", lit: "#6a9440", glint: "rgba(176,206,112,.7)" };

/**
 * A soft, continuous line of tree crowns along a polyline (hedgerow / windbreak), lit from the upper left.
 * cr = crown radius (in the caller's units); the line casts a shadow down-right. pal: GREEN_TREES or another palette.
 */
export function treeLine(g, pts, cr, px, r, pal = GREEN_TREES) {
  const stroke = (dx, dy, col, lw) => {
    g.beginPath();
    pts.forEach(([x, y], k) => (k ? g.lineTo(x + dx, y + dy) : g.moveTo(x + dx, y + dy)));
    g.strokeStyle = col;
    g.lineWidth = lw;
    g.stroke();
  };
  stroke(cr * 0.9, cr * 0.6, pal.shadow, cr * 2.4);
  stroke(0, -cr * 0.5, pal.base, cr * 1.9);
  // Overlapping crowns (spacing < radius) so the line reads as one soft mass with a bumpy top.
  const crowns = [];
  let acc = 0;
  for (let k = 1; k < pts.length; k++) {
    const [x0, y0] = pts[k - 1], [x1, y1] = pts[k];
    const d = Math.hypot(x1 - x0, y1 - y0);
    for (; acc < d; acc += cr * (0.55 + r() * 0.35)) {
      const t = acc / d;
      crowns.push([x0 + (x1 - x0) * t + (r() - 0.5) * cr * 0.3, y0 + (y1 - y0) * t + (r() - 0.5) * cr * 0.3, cr * (0.8 + r() * 0.4)]);
    }
    acc -= d;
  }
  // Each pass fills all its crowns as one path: they share one colour, so this paints the pixels crown-by-crown fills
  // would (but for anti-aliasing where crowns overlap), at a fraction of the cost of a hedgerow on every lane.
  const pass = (fill, ox, oy, f) => {
    g.fillStyle = fill;
    g.beginPath();
    for (const [x, y, rr] of crowns) {
      g.moveTo(x + rr * (ox + f), y + rr * oy);
      g.arc(x + rr * ox, y + rr * oy, rr * f, 0, TAU);
    }
    g.fill();
  };
  pass(pal.crown, 0, -0.7, 1);
  if (cr / px < 1.5) return;
  pass(pal.lit, -0.28, -1.0, 0.6);
  if (cr / px < 3) return;
  pass(pal.glint, -0.42, -1.15, 0.26);
}

/**
 * Tree lines along polylines drawn together as treeLine's shadow, dark mass and a band of crowns: what a treeLine
 * looks like where its single crowns are under a device pixel and cannot be told apart, at a fraction of the cost.
 */
export function treeBands(g, lines, cr, px, pal) {
  const lw = Math.max(cr * 1.9, px * 0.6);
  const band = (dx, dy, col, w) => {
    g.beginPath();
    for (const pts of lines) pts.forEach(([x, y], k) => (k ? g.lineTo(x + dx, y + dy) : g.moveTo(x + dx, y + dy)));
    g.strokeStyle = col;
    g.lineWidth = w;
    g.stroke();
  };
  band(cr * 0.9, cr * 0.6, pal.shadow, lw * 1.25);
  band(0, -cr * 0.5, pal.base, lw);
  if (cr / px >= 0.4) band(0, -cr * 0.7, pal.crown, cr * 1.4);
}

// The Shire's hedged fields: crops in greens and golds, and a few pastures (true). terrain.js paints its hedged field
// tile with them; the hedges stamp paints its plots with them.
export const HEDGED_CROPS = [
  ["#86a84a", 3], ["#9cbc56", 2.2], ["#74983e", 1.6], ["#b5c45e", 1.2],
  ["#d4b650", 2.2], ["#e2c870", 1.3], ["#c8a446", 1],
  ["#a6c66c", 1.4, true],
].map(([c, wgt, pasture]) => [C(c), wgt, !!pasture]);
export const HEDGED_W = HEDGED_CROPS.map((c) => c[1]);

// --- the Shire: hedged plots ------------------------------------------------------------------------------------

// The hedged field tile's measures on the shipped 25 km hex: plots 6-14 km a side (0.24 + up to 0.32 R), hedgerow
// crowns 0.32 km (0.013 R) in radius.
const PLOT = [0.24, 0.32], HEDGE_R = 0.013;

/**
 * The Shire's small hedged plots over a hex (ground; anchor the hex centre): columns of fields cut by cross-lanes that
 * slant a little, as the hedged field tile lays them, turned to a direction of the variant's own. Crops and pastures
 * in the tile's colours, and about one plot in eight left open, so the woods or the grass below show. Every edge is a
 * hedgerow: treeBands until a crown is a device pixel across, then treeLine, as the tile draws them. From 40 device px
 * per R the crops are furrowed and the pastures grazed. Feathered toward the rim, so the hex blends into its neighbours.
 */
function paintHedges(g, upx, v) {
  const r = rng(v * 709 + 29);
  const px = 1 / upx;
  hexClip(g, 0.97);
  g.save();
  g.rotate((r() - 0.5) * 1.2);
  const E = 1.2; // the layout covers [-E, E]², which holds the hex at any turn
  const plots = [], hedges = [];
  for (let x = -E; x < E; ) {
    let cw = PLOT[0] + r() * PLOT[1];
    if (E - x - cw < PLOT[0] * 0.8) cw = E - x;
    for (let yl = -E, yr = -E; yl < E; ) {
      let nl = yl + PLOT[0] + r() * PLOT[1], nr = nl + (r() - 0.5) * 0.12;
      if (E - Math.max(nl, nr) < PLOT[0] * 0.8) nl = nr = E;
      plots.push({ q: [[x, yl], [x + cw, yr], [x + cw, nr], [x, nl]], crop: pickWeighted(r, HEDGED_W), open: r() < 0.12, along: r() < 0.5, m: r() });
      if (nl < E) hedges.push([[x, nl], [x + cw, nr]]);
      yl = nl;
      yr = nr;
    }
    if (x + cw < E) hedges.push([[x + cw, -E], [x + cw, E]]);
    x += cw;
  }
  const quad = (q) => {
    g.beginPath();
    q.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
  };
  const fields = plots.filter((p) => !p.open);
  HEDGED_CROPS.forEach(([c], k) => {
    g.beginPath();
    for (const p of fields) if (p.crop === k) p.q.forEach(([x, y], n) => (n ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.fillStyle = css(c);
    g.fill();
  });
  for (const { q, crop, along, m } of fields) {
    const [c, , pasture] = HEDGED_CROPS[crop];
    quad(q);
    // The light across the field, as on the tile: a breath of warm light at its upper corner, a little shade at the lower.
    const gr = g.createLinearGradient(q[0][0], q[0][1], q[2][0], q[2][1]);
    gr.addColorStop(0, "rgba(255,248,215,.16)");
    gr.addColorStop(0.6, "rgba(255,248,215,0)");
    gr.addColorStop(1, "rgba(40,30,0,.12)");
    g.fillStyle = gr;
    g.fill();
    if (upx < 40) continue;
    g.save();
    g.clip();
    const [[x0, y0], [x1], [, y2]] = q;
    if (pasture) {
      // Grazed grass: a few soft darker patches.
      g.fillStyle = "rgba(40,70,10,.1)";
      g.beginPath();
      for (let k = 0; k < 3; k++) {
        const ex = x0 + (x1 - x0) * (0.25 + ((m * 7.3 + k * 0.37) % 1) * 0.5), ey = y0 + (y2 - y0) * (0.25 + ((m * 5.1 + k * 0.61) % 1) * 0.5);
        g.moveTo(ex + 0.056, ey);
        g.ellipse(ex, ey, 0.056, 0.04, 0, 0, TAU);
      }
      g.fill();
    } else {
      // Furrows, along the cross-lanes or down the column.
      const step = Math.max(0.024, px * 3.2);
      g.strokeStyle = css(shade(c, -0.28), 0.38);
      g.lineWidth = Math.max(px * 0.9, step * 0.28);
      g.beginPath();
      if (along) for (let y = Math.min(y0, q[1][1]) + step / 2; y < Math.max(y2, q[3][1]); y += step) { g.moveTo(x0, y); g.lineTo(x1, y); }
      else for (let x = x0 + step / 2; x < x1; x += step) { g.moveTo(x, -E); g.lineTo(x, E); }
      g.stroke();
    }
    g.restore();
  }
  if (HEDGE_R * upx < 1) treeBands(g, hedges, HEDGE_R, px, GREEN_TREES);
  else hedges.forEach((pts, k) => treeLine(g, pts, HEDGE_R, px, rng(v * 131 + k)));
  g.restore();
  // Feather toward the rim.
  g.globalCompositeOperation = "destination-in";
  const fe = g.createRadialGradient(0, 0, 0.62, 0, 0, 0.98);
  fe.addColorStop(0, "rgba(0,0,0,1)");
  fe.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = fe;
  g.fillRect(-1, -1.1, 2, 2.2);
  g.globalCompositeOperation = "source-over";
}

// --- the Mark: horses and sea-grass ---------------------------------------------------------------------------------

const HORSE = 0.2; // a horse's body length, buttock to chest, in R (larger than life, like the barns)

// Coats: the lit side, the coat, its shade, and the points (mane, tail, lower legs).
const COATS = [
  { name: "bay", lit: "#ab6a3d", base: "#874a29", shade: "#53301b", points: "#1f1611" },
  { name: "chestnut", lit: "#cf8f52", base: "#a5622f", shade: "#6b3a1b", points: "#7b4220" },
  { name: "grey", lit: "#eeede7", base: "#c9c7bf", shade: "#8a8881", points: "#66645f" },
  { name: "dun", lit: "#e6cd92", base: "#c6a666", shade: "#8a6e3d", points: "#261e16" },
];
const COAT_W = [4, 3, 2, 2];
const POSES = ["graze", "stand", "walk"], POSE_W = [3, 4, 3];

// The legs of a pose, in body lengths from the base of the forehand (x right, the way the horse faces; y up is
// negative): [top x, knee or hock x, knee or hock y, hoof x] for the far front, near front, far hind and near hind leg.
const LEGS = {
  stand: [[0.3, 0.31, -0.3, 0.3], [0.4, 0.42, -0.3, 0.42], [-0.24, -0.32, -0.3, -0.26], [-0.34, -0.42, -0.3, -0.36]],
  graze: [[0.32, 0.36, -0.3, 0.4], [0.42, 0.48, -0.3, 0.55], [-0.24, -0.32, -0.3, -0.27], [-0.34, -0.42, -0.3, -0.37]],
  walk: [[0.3, 0.22, -0.31, 0.17], [0.4, 0.5, -0.32, 0.58], [-0.26, -0.42, -0.32, -0.5], [-0.34, -0.28, -0.3, -0.16]],
};

/**
 * One horse standing on (x, y): body length s (R), facing right (dir 1) or left (-1), grazing (head down to the grass),
 * standing or walking. Its coat is lit from the upper left whichever way it faces, inside a thin ink outline that holds
 * a pale coat apart from pale grass (lighter under 8 device px per body length, where it would clog the legs); from 8
 * px it has a mane, from 14 px an eye.
 */
function horse(g, { x, y, s, dir, pose, coat }, px) {
  const P = (u, w) => [x + u * s * dir, y + w * s];
  const sp = s / px; // device px per body length
  const path = (pts) => {
    // pts: [u, w] points and ["q", cu, cw, u, w] curves
    const p = new Path2D();
    pts.forEach((pt, k) => {
      if (pt[0] === "q") {
        const [a, b] = P(pt[1], pt[2]), [c, d] = P(pt[3], pt[4]);
        p.quadraticCurveTo(a, b, c, d);
      } else {
        const [a, b] = P(pt[0], pt[1]);
        k ? p.lineTo(a, b) : p.moveTo(a, b);
      }
    });
    p.closePath();
    return p;
  };
  const trunk = path([
    [0.3, -1.03], ["q", 0.02, -0.93, -0.36, -1.0], ["q", -0.6, -0.98, -0.5, -0.7], ["q", -0.44, -0.56, -0.26, -0.56],
    ["q", 0.06, -0.5, 0.36, -0.6], ["q", 0.58, -0.7, 0.48, -0.93],
  ]);
  const head = pose === "graze"
    ? path([[0.2, -1.02], ["q", 0.58, -1.0, 0.8, -0.56], [0.88, -0.5], ["q", 0.96, -0.3, 0.95, -0.08], [0.86, -0.05], ["q", 0.8, -0.26, 0.7, -0.42], ["q", 0.6, -0.62, 0.42, -0.76]])
    : path([[0.2, -1.02], ["q", 0.38, -1.32, 0.62, -1.5], [0.69, -1.53], ["q", 0.86, -1.42, 0.98, -1.27], [0.95, -1.2], ["q", 0.82, -1.21, 0.74, -1.24], ["q", 0.66, -1.06, 0.48, -0.82]]);
  const swish = pose === "walk" ? -0.1 : 0;
  const tail = path([[-0.46, -0.98], ["q", -0.66 + swish, -0.88, -0.64 + swish, -0.42], [-0.57 + swish, -0.44], ["q", -0.57, -0.76, -0.46, -0.86]]);
  const legs = LEGS[pose];
  const leg = ([top, kx, ky, hoof], w0, w1) => {
    const [a, b] = P(top, -0.62), [c, d] = P(kx, ky), [e, f] = P(hoof, 0);
    g.lineWidth = w0;
    g.beginPath();
    g.moveTo(a, b);
    g.lineTo(c, d);
    g.stroke();
    g.lineWidth = w1;
    g.beginPath();
    g.moveTo(c, d);
    g.lineTo(e, f);
    g.stroke();
  };
  const w0 = Math.max(0.12 * s, px * 1.1), w1 = Math.max(0.075 * s, px * 0.95);
  const lit = g.createLinearGradient(x - 0.45 * s, y - 1.35 * s, x + 0.35 * s, y - 0.45 * s);
  lit.addColorStop(0, coat.lit);
  lit.addColorStop(0.5, coat.base);
  lit.addColorStop(1, coat.shade);
  // An ink outline round the whole horse: every part stroked wide first, then filled over.
  const ow = Math.max(px * (sp >= 8 ? 1.6 : 1.2), 0.014 * s);
  g.strokeStyle = sp >= 8 ? "rgba(28,18,10,.7)" : "rgba(28,18,10,.42)";
  for (const L of legs) leg(L, w0 + ow, w1 + ow);
  g.lineWidth = ow;
  for (const p of [tail, trunk, head]) g.stroke(p);
  g.strokeStyle = css(shade(C(coat.shade), -0.25));
  leg(legs[0], w0, w1);
  leg(legs[2], w0, w1);
  g.fillStyle = coat.points;
  g.fill(tail);
  g.fillStyle = lit;
  g.fill(trunk);
  g.fill(head);
  g.strokeStyle = coat.base;
  leg(legs[1], w0, w1);
  leg(legs[3], w0, w1);
  // The points: dark lower legs (the cannons), and a mane along the crest of the neck.
  g.strokeStyle = coat.points;
  for (const L of [legs[1], legs[3]]) {
    const [c, d] = P(L[1] + (L[3] - L[1]) * 0.35, L[2] * 0.65), [e, f] = P(L[3], 0);
    g.lineWidth = w1;
    g.beginPath();
    g.moveTo(c, d);
    g.lineTo(e, f);
    g.stroke();
  }
  if (sp >= 8) {
    const crest = pose === "graze" ? [[0.22, -1.03], [0.58, -1.01], [0.8, -0.56]] : [[0.22, -1.03], [0.38, -1.33], [0.63, -1.51]];
    const [a, b] = P(...crest[0]), [c, d] = P(...crest[1]), [e, f] = P(...crest[2]);
    g.strokeStyle = coat.points;
    g.lineWidth = Math.max(px * 1.2, 0.07 * s);
    g.beginPath();
    g.moveTo(a, b);
    g.quadraticCurveTo(c, d, e, f);
    g.stroke();
  }
  if (sp >= 14) {
    const [ex, ey] = pose === "graze" ? P(0.87, -0.4) : P(0.77, -1.43);
    g.fillStyle = "#140d08";
    g.beginPath();
    g.arc(ex, ey, Math.max(px * 0.8, 0.03 * s), 0, TAU);
    g.fill();
  }
}

/**
 * A herd of 3-7 horses (upright; anchor the middle of the herd's ground line): two loose rows, most of them facing the
 * way the herd drifts; grazing, standing or walking; bay, chestnut, grey or dun.
 */
function paintHerd(g, upx, v) {
  const r = rng(v * 811 + 37);
  const px = 1 / upx;
  const n = 3 + Math.floor(r() * 5);
  const dir = r() < 0.5 ? 1 : -1;
  const width = 0.3 + n * 0.085;
  const herd = [];
  for (let k = 0; k < n; k++) {
    herd.push({
      x: (k / (n - 1) - 0.5) * width + (r() - 0.5) * 0.07,
      y: (k % 2 ? -0.06 : 0) + (r() - 0.5) * 0.09,
      s: HORSE * (0.9 + r() * 0.2),
      dir: r() < 0.65 ? dir : -dir,
      pose: POSES[pickWeighted(r, POSE_W)],
      coat: COATS[pickWeighted(r, COAT_W)],
    });
  }
  herd.sort((p, q) => p.y - q.y);
  for (const hz of herd) softShadow(g, hz.x + hz.s * 0.2, hz.y + 0.004, hz.s * 0.8, hz.s * 0.17, 0.34);
  for (const hz of herd) horse(g, hz, px);
}

/**
 * The Mark's long grass (upright): a broad swath of 20-27 blades, tallest in its middle, olive at the back to pale
 * straw in front, all bowed toward the north-east by the wind like a wave about to break, and two or three taller
 * stalks whose seed heads nod with it.
 */
function paintSeagrass(g, upx, v) {
  const r = rng(v * 431 + 61);
  const px = 1 / upx;
  const n = 20 + Math.floor(r() * 8);
  const blades = [];
  for (let k = 0; k < n; k++) {
    const bx = (r() - 0.5) * 0.3, hh = (0.08 + r() * 0.1) * (1.25 - Math.abs(bx) * 2.2);
    blades.push({ bx, hh, bend: hh * (0.3 + r() * 0.5), tone: r() });
  }
  blades.sort((p, q) => p.tone - q.tone); // the darker blades stand behind
  const stalks = [];
  for (let k = 0, m = 2 + Math.floor(r() * 2); k < m; k++) {
    const hh = 0.2 + r() * 0.06;
    stalks.push({ bx: (r() - 0.5) * 0.14, hh, bend: hh * (0.3 + r() * 0.2) });
  }
  softShadow(g, 0.06, 0.006, 0.24, 0.04, 0.24);
  const wd = Math.max(0.006, px * 0.9);
  for (const { bx, hh, bend, tone } of blades) {
    const tx = bx + bend, ty = -hh + bend * 0.3; // the tip, bowed over toward the east
    g.beginPath();
    g.moveTo(bx - wd, 0);
    g.quadraticCurveTo(bx - wd * 0.5 + bend * 0.08, -hh * 0.8, tx, ty);
    g.quadraticCurveTo(bx + wd + bend * 0.15, -hh * 0.74, bx + wd, 0);
    g.closePath();
    g.fillStyle = tone < 0.35 ? "#56622a" : tone < 0.6 ? "#86843a" : tone < 0.85 ? "#bea24c" : "#e2ca7c";
    g.fill();
  }
  // The stalks: thin stems, each with a seed head along its bowed top.
  for (const { bx, hh, bend } of stalks) {
    const tx = bx + bend, ty = -hh + bend * 0.35;
    g.strokeStyle = "#a88f42";
    g.lineWidth = Math.max(px * 0.9, 0.005);
    g.beginPath();
    g.moveTo(bx, 0);
    g.quadraticCurveTo(bx + bend * 0.1, -hh * 0.85, tx, ty);
    g.stroke();
    const hx = bx + bend * 0.78, hy = -hh * 0.93 + bend * 0.14;
    g.save();
    g.translate((hx + tx) / 2, (hy + ty) / 2);
    g.rotate(Math.atan2(ty - hy, tx - hx));
    g.fillStyle = "#dcc06c";
    g.beginPath();
    g.ellipse(0, 0, Math.max(0.026, px * 2), Math.max(0.008, px * 0.9), 0, 0, TAU);
    g.fill();
    g.restore();
  }
}

// --- the downs: standing stones and barrows -----------------------------------------------------------------------

/**
 * 3-5 grey standing stones (upright; anchor the middle of their footing) in a short row (even variants) or a ring: rough
 * menhirs, each tall and tapering to an uneven top, leaning a little, a lit face and a shaded side inside an ink
 * outline, with spots of lichen up close. A stone is never drawn narrower than about two device pixels, and its
 * outline is lighter while it is that small, so a ring on a hill top still reads as pale stones, not dark specks.
 */
function paintStones(g, upx, v) {
  const r = rng(v * 557 + 43);
  const px = 1 / upx;
  const ring = v % 2 === 1;
  const n = 3 + Math.floor(r() * 3);
  const stone = (x, y, h) => ({ x, y, h, w: 0.03 + r() * 0.016, taper: 0.5 + r() * 0.25, lean: (r() - 0.5) * 0.22, tl: r(), tr: r(), peak: r(), lichen: [r(), r(), r()] });
  const stones = [];
  if (ring) {
    const a0 = r() * TAU;
    for (let k = 0; k < n; k++) {
      const a = a0 + (k / n) * TAU + (r() - 0.5) * 0.3;
      stones.push(stone(Math.cos(a) * 0.16, Math.sin(a) * 0.058, 0.14 + r() * 0.08));
    }
  } else {
    const gap = 0.09 + r() * 0.02, slope = (r() - 0.5) * 0.5, tall = Math.floor(r() * n);
    for (let k = 0; k < n; k++) {
      const t = k - (n - 1) / 2;
      stones.push(stone(t * gap, t * gap * slope * 0.4, (k === tall ? 0.21 : 0.13) + r() * 0.06));
    }
  }
  stones.sort((p, q) => p.y - q.y);
  for (const s of stones) s.w = Math.max(s.w, px * 1.25); // two device pixels across, face and side
  const small = upx * stones[0].w < 1.6;
  if (ring && upx > 30) {
    g.fillStyle = "rgba(238,232,196,.2)"; // the trodden grass inside the ring
    g.beginPath();
    g.ellipse(0, 0, 0.14, 0.048, 0, 0, TAU);
    g.fill();
  }
  for (const s of stones) softShadow(g, s.x + s.w * 1.8, s.y + 0.005, s.w * 2.6, s.w * 0.6, 0.36);
  for (const { x, y, h, w, taper, lean, tl, tr, peak, lichen } of stones) {
    const top = y - h, tx = x + lean * h, tw = w * taper;
    const TL = [tx - tw, top + h * (0.05 + tl * 0.14)], TP = [tx + tw * (peak - 0.6) * 0.8, top], TR = [tx + tw * 0.5, top + h * (0.04 + tr * 0.12)];
    const BL = [x - w, y], BR = [x + w * 0.5, y + 0.004], SB = [x + w * 1.05, y - 0.006], ST = [tx + tw * 1.05, TR[1] + h * 0.05];
    poly(g, [BL, BR, TR, TP, TL]);
    g.fillStyle = "#bdb9ad";
    g.fill();
    poly(g, [BR, SB, ST, TR]);
    g.fillStyle = "#726f66";
    g.fill();
    if (upx * h > 9) {
      // The lit top edge, and spots of lichen.
      g.strokeStyle = "rgba(246,243,232,.8)";
      g.lineWidth = Math.max(px, 0.005);
      g.beginPath();
      g.moveTo(...TL);
      g.lineTo(...TP);
      g.stroke();
      const [a, b, c] = lichen;
      g.fillStyle = a < 0.5 ? "#b2b06a" : "#c8b675";
      g.beginPath();
      g.arc(x - w * 0.4 + b * w * 0.7, y - h * (0.2 + c * 0.45), Math.max(px * 0.9, w * 0.2), 0, TAU);
      g.fill();
    }
    poly(g, [BL, BR, SB, ST, TR, TP, TL]);
    g.strokeStyle = css(INK, small ? 0.5 : 0.82);
    g.lineWidth = Math.max(px * (small ? 0.8 : 1), 0.006);
    g.stroke();
    g.strokeStyle = css(INK, 0.35);
    g.beginPath();
    g.moveTo(...BR);
    g.lineTo(...TR);
    g.stroke();
  }
}

// The barrow's own turf, kept short and lighter than the downs' hills, so it shows on them.
const BARROW_LIT = C("#b6c776"), BARROW_SHADE = C("#56693a");
const WARM = [255, 241, 196];

/**
 * A barrow (upright; anchor the middle of its foot): a low grassy dome in the hills' book-map hand (two flat tones split
 * along a soft terminator, a few hatch strokes on the shade flank, an ink crest), a faint ditch round its foot, a
 * capstone lying on its crown and, from 10 device px across, a kerb of small stones. Landscape: no door and no gloom.
 */
function paintBarrow(g, upx, v) {
  const r = rng(v * 619 + 47);
  const px = 1 / upx;
  const w = 0.22 + r() * 0.05, h = 0.11 + r() * 0.04, top = (r() - 0.5) * 0.04;
  const cw = 0.07 + r() * 0.02, tilt = (r() - 0.5) * 0.012, cx = top + (r() - 0.5) * 0.03;
  const kerb = Array.from({ length: 9 }, () => [r(), r()]); // [size, whether it is still there]
  const big = upx * w;
  softShadow(g, w * 0.3, 0.02, w * 1.15, 0.055, 0.34);
  // The ditch the mound was dug from: a faint dark ring round its foot.
  g.strokeStyle = "rgba(34,44,18,.3)";
  g.lineWidth = Math.max(px * 1.2, 0.012);
  g.beginPath();
  g.ellipse(0, 0.004, w * 1.14, w * 0.2, 0, 0, TAU);
  g.stroke();
  const crest = new Path2D();
  crest.moveTo(-w, 0);
  crest.bezierCurveTo(-w * 0.75, -h * 0.85, top - w * 0.45, -h, top, -h);
  crest.bezierCurveTo(top + w * 0.45, -h, w * 0.75, -h * 0.85, w, 0);
  const body = new Path2D(crest);
  body.quadraticCurveTo(0, h * 0.14, -w, 0);
  g.fillStyle = css(BARROW_LIT);
  g.fill(body);
  g.save();
  g.clip(body);
  const ax = top + w * 0.1, ay = -h, tx = w * 0.5 - ax, ty = -ay, tl = Math.hypot(tx, ty);
  const nx = ty / tl, ny = -tx / tl, soft = w * 0.12;
  const gr = g.createLinearGradient(ax - nx * soft, ay - ny * soft, ax + nx * soft, ay + ny * soft);
  gr.addColorStop(0, css(BARROW_SHADE, 0));
  gr.addColorStop(1, css(BARROW_SHADE));
  g.fillStyle = gr;
  g.fillRect(-w, -h * 1.2, w * 2.2, h * 1.4);
  if (big > 10) {
    // Turf strokes, and hatching down the shade flank.
    g.lineWidth = Math.max(px, 0.008);
    for (let k = 0; k < 8; k++) {
      const gx = -w * 0.75 + ((k + 0.5) / 8) * w * 1.5, gy = -h * (0.2 + ((k * 0.37) % 0.5)) * (1 - (gx / w) ** 2);
      g.strokeStyle = k % 2 ? css(mix(BARROW_LIT, WARM, 0.4), 0.55) : css(BARROW_SHADE, 0.45);
      g.beginPath();
      g.moveTo(gx, gy);
      g.lineTo(gx - 0.006, gy - 0.026);
      g.stroke();
    }
    g.beginPath();
    for (let k = 0; k < 3; k++) {
      const hx = ax + (w * 0.8 - ax) * ((k + 0.5) / 3), hy = -h * (1 - (hx / w) ** 2) + h * 0.12, len = h * 0.3;
      g.moveTo(hx, hy);
      g.lineTo(hx + len * 0.42, hy + len * 0.9);
    }
    g.strokeStyle = css(INK, 0.45);
    g.lineWidth = px;
    g.stroke();
  }
  g.restore();
  g.strokeStyle = css(INK, 0.75);
  g.lineWidth = Math.max(px, 0.009);
  g.stroke(crest);
  if (big > 10) {
    // The kerb: small grey stones along the front of the foot, of many sizes, some of them gone.
    kerb.forEach(([t, here], k) => {
      if (here < 0.35) return;
      const kx = -w * 0.88 + ((k + t * 0.5) / 9) * w * 1.76, ky = h * 0.08 * (1 - (kx / w) ** 2) - 0.004, kr = 0.007 + t * 0.008;
      g.fillStyle = k % 2 ? "#aaa69a" : "#bdb9ad";
      g.beginPath();
      g.ellipse(kx, ky - kr * 0.5, kr * 1.3, kr, 0, 0, TAU);
      g.fill();
      g.strokeStyle = css(INK, 0.55);
      g.lineWidth = px * 0.8;
      g.stroke();
    });
  }
  // The capstone: a flat slab on the crown, its lit top and its shaded front edge.
  const cy = -h + 0.008, ch = Math.max(0.026, px * 2.4);
  const slab = [[cx - cw, cy + tilt], [cx - cw * 0.78, cy - ch + tilt], [cx + cw * 0.72, cy - ch * 1.2 - tilt], [cx + cw, cy - ch * 0.45 - tilt], [cx + cw * 0.92, cy + ch * 0.2 - tilt]];
  poly(g, slab);
  g.fillStyle = "#c5c1b5";
  g.fill();
  poly(g, [slab[0], [cx - cw * 0.9, cy - ch * 0.4 + tilt], [cx + cw * 0.98, cy - ch * 0.62 - tilt], slab[3], slab[4]]);
  g.fillStyle = "#7d796f";
  g.fill();
  poly(g, slab);
  g.strokeStyle = css(INK, 0.85);
  g.lineWidth = Math.max(px, 0.007);
  g.stroke();
}

// --- the Wild: tussocks and thickets ------------------------------------------------------------------------------

/** A tussock (upright): a dark base and 16-21 coarse tawny blades fanning out from it, the outer ones arching over. */
function paintTussock(g, upx, v) {
  const r = rng(v * 683 + 53);
  const px = 1 / upx;
  const cols = ["#4b4224", "#7a6638", "#a68c50", "#cdb47a"];
  const n = 16 + Math.floor(r() * 6);
  const blades = [];
  for (let k = 0; k < n; k++) {
    const bx = (r() - 0.5) * 0.14, a = bx * 6 + (r() - 0.5) * 0.7, len = 0.12 + r() * 0.09;
    blades.push({ bx, a, len, droop: Math.abs(a) > 0.5 ? len * (0.2 + r() * 0.3) : 0, col: cols[Math.min(3, Math.floor((k / n) * 4))] });
  }
  softShadow(g, 0.05, 0.006, 0.18, 0.045, 0.34);
  g.fillStyle = "#554a2a";
  g.beginPath();
  g.ellipse(0, -0.012, 0.08, 0.026, 0, 0, TAU);
  g.fill();
  const wd = Math.max(0.011, px * 1.25);
  for (const { bx, a, len, droop, col } of blades) {
    const tx = bx + Math.sin(a) * len, ty = -Math.cos(a) * len + droop;
    g.beginPath();
    g.moveTo(bx - wd, 0);
    g.quadraticCurveTo(bx + Math.sin(a) * len * 0.4 - wd * 0.5, -Math.cos(a) * len * 0.85, tx, ty);
    g.quadraticCurveTo(bx + Math.sin(a) * len * 0.4 + wd * 0.5, -Math.cos(a) * len * 0.8, bx + wd, 0);
    g.closePath();
    g.fillStyle = col;
    g.fill();
  }
}

/**
 * A thicket (upright): 3-5 dark, low bushes run together, each a lumpy mound of 4 lobes wider than it is tall, lit from
 * the upper left inside a dark rim; the nearest in front.
 */
function paintThicket(g, upx, v) {
  const r = rng(v * 727 + 59);
  const px = 1 / upx;
  const n = 3 + Math.floor(r() * 3);
  const bushes = [];
  for (let k = 0; k < n; k++) {
    const rad = 0.055 + r() * 0.035;
    const lobes = [];
    for (let j = 0; j < 4; j++) lobes.push([(j / 3 - 0.5) * rad * 1.5 + (r() - 0.5) * rad * 0.3, -rad * (0.5 + r() * 0.35), rad * (0.48 + r() * 0.2)]);
    lobes.sort((p, q) => p[1] - q[1]);
    bushes.push({ x: ((k + 0.5) / n - 0.5) * 0.34 + (r() - 0.5) * 0.05, y: (r() - 0.5) * 0.05, rad, lobes });
  }
  bushes.sort((p, q) => p.y - q.y);
  softShadow(g, 0.08, 0.012, 0.3, 0.07, 0.38);
  for (const { x, y, rad, lobes } of bushes) {
    const body = (grow) => {
      g.beginPath();
      for (const [lx, ly, lr] of lobes) {
        g.moveTo(x + lx + lr + grow, y + ly);
        g.arc(x + lx, y + ly, lr + grow, 0, TAU);
      }
    };
    softShadow(g, x + rad * 0.6, y + 0.004, rad * 1.4, rad * 0.35, 0.3);
    body(px * 1.1);
    g.fillStyle = "rgba(10,14,6,.85)";
    g.fill();
    body(0);
    g.fillStyle = "#1c2411";
    g.fill();
    for (const [lx, ly, lr] of lobes) {
      const cx = x + lx, cy = y + ly;
      const gr = g.createRadialGradient(cx - lr * 0.4, cy - lr * 0.45, lr * 0.05, cx, cy, lr * 1.05);
      gr.addColorStop(0, "#5d6c39");
      gr.addColorStop(0.5, "#36421f");
      gr.addColorStop(1, "#1c2411");
      g.fillStyle = gr;
      g.beginPath();
      g.arc(cx, cy, lr, 0, TAU);
      g.fill();
    }
  }
}

// --- the hard lands: shared --------------------------------------------------------------------------------------

/** Feather a ground stamp toward the rim (from radius r0 to r1), so its hex blends into its neighbours. */
function featherRim(g, r0, r1) {
  g.globalCompositeOperation = "destination-in";
  const fe = g.createRadialGradient(0, 0, r0, 0, 0, r1);
  fe.addColorStop(0, "rgba(0,0,0,1)");
  fe.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = fe;
  g.fillRect(-1, -1.1, 2, 2.2);
  g.globalCompositeOperation = "source-over";
}

/** Stroke the edges of a jittered lattice, one pass per [colour, dx, dy, width in px] (dx, dy in device px). */
function strokeEdges(g, edges, px, passes) {
  for (const [col, dx, dy, wd] of passes) {
    g.beginPath();
    for (const [x0, y0, x1, y1] of edges) {
      g.moveTo(x0 + dx * px, y0 + dy * px);
      g.lineTo(x1 + dx * px, y1 + dy * px);
    }
    g.strokeStyle = col;
    g.lineWidth = px * wd;
    g.stroke();
  }
}

// --- the ash-lands: ash scrub, slag, ash pans and cinder cones -----------------------------------------------------

// The ash-lands' rust: a dull brown red on slag and scoria, dark enough never to read as a glowing ember.
const RUST = "#7a4a34", RUST_DARK = "#64402f";

/**
 * Ash scrub (upright): a dead, leafless bush, in place of sage and of grass tufts, about 0.24 R across and 0.15 R tall:
 * 5-7 charcoal stems fanning up from a dark root crown inside a dim haze of the twigs too fine to draw; from 5 device px
 * tall each stem forks into two or three twigs bleached pale at their tips. No leaf and no green.
 */
function paintAshscrub(g, upx, v) {
  const r = rng(v * 739 + 61);
  const px = 1 / upx;
  const H = 0.1 + r() * 0.04, W = 0.08 + r() * 0.03;
  const n = 5 + Math.floor(r() * 3);
  const stems = [];
  for (let k = 0; k < n; k++) {
    const t = (k + 0.5) / n - 0.5, a = -Math.PI / 2 + t * 1.8 + (r() - 0.5) * 0.3, len = H * (0.8 + r() * 0.3) * (1 - Math.abs(t) * 0.45);
    stems.push({ x: t * 0.05, a, len, ex: t * 0.05 + Math.cos(a) * len, ey: Math.sin(a) * len, twigs: [r(), r(), r(), r()] });
  }
  softShadow(g, 0.05, 0.004, W * 1.3, 0.03, 0.32);
  // The haze of twigs: the bush's mass while its twigs are too fine to draw.
  g.save();
  g.translate(0, -H * 0.6);
  g.scale(W, H * 0.55);
  const haze = g.createRadialGradient(-0.3, -0.35, 0, 0, 0, 1);
  haze.addColorStop(0, "rgba(120,114,108,.42)");
  haze.addColorStop(0.65, "rgba(70,65,61,.36)");
  haze.addColorStop(1, "rgba(60,56,52,0)");
  g.fillStyle = haze;
  g.beginPath();
  g.arc(0, 0, 1, 0, TAU);
  g.fill();
  g.restore();
  g.fillStyle = "#2b2725";
  g.beginPath();
  g.ellipse(0, -0.006, 0.028, 0.012, 0, 0, TAU);
  g.fill();
  g.lineWidth = Math.max(px * 1.1, 0.01);
  for (const { x, a, len, ex, ey } of stems) {
    g.strokeStyle = ex < 0 ? "#5a534d" : "#35302c";
    g.beginPath();
    g.moveTo(x, 0);
    g.quadraticCurveTo(x + Math.cos(a) * len * 0.15, ey * 0.6, ex, ey);
    g.stroke();
  }
  if (H * upx < 5) return;
  g.strokeStyle = "#a39b91";
  g.lineWidth = Math.max(px * 0.7, 0.005);
  g.beginPath();
  for (const { a, ex, ey, twigs } of stems) {
    for (let j = 0, m = twigs[0] < 0.5 ? 3 : 2; j < m; j++) {
      const b = a + (j - (m - 1) / 2) * 0.65 + (twigs[j + 1] - 0.5) * 0.3, l = H * (0.18 + twigs[j + 1] * 0.14);
      g.moveTo(ex, ey);
      g.lineTo(ex + Math.cos(b) * l, ey + Math.sin(b) * l);
    }
  }
  g.stroke();
}

/**
 * Slag (upright): a heap of dark clinker, in place of boulders, about 0.26 R across and 0.1 R high, often with a smaller
 * heap beside it: a jagged black mound, its lit (left) flank dark grey, broken into angular lumps, a few of them a dull
 * brown rust (never an ember's orange: nothing glows), inside an ink outline; loose lumps at its foot.
 */
function paintSlag(g, upx, v) {
  const r = rng(v * 743 + 67);
  const px = 1 / upx;
  const heaps = [];
  for (let k = 0, n = r() < 0.6 ? 2 : 1; k < n; k++) {
    const w = (k ? 0.07 : 0.12) + r() * 0.03, h = (k ? 0.05 : 0.075) + r() * 0.03;
    const x = k ? (r() < 0.5 ? -1 : 1) * (0.11 + r() * 0.04) : (r() - 0.5) * 0.04, y = k ? 0.01 + r() * 0.01 : 0;
    const top = [];
    for (let j = 1; j < 8; j++) {
      const t = j / 8;
      top.push([x - w + t * 2 * w + (r() - 0.5) * w * 0.12, y - h * Math.sin(t * Math.PI) ** 0.7 * (0.82 + r() * 0.3)]);
    }
    const lumps = [];
    for (let j = 0; j < 6; j++) lumps.push([x - w * 0.75 + r() * w * 1.5, y - h * (0.12 + r() * 0.55), w * (0.12 + r() * 0.1), r()]);
    heaps.push({ x, y, w, h, top, lumps });
  }
  const loose = Array.from({ length: 4 }, () => [(r() - 0.5) * 0.34, 0.004 + r() * 0.014, 0.009 + r() * 0.008, r()]);
  heaps.sort((p, q) => p.y - q.y);
  for (const hp of heaps) softShadow(g, hp.x + hp.w * 0.45, hp.y + 0.006, hp.w * 1.35, hp.w * 0.32, 0.42);
  for (const { x, y, w, h, top, lumps } of heaps) {
    const body = new Path2D();
    body.moveTo(x - w, y);
    for (const [tx, ty] of top) body.lineTo(tx, ty);
    body.lineTo(x + w, y);
    body.quadraticCurveTo(x, y + h * 0.14, x - w, y);
    g.fillStyle = "#24201e";
    g.fill(body);
    g.save();
    g.clip(body);
    const peak = top.reduce((p, q) => (q[1] < p[1] ? q : p));
    poly(g, [[x - w - 0.01, y + 0.02], [x - w - 0.01, y - h * 1.3], [peak[0] + w * 0.05, y - h * 1.3], [peak[0] - w * 0.2, y + 0.02]]);
    g.fillStyle = "#4a4440";
    g.fill();
    for (const [lx, ly, ls, t] of lumps) {
      poly(g, [[lx - ls, ly + ls * 0.25], [lx - ls * 0.25, ly - ls * 0.6], [lx + ls * 0.75, ly - ls * 0.25], [lx + ls * 0.45, ly + ls * 0.5]]);
      g.fillStyle = t < 0.3 ? RUST : lx < peak[0] ? "#635b55" : "#38322f";
      g.fill();
    }
    g.restore();
    g.strokeStyle = css(INK, 0.82);
    g.lineWidth = Math.max(px, 0.008);
    g.stroke(body);
  }
  for (const [lx, ly, lr, t] of loose) {
    g.fillStyle = t < 0.3 ? RUST_DARK : "#2e2a27";
    g.beginPath();
    g.ellipse(lx, ly - lr * 0.4, Math.max(lr, px * 0.8), Math.max(lr * 0.7, px * 0.6), 0, 0, TAU);
    g.fill();
  }
}

/**
 * The edges of a crust of polygons over [-1.15, 1.15]²: rows of bricks, each touching six others (as the salt ground's
 * tile lays them), m rows of n bricks, their corners jittered by j (a fraction of a half brick across, of a row down).
 * An edge with its draw below `gap` is left out, so the net breaks here and there. Every draw comes from r.
 */
function crustEdges(r, m, n, j, gap = 0) {
  const hw = 2.3 / (2 * n), rh = 2.3 / m;
  const jit = Array.from({ length: (m + 1) * (2 * n + 1) }, () => [(r() - 0.5) * hw * j, (r() - 0.5) * rh * j * 0.6]);
  const V = (row, c) => [-1.15 + c * hw + jit[row * (2 * n + 1) + c][0], -1.15 + row * rh + jit[row * (2 * n + 1) + c][1]];
  const edges = [];
  for (let row = 0; row <= m; row++) {
    for (let c = 0; c < 2 * n; c++) if (r() >= gap) edges.push([...V(row, c), ...V(row, c + 1)]);
    if (row < m) for (let c = row % 2; c <= 2 * n; c += 2) if (r() >= gap) edges.push([...V(row, c), ...V(row + 1, c)]);
  }
  return { edges, cell: Math.min(2 * hw, rh) };
}

/**
 * An ash pan (ground; anchor the hex centre), in place of the plain dry pan: a pale grey playa of settled ash, soft at
 * its edge, crazed into polygons by dark hairline cracks with pale lips that come in from 4 device px a polygon, a
 * darker damp stain at one side, and black and rust cinders strewn over it; hex-clipped, and feathered toward the rim.
 */
function paintAshpan(g, upx, v) {
  const r = rng(v * 751 + 71);
  const px = 1 / upx;
  const pan = [(r() - 0.5) * 0.24, (r() - 0.5) * 0.24, 0.58 + r() * 0.14, 0.46 + r() * 0.12, Math.floor(r() * 1e6)];
  const stain = [pan[0] + (r() - 0.5) * 0.5, pan[1] + (r() - 0.5) * 0.4, 0.16 + r() * 0.12, 0.08 + r() * 0.06, Math.floor(r() * 1e6)];
  const { edges, cell } = crustEdges(r, 11, 7, 1.1, 0.1);
  const cinders = Array.from({ length: 26 }, () => [(r() - 0.5) * 1.5, (r() - 0.5) * 1.5, r()]);
  hexClip(g, 0.94);
  const outline = (f = 1) => blobPath(g, pan[0], pan[1], pan[2] * f, pan[3] * f, rng(pan[4]), 11, 0.24);
  // The pan, soft at its edge: a wider faint blob under the pan itself.
  outline(1.12);
  g.fillStyle = "rgba(196,192,186,.2)";
  g.fill();
  outline();
  g.fillStyle = "rgba(202,198,191,.42)";
  g.fill();
  blobPath(g, stain[0], stain[1], stain[2], stain[3], rng(stain[4]));
  g.fillStyle = "rgba(78,74,70,.2)";
  g.fill();
  const crack = cell * upx;
  if (crack >= 4) {
    g.save();
    outline();
    g.clip();
    const a = Math.min(1, (crack - 4) / 6); // the net fades in as its polygons grow
    strokeEdges(g, edges, px, [[`rgba(246,244,240,${0.4 * a})`, 0.7, 0.7, 0.9], [`rgba(52,48,45,${0.5 * a})`, 0, 0, 0.8]]);
    g.restore();
  }
  for (const [cx, cy, t] of cinders) {
    g.fillStyle = t < 0.2 ? RUST_DARK : "#1d1a18";
    g.beginPath();
    g.arc(cx, cy, Math.max(px * 0.7, 0.005 + t * 0.006), 0, TAU);
    g.fill();
  }
  featherRim(g, 0.55, 0.97);
}

/**
 * A cinder cone (upright; anchor the middle of its foot), about 0.45 R across and 0.14 R high: a low, steep cone of
 * black cinders cut off at the top by its crater, inked in the relief's book-map hand: a flat dark wash on the lit
 * (left) flank and a black one on the shade flank, a few hatch strokes down the shade side (from 6 device px high),
 * gullies of rusty scoria down the lit side, and the crater's rim in dull rust round a dark throat; cinders strewn about
 * its foot. Landscape only: no fire, no glow and no smoke.
 */
function paintCinder(g, upx, v) {
  const r = rng(v * 757 + 73);
  const px = 1 / upx;
  const w = 0.2 + r() * 0.05, h = 0.12 + r() * 0.04, cw = w * (0.3 + r() * 0.08), cx = (r() - 0.5) * 0.03, tilt = (r() - 0.5) * 0.01;
  const gullies = Array.from({ length: 4 }, () => [r(), r()]);
  const strewn = Array.from({ length: 9 }, () => [r(), r(), r()]);
  const L = [cx - cw, -h + tilt], Rt = [cx + cw, -h - tilt];
  softShadow(g, w * 0.4, 0.016, w * 1.3, 0.055, 0.42);
  const body = new Path2D();
  body.moveTo(-w, 0);
  body.quadraticCurveTo(-w * 0.45, -h * 0.18, L[0], L[1]);
  body.lineTo(Rt[0], Rt[1]);
  body.quadraticCurveTo(w * 0.45, -h * 0.18, w, 0);
  body.quadraticCurveTo(0, h * 0.14, -w, 0);
  body.closePath();
  g.fillStyle = "#4b4541";
  g.fill(body);
  g.save();
  g.clip(body);
  // The shade flank: right of a line from the crater's middle down to the right of the foot.
  poly(g, [[cx + cw * 0.2, -h - 0.05], [w + 0.05, -h - 0.05], [w + 0.05, 0.05], [w * 0.28, 0.05]]);
  g.fillStyle = "#1e1b19";
  g.fill();
  // Gullies of rust scoria down the lit flank, from the rim.
  g.strokeStyle = css(C(RUST), 0.85);
  g.lineWidth = Math.max(px, 0.009);
  g.beginPath();
  for (const [a, b] of gullies) {
    const x0 = L[0] + (cx + cw * 0.1 - L[0]) * a, f = 0.35 + b * 0.5, dx = (w - cw) * f;
    g.moveTo(x0, -h + 0.004);
    g.quadraticCurveTo(x0 - dx * 0.4, -h + h * f * 0.55, x0 - dx * 0.75, -h + h * f);
  }
  g.stroke();
  if (h * upx > 6) {
    // Hatching down the shade flank, as on the relief.
    const m = Math.max(2, Math.min(5, Math.round((h * upx) / 5)));
    g.beginPath();
    for (let k = 0; k < m; k++) {
      const t = (k + 0.6) / (m + 0.4), hx = Rt[0] + (w - Rt[0]) * t * 0.7, hy = Rt[1] + -Rt[1] * t * 0.7, len = h * (0.3 + 0.2 * (1 - t));
      g.moveTo(hx - 0.006, hy + 0.004);
      g.lineTo(hx - 0.006 - len * 0.3, hy + 0.004 + len);
    }
    g.strokeStyle = css(INK, 0.6);
    g.lineWidth = px;
    g.stroke();
  }
  g.restore();
  // The crater: its rim in rust round a dark throat, inked.
  const ry = Math.max(cw * 0.3, px * 1.5);
  g.beginPath();
  g.ellipse(cx, -h + 0.002, cw * 1.04, ry, -tilt * 2, 0, TAU);
  g.fillStyle = RUST;
  g.fill();
  g.strokeStyle = css(INK, 0.8);
  g.lineWidth = Math.max(px * 0.8, 0.006);
  g.stroke();
  g.beginPath();
  g.ellipse(cx + cw * 0.08, -h + 0.004, cw * 0.7, Math.max(cw * 0.17, px), -tilt * 2, 0, TAU);
  g.fillStyle = "#1d1916";
  g.fill();
  g.strokeStyle = css(INK, 0.9);
  g.lineWidth = Math.max(px * 1.1, 0.01);
  g.stroke(body);
  for (const [a, b, t] of strewn) {
    g.fillStyle = t < 0.25 ? RUST_DARK : "#1c1917";
    g.beginPath();
    g.arc((a - 0.5) * w * 2.6, 0.004 + b * 0.03, Math.max(px * 0.7, 0.007 + t * 0.006), 0, TAU);
    g.fill();
  }
}

// --- the salt marsh: salt pans and dead reeds ------------------------------------------------------------------------

/**
 * A salt pan (ground; anchor the hex centre), in place of the plain dry pan and of the marsh: a crust of white salt over
 * most of the hex, cracked into polygons (rows of bricks, each touching six others, as the salt ground's tile lays them)
 * whose raised white edges cast thin grey seams, from 3 device px a polygon; pale ochre stains where brine has dried;
 * and a dark brine pool with a white salt rim and a glint of sky. Hex-clipped, and feathered toward the rim.
 */
function paintSaltpan(g, upx, v) {
  const r = rng(v * 761 + 79);
  const px = 1 / upx;
  const crust = [(r() - 0.5) * 0.16, (r() - 0.5) * 0.16, 0.66 + r() * 0.12, 0.6 + r() * 0.1, Math.floor(r() * 1e6)];
  const pool = [(r() - 0.5) * 0.6, (r() - 0.5) * 0.5, 0.15 + r() * 0.1, 0.07 + r() * 0.05, Math.floor(r() * 1e6)];
  const stains = Array.from({ length: 4 }, () => [(r() - 0.5) * 1.1, (r() - 0.5) * 1.1, 0.08 + r() * 0.12, 0.05 + r() * 0.06, Math.floor(r() * 1e6)]);
  const { edges, cell } = crustEdges(r, 10, 9, 1.05);
  hexClip(g, 0.94);
  const crustPath = () => blobPath(g, crust[0], crust[1], crust[2], crust[3], rng(crust[4]), 11, 0.2);
  crustPath();
  g.fillStyle = "rgba(252,251,246,.72)";
  g.fill();
  for (const [x, y, rx, ry, seed] of stains) {
    blobPath(g, x, y, rx, ry, rng(seed));
    g.fillStyle = "rgba(212,190,140,.2)";
    g.fill();
  }
  if (cell * upx >= 3) {
    g.save();
    crustPath();
    g.clip();
    strokeEdges(g, edges, px, [["rgba(255,255,255,.9)", 0, 0, 1.3], ["rgba(118,114,102,.42)", 0.6, 0.9, 0.7]]);
    g.restore();
  }
  // The brine pool: dark water inside a white rim of salt, a glint of sky.
  const poolPath = () => blobPath(g, pool[0], pool[1], pool[2], pool[3], rng(pool[4]), 10, 0.35);
  poolPath();
  g.strokeStyle = "rgba(255,255,255,.95)";
  g.lineWidth = Math.max(px * 3, 0.03);
  g.stroke();
  const gr = g.createLinearGradient(0, pool[1] - pool[3], 0, pool[1] + pool[3]);
  gr.addColorStop(0, "#1f2e34");
  gr.addColorStop(1, "#3b575e");
  g.fillStyle = gr;
  g.fill();
  g.strokeStyle = "rgba(38,50,54,.6)";
  g.lineWidth = Math.max(px, 0.008);
  g.stroke();
  g.strokeStyle = "rgba(230,244,250,.7)";
  g.lineWidth = Math.max(px * 1.1, 0.01);
  g.beginPath();
  g.moveTo(pool[0] - pool[2] * 0.5, pool[1] - pool[3] * 0.2);
  g.lineTo(pool[0] - pool[2] * 0.1, pool[1] - pool[3] * 0.2);
  g.stroke();
  featherRim(g, 0.6, 0.98);
}

/**
 * Dead reeds (upright; anchor the middle of their footing): 2-4 tufts of bleached stems in a loose row about 0.3 R
 * across, the tallest about 0.22 R: straw and grey-brown, some snapped part-way up and bent over, a few still holding a
 * dark seed head. Nothing green.
 */
function paintReeds(g, upx, v) {
  const r = rng(v * 769 + 83);
  const px = 1 / upx;
  const n = 2 + Math.floor(r() * 3);
  const tufts = [];
  for (let k = 0; k < n; k++) {
    const x = ((k + 0.5) / n - 0.5) * 0.24 + (r() - 0.5) * 0.04, y = (r() - 0.5) * 0.03, stems = [];
    for (let j = 0, m = 6 + Math.floor(r() * 4); j < m; j++) {
      stems.push({ bx: x + (r() - 0.5) * 0.05, hh: 0.1 + r() * 0.12, lean: (r() - 0.5) * 0.07, snap: r() < 0.25 ? 0.45 + r() * 0.3 : 0, fall: r() < 0.5 ? -1 : 1, head: r() < 0.3, tone: r() });
    }
    tufts.push({ x, y, stems });
  }
  tufts.sort((p, q) => p.y - q.y);
  for (const { x, y } of tufts) softShadow(g, x + 0.03, y + 0.004, 0.06, 0.016, 0.3);
  const lw = Math.max(px * 0.9, 0.007);
  for (const { y, stems } of tufts) {
    for (const { bx, hh, lean, snap, fall, head, tone } of stems) {
      g.strokeStyle = tone < 0.35 ? "#76694f" : tone < 0.75 ? "#a6977a" : "#d2c6a8";
      g.lineWidth = lw;
      g.beginPath();
      g.moveTo(bx, y);
      if (snap) {
        // Snapped part-way up: the top bent over and hanging.
        const kx = bx + lean * snap, ky = y - hh * snap;
        g.quadraticCurveTo(bx + lean * snap * 0.3, y - hh * snap * 0.6, kx, ky);
        g.lineTo(kx + fall * hh * (1 - snap) * 0.75, ky + hh * (1 - snap) * 0.5);
      } else g.quadraticCurveTo(bx + lean * 0.3, y - hh * 0.6, bx + lean, y - hh);
      g.stroke();
      if (head && !snap) {
        g.fillStyle = "#4f3c2b";
        g.beginPath();
        g.ellipse(bx + lean * 0.95, y - hh * 0.9, Math.max(lw * 1.1, 0.01), Math.max(0.02, px * 2.2), lean * 2, 0, TAU);
        g.fill();
      }
    }
  }
}

// --- the snow: wind drifts and the frozen marsh ----------------------------------------------------------------------

const SNOW_SHADE = "100,124,168"; // the snow's shadow blue (an rgb triple for rgba())

/**
 * A wind drift (upright; anchor the middle of its foot): a long ridge of wind-packed snow about 0.45 R long and 0.07 R
 * high, often with a smaller one behind, built like a wave: a long white back rising from the left to a crisp, wind-cut
 * crest, and a short, steep lee slope in blue shade falling away to the right; a thin blue line at its foot and a soft
 * blue shadow on the snow in front. From 40 device px per R a few pale, dry grass stalks poke through. Nothing green.
 */
function paintDrift(g, upx, v) {
  const r = rng(v * 773 + 89);
  const px = 1 / upx;
  const ridges = [];
  if (r() < 0.7) ridges.push({ x: (r() < 0.5 ? -1 : 1) * (0.07 + r() * 0.06), y: -0.04 - r() * 0.02, w: 0.12 + r() * 0.04, h: 0.04 + r() * 0.015, c: 0.55 + r() * 0.15 });
  ridges.push({ x: 0, y: 0, w: 0.19 + r() * 0.05, h: 0.06 + r() * 0.025, c: 0.55 + r() * 0.15 });
  const stalks = Array.from({ length: 4 }, () => [r(), r(), r()]);
  const main = ridges[ridges.length - 1];
  // The shadow on the snow in front: blue, not the dark ground shadow.
  g.save();
  g.translate(0.03, 0.012);
  g.scale(1, 0.026 / (main.w * 1.05));
  const sh = g.createRadialGradient(0, 0, 0, 0, 0, main.w * 1.05);
  sh.addColorStop(0, `rgba(${SNOW_SHADE},.34)`);
  sh.addColorStop(1, `rgba(${SNOW_SHADE},0)`);
  g.fillStyle = sh;
  g.beginPath();
  g.arc(0, 0, main.w * 1.05, 0, TAU);
  g.fill();
  g.restore();
  for (const { x, y, w, h, c } of ridges) {
    const top = x - w + 2 * w * c; // the crest, past the middle: a long back, a short lee
    const body = new Path2D();
    body.moveTo(x - w, y);
    body.bezierCurveTo(x - w * 0.55, y - h * 0.25, top - w * 0.45, y - h, top, y - h);
    body.bezierCurveTo(top + w * 0.12, y - h * 0.98, x + w * 0.72, y - h * 0.3, x + w, y);
    body.quadraticCurveTo(x, y + h * 0.2, x - w, y);
    const gr = g.createLinearGradient(x - w * 0.6, y - h, x + w * 0.2, y + h * 0.3);
    gr.addColorStop(0, "#ffffff");
    gr.addColorStop(1, "#dde6f2");
    g.fillStyle = gr;
    g.fill(body);
    // The lee slope, in blue shade: right of a soft terminator falling from the crest to the foot.
    g.save();
    g.clip(body);
    const lee = new Path2D();
    lee.moveTo(top - w * 0.02, y - h * 1.2);
    lee.bezierCurveTo(top + w * 0.02, y - h * 0.6, top + w * 0.06, y - h * 0.2, top + w * 0.14, y + h * 0.3);
    lee.lineTo(x + w * 1.1, y + h * 0.5);
    lee.lineTo(x + w * 1.1, y - h * 1.2);
    lee.closePath();
    const sg = g.createLinearGradient(top, y - h, x + w, y);
    sg.addColorStop(0, `rgba(${SNOW_SHADE},.55)`);
    sg.addColorStop(1, `rgba(${SNOW_SHADE},.32)`);
    g.fillStyle = sg;
    g.fill(lee);
    g.restore();
    // The crest: a white edge the light catches, along the back to the top.
    g.strokeStyle = "#ffffff";
    g.lineWidth = Math.max(px * 1.3, h * 0.22);
    g.beginPath();
    g.moveTo(x - w * 0.8, y - h * 0.14);
    g.bezierCurveTo(x - w * 0.45, y - h * 0.4, top - w * 0.4, y - h, top, y - h);
    g.stroke();
    g.strokeStyle = `rgba(${SNOW_SHADE},.65)`;
    g.lineWidth = Math.max(px * 0.8, 0.005);
    g.beginPath();
    g.moveTo(top + w * 0.02, y - h * 0.96);
    g.bezierCurveTo(top + w * 0.12, y - h * 0.98, x + w * 0.72, y - h * 0.3, x + w, y);
    g.quadraticCurveTo(x, y + h * 0.2, x - w, y);
    g.stroke();
  }
  if (upx < 40) return;
  // A few pale, dry grass stalks through the back of the main drift.
  g.strokeStyle = "#a49a86";
  g.lineWidth = Math.max(px * 0.7, 0.003);
  g.beginPath();
  for (const [a, b, d] of stalks) {
    const sx = main.x - main.w * 0.7 + a * main.w * 0.8, sy = main.y - main.h * (0.35 + b * 0.3), len = 0.025 + d * 0.03;
    g.moveTo(sx, sy);
    g.quadraticCurveTo(sx + (d - 0.5) * 0.01, sy - len * 0.6, sx + (d - 0.5) * 0.025, sy - len);
  }
  g.stroke();
}

/**
 * A frozen marsh (ground; anchor the hex centre), the snow's marsh: snow drifted over the bog in white and blue-grey
 * blotches, 3-5 pools frozen to pale blue ice inside a white rim of snow, a crack across the larger ones and a glint;
 * thin clumps of dead reeds, pale straw and grey-brown, fanning up along their edges, snow banked at their feet. Nothing
 * green.
 */
function paintFrozen(g, upx, v) {
  const r = rng(v * 787 + 97);
  const px = 1 / upx;
  const blots = Array.from({ length: 7 }, () => [(r() - 0.5) * 1.3, (r() - 0.5) * 1.4, 0.16 + r() * 0.12, 0.1 + r() * 0.08, Math.floor(r() * 1e6)]);
  const pools = [];
  for (let k = 0, n = 3 + Math.floor(r() * 3); k < n; k++) pools.push({ x: (r() - 0.5) * 1.0, y: (r() - 0.5) * 1.05, rx: 0.13 + r() * 0.12, ry: 0.065 + r() * 0.055, seed: Math.floor(r() * 1e6), crack: [r(), r(), r()] });
  const clumps = pools.flatMap(({ x, y, rx, ry }) => [[x - rx * 0.9, y + ry * 0.6], [x + rx * 0.8, y + ry * 0.9]])
    .map(([cx, cy]) => ({ cx, cy, stems: Array.from({ length: 4 + Math.floor(r() * 3) }, () => [r(), r(), r(), r()]) }));
  hexClip(g, 0.94);
  blots.forEach(([x, y, rx, ry, seed], k) => {
    blobPath(g, x, y, rx, ry, rng(seed));
    g.fillStyle = k % 2 ? "rgba(255,255,255,.32)" : `rgba(${SNOW_SHADE},.14)`;
    g.fill();
  });
  for (const { x, y, rx, ry, seed, crack } of pools) {
    const shape = () => blobPath(g, x, y, rx, ry, rng(seed), 10, 0.35);
    shape();
    g.strokeStyle = "rgba(255,255,255,.92)"; // the rim of snow
    g.lineWidth = Math.max(px * 2.5, 0.025);
    g.stroke();
    const gr = g.createLinearGradient(x - rx, y - ry, x + rx, y + ry);
    gr.addColorStop(0, "#d6e4f0");
    gr.addColorStop(1, "#8aa6c3");
    g.fillStyle = gr;
    g.fill();
    g.strokeStyle = "rgba(66,90,126,.45)";
    g.lineWidth = Math.max(px, 0.008);
    g.stroke();
    if (upx * rx > 6) {
      g.strokeStyle = "rgba(70,98,136,.55)";
      g.lineWidth = Math.max(px * 0.8, 0.005);
      g.beginPath();
      g.moveTo(x - rx * 0.7, y + ry * (crack[0] - 0.5));
      g.lineTo(x + rx * (crack[1] - 0.5) * 0.6, y + ry * (crack[2] - 0.5) * 0.5);
      g.lineTo(x + rx * 0.6, y - ry * (crack[0] - 0.5));
      g.stroke();
    }
    g.strokeStyle = "rgba(255,255,255,.95)";
    g.lineWidth = Math.max(px * 1.1, 0.01);
    g.beginPath();
    g.moveTo(x - rx * 0.5, y - ry * 0.3);
    g.lineTo(x - rx * 0.15, y - ry * 0.3);
    g.stroke();
  }
  clumps.sort((p, q) => p.cy - q.cy);
  const lw = Math.max(px * 0.8, 0.006);
  for (const { cx, cy, stems } of clumps) {
    for (const [a, b, c, d] of stems) {
      const bx = cx + (a - 0.5) * 0.05, hh = 0.07 + b * 0.07, lean = (a - 0.5) * 0.08 + (c - 0.5) * 0.04; // fanning out
      g.strokeStyle = d < 0.4 ? "#8c7f66" : "#b9ad92";
      g.lineWidth = lw;
      g.beginPath();
      g.moveTo(bx, cy);
      g.quadraticCurveTo(bx + lean * 0.3, cy - hh * 0.6, bx + lean, cy - hh);
      g.stroke();
      if (upx > 40 && d > 0.85) {
        g.fillStyle = "#5a4634";
        g.beginPath();
        g.ellipse(bx + lean * 0.9, cy - hh * 0.92, lw * 1.2, Math.max(0.016, px * 2), 0, 0, TAU);
        g.fill();
      }
    }
    g.fillStyle = "rgba(255,255,255,.88)";
    g.beginPath();
    g.ellipse(cx, cy + 0.004, 0.05, 0.012, 0, 0, TAU);
    g.fill();
  }
}

// --- the stone, the white stone and the Wizard's Vale: tors, scars and rings of cairns ------------------------------

/**
 * A tor (upright; anchor the middle of its footing) on a hill top: weathered granite in 2-3 stacks side by side, one of
 * them the tallest: each stack 1-3 rounded slabs a little askew, some split by a joint (from 6 device px across), each
 * slab with a pale lit top, a grey face and a dark shaded end inside an ink outline; loose boulders (clitter) about its
 * foot. About 0.32 R across and 0.1-0.24 R tall.
 */
function paintTor(g, upx, v) {
  const r = rng(v * 797 + 101);
  const px = 1 / upx;
  const slabs = [];
  const stacks = 2 + (r() < 0.55 ? 1 : 0), main = Math.floor(r() * stacks);
  for (let k = 0; k < stacks; k++) {
    const sx = ((k + 0.5) / stacks - 0.5) * 0.22 + (r() - 0.5) * 0.03, tall = k === main;
    let y = (r() - 0.5) * 0.01, w = 0.055 + r() * 0.03, x = sx;
    for (let t = 0, n = tall ? 2 + Math.floor(r() * 2) : 1 + Math.floor(r() * 2); t < n; t++) {
      const h = 0.045 + r() * 0.025;
      slabs.push({ x, y, w, h, tilt: (r() - 0.5) * 0.1, round: 0.3 + r() * 0.2, joint: r() < 0.4 ? 0.3 + r() * 0.4 : 0, bulge: r() * h * 0.14 });
      y -= h * 0.95;
      x += (r() - 0.5) * w * 0.4;
      w *= 0.8 + r() * 0.2;
    }
  }
  slabs.sort((p, q) => q.y - p.y || p.x - q.x); // the lowest slabs first, so those above sit on them
  const clitter = Array.from({ length: 4 }, () => [(r() - 0.5) * 0.4, 0.004 + r() * 0.016, 0.012 + r() * 0.012]);
  softShadow(g, 0.07, 0.01, 0.2, 0.045, 0.42);
  for (const [cx, cy, cr] of clitter) softShadow(g, cx + cr * 0.6, cy + 0.003, cr * 1.4, cr * 0.4, 0.3);
  const ink = Math.max(px, 0.008);
  for (const [cx, cy, cr] of clitter) {
    g.beginPath();
    g.ellipse(cx, cy - cr * 0.45, cr, cr * 0.6, 0, 0, TAU);
    g.fillStyle = "#97958e";
    g.fill();
    g.strokeStyle = css(INK, 0.7);
    g.lineWidth = ink * 0.8;
    g.stroke();
  }
  // A slab: a pillow with rounded ends and a top that bulges a little, built round its base's middle.
  const slab = ({ w: sw, h: sh, round, bulge }) => {
    const rr = sh * round;
    g.beginPath();
    g.moveTo(-sw + rr, 0);
    g.lineTo(sw - rr, 0);
    g.quadraticCurveTo(sw, 0, sw, -rr);
    g.lineTo(sw, -sh + rr);
    g.quadraticCurveTo(sw, -sh, sw - rr, -sh);
    g.quadraticCurveTo(0, -sh - bulge, -sw + rr, -sh);
    g.quadraticCurveTo(-sw, -sh, -sw, -sh + rr);
    g.lineTo(-sw, -rr);
    g.quadraticCurveTo(-sw, 0, -sw + rr, 0);
    g.closePath();
  };
  for (const s of slabs) {
    g.save();
    g.translate(s.x, s.y);
    g.rotate(s.tilt);
    slab(s);
    g.fillStyle = "#a19f98";
    g.fill();
    g.save();
    g.clip();
    g.fillStyle = "#d4d2ca"; // the lit top
    g.fillRect(-s.w - 0.01, -s.h - 0.03, s.w * 2 + 0.02, s.h * 0.42 + 0.03);
    g.fillStyle = "#63625e"; // the shaded end
    g.fillRect(s.w * 0.56, -s.h - 0.03, s.w * 0.5, s.h + 0.05);
    if (s.joint && s.w * upx > 6) {
      // A joint splitting the slab, dark below its lit lip.
      const jx = -s.w + 2 * s.w * s.joint;
      g.beginPath();
      g.moveTo(jx, 0.002);
      g.lineTo(jx + s.h * 0.12, -s.h - 0.01);
      g.strokeStyle = css(INK, 0.6);
      g.lineWidth = px;
      g.stroke();
    }
    g.restore();
    slab(s); // the path keeps the slab's turn after the restore below; its ink is drawn untransformed
    g.restore();
    g.strokeStyle = css(INK, 0.85);
    g.lineWidth = ink;
    g.stroke();
  }
}

/**
 * A limestone scar (upright; anchor the foot of its scree): a white crag broken out of a hill's face, about 0.32 R
 * across and 0.08 R high: a ragged top edge, deeply notched, inked where the turf breaks off; a pale lit face, its right
 * end in grey shade; two or three fissures down it from its notches (from 8 device px across); and a fan of white scree
 * below. Gondor's hills, scarred white: no walls and no ruins.
 */
function paintOutcrop(g, upx, v) {
  const r = rng(v * 809 + 103);
  const px = 1 / upx;
  const w = 0.13 + r() * 0.06, h = 0.062 + r() * 0.03, base = -0.032 - r() * 0.012; // base: the crag's foot
  const top = [], foot = [];
  for (let k = 0; k <= 10; k++) {
    const t = k / 10, end = Math.min(1, Math.sin(t * Math.PI) * 1.8), notch = r() < 0.3 ? 0.45 : 1; // ragged, notched
    top.push([-w + t * 2 * w + (r() - 0.5) * w * 0.06, base - h * end * notch * (0.75 + r() * 0.45)]);
    foot.push([-w * 0.92 + t * 1.84 * w, base + (r() - 0.35) * 0.008]);
  }
  const fissures = Array.from({ length: 3 }, () => [r(), r()]);
  const scree = Array.from({ length: 14 }, () => [r(), r(), r()]);
  softShadow(g, 0.04, 0.004, w * 1.2, 0.028, 0.2);
  // The scree: a pale fan from the cliff's foot down to the anchor, strewn with stones.
  poly(g, [[-w * 0.6, base + 0.003], [w * 0.55, base + 0.003], [w * 0.8, 0.004], [-w * 0.75, 0.004]]);
  g.fillStyle = "rgba(236,232,220,.8)";
  g.fill();
  const face = () => {
    g.beginPath();
    top.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
    for (let k = foot.length - 1; k >= 0; k--) g.lineTo(...foot[k]);
    g.closePath();
  };
  face();
  g.fillStyle = "#f4f1e8";
  g.fill();
  g.save();
  g.clip();
  g.fillStyle = "#c2bcad"; // the shaded end
  g.fillRect(w * 0.4, base - h * 1.8, w, h * 2.2);
  if (w * upx > 8) {
    // Fissures down the face, each from a point on the top edge, lit on their left lip.
    g.lineWidth = px;
    fissures.forEach(([a, b]) => {
      const [fx, fy] = top[1 + Math.floor(a * 9)], len = (base - fy) * (0.5 + b * 0.5);
      for (const [col, dx] of [["rgba(255,255,250,.7)", -px], [css(INK, 0.5), 0]]) {
        g.strokeStyle = col;
        g.beginPath();
        g.moveTo(fx + dx, fy);
        g.lineTo(fx + dx + (b - 0.5) * 0.012, fy + len);
        g.stroke();
      }
    });
  }
  g.restore();
  for (const [a, b, c] of scree) {
    const sx = -w * (0.6 + b * 0.15) + a * w * (1.15 + b * 0.4), sy = base + 0.006 + b * (-base - 0.006);
    g.fillStyle = c < 0.5 ? "#cbc5b6" : "#9e988b";
    g.beginPath();
    g.arc(sx, sy, Math.max(px * 0.6, 0.004 + c * 0.004), 0, TAU);
    g.fill();
  }
  // Ink: the broken turf along the top, darker, and the rest of the outline lighter.
  g.strokeStyle = css(INK, 0.85);
  g.lineWidth = Math.max(px * 1.2, 0.01);
  g.beginPath();
  top.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke();
  face();
  g.strokeStyle = css(INK, 0.45);
  g.lineWidth = Math.max(px * 0.8, 0.006);
  g.stroke();
}

/**
 * A ring of cairns (upright; anchor the ring's middle): 6-9 low piles of dark slate stones round an ellipse about 0.3 R
 * across (0.11 R deep, as the ground is seen), the far ones drawn first; each pile two or three stones, lit on the upper
 * left and inked, its capstone paler; the ground inside a little paler, trodden. A stone is never narrower than about
 * two device pixels, and its ink is lighter while it is that small. Landscape: no fire and no figure.
 */
function paintCairns(g, upx, v) {
  const r = rng(v * 821 + 107);
  const px = 1 / upx;
  const n = 6 + Math.floor(r() * 4), a0 = r() * TAU;
  const piles = [];
  for (let k = 0; k < n; k++) {
    const a = a0 + (k / n) * TAU + (r() - 0.5) * 0.3;
    piles.push({ x: Math.cos(a) * 0.15, y: Math.sin(a) * 0.055, s: 0.02 + r() * 0.01, stones: 2 + (r() < 0.4 ? 1 : 0), j: [r(), r(), r()] });
  }
  piles.sort((p, q) => p.y - q.y);
  for (const p of piles) p.s = Math.max(p.s, px * 1.1);
  const small = upx * piles[0].s < 2;
  g.fillStyle = "rgba(226,222,210,.2)"; // the trodden ground inside the ring
  g.beginPath();
  g.ellipse(0, 0, 0.13, 0.045, 0, 0, TAU);
  g.fill();
  for (const p of piles) softShadow(g, p.x + p.s, p.y + 0.003, p.s * 1.8, p.s * 0.5, 0.36);
  for (const { x, y, s, stones, j } of piles) {
    let yy = y;
    for (let k = 0; k < stones; k++) {
      const sw = s * (1 - k * 0.22), sh = sw * 0.62, sx = x + (j[k] - 0.5) * s * 0.3, cap = k === stones - 1;
      g.beginPath();
      g.ellipse(sx, yy - sh, sw, sh, 0, 0, TAU);
      g.fillStyle = cap ? "#6c717c" : "#393c43";
      g.fill();
      g.strokeStyle = css(INK, small ? 0.45 : 0.8);
      g.lineWidth = Math.max(px * (small ? 0.7 : 0.9), 0.004);
      g.stroke();
      if (!small) {
        g.fillStyle = cap ? "#a7adb6" : "#666a73";
        g.beginPath();
        g.ellipse(sx - sw * 0.35, yy - sh * 1.35, sw * 0.42, sh * 0.35, 0, 0, TAU);
        g.fill();
      }
      yy -= sh * 1.45;
    }
  }
}

// --- the table terrain.js registers ---------------------------------------------------------------------------------

const HEX_BOX = { x0: -0.92, y0: -1.02, x1: 0.92, y1: 1.02 };

export const STAMPS = {
  hedges: { box: HEX_BOX, paint: paintHedges },
  herd: { box: { x0: -0.73, y0: -0.49, x1: 0.73, y1: 0.09 }, paint: paintHerd },
  seagrass: { box: { x0: -0.2, y0: -0.3, x1: 0.36, y1: 0.06 }, paint: paintSeagrass },
  stones: { box: { x0: -0.3, y0: -0.33, x1: 0.44, y1: 0.09 }, paint: paintStones },
  barrow: { box: { x0: -0.34, y0: -0.22, x1: 0.42, y1: 0.08 }, paint: paintBarrow },
  tussock: { box: { x0: -0.27, y0: -0.25, x1: 0.29, y1: 0.07 }, paint: paintTussock },
  thicket: { box: { x0: -0.3, y0: -0.25, x1: 0.36, y1: 0.08 }, paint: paintThicket },
  ashscrub: { box: { x0: -0.16, y0: -0.21, x1: 0.21, y1: 0.05 }, paint: paintAshscrub },
  slag: { box: { x0: -0.27, y0: -0.14, x1: 0.3, y1: 0.06 }, paint: paintSlag },
  ashpan: { box: HEX_BOX, paint: paintAshpan },
  cinder: { box: { x0: -0.38, y0: -0.26, x1: 0.42, y1: 0.09 }, paint: paintCinder },
  saltpan: { box: HEX_BOX, paint: paintSaltpan },
  reeds: { box: { x0: -0.22, y0: -0.31, x1: 0.25, y1: 0.05 }, paint: paintReeds },
  drift: { box: { x0: -0.31, y0: -0.17, x1: 0.29, y1: 0.07 }, paint: paintDrift },
  frozen: { box: HEX_BOX, paint: paintFrozen },
  tor: { box: { x0: -0.24, y0: -0.27, x1: 0.28, y1: 0.07 }, paint: paintTor },
  outcrop: { box: { x0: -0.22, y0: -0.17, x1: 0.25, y1: 0.04 }, paint: paintOutcrop },
  cairns: { box: { x0: -0.2, y0: -0.16, x1: 0.24, y1: 0.08 }, paint: paintCairns },
};
