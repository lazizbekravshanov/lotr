// Stamps of the open lands (the Shire, the Mark, the downs and the Wild), and the painting helpers they share with
// terrain.js. terrain.js registers STAMPS in its SPRITES and plans where each stamp goes (planCell); this module only
// paints. It is pure: it imports theme.js, color.js and sprites.js's rng and touches no DOM at module level, so node
// can import it.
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
};
