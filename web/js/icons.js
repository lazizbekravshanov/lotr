// icons.js — single-source vector icon set for canvas and DOM.
//
// Every icon is drawn in a 24x24 box as one or more SVG path strings. Filled
// paths use the even-odd rule, so a sub-path inside another one cuts a hole
// (that is how the chest gets its keyhole and the cup shows the tone of its
// inside). Overlapping solid parts are kept in separate path entries so they
// never cancel out.
//
// The hand is an engraver's, after the woodcuts and hand-drawn maps of old books: a bold silhouette that reads at
// 16px, the tone for a shaded side or a second figure, and a few engraved lines (0.8 to 1.1) for hatching and seams.
//
// Glyphs are two-tone. Each path entry is one of three layers, painted in this order:
//   tone   (T / TS)  secondary parts (the person behind, smoke, a box's shaded side) at ~55% of the glyph colour
//   main   (F / S)   the glyph itself, in the glyph colour (a soft top-lit gradient on canvas)
//   detail (D)       thin "engraved" lines on top of the glyph (dark ink on light glyphs)
// Main strokes use one of two weights (2.2 primary, 1.6 secondary) so the set reads as one family.
//
//   svgIcon(id, {size, title})              -> inline <svg> string (currentColor)
//   drawIcon(ctx, id, x, y, size, opts)     -> canvas, centred at x,y (cached sprites, see below)
//   hasIcon(id)                             -> boolean
//   medallionColors(id, {bg, color})        -> {bg, face, color}: the colours a medallion paints for the icon
//
// All drawings are original.

// ---------------------------------------------------------------- helpers
const f = (n) => +n.toFixed(2);

/** Full circle as a path string. */
function circle(cx, cy, r) {
  return `M${f(cx - r)} ${f(cy)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`;
}

/** Ellipse rotated by deg around its centre. */
function ellipse(cx, cy, rx, ry, deg = 0) {
  const a = (deg * Math.PI) / 180;
  const dx = Math.cos(a) * rx, dy = Math.sin(a) * rx;
  const x1 = cx - dx, y1 = cy - dy, x2 = cx + dx, y2 = cy + dy;
  return `M${f(x1)} ${f(y1)}A${f(rx)} ${f(ry)} ${f(deg)} 1 0 ${f(x2)} ${f(y2)}A${f(rx)} ${f(ry)} ${f(deg)} 1 0 ${f(x1)} ${f(y1)}Z`;
}

/** Polygon from [x,y] pairs. */
function poly(pts) {
  return 'M' + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'Z';
}

/** Rotate a list of points around (cx,cy). */
function rot(pts, cx, cy, deg) {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return pts.map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c]);
}

/** Rounded rectangle. */
function rrect(x, y, w, h, r) {
  return `M${f(x + r)} ${f(y)}H${f(x + w - r)}a${r} ${r} 0 0 1 ${r} ${r}V${f(y + h - r)}a${r} ${r} 0 0 1 ${-r} ${r}H${f(x + r)}a${r} ${r} 0 0 1 ${-r} ${-r}V${f(y + r)}a${r} ${r} 0 0 1 ${r} ${-r}Z`;
}

/** A pointed oval (a head of grain, a leaf): tips `len` apart along deg, `w` across at the middle. */
function leaf(cx, cy, len, w, deg = 0) {
  const a = (deg * Math.PI) / 180, ux = Math.cos(a), uy = Math.sin(a), h = len / 2;
  const x1 = cx - ux * h, y1 = cy - uy * h, x2 = cx + ux * h, y2 = cy + uy * h;
  // a quadratic's control point sits twice as far out as the curve's widest point
  return `M${f(x1)} ${f(y1)}Q${f(cx - uy * w)} ${f(cy + ux * w)} ${f(x2)} ${f(y2)}Q${f(cx + uy * w)} ${f(cy - ux * w)} ${f(x1)} ${f(y1)}Z`;
}

/** An ear of grain centred on (cx, cy), its tip along deg: a plump oval with the seams between its kernels cut as chevrons. */
function ear(cx, cy, len, w, deg) {
  // The seams thin out on heads shorter than 6, so the upper one never reaches past the head's edge at any length.
  const a = 0.3 * w, h = 0.15 * len, t = 0.85 * Math.min(1, len / 6);
  const seam = (y0) => poly(rot([[-a, y0 - h / 2], [0, y0 + h / 2], [a, y0 - h / 2], [a, y0 - h / 2 - t], [0, y0 + h / 2 - t], [-a, y0 - h / 2 - t]], cx, cy, deg + 90));
  return leaf(cx, cy, len, w, deg) + seam(0.2 * len) + seam(-0.05 * len);
}

/** A flame standing on (cx, base), h tall and w across, its tip leaning right and a lesser tongue on its left. */
function flame(cx, base, h, w) {
  const X = (u) => f(cx + u * w), Y = (v) => f(base - v * h);
  return `M${X(0.08)} ${Y(1)}C${X(0.22)} ${Y(0.78)} ${X(0.5)} ${Y(0.62)} ${X(0.5)} ${Y(0.34)}C${X(0.5)} ${Y(0.12)} ${X(0.26)} ${Y(0)} ${X(0)} ${Y(0)}` +
    `C${X(-0.26)} ${Y(0)} ${X(-0.5)} ${Y(0.12)} ${X(-0.5)} ${Y(0.36)}C${X(-0.5)} ${Y(0.54)} ${X(-0.36)} ${Y(0.66)} ${X(-0.22)} ${Y(0.76)}` +
    `C${X(-0.2)} ${Y(0.62)} ${X(-0.12)} ${Y(0.54)} ${X(-0.02)} ${Y(0.52)}C${X(-0.08)} ${Y(0.7)} ${X(-0.02)} ${Y(0.86)} ${X(0.08)} ${Y(1)}Z`;
}

/** A crystal standing on (x, y), leaning deg: its lit left half and its shaded right half, h tall and 2·hw across. */
function crystal(x, y, h, hw, deg = 0) {
  return [
    poly(rot([[-hw, 0], [-hw, 1.4 * hw - h], [0, -h], [0, 0]], x, y, deg)),
    poly(rot([[0, 0], [0, -h], [hw, 1.4 * hw - h], [hw, 0]], x, y, deg)),
  ];
}

/** A scalloped round (a flower's head, a tree's crown): n round lobes about (cx, cy) reaching out to r, the cusps between them `depth` in from it, the first lobe at deg. */
function lobed(cx, cy, r, n, depth, deg = -90) {
  const s = (2 * Math.PI) / n, a0 = (deg * Math.PI) / 180, rc = r - depth;
  // each lobe is a circular arc between two cusps, sized so that its crown touches r
  const A = r - rc * Math.cos(s / 2), h = rc * Math.sin(s / 2), t = (A * A - h * h) / (2 * A), rho = A - t;
  const at = (a) => `${f(cx + Math.cos(a) * rc)} ${f(cy + Math.sin(a) * rc)}`;
  let d = `M${at(a0 - s / 2)}`;
  for (let k = 0; k < n; k++) d += `A${f(rho)} ${f(rho)} 0 ${t > 0 ? 1 : 0} 1 ${at(a0 + (k + 0.5) * s)}`;
  return d + 'Z';
}

/** Star polygon with n points, outer radius r, inner radius r·inner (first point straight up). */
function star(cx, cy, r, inner = 0.45, n = 5) {
  const pts = [];
  for (let k = 0; k < n * 2; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / n, rr = k % 2 ? r * inner : r;
    pts.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]);
  }
  return poly(pts);
}

/** n rays about (cx, cy) from r1 out to r2, each 2·w radians across at its root, the first at deg; lens, when given, are their lengths in turn. */
function rays(cx, cy, r1, r2, n, w, deg = 0, lens = null) {
  let d = '';
  for (let k = 0; k < n; k++) {
    const a = ((deg + (360 * k) / n) * Math.PI) / 180, r = lens ? lens[k % lens.length] : r2;
    d += poly([[cx + r1 * Math.cos(a - w), cy + r1 * Math.sin(a - w)], [cx + r * Math.cos(a), cy + r * Math.sin(a)], [cx + r1 * Math.cos(a + w), cy + r1 * Math.sin(a + w)]]);
  }
  return d;
}

/** A pick's head centred on (x, y) and lying along deg, its points curving back toward the handle. */
function pick(x, y, deg) {
  return poly(rot([[-5, 1.3], [-2.6, -0.2], [0, -0.85], [2.6, -0.2], [5, 1.3], [2.6, 0.65], [0, 0.45], [-2.6, 0.65]], x, y, deg));
}

/** A cube standing corner-on about (cx, cy), edge a: its lit top and left faces as one path, its shaded right face as another. */
function cube(cx, cy, a) {
  const h = 0.866 * a, g = 0.35;
  return [
    poly([[cx, cy - a + g], [cx + h - g, cy - a / 2], [cx, cy - g], [cx - h + g, cy - a / 2]]) +
      poly([[cx - h, cy - a / 2 + g], [cx - 0.6 * g, cy + 0.4 * g], [cx - 0.6 * g, cy + a], [cx - h, cy + a / 2]]),
    poly([[cx + 0.6 * g, cy + 0.4 * g], [cx + h, cy - a / 2 + g], [cx + h, cy + a / 2], [cx + 0.6 * g, cy + a]]),
  ];
}

/** An upright barrel from y1 down to y0, its heads hw either side of cx, swelling by `bulge` at the waist, a hoop near each head. */
function barrel(cx, y1, y0, hw, bulge) {
  const m = (y1 + y0) / 2, k = hw + 2 * bulge;
  const hoop = (y) => `M${f(cx - hw + 0.5)} ${f(y)}Q${f(cx)} ${f(y + 0.6)} ${f(cx + hw - 0.5)} ${f(y)}V${f(y + 0.8)}Q${f(cx)} ${f(y + 1.4)} ${f(cx - hw + 0.5)} ${f(y + 0.8)}Z`;
  return `M${f(cx - hw)} ${f(y1)}Q${f(cx)} ${f(y1 - 0.9)} ${f(cx + hw)} ${f(y1)}Q${f(cx + k)} ${f(m)} ${f(cx + hw)} ${f(y0)}` +
    `Q${f(cx)} ${f(y0 + 0.9)} ${f(cx - hw)} ${f(y0)}Q${f(cx - k)} ${f(m)} ${f(cx - hw)} ${f(y1)}Z` + hoop(y1 + 1.6) + hoop(y0 - 2.8);
}

/** A wheel of radius r about (cx, cy): its rim and hub whole, and the gaps between its six spokes cut out. */
function wheel(cx, cy, r) {
  const ro = r - 1.1, rh = 0.3 * r, dO = Math.asin(0.4 / ro), dH = Math.asin(0.4 / rh);
  const at = (rr, a) => `${f(cx + rr * Math.cos(a))} ${f(cy + rr * Math.sin(a))}`;
  let d = circle(cx, cy, r);
  for (let k = 0; k < 6; k++) {
    const a1 = (k * Math.PI) / 3, a2 = ((k + 1) * Math.PI) / 3;
    d += `M${at(ro, a1 + dO)}A${f(ro)} ${f(ro)} 0 0 1 ${at(ro, a2 - dO)}L${at(rh, a2 - dH)}A${f(rh)} ${f(rh)} 0 0 0 ${at(rh, a1 + dH)}Z`;
  }
  return d;
}

/**
 * Points about a centre (cx, cy), each halved along its axis: its left half, as seen from the centre looking out, is lit
 * and its right half shaded. Each point is [its tip, the corner at the foot of its left side, the corner at the foot of its right side].
 * The halves stop `hub` short of the centre, so no two of them touch there; a boss laid over the centre closes the gap.
 * Returns [the lit halves, the shaded halves].
 */
function halves(cx, cy, points, hub) {
  const toward = ([x, y]) => { const d = Math.hypot(x - cx, y - cy); return [cx + ((x - cx) * hub) / d, cy + ((y - cy) * hub) / d]; };
  let lit = '', shade = '';
  for (const [tip, left, right] of points) {
    lit += poly([toward(left), left, tip, toward(tip)]);
    shade += poly([toward(tip), tip, right, toward(right)]);
  }
  return [lit, shade];
}

/** A star of n points about (cx, cy), the first straight up, each point halved along its axis: [the lit halves, the shaded halves]. */
function cutStar(cx, cy, r, inner = 0.42, n = 5, hub = 0.9) {
  const s = Math.PI / n, at = (rr, a) => [cx + rr * Math.cos(a), cy + rr * Math.sin(a)];
  return halves(cx, cy, Array.from({ length: n }, (_, k) => {
    const a = -Math.PI / 2 + 2 * s * k;
    return [at(r, a), at(r * inner, a - s), at(r * inner, a + s)];
  }), hub);
}

/**
 * A compass rose about (cx, cy): four great points, north rn long and the others rc, from notches that lie ri out, and
 * four lesser points rl long rising from those notches, each point halved along its axis. A lesser point's sides rest on
 * the edges of the great points either side of it, a third of the way out from its notch. Returns [the great points' lit
 * halves, their shaded halves, the lesser points' lit halves, their shaded halves]; the great points stop `hub` short of
 * the centre for its boss.
 */
function rose(cx, cy, rn, rc, rl, ri, hub = 0.9) {
  const at = (r, deg) => [cx + r * Math.cos((deg * Math.PI) / 180), cy + r * Math.sin((deg * Math.PI) / 180)];
  const tip = (deg) => at(deg === -90 ? rn : rc, deg);
  let lit = '', shade = '';
  for (const a of [-135, -45, 45, 135]) {
    const n = at(ri, a), side = (deg) => { const [x, y] = tip(deg); return [n[0] + (x - n[0]) * 0.34, n[1] + (y - n[1]) * 0.34]; };
    lit += poly([n, side(a - 45), at(rl, a)]);
    shade += poly([n, at(rl, a), side(a + 45)]);
  }
  return [...halves(cx, cy, [-90, 0, 90, 180].map((a) => [tip(a), at(ri, a - 45), at(ri, a + 45)]), hub), lit, shade];
}

/** A snowflake of six arms about (cx, cy), r long, the first straight up, each arm barbed twice: [the arms, the barbs], to be stroked. */
function snowflake(cx, cy, r) {
  const at = (x, y, rr, deg) => [x + rr * Math.cos((deg * Math.PI) / 180), y + rr * Math.sin((deg * Math.PI) / 180)];
  const pt = ([x, y]) => `${f(x)} ${f(y)}`;
  let arms = '', barbs = '';
  for (let k = 0; k < 6; k++) {
    const a = -90 + 60 * k;
    arms += `M${pt([cx, cy])}L${pt(at(cx, cy, r, a))}`;
    for (const [out, len] of [[0.52 * r, 0.27 * r], [0.79 * r, 0.19 * r]]) {
      const p = at(cx, cy, out, a);
      barbs += `M${pt(at(...p, len, a - 55))}L${pt(p)}L${pt(at(...p, len, a + 55))}`;
    }
  }
  return [arms, barbs];
}

const S = (d, width = 2.2) => ({ d, stroke: 'currentColor', width });
const F = (d) => ({ d });
/** Secondary-tone fill / stroke (drawn behind the main glyph, lighter). */
const T = (d) => ({ d, tone: true });
const TS = (d, width = 2.2) => ({ d, stroke: 'currentColor', width, tone: true });
/** Engraved detail line, drawn over the glyph. */
const D = (d, width = 1.1) => ({ d, detail: true, width });

/** One of the folk, full length: a head over a cloak that widens to the hem; k scales the head and the cloak, hat adds a brimmed hat. */
function folk(cx, top, bottom, k = 1, hat = false) {
  const r = 2.7 * k, sy = top + 2 * r + 0.7 * k, sw = 3.3 * k, hw = 4.7 * k, cy = top + r, by = cy - 0.35 * r;
  return [
    circle(cx, cy, r),
    `M${f(cx - sw)} ${f(sy + 2.6 * k)}C${f(cx - sw)} ${f(sy + 0.6 * k)} ${f(cx - 2 * k)} ${f(sy)} ${f(cx)} ${f(sy)}` +
      `C${f(cx + 2 * k)} ${f(sy)} ${f(cx + sw)} ${f(sy + 0.6 * k)} ${f(cx + sw)} ${f(sy + 2.6 * k)}` +
      `L${f(cx + hw)} ${f(bottom)}Q${f(cx)} ${f(bottom + 1.2 * k)} ${f(cx - hw)} ${f(bottom)}Z`,
    ...(hat ? [`M${f(cx - 1.75 * r)} ${f(by)}Q${f(cx)} ${f(by + 0.75 * r)} ${f(cx + 1.75 * r)} ${f(by)}Q${f(cx + 1.1 * r)} ${f(by - 0.45 * r)} ${f(cx + 0.8 * r)} ${f(by - 0.4 * r)}` +
      `C${f(cx + 0.85 * r)} ${f(cy - 1.55 * r)} ${f(cx - 0.85 * r)} ${f(cy - 1.55 * r)} ${f(cx - 0.8 * r)} ${f(by - 0.4 * r)}Q${f(cx - 1.1 * r)} ${f(by - 0.45 * r)} ${f(cx - 1.75 * r)} ${f(by)}Z`] : []),
  ];
}

/**
 * A name tag L long and H high, centred on (cx, cy) and turned deg from lying flat with its point to the left: a card
 * whose left end is cut to a blunt point, its far corners rounded, and an eyelet 3.2 across by the point, its walls at
 * least 1.3 thick. Returns [the card with its eyelet cut, the eyelet's centre].
 */
function nameTag(cx, cy, deg, L = 16, H = 9.4) {
  const a = L / 2, b = H / 2, c = 2.6, r = 1;
  const at = (x, y) => rot([[x, y]], cx, cy, deg)[0];
  const P = (x, y) => at(x, y).map(f).join(' ');
  const eye = at(-a + 2.9, 0);
  return [
    `M${P(-a + c, -b)}L${P(a - r, -b)}Q${P(a, -b)} ${P(a, -b + r)}L${P(a, b - r)}Q${P(a, b)} ${P(a - r, b)}L${P(-a + c, b)}` +
      `L${P(-a, b - c)}L${P(-a, -b + c)}Z` + circle(eye[0], eye[1], 1.6),
    eye,
  ];
}

// ---------------------------------------------------------------- icons
const RAW = {
  // ---- yields
  'y-food': {
    // Harvest: a sheaf of wheat bound at the waist, its heads in a crown, the back stalks spread in the second tone
    bg: '#4f7a22',
    paths: [
      T('M10.6 15.4C9.4 18 7.2 20.2 4.2 21.4c2 .9 4.8 1.2 7.8 1.2s5.8-.3 7.8-1.2c-3-1.2-5.2-3.4-6.4-6Z'),
      F('M10.4 14.4C10.2 16.8 8.8 19.4 6.4 21.4Q7.6 22.6 9.2 22Q10.6 22.8 12 22.1Q13.4 22.8 14.8 22Q16.4 22.6 17.6 21.4C15.2 19.4 13.8 16.8 13.6 14.4Z'),
      S('M12 8.4V12.6M10 9L11.2 12.6M14 9L12.8 12.6M8.3 10.8L10.6 12.8M15.7 10.8L13.4 12.8', 1.6),
      F(ear(6.4, 8.4, 6, 3.1, -128)), F(ear(17.6, 8.4, 6, 3.1, -52)),
      F(ear(9, 5.8, 6.6, 3.2, -108)), F(ear(15, 5.8, 6.6, 3.2, -72)),
      F(ear(12, 4.8, 7, 3.3, -90)),
      F('M8.8 12.3Q12 13.1 15.2 12.3V14.5Q12 15.3 8.8 14.5Z'),
      D('M9.2 14.5Q12 15.3 14.8 14.5', 0.9),
      D('M11.3 15.6c-.3 2.2-1.2 4.2-2.6 5.8M12.7 15.6c.3 2.2 1.2 4.2 2.6 5.8', 0.9),
    ],
  },
  'y-production': {
    // Craft: a smith's hammer raised over an anvil, a spark between them
    bg: '#7a4a24',
    paths: [
      T(star(20.4, 9.2, 2.2, 0.3, 4)),
      F('M2 12.3Q4.8 11.8 7.6 11.8H20.8V14.2Q17.4 14.4 16.4 16.4V18.4Q17.6 19.4 20.2 20.2V21.8H15.2Q13.5 19.8 11.8 21.8H6.6V20.2Q9.4 19.4 10.6 18.4V16.6Q9.4 14.6 6.4 14Q4 13.4 2 12.3Z'),
      S('M15.2 5.2L7.2 10.4', 2.2),
      F(poly(rot([[3.6, -1.8], [-1.4, -1.6], [-3.6, -0.5], [-3.6, 0.5], [-1.4, 1.6], [3.6, 1.8]], 16, 4.6, 56.3))),
      D('M3.6 12.9Q6 13.7 8.6 13.8H20.4', 0.9),
    ],
  },
  'y-gold': {
    // Gold: a heap of coins at the foot of a cup; the inside of the cup shows in the tone
    bg: '#9a7414',
    paths: [
      T(ellipse(17, 3, 3.9, 0.8)),
      F('M12.4 3C12.4 2.2 14.4 1.8 17 1.8S21.6 2.2 21.6 3C21.6 7 19.8 9.2 17.7 9.8V11C18.5 11.2 18.5 12.4 17.7 12.6V14C19.4 14.3 20.6 15 21 16H13C13.4 15 14.6 14.3 16.3 14V12.6C15.5 12.4 15.5 11.2 16.3 11V9.8C14.2 9.2 12.4 7 12.4 3Z' +
        ellipse(17, 3, 3.9, 0.8)),
      F('M1.6 21.8C1.4 19.8 2.6 18.4 4.2 18 4.4 16.4 5.8 15.2 7.4 15.2 8 13.8 9.4 13 10.8 13.4 12.4 13.8 13.2 15 13.2 16.4 14.8 16.6 16 17.6 16.2 19 17.6 19.2 18.6 20.2 18.6 21.8Z' +
        ellipse(6.2, 19, 2.4, 1.5, -10) + ellipse(6.2, 19, 1.75, 0.9, -10) +
        ellipse(10.4, 16.3, 2.3, 1.4, -10) + ellipse(10.4, 16.3, 1.65, 0.8, -10) +
        ellipse(13.6, 19.8, 2.3, 1.4, -10) + ellipse(13.6, 19.8, 1.65, 0.8, -10)),
      D('M20 5.2C19.6 7.2 18.8 8.4 17.8 9', 0.9),
    ],
  },
  'y-science': {
    // Lore: an open book with a quill standing behind its right page
    bg: '#245d92',
    paths: [
      T('M1.2 9.6V21.2C4.6 20.6 9 21 12 22.6 15 21 19.4 20.6 22.8 21.2V9.6Z'),
      F('M14.6 10.6C15 7.4 17.4 3.4 21.8 1.2 21.8 4.6 20 7.8 16.4 9.6Z'),
      F('M2 8.6C5.4 6.8 9.4 7.2 11.4 9.4V20.8C9 19 5.4 18.6 2 19.8Z'),
      F('M22 8.6C18.6 6.8 14.6 7.2 12.6 9.4V20.8C15 19 18.6 18.6 22 19.8Z'),
      D('M4.2 11.4C6 10.6 7.8 10.6 9.4 11.6M4.2 14.2C6 13.4 7.8 13.4 9.4 14.4M4.2 17C6 16.2 7.8 16.2 9.4 17.2M14.6 14.4C16.2 13.4 18 13.4 19.8 14.2M14.6 17.2C16.2 16.2 18 16.2 19.8 17', 0.9),
      D('M15.4 9.8C16.8 6.8 18.8 4 21.4 1.8', 0.8),
    ],
  },
  'y-culture': {
    // Song: a harp, the neck curving over its strings, the strings in the tone
    bg: '#6a3488',
    paths: [
      TS('M7.8 4.6V19.4M10.9 5.4V15.8M14 5.4V12.2M17 4.6V8.6', 1.6),
      S('M4.6 3.8C3.4 9.6 3.6 15.4 5.2 20.6', 2.2),
      S('M5 3.4C8.6 1.8 10.6 5.6 14.2 4.8S18.8 2.4 20.6 4.2', 2.2),
      F(circle(4.2, 3.2, 1.8)),
      F('M19.4 5.4C21 4.8 22.4 6 21.6 7.6L10.6 21.8H5.6Z'),
      F('M3.4 20.4H11.4V22.2H3.4Z'),
      D('M17 9.8L9.4 19.2', 0.9),
    ],
  },

  // ---- UI
  pop: {
    // Folk: two of the folk side by side, the second in the tone behind
    bg: '#2f4a6b',
    paths: [
      ...folk(16.2, 3.8, 21.4, 0.92).map(T),
      ...folk(8.2, 3.4, 21.8, 1, true).map(F),
      D('M10.4 13.6c.7 2.4.8 5 .4 7.6', 0.9),
    ],
  },
  unemployment: {
    // Idle hands: a pair of work gloves hung up on a peg rail
    bg: '#6b3a2f',
    paths: [
      T('M19.6 6H12.8V9.6H13.2V18C13.2 20.8 14.4 22.4 16.2 22.4S19.2 20.8 19.2 18V15.8C20.4 16.8 21.6 16.8 21.8 15.6 22 13.6 21 12 19.2 11.6V9.6H19.6Z'),
      S('M2.4 3H21.6', 2.2),
      S('M7.8 3V5M16.2 3V6', 1.6),
      F('M4.4 5H11.2V8.6H10.8V17C10.8 19.8 9.6 21.4 7.8 21.4S4.8 19.8 4.8 17V14.8C3.6 15.8 2.4 15.8 2.2 14.6 2 12.6 3 11 4.8 10.6V8.6H4.4Z'),
      D('M6.8 21V18.2M8.8 21V18.2M4.8 8.6H10.8', 0.9),
    ],
  },
  pedia: {
    // the Almanac, a great bound book: clasps across a thick fore-edge, the leaves in the tone; the groove at the
    // spine and the lozenge boss are cut through the cover, so the book still reads below 16px, where details drop
    bg: '#5a3d22',
    paths: [
      T('M16.8 3.4H20.2V20.6H16.8Z'),
      F('M20 2.4H20.8Q21.6 2.4 21.6 3.2V20.8Q21.6 21.6 20.8 21.6H20Z'),
      F('M3.2 2.2H17.4V21.8H3.2Q2.4 21.8 2.4 21V3Q2.4 2.2 3.2 2.2Z' + 'M4.4 3H5.4V21H4.4Z' + poly([[10.8, 8.4], [13.4, 12], [10.8, 15.6], [8.2, 12]])),
      F('M15.6 6H21.6V8.4H15.6Z' + 'M15.6 15.6H21.6V18H15.6Z'),
      D('M18 3.8V5.6M18 8.8V15.2M18 18.4V20.2M19.2 3.8V5.6M19.2 8.8V15.2M19.2 18.4V20.2', 0.8),
    ],
  },
  search: {
    // a reading glass with a turned handle, a glint on the glass
    paths: [
      T(circle(9.6, 9.6, 5.6)),
      F(circle(9.6, 9.6, 7.6) + circle(9.6, 9.6, 5.6)),
      F(poly(rot([[7.2, -1.9], [8.8, -1.9], [8.8, -1.2], [9.8, -1.2], [9.8, -1.6], [15.2, -2.1], [16, -1.7], [16.5, -0.9],
        [16.6, 0], [16.5, 0.9], [16, 1.7], [15.2, 2.1], [9.8, 1.6], [9.8, 1.2], [8.8, 1.2], [8.8, 1.9], [7.2, 1.9]], 9.6, 9.6, 45))),
      S('M6.2 8.6A3.6 3.6 0 0 1 8.6 6.2', 1.6),
    ],
  },
  share: {
    // an arrow loosed up and away, fletched in the tone
    paths: [
      T(poly(rot([[0.6, 0.5], [4.8, 0.5], [3.8, 2.7], [-0.4, 2.9]], 4.6, 19.4, -75.2)) +
        poly(rot([[0.6, -0.5], [4.8, -0.5], [3.8, -2.7], [-0.4, -2.9]], 4.6, 19.4, -75.2))),
      S('M4.6 19.4C6.4 12.6 10.6 8.2 16.6 7', 2.2),
      F(poly([[22.6, 5.8], [14.9, 3.7], [17.4, 6.9], [16.4, 10.8]])),
    ],
  },
  help: {
    // a question mark cut in the old way, swelling on its bow, with a lozenge for its point
    paths: [
      F('M5.4 7.8C5.4 4.2 8.4 2 12.2 2 16.4 2 19 4.6 19 7.6 19 10.6 16.6 12 14.6 13 13.6 13.6 13.4 14.4 13.4 15.6H10.8' +
        'C10.8 13.6 11.4 12.4 13 11.2 14.8 9.8 15.4 8.8 15.4 7.4 15.4 5.6 14.2 4.4 12 4.4 10.2 4.4 9.2 5.4 9 6.4' +
        'C9.6 6.8 9.8 7.4 9.8 8 9.8 9.2 8.8 10 7.6 10 6.2 10 5.4 9 5.4 7.8Z'),
      F(poly([[12.1, 17.2], [14.3, 19.5], [12.1, 21.8], [9.9, 19.5]])),
    ],
  },
  close: {
    // two tapered strokes crossed, as a quill makes them
    paths: [45, -45].map((a) => F(poly(rot([[-9.4, -0.9], [-8.4, -1.4], [0, -2], [8.4, -1.4], [9.4, -0.9], [9.7, 0],
      [9.4, 0.9], [8.4, 1.4], [0, 2], [-8.4, 1.4], [-9.4, 0.9], [-9.7, 0]], 12, 12, a)))),
  },
  names: {
    // the Names switch, between the names of the tales and the real ones: two name tags, the far one in the tone, a
    // string tied through the near one's eyelet (kept clear of the hole, so it stays round) and its name written on it
    // in engraved lines. Both lie on one slant, so they never cross.
    paths: (() => {
      const turn = 32, [cx, cy] = [10.2, 13.9];
      const [far] = nameTag(13.8, 10, turn), [near, [ex, ey]] = nameTag(cx, cy, turn);
      const line = (x0, x1, y) => { const [[ax, ay], [bx, by]] = rot([[x0, y], [x1, y]], cx, cy, turn); return `M${f(ax)} ${f(ay)}L${f(bx)} ${f(by)}`; };
      return [
        T(far),
        F(near),
        S(`M${f(ex)} ${f(ey - 2.5)}C${f(ex - 0.6)} ${f(ey - 4.4)} ${f(ex - 2.8)} ${f(ey - 5.6)} ${f(ex - 3.4)} ${f(ey - 8.4)}`, 1.6),
        D(line(-2.2, 4.8, -1.6) + line(-2.2, 2.8, 1.4), 0.9),
      ];
    })(),
  },
  resources: {
    // the riches under the land: crystals breaking out of a rock, lit on one face and shaded on the other
    bg: '#2c5f6b',
    paths: [
      ...[[11.6, 19.4, 16.6, 3.1, -4], [17, 19.8, 10.6, 2.5, 26], [6.4, 19.8, 9.4, 2.4, -30]].flatMap(([x, y, h, w, a]) => {
        const [lit, shade] = crystal(x, y, h, w, a);
        return [T(shade), F(lit)];
      }),
      F('M2.4 22C2.6 19.8 4.2 18.6 6.4 18.8 8 17.8 10.6 17.8 12.4 18.6 14.6 17.6 17.6 17.8 19.2 19 20.8 19.2 21.8 20.4 21.6 22Z'),
      D('M6.6 20.4l1.6.8M14.8 20.2l1.4-.6', 0.9),
    ],
  },
  terrain: {
    // a map: a sheet unrolled between its two rods, mountains and a river left in ink
    bg: '#4e6a2e',
    paths: [
      T(rrect(1.6, 1.8, 20.8, 3, 1.5) + rrect(1.6, 19.2, 20.8, 3, 1.5)),
      F('M3.4 5.2H20.6V18.8H3.4Z' + poly([[5, 12.6], [8.4, 6.8], [11.8, 12.6]]) + poly([[12.2, 12.6], [14.8, 8.6], [17.4, 12.6]]) +
        'M4.8 16.6C8 15 10.4 17.6 13.6 15.8 15.4 14.8 17.2 14.2 19.2 14.2V15.4C17.4 15.4 16 16 14.2 17 10.6 19.2 8 16.4 4.8 17.8Z'),
    ],
  },
  layers: {
    // the lenses are seeing-stones: a stone on its stand, the stand in the tone, a band of mist cut through the stone
    // so that it never reads as a bare bulb
    paths: [
      T('M7.4 15.6Q12 18.4 16.6 15.6L15.2 18.8H8.8Z' + 'M5.2 21.8C5.2 20 6.6 19.4 8.6 19.4H15.4C17.4 19.4 18.8 20 18.8 21.8Z'),
      F(circle(12, 9.4, 7.4) + 'M6.6 10.4C7 6.6 11.6 5.4 13.2 8.2 14.2 10 15.6 10.6 17.4 9 16.8 12.4 13 13.2 11.6 10.6 10.6 8.8 8.4 8.4 6.6 10.4Z'),
    ],
  },

  // ---- lens groups
  'g-people': {
    // Folk: a family, two grown and a child, one grown figure in the tone behind
    bg: '#2f4a6b',
    paths: [
      ...folk(15.6, 2, 21.2, 0.95).map(T),
      ...folk(7, 3.4, 21.8, 0.95, true).map(F),
      ...folk(16.4, 10, 22, 0.66).map(F),
      D('M9.1 13.8c.6 2.4.7 4.8.3 7.2', 0.9),
    ],
  },
  'g-prosperity': {
    // Hearth and hoard: an iron-bound chest seen from the corner, its end in the tone, a keyhole in front
    bg: '#7a5a14',
    paths: [
      T('M16.4 10.2C16.4 8.2 17.5 6.1 18.8 5.4 20.1 4.7 21.2 5.8 21.2 7.8Z' + 'M16.4 10.8L21.2 8.4V17.8L16.4 20.2Z'),
      F('M2.4 10.2C2.4 8.2 3.5 6.1 4.8 5.4H18.8C17.5 6.1 16.4 8.2 16.4 10.2Z'),
      F('M2.4 10.8H16.4V21.8H13.8V20.6H5V21.8H2.4Z' + 'M9.4 12.4A1.3 1.3 0 0 1 10.1 14.8L10.6 17.2H8.2L8.7 14.8A1.3 1.3 0 0 1 9.4 12.4Z'),
      D('M6.2 5.8V20.4M12.6 5.8V20.4', 1),
      D('M18 13.4v5.6M19.8 12.6v5.4', 0.8),
    ],
  },
  'g-knowledge': {
    // Lore: a scholar's oil lamp burning on a closed book, the book in the tone
    bg: '#245d92',
    paths: [
      T('M3.4 18.2H20.2V21.8H3.4C2.4 21.8 1.8 21 1.8 20S2.4 18.2 3.4 18.2Z'),
      S('M4.6 10.6C1.6 9.8 1.4 15 4.4 15.2', 2.2),
      F('M3 12.6C3 10 6.6 8.8 10.4 9 13.8 9.2 16.6 10.2 19 11.4H20.4C18.4 13.4 15.8 15.4 11.8 15.8 7.4 16.2 3 15.4 3 12.6Z' + ellipse(9.8, 10.6, 1.8, 0.6)),
      F('M8 16.2H14.4L15.4 17.6H7Z'),
      F(flame(19.2, 10, 8.6, 5)),
      D('M5.8 13.8C8.6 14.8 12.2 14.8 15.2 13.8M4.6 20H19.6', 0.9),
    ],
  },
  'g-life': {
    // Days: the sun with its rays, the crescent moon in the tone behind
    bg: '#2e6b5a',
    paths: [
      T('M8.4 9.6A6.6 6.6 0 1 0 15.6 19.2 5.2 5.2 0 0 1 8.4 9.6Z'),
      F(circle(14, 9.6, 4.2) + [0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
        const a = (k * Math.PI) / 4 - Math.PI / 2, r1 = 5.6, r2 = k % 2 ? 7.6 : 8.8, w = 0.26;
        return poly([[14 + r1 * Math.cos(a - w), 9.6 + r1 * Math.sin(a - w)], [14 + r2 * Math.cos(a), 9.6 + r2 * Math.sin(a)], [14 + r1 * Math.cos(a + w), 9.6 + r1 * Math.sin(a + w)]]);
      }).join('')),
      D(circle(14, 9.6, 2.6), 0.9),
    ],
  },
  'g-land': {
    // Land: mountains drawn in profile as a map-maker draws them, hatched on the shaded side, a farther peak in the gap
    bg: '#4e6a2e',
    paths: [
      T(poly([[8.6, 15], [12.6, 5.6], [16.8, 15]])),
      F('M1.2 20.4C3.6 16.8 5.6 11.6 8.2 3.2 9.6 7.4 11 10.8 12.6 13.4 13.6 11.6 14.8 9.8 16.4 7.8 18.4 12 20.4 16.8 22.8 20.4Z'),
      D('M9.4 6.8l-1.4 2.2M10.4 9.2l-1.4 2.2M11.6 11.4l-1.4 2.2M17.4 10.2l-1.2 2M18.6 12.6l-1.2 2M19.8 15l-1.2 2', 0.9),
    ],
  },

  // ---- lenses (each a seeing-stone that reads one measure, so each glyph shows its measure)
  'l-income': {
    // Income: a full purse, its neck drawn tight under a ruffled mouth, a coin stamped on its side and another dropping in
    bg: '#2f6b3a',
    paths: [
      F('M8.4 8L5.6 4.8C5.6 3.4 7.6 3 8.6 4.2 9.4 3 11.4 3 12 4.2 12.8 3 14.8 3.4 15 4.8L12.8 8Z'),
      F('M8.2 9C4.4 11 2.4 14 2.4 17.2 2.4 20.6 5.6 22.2 10.6 22.2S18.8 20.6 18.8 17.2C18.8 14 16.8 11 13 9Z' +
        circle(10.6, 16.2, 3.6) + circle(10.6, 16.2, 2.5)),
      F(circle(19.4, 4.4, 2.5)),
      D(circle(19.4, 4.4, 1.7), 0.8),
    ],
  },
  'l-home': {
    // Home value: a cottage under a steep roof, smoke from its chimney, a coin at its corner for what it is worth
    bg: '#6b4a2f',
    paths: [
      T(circle(13.6, 1.6, 1.1) + circle(16, 1.4, 0.8)),
      F('M1.2 10.2L8.4 2.8L11.8 6.29V3.4H13.6V8.14L15.6 10.2Z' + circle(8.4, 7.2, 1.2)),
      F('M2.6 11H14.2V11.74A5.6 5.6 0 0 0 13.72 21.6H7.8V16.6A1.6 1.6 0 0 0 4.6 16.6V21.6H2.6Z' + 'M9 13H10.4V14.6H9Z'),
      F(circle(16.6, 16.8, 4.6) + circle(16.6, 16.8, 3.5) + circle(16.6, 16.8, 2.5)),
    ],
  },
  'l-poverty': {
    // Poverty: an empty bowl, a spoon left lying in it
    bg: '#6b2f3a',
    paths: [
      F('M1.8 11.4A10.2 3 0 0 1 22.2 11.4C21.8 16.2 17.6 19.2 12 19.2S2.2 16.2 1.8 11.4Z' + ellipse(12, 11.4, 8.6, 2.1)),
      F('M8.4 19.8H15.6L16.4 21.8H7.6Z'),
      S('M13.4 11.2L20.4 3.8', 1.6),
      F(ellipse(12.4, 12, 1.8, 0.9, -20)),
      D('M3.8 14.2C5.6 16.8 8.6 18 12 18', 0.9),
    ],
  },
  'l-age': {
    // Age: an hourglass in a turned frame, most of its sand run down
    bg: '#5a4a2a',
    paths: [
      T('M4.8 4.4H6.2Q6.9 6 6.2 7.6Q6.9 9.8 6.2 12Q6.9 14.2 6.2 16.4Q6.9 18 6.2 19.6H4.8Q4.1 18 4.8 16.4Q4.1 14.2 4.8 12Q4.1 9.8 4.8 7.6Q4.1 6 4.8 4.4Z' +
        'M17.8 4.4H19.2Q19.9 6 19.2 7.6Q19.9 9.8 19.2 12Q19.9 14.2 19.2 16.4Q19.9 18 19.2 19.6H17.8Q17.1 18 17.8 16.4Q17.1 14.2 17.8 12Q17.1 9.8 17.8 7.6Q17.1 6 17.8 4.4Z'),
      F(rrect(3.4, 1.6, 17.2, 2.8, 1.2) + rrect(3.4, 19.6, 17.2, 2.8, 1.2)),
      F('M7.6 4.4H16.4C16.4 8.4 13.4 10.2 12.9 12 13.4 13.8 16.4 15.6 16.4 19.6H7.6C7.6 15.6 10.6 13.8 11.1 12 10.6 10.2 7.6 8.4 7.6 4.4Z' +
        'M8.9 5.4H15.1C14.9 8.2 12.5 9.8 12 11.2 11.5 9.8 9.1 8.2 8.9 5.4Z' + 'M12 12.8C12.5 14.2 14.9 15.8 15.1 18.6H8.9C9.1 15.8 11.5 14.2 12 12.8Z'),
      F('M9 18.6C9.6 16.8 11 15.8 12 15.6 13 15.8 14.4 16.8 15 18.6Z' + 'M10.4 8.4H13.6C13.2 9.6 12.4 10.4 12 11 11.6 10.4 10.8 9.6 10.4 8.4Z' + 'M11.75 11H12.25V15.6H11.75Z'),
    ],
  },
  'l-foreign-born': {
    // Born abroad: a round-bellied ship come over the sea under a full sail, the waves and its pennant in the tone
    bg: '#245d7a',
    paths: [
      TS('M2 21.2q1.65-1.4 3.3 0t3.3 0 3.3 0 3.3 0 3.3 0 3.3 0', 1.6),
      T(poly([[12.2, 1.2], [7.6, 2.1], [12.2, 3]])),
      S('M12.2 1.6V14.6', 1.6),
      F('M5.4 3.6Q12.2 2.4 19 3.6L18.4 11.2Q12.2 13.4 6 11.2Z' + 'M6.6 6.6Q12.2 7.6 17.8 6.6L17.7 7.4Q12.2 8.4 6.7 7.4Z'),
      F('M1.4 12.8L3.8 14.4H20.6L22.8 12.6C22.4 16.4 19.6 19 16 19.2H8.4C4.6 19 2 16.4 1.4 12.8Z' + 'M4.6 16.2H19.6Q19.2 16.8 18.8 17H5.4Q4.9 16.8 4.6 16.2Z'),
    ],
  },
  'l-degrees': {
    // Degrees: a scholar's charter, unrolled from its rod, written and sealed, the seal's ribbons in the tone
    bg: '#2a3f7a',
    paths: [
      T(poly([[11.4, 20.4], [13, 20.4], [12, 22.8], [10.8, 21.9]]) + poly([[13.8, 20.4], [15.4, 20.4], [16, 21.9], [14.8, 22.8]])),
      F(rrect(3.2, 1.2, 17.6, 3.8, 1.9) + circle(5.1, 3.1, 0.9)),
      F('M5 5.6H19V15.6Q17.4 14.8 15.6 15.8 13.8 16.8 12 16.2 10.2 15.6 8.4 16.4 6.6 17.2 5 16.2Z' + 'M7.2 7.6H16.8V8.6H7.2Z' + 'M7.2 10.2H16.8V11.2H7.2Z' + 'M7.2 12.8H13.6V13.8H7.2Z'),
      F(circle(13.4, 19.2, 2.9)),
      D(circle(13.4, 19.2, 1.7), 0.8),
    ],
  },
  'l-broadband': {
    // Broadband: beacons along a ridge, a great fire blazing on its crib of logs on the summit and a lesser one answering
    // from the shoulder, as the word passes from fire to fire
    bg: '#2a5a7a',
    paths: [
      F('M1.2 22L6 15.2 9.4 18 12 16.8 16 15.4 22.8 22Z'),
      F(flame(6, 14, 4.8, 3.6)),
      F(rrect(11.6, 12.6, 8.8, 1.5, 0.75) + rrect(12.8, 10.8, 6.4, 1.4, 0.7)),
      // the great fire: the family's flame, its lesser tongue cut deep so that the fire keeps its shape at 15 px
      F('M17.4 0.8C18 3 21.4 4.6 21.4 7.2 21.4 8.8 19.4 9.8 16.2 9.8 13 9.8 11 8.8 11 7.2 11 5.6 11.8 4.4 12.8 3.2 12.8 5 13.6 6 14.6 6.4 14.4 4.4 15.6 2.4 17.4 0.8Z'),
      D('M13.2 13.35H18.8M14.4 11.5H17.6M18.8 18.2l-1.2 1.6M20.4 19.6l-1 1.4M8.2 17.6l-.9 1.2', 0.8),
    ],
  },
  'l-commute': {
    // Commute: a stout pony, saddled and walking out to work, its far legs in the tone
    bg: '#5a3a6b',
    paths: [
      T('M14.2 15.2L13.8 20.4 14.4 21.6H12.6L12.4 15.6Z' + 'M9.8 15.6L10.8 20.2 11.2 21.6H9.4L8.6 16Z'),
      F('M4.8 10C2.4 10.8 1.6 14 2 18 2.8 16.2 3.6 14.4 4.8 13Z'),
      F('M4.6 11.4C5.2 9.6 7.2 9.2 10 9.4 12 9.6 13.2 9.4 14.4 8.4 15.4 7.4 16.4 5.4 17.6 3.6L18.2 1.8 19.2 3.2C20.4 4.2 21.6 5.8 22.6 7.4 22.9 8 22.6 8.8 21.8 8.8 21 8.8 20.2 8.4 19.6 8.6 18.8 9.2 18.2 10.4 17.8 12.2 17.4 13.6 16.8 14.6 16.4 15.2L16.6 20.2 17.4 21.6H15.2L14.8 15.6C12.8 16 10.2 16 8.4 15.6L8.2 20.2 8.6 21.6H6.4L6.6 17.8C6.2 16.6 5.2 15.4 4.8 14 4.4 13 4.4 12 4.6 11.4Z' +
        'M14.6 9.6C15.8 8.6 16.8 6.8 17.8 5L18.4 5.6C17.4 7.4 16.4 9.2 15.2 10.4Z' + 'M10.6 10.4H11.5L11.8 15.2H10.9Z'),
      F('M8 9.8C8 8.6 8.4 7.6 9 7.4 9.4 8.4 10.4 8.8 11.4 8.8S13 8.4 13.4 7.6C14 8 14.2 9 13.8 9.8Z'),
    ],
  },
  'l-homeownership': {
    // Homeowners: the key to one's own door, its bow cut in the shape of a house
    bg: '#7a5a14',
    paths: [
      F(circle(12, 7, 5.6) + 'M12 3.4L15.6 6.8H14.4V10.4H12.8V8.4H11.2V10.4H9.6V6.8H8.4Z'),
      F('M9.6 12.2H14.4V13.8H13.1V16.4H17.8V18H16V19.6H17.8V21.8H10.9V13.8H9.6Z'),
    ],
  },
  'l-uninsured': {
    // Uninsured: health cover, as a shield with a heart cut in it and a sprig of a healing herb behind
    bg: '#7a2f2f',
    paths: [
      T(leaf(18.6, 3.8, 6, 2.4, -50) + leaf(20.4, 8.6, 5, 2, -10)),
      F('M3.2 3.4Q7.6 4.4 12 2.2Q16.4 4.4 20.8 3.4V11.4C20.8 16.8 17 20.4 12 22.4 7 20.4 3.2 16.8 3.2 11.4Z' +
        'M12 16.2C9.4 14.4 7.8 12.8 7.8 10.8 7.8 9.2 9 8.2 10.2 8.2 11 8.2 11.6 8.6 12 9.4 12.4 8.6 13 8.2 13.8 8.2 15 8.2 16.2 9.2 16.2 10.8 16.2 12.8 14.6 14.4 12 16.2Z'),
    ],
  },
  'l-forest': {
    // Forest: a broad-leaved tree before two firs, as a map-maker draws a wood
    bg: '#2e5a2a',
    paths: [
      T(poly([[5.4, 4], [8.8, 9.6], [7.2, 9.6], [9.8, 14.6], [7.8, 14.6], [10.2, 19.6], [1.2, 19.6], [3.4, 14.6], [1.6, 14.6], [4, 9.6], [2.4, 9.6]]) +
        poly([[18.8, 2.4], [22, 8], [20.6, 8], [22.8, 13.2], [14.8, 13.2], [17, 8], [15.6, 8]])),
      F('M10.9 13H13.1V19.4Q13.2 21 15 21.8H9Q10.8 21 10.9 19.4Z'),
      F(lobed(12, 8.6, 7.2, 7, 1.4)),
      D('M15.6 12.8l1.6-1.4M16.8 10l1.4-1.2M16.2 6.8l1.2-1M14.4 4.6l1-.8', 0.9),
    ],
  },
  'l-farmland': {
    // Farmland: a ploughed field running to a rick of hay, a far hill in the tone
    bg: '#7a3a24',
    paths: [
      T('M1.2 13.2C3.2 10.4 5.6 9.2 8.4 9.2S12.4 10.4 13.6 12.2V13.2Z'),
      F('M13.7 12.8C13.3 10.2 14.3 7.8 16.3 7 16.7 5.8 17.9 5.4 18.7 6.2 21.3 6.8 22.7 9.6 22.3 12.8Z'),
      F('M1.2 13.8Q12 12.6 22.8 13.8V22.2H1.2Z' +
        poly([[2.4, 21.6], [3.6, 21.6], [10.6, 14.6], [10.2, 14.6]]) + poly([[8.2, 21.6], [9.4, 21.6], [11.8, 14.6], [11.5, 14.6]]) +
        poly([[14.6, 21.6], [15.8, 21.6], [12.5, 14.6], [12.2, 14.6]]) + poly([[20.4, 21.6], [21.6, 21.6], [13.8, 14.6], [13.4, 14.6]])),
      D('M15.7 9.4l.8 1.2M18.3 8.4l.6 1.4M20.3 9.8l.4 1.2', 0.9),
    ],
  },
  'l-developed': {
    // Built-up: a town of steep roofs crowded about a tower, the roofs behind in the tone
    bg: '#3f4a5a',
    paths: [
      T(poly([[5.6, 10.4], [8.4, 6.6], [10.2, 9]]) + poly([[14, 8.8], [16.4, 4.6], [18.4, 7.4]])),
      F(poly([[1.2, 11.8], [4.6, 7.8], [8, 11.8], [7.2, 11.8], [7.2, 21.8], [1.8, 21.8], [1.8, 11.8]]) + 'M3.4 13.8H5.4V15.8H3.4Z' + 'M3.4 17.6H5.4V19.6H3.4Z'),
      F('M8.4 21.8V8.6L12 1.4L15.6 8.6V21.8H13.4V18.6A1.4 1.4 0 0 0 10.6 18.6V21.8Z' + 'M11.2 10.4A.8.8 0 0 1 12.8 10.4V13H11.2Z'),
      F(poly([[16, 10.2], [19.4, 6.2], [22.8, 10.2], [22.2, 10.2], [22.2, 21.8], [16.8, 21.8], [16.8, 10.2]]) + 'M18.6 12.4H20.6V14.4H18.6Z' + 'M18.6 16.4H20.6V18.4H18.6Z'),
    ],
  },

  // ---- resources (power)
  'r-nuclear': {
    // Sun-furnace: a bottle kiln, standing as a cooling tower stands, a sun behind it in the tone
    bg: '#6b5f14',
    paths: [
      T(circle(15.8, 7.6, 3.8) + rays(15.8, 7.6, 4.8, 6.8, 10, 0.2)),
      F('M3.1 22.4C4.85 19.2 6.6 17.6 6.6 14.4 6.6 11 6.24 8 6 7.6Q10.4 5.4 14.8 7.6C14.56 8 14.2 11 14.2 14.4 14.2 17.6 15.95 19.2 17.7 22.4Z'),
      D('M12.4 12.2C12.6 15.6 14 18.6 15.8 21.6M6.8 10.2Q10.4 11 14 10.2', 0.9),
    ],
  },
  'r-hydro': {
    // Great dam, in section: deep water held behind the wall with its waves on it, the spill let out at the wall's foot
    bg: '#1f5f86',
    paths: [
      T('M1.2 22.4V6.4Q2.6 5.2 4 6.4T6.8 6.4 9.6 6.4V22.4Z'),
      S('M2 10q1.6-1.2 3.2 0t3.2 0M2 14.2q1.6-1.2 3.2 0t3.2 0M2 18.4q1.6-1.2 3.2 0t3.2 0', 1.6),
      F('M10.2 22.4V3.4H13.4L18.6 22.4Z'),
      F('M15.8 15.4Q19.8 15.2 22 19.6L20.6 20.4Q19 17.4 16.4 17.2Z'),
      D('M12.6 7.6l2.2 8M11.4 12.4l2.4 9', 0.9),
    ],
  },
  'r-pumped_storage': {
    // Pumped storage: the great dam again, its water sent up behind the wall and let down again, as the arrow says
    bg: '#1f4f7a',
    paths: [
      T('M1.2 22.4V8Q2.4 6.8 3.6 8T6 8 8.4 8V22.4Z'),
      S('M1.8 11.8q1.3-1 2.6 0t2.6 0M1.8 16q1.3-1 2.6 0t2.6 0', 1.6),
      F('M9 22.4V4.6H12L15 22.4Z'),
      S('M19 7.4V18.6', 1.6),
      F(poly([[19, 3.4], [21.6, 7.6], [16.4, 7.6]]) + poly([[19, 22.6], [21.6, 18.4], [16.4, 18.4]])),
    ],
  },
  'r-wind': {
    // Windmills: a tower mill, its tower in the tone and its four sails turning across it
    bg: '#2f6b62',
    paths: [
      T('M8.6 22.4L10.2 11.4H13.8L15.4 22.4Z'),
      F('M9.4 11.8Q9.4 8.6 12 8.2 14.6 8.6 14.6 11.8Z'),
      F([45, 135, 225, 315].map((a) => poly(rot([[1.4, -0.5], [10.4, -0.5], [10.4, 2.4], [3.4, 2.4], [3.4, 0.5], [1.4, 0.5]], 12, 9.8, a))).join('')),
      F(circle(12, 9.8, 1.5)),
      // the lattice down the middle of each sail
      D([45, 135, 225, 315].map((a) => {
        const [[x1, y1], [x2, y2]] = rot([[4.4, 1.45], [9.6, 1.45]], 12, 9.8, a);
        return `M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}`;
      }).join(''), 0.8),
    ],
  },
  'r-solar': {
    // Sun-fields: rows of tilted sun-glasses standing in a field under the sun, the far row in the tone
    bg: '#8a6a10',
    paths: [
      T(poly([[12.8, 9.4], [21.4, 9.4], [22.6, 7.2], [14.4, 7.2]])),
      F(circle(5.8, 5.8, 2.4) + rays(5.8, 5.8, 3.4, 5, 8, 0.28, -90)),
      F(poly([[8.6, 15.2], [21.2, 15.2], [22.8, 11.4], [10.6, 11.4]]) +
        poly([[13.4, 14.4], [14.1, 14.4], [15.2, 12.2], [14.5, 12.2]]) + poly([[17.7, 14.4], [18.4, 14.4], [19.5, 12.2], [18.8, 12.2]])),
      F(poly([[1.6, 22], [19.2, 22], [21.6, 17], [4.6, 17]]) +
        poly([[7.2, 21.1], [8, 21.1], [9.9, 17.9], [9.1, 17.9]]) + poly([[12.5, 21.1], [13.3, 21.1], [15.2, 17.9], [14.4, 17.9]])),
    ],
  },
  'r-coal_plant': {
    // Coal delving's works: a smithy under a tall chimney, its black smoke rolling away in the tone
    bg: '#3a3a3a',
    paths: [
      T('M15.4 5.4C13.6 6.2 11.6 5.6 11.4 4.2 9.8 4.6 8.4 3.6 9 2.4 9.6 1.2 11.4 1.2 12.2 1.8 13 .8 14.8.6 15.8 1.6 17 1 18.6 1.4 18.8 2.6 20.2 2.8 20.8 4 20 5Z'),
      F('M15.8 22.4L16.6 6.8H19.6L20.4 22.4Z'),
      F(rrect(15.6, 5.2, 4.8, 2, 0.5)),
      F('M1.6 22.4V15.2L7.6 10.6 13.6 15.2V22.4H10.2V19.4A2.6 2.6 0 0 0 5 19.4V22.4Z' + 'M6.6 13.8H8.6V15.6H6.6Z'),
      D('M17.6 9V20.6M3.2 16.6H12', 0.9),
    ],
  },
  'r-gas_plant': {
    // Fire-vents' works: the fire of the vents roaring in the mouth of a great hearth, a flue on its shoulder
    bg: '#8a4a10',
    paths: [
      F('M14.6 6.4V2.4H17.8V8.2Z'),
      F('M2.2 22.4V13C2.2 8 6.6 4.6 12 4.6S21.8 8 21.8 13V22.4H18.2V13.8C18.2 10.4 15.4 8.2 12 8.2S5.8 10.4 5.8 13.8V22.4Z'),
      F(flame(12, 21.6, 11.6, 8.6)),
      D('M3.2 17.6H5M19 17.6H20.8M3.4 13.4l1.6.4M20.6 13.4l-1.6.4', 0.9),
    ],
  },
  'r-geothermal': {
    // Hot springs: a pool in its ring of stones, steam curling up off the water
    bg: '#7a2a2a',
    paths: [
      T(ellipse(12, 17.6, 7.4, 2)),
      F('M1.4 18C1.4 15.8 4.4 14.4 7 14.6 8.6 13.8 10.6 13.6 12.4 14 14.4 13.4 16.6 13.8 17.6 14.6 20.4 14.4 22.6 15.8 22.6 18 22.8 20.6 19.8 22.4 12 22.4S1.2 20.8 1.4 18Z' +
        ellipse(12, 17.6, 7.4, 2)),
      S('M12 12.2c-1.8-1.4 1.6-2.6 0-4.2s1.4-2.6 0-4.6', 1.6),
      S('M7.6 12.4c-1.4-1.2 1.4-2.2 0-3.6s1.2-2.2 0-3.6', 1.6),
      S('M16.4 12.4c-1.4-1.2 1.4-2.2 0-3.6s1.2-2.2 0-3.6', 1.6),
      D('M4 19.6c2.4 1.4 5 1.8 8 1.8s5.6-.4 8-1.8', 0.9),
    ],
  },
  'r-battery': {
    // A store of power: lightning held in a Leyden jar, the jar in the tone, its rod and knob above the lid
    bg: '#2f6b2a',
    paths: [
      T('M4 12Q4 10.4 5.6 10.4H18.4Q20 10.4 20 12V20.8Q20 22.4 18.4 22.4H5.6Q4 22.4 4 20.8Z'),
      F(rrect(4.8, 7.6, 14.4, 1.8, 0.6)),
      S('M12 7.4V4.4', 1.6),
      F(circle(12, 3.2, 1.8)),
      F(poly([[15.6, 10.4], [7.4, 17.8], [11.2, 16.8], [7.8, 22.4], [16.8, 14.2], [12.8, 15.2], [17.8, 10.4]])),
      D('M5.4 19.6H8.2M14.4 19.6H18.6', 0.9),
    ],
  },

  // ---- resources (extraction)
  'r-coal_mine': {
    // Coal delving: a mine mouth timbered in the hillside, a pick against the hill and coal heaped before it
    bg: '#3a332c',
    paths: [
      T('M1.2 22.4V6.4L4.4 4.6 8 5.6 11.2 4.2 14.6 7 17.4 10.6 21 13.4 22.8 15.2V22.4H10.8V13.4H5V22.4Z'),
      F('M3.2 22.4V11.8H12.6V22.4H10.8V13.6H5V22.4Z'),
      F('M13.2 22.4L14 19.8 15.8 18.6 17.6 19.4 19.2 18.2 21.4 19.6 22.8 22.4Z'),
      S('M14.6 17.8L18.4 8.4', 1.6),
      F(pick(18.6, 7.6, 21.6)),
      D('M4.1 12.6V21.6M11.7 12.6V21.6M15.8 18.6L16.6 21.2 19.2 18.2', 0.9),
    ],
  },
  'r-gold': {
    // Gold: ingots stacked two and one, their tops catching the light, their ends in the tone, each stamped
    bg: '#8a6a10',
    paths: [
      T(poly([[10.6, 17.6], [12.2, 15.4], [12.2, 20.2], [10.6, 22.4]]) + poly([[21.2, 17.6], [22.8, 15.4], [22.8, 20.2], [21.2, 22.4]]) +
        poly([[15.9, 10.2], [17.5, 8], [17.5, 12.8], [15.9, 15]])),
      F(poly([[1.4, 22.4], [10.2, 22.4], [10.2, 17.8], [2.4, 17.8]]) + poly([[2.8, 17.2], [10.4, 17.2], [12, 15], [4.6, 15]])),
      F(poly([[12, 22.4], [20.8, 22.4], [20.8, 17.8], [13, 17.8]]) + poly([[13.4, 17.2], [21, 17.2], [22.6, 15], [15.2, 15]])),
      F(poly([[6.7, 15], [15.5, 15], [15.5, 10.4], [7.7, 10.4]]) + poly([[8.1, 9.8], [15.7, 9.8], [17.3, 7.6], [9.9, 7.6]])),
      D('M4.4 20.2H8.4M15 20.2H19M9.7 12.8H13.7', 0.9),
    ],
  },
  'r-silver': {
    // Silver, which the jest calls a mithril lode: a boulder in the tone split by a bright vein that swells and forks
    bg: '#4f5a66',
    paths: [
      T('M2 20.6C.9 15.6 2.6 9.8 7.2 7 10.6 5 15.4 5 18.6 7.2 22.2 9.6 23.2 14.8 22 19.4 21 22 17.4 22.6 12 22.6S2.6 22.4 2 20.6Z'),
      F('M3.8 10.4C7.2 11.4 9.6 13.2 12 14.2 13.4 12 15.4 10.4 18.2 9.2L18.8 10.4C16.4 11.6 14.8 13.2 13.8 15.2 16.2 16.4 18.2 18.2 19.8 20.6L18.4 21.4C16.8 19.4 14.4 17.8 11.6 16.6 8.8 15.4 6.4 13.4 3.4 11.8Z'),
    ],
  },
  'r-copper': {
    // Copper: an ingot cast in the old ox-hide shape, its four corners drawn out, lying on its own thickness in the tone
    bg: '#7a4420',
    paths: [
      T('M1.4 8.4Q12 12.2 22.6 8.4Q19.4 13.8 22.6 19.2Q12 15.4 1.4 19.2Q4.6 13.8 1.4 8.4Z'),
      F('M1.4 6.4Q12 10.2 22.6 6.4Q19.4 11.8 22.6 17.2Q12 13.4 1.4 17.2Q4.6 11.8 1.4 6.4Z'),
      D('M3.6 8.2Q12 11.4 20.4 8.2', 0.9),
    ],
  },
  'r-iron': {
    // Iron: pellets of its ore, as the iron ranges ship it, piled three, two and one
    bg: '#5a3020',
    paths: [
      F(circle(5.4, 18.8, 3.1) + circle(12, 18.8, 3.1) + circle(18.6, 18.8, 3.1)),
      F(circle(8.7, 13.1, 3.1) + circle(15.3, 13.1, 3.1)),
      F(circle(12, 7.4, 3.1)),
      // the shade round each one's lower right
      D([[5.4, 18.8], [12, 18.8], [18.6, 18.8], [8.7, 13.1], [15.3, 13.1], [12, 7.4]].map(([x, y]) => `M${f(x + 2.17)} ${f(y + 0.38)}a2.2 2.2 0 0 1-1.79 1.79`).join(''), 0.8),
    ],
  },
  'r-platinum': {
    // Platinum, the jest's mithril lode again in another hand: a ledge of rock, the lode bright along it, a pick struck in
    bg: '#3f5266',
    paths: [
      T('M1.2 22.4V15.6L3.2 12.6 7.4 10.8 12.4 10.4 16.4 11.6 19.6 14 21.8 17.4 22.8 22.4Z'),
      F('M1.2 16.8Q6 15.4 11 16.2T22.4 18.2L22.8 20.8Q16.6 19.4 11 18.8T1.2 19.6Z'),
      S('M11.2 16.4L16.4 4.4', 1.6),
      F(pick(16.8, 3.6, 23.4)),
    ],
  },
  'r-molybdenum': {
    // Molybdenum: a leaf of its ore, molybdenite, which grows in thick six-sided plates, its edge in the tone and its
    // layers engraved along it
    bg: '#3f4a56',
    paths: [
      T(poly([[2, 11.6], [2, 16.4], [7, 20.8], [17, 20.8], [22, 16.4], [22, 11.6], [17, 16], [7, 16]])),
      F(poly([[2, 11.2], [7, 6.6], [17, 6.6], [22, 11.2], [17, 15.6], [7, 15.6]])),
      D('M3 14.4L7.4 18.4H16.6L21 14.4M7.4 8.8H16.6', 0.8),
    ],
  },
  'r-lead_zinc': {
    // Lead and zinc: galena, the lead ore, broken into the cubes it grows in, each lit on top and shaded on its right
    bg: '#3f4a56',
    paths: [
      ...[[9.4, 12.6, 8], [17.6, 16.6, 5]].flatMap(([x, y, a]) => {
        const [lit, shade] = cube(x, y, a);
        return [T(shade), F(lit)];
      }),
    ],
  },
  'r-rare_earths': {
    // Rare earths: a horseshoe magnet of the rare-earth metals, which is what they are dug for, an iron keeper drawn up
    // to its poles in the tone
    bg: '#5a2a6b',
    paths: [
      T('M6.46 3.58L21.88 9.19 22.56 7.31 7.15 1.7Z'),
      F('M5.13 8.42L4.07 11.33A7.8 7.8 0 0 0 18.73 16.67L19.79 13.75 15.19 12.08 14.13 14.99A2.9 2.9 0 0 1 8.67 13.01L9.74 10.1Z' +
        'M6.33 5.13L10.93 6.81 10.04 9.25 5.44 7.57Z' + 'M16.38 8.79L20.99 10.47 20.1 12.91 15.49 11.23Z'),
    ],
  },
  'r-uranium': {
    // Uranium: a broad lump of its ore lying on the ground, broken into faces, lit on its top and left and shaded on its
    // right in the tone, glinting off one shoulder with the light it gives of itself. The faces are cut in the fill and
    // the tone, so they hold at 15 px, and the glints stay on one side, so the stone never reads as a sun.
    bg: '#3a6b1f',
    paths: [
      T(poly([[12.2, 15.4], [16.8, 12.2], [20.6, 14.6], [21.8, 18.6], [20.2, 21.8], [12.4, 21.8]])),
      F(poly([[1.8, 21.8], [2, 18.2], [4.2, 15.6], [7.6, 13.6], [11.8, 15.2], [12, 21.8]]) + poly([[8.2, 13], [11.6, 10.6], [16.2, 11.6], [12.2, 14.6]])),
      F(poly([[18.06, 7.98], [17.19, 4.6], [16.56, 8.03]]) + poly([[19.65, 9.09], [22.16, 4.93], [18.5, 8.13]]) + poly([[20.09, 10.89], [22.92, 9.63], [19.83, 9.41]])),
      D('M7.2 14.4L5.8 17 6.6 20', 0.9),
    ],
  },
  'r-oil': {
    // A black-oil field: a timber derrick braced over the well, the oil pooled black at its foot in the tone
    bg: '#3a2f24',
    paths: [
      T(ellipse(12, 21.4, 10, 1.4)),
      F('M5.6 21.6L10.2 4.6H13.8L18.4 21.6H16.2L15.6 19.4H8.4L7.8 21.6Z' +
        poly([[9.1, 18.4], [12, 15.6], [14.9, 18.4]]) + poly([[8.6, 17.8], [11.3, 15], [9.6, 13.4]]) + poly([[15.4, 17.8], [12.7, 15], [14.4, 13.4]]) +
        poly([[10.2, 12.4], [12, 14.2], [13.8, 12.4]]) + poly([[10.6, 11], [11.8, 9.8], [11.2, 8.4]]) + poly([[13.4, 11], [12.2, 9.8], [12.8, 8.4]])),
      F(rrect(9.2, 2.6, 5.6, 2, 0.4)),
    ],
  },
  'r-gas': {
    // Fire-vents: a great flame leaping from a cleft in bare rock, lesser tongues behind it in the tone. The flame's lesser
    // tongue is cut deep, so that it keeps a fire's shape at 15 px.
    bg: '#2f5a7a',
    paths: [
      T(flame(16, 16.6, 9.6, 6) + flame(6.6, 17.2, 7.4, 4.6)),
      F('M1.2 22.4V19.4L4.2 18.4 7.2 19 9.4 17.8 11 21 12.8 17.6 16.4 18.8 19.4 17.8 22.8 19.2V22.4Z'),
      F('M12.16 1.6C13.6 4.68 16 7.45 16 11.76 16 15.15 13.7 17 11.2 17 8.7 17 6.4 15.15 6.4 11.76 6.4 9.3 7.17 7.45 8.32 5.6 8.9 7.76 9.86 9.3 10.82 10.22 10.62 7.14 11.2 4.06 12.16 1.6Z'),
    ],
  },

  // ---- industries (nation.industries keys, each drawn as its craft; agriculture, mining, real_estate, education and arts
  //      are aliases below)
  'i-construction': {
    // Building: a wall going up in courses of dressed stone, a mason's trowel over the step where the next stone goes
    bg: '#8a5426',
    paths: [
      F([[1.4, 18.8, 5.8, 3.6], [8, 18.8, 6.6, 3.6], [15.4, 18.8, 7.2, 3.6], [1.4, 14.6, 2.8, 3.4], [5, 14.6, 6.4, 3.4], [12.2, 14.6, 5.6, 3.4],
        [1.4, 10.4, 5.8, 3.4], [8, 10.4, 4.2, 3.4]].map(([x, y, w, h]) => rrect(x, y, w, h, 0.5)).join('')),
      // the trowel: its pointed blade, the cranked neck and the handle
      F(poly([[13.2, 13.2], [16.2, 6.9], [18.6, 8.4], [19.8, 10.9]])),
      S('M18.4 8.5L18.6 6.7', 1.6),
      S('M18.8 6.6L21 4.6', 2.2),
      D('M14.1 12.4L17.5 9.3', 0.8),
    ],
  },
  'i-manufacturing': {
    // Making: a wright's handsaw laid on the trestle he works at, the trestle in the tone
    bg: '#7a4a24',
    paths: [
      T('M1.4 17H22.6V19.4H20.6V22.4H19V19.4H5V22.4H3.4V19.4H1.4Z'),
      // the blade, its nine teeth cut along the lower edge from the heel to the point
      F(poly([[2.2, 9.8], [15.2, 6.4], ...Array.from({ length: 19 }, (_, k) => [15.4 - (13.2 * k) / 18 - (k % 2) * 0.3, 13.4 - (0.8 * k) / 18 + (k % 2)])])),
      F('M14.6 5.2L20.6 3.6Q22.8 3.2 22.6 5.6L22.2 13.2Q22 15.2 20 15.2H15.4Z' + 'M16.8 7.4L20.2 6.6L20 12.4H17.2Z'),
    ],
  },
  'i-wholesale': {
    // Trading in bulk: barrels of goods stood in a merchant's store, a third behind them in the tone
    bg: '#6b5428',
    paths: [
      T(barrel(16.4, 3.4, 13, 2.6, 1.3)),
      F(barrel(7.2, 11.4, 22, 3, 1.4)),
      F(barrel(16.8, 13.4, 22, 2.6, 1.2)),
    ],
  },
  'i-retail': {
    // Trading: a market stall under a striped awning, its wares set out along the counter
    bg: '#7a3a5a',
    paths: [
      T('M3.4 10H20.6V15.6H3.4Z'),
      // the awning in five panels, bright and dim by turns, each scalloped along its edge
      ...[0, 1, 2, 3, 4].map((i) => {
        const b0 = 1.4 + i * 4.24, t0 = 3.2 + i * 3.52;
        const d = `M${f(t0)} 3.6H${f(t0 + 3.52)}L${f(b0 + 4.24)} 8.6Q${f(b0 + 2.12)} 11 ${f(b0)} 8.6Z`;
        return i % 2 ? T(d) : F(d);
      }),
      S('M2.6 9.4V16M21.4 9.4V16', 1.6),
      F(circle(7.4, 13.8, 1.9) + circle(12, 13.6, 2.1) + circle(16.6, 13.8, 1.9)),
      F('M1.8 15.8H22.2V22.4H1.8Z' + 'M2.8 17.4H21.2V18.2H2.8Z'),
    ],
  },
  'i-transportation': {
    // Carting: a carter's covered wagon, its hooped cover rising at both ends, its tongue out in front
    bg: '#3a5a6b',
    paths: [
      F('M2.6 13.2C1.6 10 1 6.4 1.6 3.8Q9.2 7.8 16.8 3.8C17.4 6.4 16.8 10 15.8 13.2Z' + 'M6.2 7.2Q6.8 10 6.4 12.4H7.2Q7.6 10 7.2 7.6Z' +
        'M11.4 7.6Q11 10 11.4 12.4H12.2Q12.6 10 12.2 7.2Z'),
      F('M1.6 13.8H16.8V15.4H1.6Z'),
      S('M16.6 14.6L22.2 16.3', 1.6),
      F(wheel(5, 18.4, 4) + wheel(14.2, 19.2, 3.2)),
    ],
  },
  'i-utilities': {
    // Utilities: the village well, its roof in the tone over the windlass and the bucket, the shaft dark in its stone head
    bg: '#2a5f86',
    paths: [
      T('M1.2 6.2L12 1 22.8 6.2Z'),
      F('M4.4 5.4H6V7.6H18V5.4H19.6V13H18V9.4H6V13H4.4Z'),
      S('M19.6 8.5H21.4V10.8', 1.6),
      TS('M12 9.4V11', 1.6),
      F('M10.4 11H13.6L13.2 12.6H10.8Z'),
      F('M2.6 14.4A9.4 2.2 0 0 1 21.4 14.4V20.6A9.4 1.8 0 0 1 2.6 20.6Z' + ellipse(12, 14.4, 8, 1.2) +
        'M3.6 17.4A8.4 1.6 0 0 0 20.4 17.4V18.2A8.4 1.6 0 0 1 3.6 18.2Z'),
    ],
  },
  'i-information': {
    // Tidings: a letter folded and sealed for the messenger, its seal in the tone where the folds meet
    bg: '#25557e',
    paths: [
      T(circle(12, 13.6, 3)),
      F(rrect(2.2, 6.2, 19.6, 12.6, 0.8) + poly([[3.6, 7.6], [4.4, 7], [9.3, 10.6], [8.5, 11.2]]) + poly([[20.4, 7.6], [19.6, 7], [14.7, 10.6], [15.5, 11.2]]) +
        circle(12, 13.6, 2.6)),
    ],
  },
  'i-finance': {
    // Money-changing: the changer's balance held up by its ring, a pile of coin weighing down one pan, the cords in the tone
    bg: '#7a6420',
    paths: [
      TS('M4.6 7.6L1.6 16.6M4.6 7.6L7.6 16.6M19.4 5.4L16.4 14.4M19.4 5.4L22.4 14.4', 1.6),
      F(circle(12, 2.6, 1.5) + circle(12, 2.6, 0.6)),
      S('M12 4V6.4', 1.6),
      S('M3.8 7.7L20.2 5.3', 2.2),
      F('M1 16.4H8.2Q7.6 19.6 4.6 19.6T1 16.4Z' + 'M15.8 14.2H23Q22.4 17.4 19.4 17.4T15.8 14.2Z'),
      F(ellipse(4.6, 15.3, 2.6, 0.8) + ellipse(4.6, 13.5, 2.4, 0.8) + ellipse(4.6, 11.7, 2.2, 0.8)),
    ],
  },
  'i-professional': {
    // Counsel and reckoning: a pair of compasses standing open on a drawn plan, the plan in the tone
    bg: '#25557e',
    paths: [
      T(poly(rot([[-9.4, -3.6], [9.4, -3.6], [9.4, 3.6], [-9.4, 3.6]], 12, 18.4, -4))),
      F('M9.4 0.8H11V2.4H9.4Z'),
      F(circle(10.2, 4.2, 2.3) + circle(10.2, 4.2, 0.9)),
      F(poly([[8.2, 5.4], [10.2, 6.4], [5.6, 21.6], [5, 21.4]])),
      F(poly([[10.4, 6.4], [12.2, 5.2], [19.6, 18.8], [19.1, 19.2]])),
    ],
  },
  'i-management': {
    // Stewardship: the steward's keys, three of them hung on one ring, their bits to the right
    bg: '#3a4a6e',
    paths: [
      F(circle(12, 5, 3.6) + circle(12, 5, 2.3)),
      ...[-24, 0, 24].map((a) => F(poly(rot([[-0.8, 3.4], [0.8, 3.4], [0.8, 14.2], [2.8, 14.2], [2.8, 15.4], [1.8, 15.4], [1.8, 16.4], [2.8, 16.4],
        [2.8, 17.4], [-0.8, 17.4]], 12, 5, a)))),
    ],
  },
  'i-admin': {
    // Clerks: a quill standing in its inkpot beside a written sheet, the sheet in the tone
    bg: '#4a5a6a',
    paths: [
      T(poly(rot([[-4.2, -5.4], [4.2, -5.4], [4.2, 5.4], [-4.2, 5.4]], 5.8, 16.6, -6))),
      F(leaf(9.4, 7.2, 15.6, 4.6, -128)),
      S('M14 13.4L15.8 15.6', 1.6),
      F('M13 15.4H19.4V16.6H18.6V17.4C21.4 18 22.6 19.2 22.4 20.6 22.2 22 21 22.4 19.4 22.4H13C11.4 22.4 10.2 22 10 20.6 9.8 19.2 11 18 13.8 17.4V16.6H13Z'),
      D('M13.4 12.3L5.8 2.6', 0.8),
      D('M3.2 13.6L8.2 13M3.6 16.4L8.6 15.8M4 19.2L9 18.6', 0.9),
    ],
  },
  'i-health': {
    // Healing: a mortar and pestle for grinding the healing herbs, a sprig of the herb behind in the tone
    bg: '#8a2f34',
    paths: [
      T(leaf(18.4, 3.4, 5, 2.4, -70) + leaf(20.6, 7.6, 4.6, 2.2, -20) + leaf(15.8, 7.4, 4.6, 2.2, -130)),
      S('M12 10L7.4 3.4', 2.2),
      F(circle(6.8, 2.6, 1.8)),
      // the mortar: a deep stone bowl on a heavy foot, its rim set off by a groove
      F('M4.8 10.8Q12 9.2 19.2 10.8C19.2 14.6 17.6 17.4 15.4 18.4V19.4Q17.6 19.8 17.6 21V22.4H6.4V21Q6.4 19.8 8.6 19.4V18.4C6.4 17.4 4.8 14.6 4.8 10.8Z' +
        'M6 12.6Q12 11.2 18 12.6L17.8 13.4Q12 12 6.2 13.4Z'),
    ],
  },
  'i-accommodation': {
    // Hostelry: a tankard of ale, its foam heaped over the brim and its staves bound with hoops
    bg: '#7a4a2a',
    paths: [
      F('M4.4 10.2H15.2V20.4Q15.2 22.4 13.2 22.4H6.4Q4.4 22.4 4.4 20.4Z' + 'M5.6 12.6H14V13.4H5.6Z' + 'M5.6 18.8H14V19.6H5.6Z'),
      F('M14.8 11.6H18.4Q21.4 11.6 21.4 14.6V16.2Q21.4 19.2 18.4 19.2H14.8V17.2H18.2Q19.4 17.2 19.4 16V14.8Q19.4 13.6 18.2 13.6H14.8Z'),
      F('M3.4 9.6C2.4 9.6 2 8.4 2.8 7.6 2.4 5.8 4.2 4.6 5.8 5.4 6.6 3.4 9.4 3 10.8 4.6 12.2 3.4 14.8 3.8 15.2 5.8 16.8 5.8 17.6 7.6 16.4 8.8 16.4 9.6 15.8 10.4 15 10.4H4.4Q3.4 10.4 3.4 9.6Z'),
    ],
  },
  'i-other': {
    // The rest, as the menders' trades: a cobbler's boot with its cuff turned down, his hammer behind it in the tone
    bg: '#4a4a52',
    paths: [
      T(poly(rot([[-2.2, -5.6], [2.2, -5.6], [2.2, -3.4], [0.9, -3.4], [0.9, 4.6], [-0.9, 4.6], [-0.9, -3.4], [-2.2, -3.4]], 17.6, 7.2, 30))),
      F('M6.2 2.4H13.6L13.4 4.4 13 13.8C13.2 15 14.6 15.6 16.6 16 19.6 16.6 21.6 17.8 21.8 19.6V20.4H10.6L10.4 21.2H6.4L6.2 19.6C5.6 17.4 5.8 13 6 8L6.4 4.4Z' +
        'M7.2 5.4H12.4V6.2H7.2Z'),
      F('M5.8 21H22V22.4H5.8Z'),
    ],
  },
  'i-public_admin': {
    // The realm's own service: a crown on its cushion, the cushion in the tone
    bg: '#3a4a6e',
    paths: [
      T(rrect(1.2, 19.6, 21.6, 2.8, 1)),
      F('M3.6 14.2L2.8 7.8 6.2 11.2 7.6 5.6 10.2 10.2 12 3.6 13.8 10.2 16.4 5.6 17.8 11.2 21.2 7.8 20.4 14.2Z'),
      F(rrect(3.4, 14.8, 17.2, 4.2, 0.8) + poly([[12, 15.6], [13.6, 16.9], [12, 18.2], [10.4, 16.9]]) + circle(7, 16.9, 0.9) + circle(17, 16.9, 0.9)),
      F(circle(2.8, 6.8, 1.1) + circle(7.6, 4.6, 1.1) + circle(12, 2.4, 1.2) + circle(16.4, 4.6, 1.1) + circle(21.2, 6.8, 1.1)),
    ],
  },

  // ---- districts (districts.json catalog `icon` ids)
  'd-campus': {
    // House of Lore: the stargazers' tower in the tone, slit-windowed and flat-roofed, and before it their great glass on
    // its tripod, turned up to the sky. The glass is the lore, so it is drawn large and bright; the tower has no arches
    // and no spire, so that it never reads as a chapel.
    bg: '#2c5a9a',
    paths: [
      T('M2 22.4V7.2H1.4V5.2H10.6V7.2H10V22.4Z' + 'M5.4 9.4H6.6V12.8H5.4Z' + 'M5.4 15.4H6.6V18.8H5.4Z'),
      S('M13.2 12.4L9.6 21.8M13.2 12.4V22M13.2 12.4L16.8 21.8', 1.6),
      // the telescope, widening from the eyepiece to the hood over its far glass, and the yoke it rests in
      F(poly(rot([[0, -0.9], [11.2, -1.4], [11.2, -2], [14, -2], [14, 2], [11.2, 2], [11.2, 1.4], [0, 0.9]], 8.2, 16.4, -54))),
      F('M12 10.8H14.4V13H12Z'),
    ],
  },
  'd-commercial-hub': {
    // Counting-house: the counting-frame, its beads told off along two wires, the wires in the tone. The beads are few,
    // round and large and kept apart, so that each one reads at 15 px.
    bg: '#8a6a14',
    paths: [
      TS('M3.6 9.2H20.4M3.6 14.8H20.4', 1.6),
      F(rrect(1.4, 4.4, 21.2, 15.2, 1.4) + rrect(3.6, 6.6, 16.8, 10.8, 0.4) +
        [[6.2, 9.2], [10.8, 9.2], [17.8, 9.2], [6.2, 14.8], [13.2, 14.8], [17.8, 14.8]].map(([x, y]) => circle(x, y, 1.8)).join('')),
      F('M3 19.4H5.2V22H3Z' + 'M18.8 19.4H21V22H18.8Z'),
    ],
  },
  'd-industrial-zone': {
    // Forges: the smith's tongs drawing a bar from the forge fire, the fire in the tone behind, the hearth beneath
    bg: '#8a4424',
    paths: [
      T(flame(16.6, 16.4, 13, 10.4)),
      F('M9.2 16.8H22.6V22.4H9.2Z' + 'M10.4 18.8H21.4V19.6H10.4Z'),
      F(poly([[0.8, 4.6], [2.2, 3.4], [10.6, 11.6], [9.6, 12.8]])),
      F(poly([[0.8, 9.6], [1.6, 8], [10.8, 11.4], [10.2, 13]])),
      F(circle(10.4, 12.2, 1.8)),
      F(poly([[11.6, 11.4], [19, 12.4], [18.8, 14.4], [11.4, 13.4]])),
    ],
  },
  'd-harbor': {
    // Havens: a swan-ship moored at a stone quay, her neck raised at the prow and her tail at the stern, her line made
    // fast to a bollard; the line and the harbour water are in the tone
    bg: '#1f5f86',
    paths: [
      TS('M9.4 21.4q2.1-1 4.2 0t4.2 0 4.2 0', 1.6),
      TS('M4.4 12.8Q7 14.4 9 13.6', 1.6),
      F('M1.2 14.8H3.4V12.2H5V14.8H6.4V22.4H1.2Z'),
      F('M8.8 14.4H18C19.4 11.6 20.6 9.6 19.8 7.6 19.2 6 17.6 5.4 17.8 3.8 18 2.4 19.6 1.8 20.6 2.6L22.8 4.2 20.8 4.4C20 4.6 19.8 5.4 20.4 6.4 21.8 8.6 21.8 11.8 20.6 14.6 19.6 17.4 17.6 18.8 14.8 18.8H11.4C9.2 18.8 8.2 17.4 8 15.8 7.8 14.2 7.6 12.6 8 10.8 8.4 12.4 8.6 13.6 8.8 14.4Z'),
      D('M10 16.2Q13.6 15.2 17.4 16.4', 0.9),
    ],
  },
  'd-theater-square': {
    // Hall of Song: a fiddle stood on its end, its waisted body cut with sound-holes, its neck ending in the scroll
    bg: '#5e3480',
    paths: [
      F('M12 7.4C9.2 7.4 7.6 8.4 7.8 10.6 8 12 9.2 12.6 9.2 13.6 9.2 14.6 7.2 15.4 7.2 18 7.2 20.8 9.4 22.2 12 22.2S16.8 20.8 16.8 18C16.8 15.4 14.8 14.6 14.8 13.6 14.8 12.6 16 12 16.2 10.6 16.4 8.4 14.8 7.4 12 7.4Z' +
        'M10 15.2C10.6 16.2 10.6 17.6 9.8 18.6L10.4 18.8C11.2 17.6 11.2 16.2 10.6 15Z' + 'M14 15.2C13.4 16.2 13.4 17.6 14.2 18.6L13.6 18.8C12.8 17.6 12.8 16.2 13.4 15Z'),
      F('M11.2 1.4H12.8V8H11.2Z'),
      F(circle(12.6, 1.8, 1.2)),
      D('M11.4 8V20.4M12.6 8V20.4M10.8 16.6H13.2', 0.8),
    ],
  },
  'd-entertainment-complex': {
    // Inn and fairground: an inn's sign hanging from its post, a tankard painted on its board, and a pennant flying from
    // the post-head for the fair; the board is in the tone
    bg: '#8a2f5e',
    paths: [
      T(rrect(7.2, 10.2, 11.6, 9.8, 0.8)),
      F('M2.6 21V3A1 1 0 0 1 4.6 3V21H5.8V22.4H1.4V21Z'),
      F('M4.6 7.8H17.8Q19.6 7.8 19.6 9.6H18.2Q18.2 9.2 17.6 9.2H4.6Z'),
      S('M8.8 9.2V10.6M17.2 9.2V10.6', 1.6),
      F('M9.8 11.6H14.8V12.4H14.4V13.2H16.2V17.2H14.4V18H10.2V12.4H9.8Z' + 'M14.4 14.2H15.2V16.2H14.4Z'),
      F('M4.6 1.6L10.4 2.8 4.6 4Z'),
    ],
  },
  'd-aerodrome': {
    // Eyrie: an eagle settling on its nest of sticks high on a crag, its far wing still raised; the crag and the far wing
    // are in the tone
    bg: '#3a5a86',
    paths: [
      T('M3.8 22.4L5.4 18.2 4.6 15.8 6.6 14.6H17.6L19.6 16.4 18.8 19 20.6 22.4Z'),
      T('M11.4 6.2C9 3.4 5.4 2 1.8 2.2 3.4 3.4 2.8 4.2 4.2 5.2 3.4 5.8 3.8 6.6 5 7 4.6 7.8 5.2 8.4 6.6 8.6Z'),
      F('M4.2 13.2L5.2 12.6 6 13.4 7.4 12.6 8.4 13.6 10 12.8H14L15.6 13.6 16.6 12.6 18 13.4 18.8 12.6 19.8 13.2 18.8 15.8Q12 17.6 5.2 15.8Z'),
      // the eagle: its round head and hooked beak, its near wing folded and set off from its body by a groove
      F('M14.6 1.6C16.2 1.6 17.4 2.4 17.9 3.4 19.8 3.4 21.2 4.6 21.2 6.4 21.2 7.2 20.9 7.8 20.4 8.2L20.3 7.2C20 6.6 19.4 6.4 18.6 6.6L17.8 7C18.2 9 17.8 11 16.6 12.2 15.4 13.2 13.8 13.4 12.2 13.2L9.4 13.4 6.6 16.4 7.2 13.2 8.6 11.2C9.2 8.6 10.2 6.4 11.6 4.8 12 3 13.2 1.6 14.6 1.6Z' +
        'M15.2 7.6C14 9.6 12.4 11 10.4 11.8L11 12.4C13 11.6 14.8 10.2 16 8Z'),
    ],
  },
  'd-government-plaza': {
    // Citadel: a walled keep on its hill, a tower at either corner and the keep rising over the gate, the hill in the tone
    bg: '#4e5a34',
    paths: [
      T('M1.2 22.4L3.4 19.2H20.6L22.8 22.4Z'),
      F('M2.6 19.4V8.4H4.2V9.6H5.4V8.4H7V12.6H9.2V3H10.4V4.2H11.4V3H12.6V4.2H13.6V3H14.8V12.6H17V8.4H18.6V9.6H19.8V8.4H21.4V19.4H13.4V16.8A1.4 1.4 0 0 0 10.6 16.8V19.4Z' +
        'M4.4 12H5.2V14.6H4.4Z' + 'M18.8 12H19.6V14.6H18.8Z' + 'M11.6 6.4H12.4V9H11.6Z'),
    ],
  },
  'd-encampment': {
    // Muster-field: the host's pavilions pitched in the field, the nearer with its door open, a standard flying beside
    // them; the farther pavilion is in the tone
    bg: '#6a3a2a',
    paths: [
      T('M16.6 7.2C16.8 11.6 19 16.4 22.4 21.8H11.2C13.4 16.4 15.4 11.6 16.6 7.2Z'),
      F('M8.6 3.4C8.8 9.4 11.8 15.8 15.8 21.8H10.4L8.6 14.2 6.8 21.8H1.4C5.4 15.8 8.4 9.4 8.6 3.4Z'),
      F(circle(8.6, 2.6, 1.1)),
      S('M20.8 22V2.4', 1.6),
      F('M20.2 2.2H13.4L15.4 4.8 13.4 7.4H20.2Z'),
    ],
  },
  'd-aqueduct': {
    // Mill and water-works: the mill-house, its wheel half hidden behind its wall and dipping into the race below. The
    // wheel is in the tone and never shown whole, so that it reads as neither a wheelchair sign nor a setting sun.
    bg: '#22706e',
    paths: [
      T(wheel(8.4, 13.8, 6.8)),
      F('M9.6 19.4V8.6H8.8L16.1 2.4 23.2 8.6H22.4V19.4H21.2V15.2H19V19.4Z' + 'M15.8 10.4H18.2V12.8H15.8Z'),
      S('M1.6 20.6q1.7-1.2 3.4 0t3.4 0 3.4 0 3.4 0 3.4 0 3.4 0', 1.6),
    ],
  },

  // ---- military (forts by component, restricted ground)
  'm-army': {
    // the Host: a kite shield with a bend across it, a spear standing beside
    bg: '#4e5a2e',
    paths: [
      S('M17.6 22.2V7.4', 1.6),
      F(leaf(17.6, 4, 6.8, 3.4, -90)),
      F('M3.2 6.8C3.2 4.6 5.6 3.4 8.6 3.4S14 4.6 14 6.8C14 12.4 11.8 18 8.6 22.6 5.4 18 3.2 12.4 3.2 6.8Z' + poly([[5, 5.6], [6.2, 4.6], [12.8, 11.2], [12.2, 12.8]])),
    ],
  },
  'm-navy': {
    // the Fleet: a war galley, shields hung along her side and her oars out, prow and stern curling up
    bg: '#22406a',
    paths: [
      TS('M1.6 21.6q1.6-1.2 3.2 0t3.2 0 3.2 0 3.2 0 3.2 0 3.2 0', 1.6),
      F('M1.4 6.6C3 6.4 3.8 8 3.6 9.6 3.4 11 4.2 12.8 6.4 12.8H17.6C19.6 12.8 20.6 11.4 20.6 9.8 20.4 7.8 21.4 6.4 22.8 6.8L22.2 7.8C21.6 7.8 21.4 8.6 21.6 9.8 22 13.6 20.2 16.6 17.4 16.6H6.6C3.6 16.6 2 14 2.4 10.6 2.6 9 2.6 8 1.6 7.8Z'),
      F(circle(6.4, 12.8, 1.8) + circle(10.4, 12.8, 1.8) + circle(14.4, 12.8, 1.8) + circle(18.4, 12.8, 1.8)),
      S('M6 17.2L4.8 19.8M9.6 17.2L8.4 19.8M13.2 17.2L12 19.8M16.8 17.2L15.6 19.8', 1.6),
    ],
  },
  'm-air-force': {
    // the Eagles: an eagle soaring, its fingered wings raised and its head turned, the tips of its flight feathers in the
    // tone
    bg: '#2e5a8a',
    paths: [
      T(poly([[5.6, 12.2], [5.8, 14.6], [7.4, 13.8], [8.2, 15.8], [9.8, 14.4], [10.6, 12.4]]) +
        poly([[18.4, 12.2], [18.2, 14.6], [16.6, 13.8], [15.8, 15.8], [14.2, 14.4], [13.4, 12.4]])),
      F(poly([[10.6, 10.2], [8.6, 7], [5.6, 4.2], [1.4, 2.4], [3.2, 4.8], [1.2, 5.8], [3.6, 7], [1.8, 8.6], [4.2, 9.2], [3.2, 10.8], [6, 10.8], [7.8, 12.6], [10.6, 12.4]]) +
        poly([[13.4, 10.2], [15.4, 7], [18.4, 4.2], [22.6, 2.4], [20.8, 4.8], [22.8, 5.8], [20.4, 7], [22.2, 8.6], [19.8, 9.2], [20.8, 10.8], [18, 10.8], [16.2, 12.6], [13.4, 12.4]])),
      // the body, and the tail fanned with its feathers' ends notched
      F('M12.2 6.6C13.6 6.8 14.2 8.4 14 10.4 13.8 12.4 13.2 14 12.9 15.2L15 20.4 13.6 19.8 12.8 21.4 12 20.2 11.2 21.4 10.4 19.8 9 20.4 11.1 15.2C10.8 14 10.2 12.4 10.2 10.4 10.2 8.2 10.9 6.6 12.2 6.6Z'),
      // the head in profile, its hooked beak to the right
      F('M10.8 5.4C10.8 3.9 11.8 2.9 13 2.9 13.9 2.9 14.5 3.3 14.9 4L16.9 4.6C17.4 4.8 17.4 5.6 17 6.2L16.4 5.6 15.2 5.8C14.8 6.8 14 7.4 13 7.4 11.8 7.4 10.8 6.6 10.8 5.4Z'),
    ],
  },
  'm-marines': {
    // the Sea-guard: a watch-tower on a rock in the sea, the rock and the waves at its foot in the tone
    bg: '#7a2424',
    paths: [
      TS('M1.6 21.4q1.6-1.2 3.2 0t3.2 0 3.2 0 3.2 0 3.2 0 3.2 0', 1.6),
      T('M3.4 19.4L5.6 16.4 9.4 15.8H14.6L18.4 16.4 20.6 19.4Z'),
      F('M7.6 16.2L8.4 6.4H7.4V2.6H9.2V4H10.6V2.6H13.4V4H14.8V2.6H16.6V6.4H15.6L16.4 16.2H13V13.4A1 1 0 0 0 11 13.4V16.2Z' + 'M11.4 8.4H12.6V10.6H11.4Z'),
    ],
  },
  'm-guard': {
    // the Muster: the war-horn that calls it, blown, banded, its bell wide open, its call going out in two arcs in the
    // tone. The horn lies on the diagonal, so that its outline cannot read as a tick.
    bg: '#5a5a40',
    paths: [
      TS('M16.62 3.07A7.2 7.2 0 0 1 20.32 10.45M18.36 2.03A9 9 0 0 1 22.2 9.4', 1.6),
      F('M1.28 20.55C2.73 15.89 5.12 11.6 9.33 7.8Q9.76 5.34 10.87 4.75A5.2 2.8 63.43 0 1 15.53 14.05Q14.76 14.45 12.8 13.38C8.71 14.75 5.45 17.39 3.92 21.45A1.4 1.4 0 0 1 1.28 20.55Z' +
        ellipse(13.2, 9.4, 4, 2, 63.43) + 'M4.33 15.51L5.25 14.32 6.76 15.49 5.84 16.67Z'),
    ],
  },
  'm-range': {
    // forbidden ground: a stretch of it marked out with stakes, a cord strung between them and a rag on the first
    bg: '#7a2a1a',
    paths: [
      T('M1.2 22.4L5.4 15.8H22.8L20.2 22.4Z'),
      F(poly([[2.8, 22.4], [2.8, 8.4], [4.2, 6.2], [5.6, 8.4], [5.6, 22.4]]) + poly([[11, 20.4], [11, 9.8], [12.2, 8], [13.4, 9.8], [13.4, 20.4]]) +
        poly([[18.4, 18.4], [18.4, 11.4], [19.4, 9.8], [20.4, 11.4], [20.4, 18.4]])),
      S('M5.6 10.4Q8.4 13.4 11 11.8M13.4 11.8Q16 14 18.4 12.6', 1.6),
      F(poly([[5.6, 8.6], [10, 9.8], [5.6, 11]])),
      D('M7.8 21l1.8-2.8M14 21.6l2-3.2M8.8 17.2l1-1.2', 0.8),
    ],
  },

  // ---- wonders
  'w-park': {
    // Natural wonder: an arch of stone the weather has worn through, a far mesa seen under it, the ground in the tone
    bg: '#2f5a2a',
    paths: [
      T('M1.2 22V18.6Q6 17.6 9.4 17.8L10.4 15.4H15L15.8 17.8Q20 17.8 22.8 18.6V22Z'),
      F('M3.2 20.2C3.6 15 4.6 9.8 7.4 6.6 9.8 3.8 13.6 3.2 16.6 4.2 19.8 5.4 21.2 8.6 21 12.6L21.6 20.2H15.6L15.8 13.4C15.8 10.8 14.8 9 13 8.8 10.8 8.6 9 10.8 8 13.6 7 16.2 6.6 18.4 6.6 20.2Z'),
      D('M17 9.4l3 .6M16.8 13l3.8.4M17 16.6l4 .2M5.6 11.6l1.4.8', 0.9),
    ],
  },
  'w-university': {
    // House of Lore: a great open book before the hall that keeps it, the hall in the tone with a round window in its gable
    bg: '#2c4a78',
    paths: [
      T('M2.6 21.4V10.6L12 3 21.4 10.6V21.4Z' + circle(12, 8.4, 1.6)),
      F('M1.6 13.4C4.8 11.8 9 12 11.4 13.8V22.4C8.8 20.8 5 20.6 1.6 21.8Z' + 'M22.4 13.4C19.2 11.8 15 12 12.6 13.8V22.4C15.2 20.8 19 20.6 22.4 21.8Z'),
      D('M3.6 15.2C5.6 14.4 7.8 14.6 9.6 15.6M3.6 18C5.6 17.2 7.8 17.4 9.6 18.4M14.4 15.6C16.2 14.6 18.4 14.4 20.4 15.2M14.4 18.4C16.2 17.4 18.4 17.2 20.4 18', 0.9),
    ],
  },
  'w-landmark': {
    // Landmark: the statue of a crowned king, one hand raised, high on its plinth
    bg: '#6a4a1c',
    paths: [
      T('M4.4 22.4Q12 20.6 19.6 22.4Z'),
      F(circle(11.4, 4.4, 1.9)),
      F('M9.6 2.8L10.2 1.2 10.9 2.2 11.4 0.8 11.9 2.2 12.6 1.2 13.2 2.8Z'),
      F('M9.4 7.6C9.4 6.8 10.2 6.4 11.4 6.4S13.4 6.8 13.4 7.6L14.6 15.2H8.2Z'),
      S('M13 7.6L15.8 3.4', 1.6),
      F(circle(16.2, 2.8, 1)),
      F('M7.6 22V20.4H8.6V17H7.8V15.6H15.2V17H14.4V20.4H15.4V22Z' + 'M10 18H13V19.6H10Z'),
    ],
  },

  // ---- tile improvements and trade
  't-road': {
    // A Great Road: a paved road running away to the hills, a milestone at its side
    bg: '#6a5434',
    paths: [
      T('M1.2 9C3.2 6.6 5.6 5.4 8.4 5.4S14.4 6.6 17.4 9Z'),
      F('M1.4 22L7.6 5.2H9.6L16.4 22Z' + 'M8.2 18.6H9.4L9.5 21.2H8.1Z' + 'M8.3 13.4H9.2L9.3 16H8.2Z' + 'M8.4 9.6H9.1L9.1 11.6H8.4Z'),
      F('M17.8 20.4V14.2C17.8 12.2 19 11.2 20.2 11.2S22.6 12.2 22.6 14.2V20.4H22.9V22H17.4V20.4Z' + 'M18.8 15.2H21.6V16H18.8Z' + 'M19.2 17.4H21.2V18.2H19.2Z'),
      D('M3 21.4L8 7.4M14.8 21.4L9.2 7.4', 0.8),
    ],
  },
  't-rail': {
    // A Dwarf-road: rails running into a gate in the mountain's foot, the mountain in the tone
    bg: '#4a4a52',
    paths: [
      T('M1.2 17.4L6.4 7.4 8.6 9.6 12.4 2.4 16.6 9.2 18.4 7.6 22.8 17.4Z' + 'M9.8 17V12.6A2.2 2.2 0 0 1 14.2 12.6V17Z'),
      F('M8.4 17.4V12.6A3.6 3.6 0 0 1 15.6 12.6V17.4Z' + 'M9.8 17V12.6A2.2 2.2 0 0 1 14.2 12.6V17Z'),
      F('M4.4 20.6H19.6V21.8H4.4Z' + 'M7.4 19H16.6V19.9H7.4Z' + 'M9.4 17.9H14.6V18.5H9.4Z'),
      S('M3.8 22.2L11 17.6M20.2 22.2L13 17.6', 1.6),
    ],
  },
  't-trade': {
    // Trade: a laden wain, a barrel, a sack and a crate on its bed, its shaft out for the oxen
    bg: '#7a5a24',
    paths: [
      T('M10.6 11.4C10 8.4 10.8 6.6 12.4 6.2L12 5.2H13.8L13.4 6.2C15 6.6 15.8 8.4 15.2 11.4Z'),
      F('M4.6 4.6H9Q9.8 7.9 9 11.2H4.6Q3.8 7.9 4.6 4.6Z' + 'M4.9 6.4H8.7V7H4.9Z' + 'M4.9 8.8H8.7V9.4H4.9Z'),
      F('M15.8 7.4H19.4V11.2H15.8Z' + poly([[16.4, 10.2], [18.2, 8], [18.8, 8.4], [17, 10.6]])),
      F('M2.4 11.8H19.6L18.8 15.2H3.2Z'),
      S('M19 13.8L22.2 12.4', 1.6),
      ...[6.6, 15.4].map((cx) => F(circle(cx, 17.8, 3.9) + [0, 1, 2, 3, 4, 5].map((k) => {
        // the gaps between six spokes, each spoke 0.9 wide, between the hub and the rim
        const p = (r, a) => `${f(cx + r * Math.cos(a))} ${f(17.8 + r * Math.sin(a))}`, ro = 2.9, rh = 1.3;
        const a0 = (k * Math.PI) / 3, a1 = ((k + 1) * Math.PI) / 3, dO = Math.asin(0.45 / ro), dH = Math.asin(0.45 / rh);
        return `M${p(ro, a0 + dO)}A${ro} ${ro} 0 0 1 ${p(ro, a1 - dO)}L${p(rh, a1 - dH)}A${rh} ${rh} 0 0 0 ${p(rh, a0 + dH)}Z`;
      }).join(''))),
    ],
  },

  // ---- county lenses
  'l-faith': {
    // Faith: an open doorway with light coming from it, a house of gathering. The arch is plain on purpose, with nothing
    // of any one tradition, as the faith lenses keep their real names and count every congregation.
    bg: '#5a3a7a',
    paths: [
      T('M3.4 17V3.4H20.6V17H16.2V10A4.2 4.2 0 0 0 7.8 10V17Z'),
      F('M7.8 17V10A4.2 4.2 0 0 1 16.2 10V17Z' + 'M9 16V9.2L11 10.4V15.4Z'),
      F('M7.4 18.2H16.6L21.6 22.2H2.4Z'),
      D('M6.6 10A5.4 5.4 0 0 1 17.4 10M10.4 18.8L8.4 21.6M13.6 18.8L15.6 21.6', 0.9),
    ],
  },
  'l-faith-tradition': {
    // Largest tradition: three lit doorways in one plain wall, the greatest in the middle with its light on the ground. The
    // wall is kept a plain oblong, so that its outline never makes a cross.
    bg: '#5a3a7a',
    paths: [
      T('M1.6 17.6V4H22.4V17.6H20.8V12.6A1.8 1.8 0 0 0 17.2 12.6V17.6H15V9.6A3 3 0 0 0 9 9.6V17.6H6.8V12.6A1.8 1.8 0 0 0 3.2 12.6V17.6Z'),
      F('M9 17.6V9.6A3 3 0 0 1 15 9.6V17.6Z' + 'M10 16.6V9.2L11.6 10.2V16Z' +
        'M3.2 17.6V12.6A1.8 1.8 0 0 1 6.8 12.6V17.6Z' + 'M17.2 17.6V12.6A1.8 1.8 0 0 1 20.8 12.6V17.6Z'),
      F('M8.4 18.8H15.6L19.6 22.2H4.4Z'),
      D('M7.8 9.6A4.2 4.2 0 0 1 16.2 9.6M10.8 19.4L9.4 21.6M13.2 19.4L14.6 21.6', 0.9),
    ],
  },
  'l-amenities': {
    // Wellbeing: a flower in full bloom on a leafy stem
    bg: '#8a3a4a',
    paths: [
      T(leaf(4.8, 20.2, 4.6, 1.6, -120) + leaf(19.2, 20.2, 4.6, 1.6, -60)),
      S('M12 13.6V21.6', 2.2),
      F(leaf(8.4, 17.2, 6.4, 2.8, -150) + leaf(15.6, 15.6, 6.4, 2.8, -30)),
      F(lobed(12, 8.2, 6.8, 5, 2.6) + circle(12, 8.2, 2.4) + circle(12, 8.2, 1.4)),
    ],
  },
  'l-disasters': {
    // Disasters: a whirlwind twisting down to the ground, debris flung about it in the tone
    bg: '#5a4a6a',
    paths: [
      T(poly(rot([[-1, -1], [1, -1], [1, 1], [-1, 1]], 4.2, 14.4, 20)) + poly(rot([[-0.8, -0.8], [0.8, -0.8], [0.8, 0.8], [-0.8, 0.8]], 19.8, 17.6, -15)) +
        poly(rot([[-0.7, -0.7], [0.7, -0.7], [0.7, 0.7], [-0.7, 0.7]], 6.6, 20.4, 40))),
      // the bands of the funnel, each [centre x, centre y, width, thickness, sag], narrowing and swaying as they go down
      F([[12, 3.4, 20, 2.8, 1.2], [12.9, 7.05, 15.6, 2.5, 1], [12.1, 10.4, 11.6, 2.2, 0.8], [12.9, 13.5, 8.2, 2, 0.6], [12.2, 16.4, 5.4, 1.8, 0.4], [12.8, 19.1, 3.4, 1.6, 0.2]]
        .map(([cx, cy, w, t, b]) => `M${f(cx - w / 2)} ${f(cy)}Q${f(cx)} ${f(cy + b + t)} ${f(cx + w / 2)} ${f(cy)}Q${f(cx)} ${f(cy + b - t)} ${f(cx - w / 2)} ${f(cy)}Z`).join('') +
        leaf(12.5, 21.3, 2.2, 1.1, 75)),
    ],
  },
  'l-veterans': {
    // Veterans: an old soldier's helm seen from the side, its nasal and cheek-guard down, its crest flowing back in the tone
    bg: '#3a4a6a',
    paths: [
      T('M11 3.4C12.4 0.8 17.6 0.4 21.4 3 22.6 3.8 23.2 5.2 23 6.8 21.6 4.6 19 3.8 16.4 4.4Z'),
      F('M4.6 17.2L4.2 11.4C4.4 6.6 7.8 3.2 11.8 3.2 16 3.2 18.8 6.6 18.8 11.6 18.8 13.4 18.6 15 18.2 16.2L20 18Q17.2 19 14.6 18.4L13.6 20.2Q11.4 20.8 9.6 19.8L9.6 14.6Q9.4 13 7.8 12.8H6V17Q5.4 17.8 4.6 17.2Z' +
        'M5 10.4Q11.6 9.2 18 10.4V11.2Q11.6 10 5 11.2Z'),
      D('M7.6 12h.01M11.4 11.6h.01M15.2 11.8h.01M11.6 13.6V18.4', 1),
    ],
  },
  // lens groups (ui/lenses.js and ui/pedia.js look up `g-<group id>`)
  'g-faith': {
    // Faith: a lit candle in its holder, the glow in the tone; plain on purpose, as its lenses keep their real names
    bg: '#5a3a7a',
    paths: [
      T(circle(12, 6.4, 4.6)),
      F(flame(12, 9.8, 8.6, 5.4)),
      S('M12 10.4V12', 1.6),
      F('M9.4 13Q9.4 12.2 10.2 12.2H13.8Q14.6 12.2 14.6 13V19.4H9.4V16.6Q8.6 16.4 8.6 15.4V14Q8.6 13.4 9.4 13Z'),
      F('M4.6 19.8H19.4C19.4 21.2 16 22.2 12 22.2S4.6 21.2 4.6 19.8Z'),
      S('M19 19.8C21.6 19.8 22.4 17.4 21 16.4 19.8 15.6 18.4 16.6 18.8 18', 1.6),
      D('M13.4 13.6V18.6', 0.9),
    ],
  },
  'g-hazards': {
    // Perils: a storm, the cloud in the tone, the lightning in front, rain driving
    bg: '#5a4a6a',
    paths: [
      T('M4.6 13.4C1.8 13.4 1.2 9.2 4.2 8.8 4.6 5.6 8.6 4.2 10.6 6.6 11.8 3 17.4 2.6 18.4 7 21.8 6.8 23.2 11.4 19.8 13.4Z'),
      TS('M5 15.6l-1.4 3M7.6 15.8l-1.4 3M19.6 15.6l-1.4 3', 1.6),
      F(poly([[11.6, 8.6], [16.8, 8.6], [14.2, 13.4], [17.4, 13.4], [9, 23], [11.2, 15.8], [8.2, 15.8]])),
      D('M4.4 11.8h5M17.8 11.8h2.8', 0.8),
    ],
  },

  // ---- realm devices: `device-${realm.device}` for each realm in legendarium.json, in its order. They are drawn in our own
  //      hand from the books, never from the films or the series. Crests are drawn small, on banners and realm chips, so
  //      each one rests on its silhouette.
  'device-stars': {
    // Lindon: three stars, two and one, for the Elves of the shore
    bg: '#2a6884',
    paths: [F(star(6.2, 7.6, 5.6, 0.42) + star(17.8, 7.6, 5.6, 0.42) + star(12, 17.2, 5.6, 0.42))],
  },
  'device-star': {
    // Arnor: one star, the star of the North-kingdom, each point lit on one half and shaded on the other, a boss at its heart
    bg: '#0b2030',
    paths: (([lit, shade]) => [T(shade), F(lit), F(circle(12, 13, 1.3))])(cutStar(12, 13, 11.2)),
  },
  'device-leaf': {
    // The Shire: an oak leaf on its stalk, its midrib cut and its veins engraved
    bg: '#8fc47a',
    paths: [
      F('M6.8 18.6L6.76 16.47Q2.16 10.13 8.74 11.62Q4.54 4.96 11.68 7.81Q9.86 3.28 14.93 6.11Q14.48 3.38 18.11 5.12Q20.35 9.61 17.59 8.85Q21.36 13.85 16.35 12.51Q20.4 19.04 13.11 16.06Q15.72 22.43 8.64 18.58Z' +
        'M8.13 16.32L13.97 9.74L14.28 10L8.82 16.9Z'),
      S('M6.8 18.6L3.6 22', 1.6),
      D('M9.5 15.38L12.03 18.28M9.76 15.08L6.59 12.94M12.07 12.32L15.75 15.4M12.46 11.86L8.93 8.9M14.77 9.1L17.79 11.11M15.03 8.79L12.83 6.43', 0.8),
    ],
  },
  'device-anvil': {
    // Ered Luin: the Dwarves' anvil, angular, its horn to the right and the hardy hole cut in its face, set on a stump in
    // the tone. It has no hammer, so it stays apart from Craft's hammer over an anvil.
    bg: '#2a6884',
    paths: [
      T('M3.6 17.8Q11 16.8 18.4 17.8V22.4H3.6Z'),
      F('M2.2 6.4H16.4L22.8 7.4V8.2L16.6 10.4H14.6L13.2 12.2V14.2L16.4 16.6V17.6H5.6V16.6L8.8 14.2V12.2L7.4 10.4H3.8L2.2 8.8Z' + 'M4.2 7.4H5.8V9H4.2Z'),
      D('M5.4 19.4Q11 18.6 16.6 19.4M7 21.2Q11 20.6 15 21.2', 0.8),
    ],
  },
  'device-tree': {
    // Gondor: the White Tree in flower, five clusters of blossom held high on two limbs that fork from its trunk, the
    // trunk on a short foot. The crown stands clear of the box's edges and the open fork shows under it, so the tree is
    // neither a dome on a stem nor the Forest's round crown. No crown and no stars are set over it.
    bg: '#17221d',
    paths: [
      F('M10.4 22.4Q11 21.6 11 20V17.6C10.2 15.6 9 13.4 7.2 10.8L8.6 9.8C10.4 12 11.4 14.4 12 16.2C12.6 14.4 13.6 12 15.4 9.8' +
        'L16.8 10.8C15 13.4 13.8 15.6 13 17.6V20Q13 21.6 13.6 22.4Z'),
      // the clusters, in three entries so that no two in one entry overlap; the middle one is small and high, so that
      // the fork's V reaches up to it
      F(lobed(7, 7.6, 3.3, 6, 0.6, -60) + lobed(14.2, 4, 3.2, 6, 0.6, -100)),
      F(lobed(10.2, 4.4, 3.2, 6, 0.6, -80) + lobed(17, 7.4, 3.3, 6, 0.6, -120)),
      F(lobed(12, 7.8, 2.4, 5, 0.4)),
      // the crown's shaded side hatched, as the Forest's is
      D('M17.6 9.4l1.2-1M17.8 6.6l1-.8M15.2 4.4l1-.8', 0.8),
    ],
  },
  'device-horse': {
    // Rohan: a white horse prancing, one foreleg raised and its tail flying, the far legs and the mane in the tone. It goes
    // unsaddled, so it stays apart from the Commute's pony.
    bg: '#8fc47a',
    paths: [
      TS('M14.4 14.6L16.6 18.2 18.4 21.2M6.2 14L3.8 17.4 2.2 20.4', 2.2),
      T('M15.4 6.6C14.6 5 15 3.2 16.4 2.2 16.4 3.6 16.8 4.4 17.4 4.8Z'),
      F('M5 10.2C3.2 9.8 1.6 10.8 1 12.8 0.9 14.4 0.9 16.2 1.4 17.4 1.8 15.6 2.6 13.6 4.6 12.6Z'),
      S('M15.6 14L18.6 15.4 17.8 18.4M7.6 14.4L6 18.2 7 21.4', 2.2),
      F('M4.8 10.6C5.6 9 8 8.6 10.6 8.8 12.6 9 13.6 8.6 14.6 7.6 15.6 6.4 16.4 4.6 17.4 3.2L17.8 1.2 18.8 2.6C20.2 3.6 21.6 5.4 22.8 7.4 23.1 8 22.8 8.8 22 8.8 21.2 8.8 20.4 8.4 19.8 8.6 19 9.2 18.4 10.4 18 12 17.6 13.4 17 14.4 16 14.8L9.6 15.2C7.6 15.2 5.6 14.8 4.8 13.6 4.2 12.6 4.2 11.4 4.8 10.6Z'),
    ],
  },
  'device-hammer': {
    // The Iron Hills: a smith's hammer, its flat face and its peen, the haft ending in a knob. It lies on the diagonal, so it
    // never stands as a T.
    bg: '#b3331c',
    paths: [
      F(poly(rot([[-1.2, 2.6], [1.2, 2.6], [1.3, 14.4], [-1.3, 14.4]], 15.4, 8.2, 45))),
      F(circle(...rot([[0, 15.4]], 15.4, 8.2, 45)[0], 1.8)),
      F(poly(rot([[-7, -1], [-4.6, -2.6], [3.4, -2.6], [4.2, -3.2], [6.4, -3.2], [6.4, 3.2], [4.2, 3.2], [3.4, 2.6], [-4.6, 2.6], [-7, 1]], 15.4, 8.2, 45))),
      D('M12.2 12L6.5 17.7', 0.8),
    ],
  },
  'device-snow': {
    // Forochel: a snowflake, six arms each barbed twice, on the blue of the icy bay. It has no triangles in it, so it never
    // makes a six-pointed star.
    bg: '#2a6884',
    paths: (([arms, barbs]) => [S(arms, 2.2), S(barbs, 1.6)])(snowflake(12, 12, 9.9)),
  },
  'device-bear': {
    // Rhovanion: a bear of the Beornings walking, a grizzly's high round hump over its forelegs and its back falling away
    // to the rump, its big head carried below the hump with a round ear and a short, blunt muzzle, its legs thick; the
    // far legs are in the tone
    bg: '#3b2a1e',
    paths: [
      T('M11.6 16.4H14.2V21.6H11.6Z' + 'M8.4 16.6H11V21.6H8.4Z'),
      F('M2.4 13.4C2.2 11.4 3 10.2 4.6 9.6 6.8 8.8 8.8 7.6 10.2 6 11.4 4.6 12.8 3.8 14.2 4 15.4 4.2 16.1 5.2 16.4 6.4' +
        'C17.8 6.2 19.4 6.8 20.2 8 21 8.2 22 8.6 22.6 9.2 23.1 9.7 23 10.8 22.4 11.2 21.4 11.7 20.2 11.8 19.4 12.2' +
        'C18.6 12.8 17.8 13.6 17.4 14.6 17.2 15.4 17.6 16.2 17.8 17L18 21C18.4 21.2 18.8 21.6 18.6 22H14.4L14.2 17.4' +
        'C12.6 17.8 10.4 17.8 8.8 17.4L8.6 21C8.8 21.4 9 21.8 8.6 22H4.8L4.6 17.8C3.4 16.8 2.4 15.4 2.4 13.4Z'),
      F(circle(17.4, 5.6, 1.7)),
    ],
  },
  'device-peaks': {
    // The Misty Mountains: three peaks rising out of a bank of mist, the mist in the tone and a ridge engraved down each.
    // Three summits and the mist keep it apart from Land's two mountains and from the map.
    bg: '#b3ab92',
    paths: [
      T('M1 21.6C1 19.4 2.6 18.2 4.4 18.4 5.2 16.6 7.4 16 9 16.8 10.2 15.4 12.6 15.2 14 16.4 15.4 15.2 17.8 15.6 18.6 17.2 20.6 16.8 22.6 18 22.8 19.8 23.2 20.8 23 21.6 22.4 21.6Z'),
      F('M2.4 18.2L6.4 8.6 8.2 12 12 2.6 15.6 11.6 17.8 7.8 21.8 17.6C20.8 17 19.4 17 18.4 17.8 17.6 16.4 15.6 16.2 14.2 17.2 12.8 16 10.6 16 9.2 17.4 8 16.6 6 16.8 5.2 18.4 4.4 18 3.2 18 2.4 18.2Z'),
      D('M12 2.6L10.2 9.4M6.4 8.6L5.4 12.6M17.8 7.8L16.8 11.4', 0.8),
    ],
  },
  'device-hand': {
    // Nan Curunír: an open white hand, its fingers a little spread and its thumb out to one side. Nothing is drawn in the
    // palm, so it is no charm and no sign of any faith.
    bg: '#1f1a17',
    paths: [
      F('M9.94 22.54V19.63C8.97 18.66 8.39 17.5 8.2 16.14L7.39 16.59L2.3 12.77A1.31 1.31 0 0 1 3.92 10.7L8.78 12.84L8.51 11.14L7.06 4.31A1.16 1.16 0 0 1 9.34 3.83L10.79 10.66' +
        'Q10.92 11.82 11.06 10.38L10.63 2.25A1.21 1.21 0 0 1 13.05 2.12L13.48 10.26Q13.61 11.75 13.73 10.59L14.5 3.25A1.16 1.16 0 0 1 16.82 3.5L16.05 10.83' +
        'Q16.17 12.55 16.29 11.38L17.84 5.98A1.07 1.07 0 0 1 19.89 6.56L18.34 11.97C19.45 13.81 18.48 17.3 16.73 19.44V22.54Z'),
    ],
  },
  'device-sun': {
    // Harondor: the sun in splendour, eight straight rays and eight flaming ones between them in the tone, a ring engraved
    // in its disc. It has no face, and alone and whole it stays apart from the sun-fields and the sun-furnace.
    bg: '#e58a6a',
    paths: [
      T([0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
        const a = -67.5 + 45 * k, rad = (a * Math.PI) / 180;
        return leaf(12 + 8.6 * Math.cos(rad), 12 + 8.6 * Math.sin(rad), 3.4, 1.7, a);
      }).join('')),
      F(circle(12, 12, 5.6)),
      F(rays(12, 12, 6.8, 11, 8, 0.26, -90)),
      D(circle(12, 12, 3.8), 0.9),
    ],
  },
  'device-eye': {
    // Mordor: a plain eye, an almond with a round iris and pupil, the white in the tone. There is no fire about it and no
    // slit in it, so it is never the films' eye. The iris is an island in the lids' opening, and its pupil a hole in that.
    bg: '#0e1512',
    paths: [
      T('M4 12.2Q12 2.2 20 12.2Q12 22 4 12.2Z' + circle(12, 12.15, 4)),
      F('M1 12.2Q12 -1.8 23 12.2Q12 25.6 1 12.2Z' + 'M4 12.2Q12 2.2 20 12.2Q12 22 4 12.2Z' + circle(12, 12.15, 4) + circle(12, 12.15, 1.7)),
    ],
  },
  'device-mallorn': {
    // Lothlórien: a mallorn, its smooth silver trunk and boughs bright under its crown of gold leaves in the tone. Tall and
    // forking high, it stays apart from Gondor's tree and from the Forest.
    bg: '#c8a252',
    paths: [
      T('M3.6 13.6C1.6 13.2 0.8 11 2 9.4 1.4 7.2 3.2 5.2 5.4 5.6 6 3.4 8.4 2 10.4 2.8 11.6 1.4 14 1.4 15 2.8 17.2 2.2 19.2 3.8 19 6 21.4 6.2 23 8.4 22.2 10.6 23.2 12.4 21.8 14.4 19.8 14.2 18.6 15.6 16.4 15.4 15.6 14.6 14.4 15 13.2 15 12 14.4 10.8 15 9.4 15 8.4 14.6 7.6 15.4 5.4 15.6 3.6 13.6Z'),
      F('M10.4 22.4Q11.6 21 11.3 17.4L11.1 14.6H12.9L12.7 17.4Q12.4 21 13.6 22.4Z'),
      S('M12 16.4C10.8 13.4 9 11.4 6.2 10M12 16.4C13.2 13.4 15 11.4 17.8 10', 2.2),
      S('M8.6 11.2C7.8 9.4 7.4 7.6 7.6 5.6M15.4 11.2C16.2 9.4 16.6 7.6 16.4 5.6M12 14.2C11.6 11.4 11.8 8.6 12.4 5.4', 1.6),
    ],
  },
  'device-mountain': {
    // Erebor and Dale: the Lonely Mountain, one broad peak whose foothills run out flat into the plain on either side, lit
    // on its left face and shaded on its right in the tone. One summit and no gate keep it apart from the Misty Mountains
    // and the Dwarf-road, and its plain is its own foot, not a bar under it.
    bg: '#1c4c63',
    paths: [
      T('M13.4 4.2C14.8 4.8 15.6 6.8 16.4 9 17.2 11.4 18.4 13.6 19.4 15.8 20.4 18 21.6 20.2 23.2 20.8H13.4L14.8 16.2 13 12.4 14.4 8.4Z'),
      F('M0.8 20.8C3.6 20.4 5.4 18.8 6.6 16.6 7.6 14.8 8.4 12.2 9.4 9.6 10.4 7 11.2 4.6 12.2 4 12.8 3.8 13.2 4 13.4 4.2L14.4 8.4 13 12.4 14.8 16.2 13.4 20.8Z'),
    ],
  },

  // ---- the site's emblem, and the up and down marks of the chrome
  brand: {
    // The emblem: a map-maker's compass rose, its north point the longest, each point lit on one half and shaded on the
    // other, a boss over the pivot. It is no device of the tales, so nothing can pass as official, and its uneven points
    // keep it from reading as any faith's star.
    bg: '#1c4c63',
    paths: (([lit, shade, lesserLit, lesserShade]) => [T(shade), T(lesserShade), F(lit), F(lesserLit), F(circle(12, 12.6, 1.3))])(
      rose(12, 12.6, 11.8, 9.8, 7.2, 2.9)),
  },
  'delta-up': {
    // Up, for a figure that rose or a column sorted upward: a barbed arrowhead, its midrib engraved
    bg: '#8fc47a',
    paths: [F(poly([[12, 3.4], [20.6, 20], [12, 16.8], [3.4, 20]])), D('M12 6V15.6', 0.9)],
  },
  'delta-down': {
    // Down, for a figure that fell or a column sorted downward: the same arrowhead turned to point down
    bg: '#e58a6a',
    paths: [F(poly([[12, 20.6], [20.6, 4], [12, 7.2], [3.4, 4]])), D('M12 18V8.4', 0.9)],
  },
};

// Aliases: id variants used by data files or other modules.
export const ALIASES = {
  'l-people': 'pop',
  'l-density': 'pop',
  'l-degree': 'l-degrees',
  'l-bachelors': 'l-degrees',
  'l-homeowner': 'l-homeownership',
  'l-foreign_born': 'l-foreign-born',
  'r-coal': 'r-coal_mine',
  'r-coal-mine': 'r-coal_mine',
  'r-coal-plant': 'r-coal_plant',
  'r-gas-plant': 'r-gas_plant',
  'r-pumped-storage': 'r-pumped_storage',
  'r-lead-zinc': 'r-lead_zinc',
  'r-rare-earths': 'r-rare_earths',
  'y-gdp': 'y-gold',
  people: 'pop',
  book: 'pedia',
  map: 'terrain',
  // industries reusing an existing glyph (same choices as banners.js INDUSTRY_ICON)
  'i-agriculture': 'y-food',
  'i-mining': 'r-coal_mine',
  'i-real_estate': 'l-home',
  'i-education': 'l-degrees',
  'i-arts': 'y-culture',
  'i-real-estate': 'l-home',
  'i-public-admin': 'i-public_admin',
  // map-art ids that reuse a glyph
  't-port': 'd-harbor',
  't-airport': 'd-aerodrome',
  'm-air_force': 'm-air-force',
  'm-fort': 'm-army',
  'w-natural': 'w-park',
  'l-faith_tradition': 'l-faith-tradition',
  'd-commercial_hub': 'd-commercial-hub',
  'd-industrial_zone': 'd-industrial-zone',
  'd-theater_square': 'd-theater-square',
  'd-entertainment_complex': 'd-entertainment-complex',
  'd-government_plaza': 'd-government-plaza',
};

export const ICONS = { ...RAW };
for (const [a, t] of Object.entries(ALIASES)) ICONS[a] = RAW[t];

const resolve = (id) => (RAW[id] ? id : ALIASES[id] && RAW[ALIASES[id]] ? ALIASES[id] : null);

export function hasIcon(id) {
  return resolve(id) !== null;
}

// ---------------------------------------------------------------- SVG
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Paths of an icon in paint order: tone, main, detail (each group keeps its authored order). */
const layer = (p) => (p.tone ? 0 : p.detail ? 2 : 1);
const ordered = (paths) => [...paths].sort((a, b) => layer(a) - layer(b));
const TONE_ALPHA = 0.55;

export function svgIcon(id, { size = 18, title = '' } = {}) {
  const key = resolve(id);
  const icon = key ? RAW[key] : null;
  const a11y = title ? `role="img" aria-label="${esc(title)}"` : 'role="img" aria-hidden="true" focusable="false"';
  const head = `<svg class="icon icon-${esc(id)}" ${a11y} width="${size}" height="${size}" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style="vertical-align:middle;flex:none">`;
  const t = title ? `<title>${esc(title)}</title>` : '';
  if (!icon) return `${head}${t}</svg>`;
  // Detail lines are hairlines at DOM sizes; below 16px they only add mud, so leave them out.
  const body = ordered(icon.paths).filter((p) => !(p.detail && size < 16)).map((p) => {
    const op = p.tone ? ` opacity="${TONE_ALPHA}"` : '';
    if (p.detail) {
      return `<path d="${p.d}" fill="none" stroke="#000" stroke-opacity=".38" stroke-width="${p.width}" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
    if (p.stroke) {
      return `<path d="${p.d}" fill="none" stroke="${p.stroke}" stroke-width="${p.width ?? 2}" stroke-linecap="round" stroke-linejoin="round"${op}/>`;
    }
    return `<path d="${p.d}" fill="${p.fill ?? 'currentColor'}" fill-rule="evenodd"${op}/>`;
  }).join('');
  return `${head}${t}${body}</svg>`;
}

// ---------------------------------------------------------------- colour helpers
const TAU = Math.PI * 2;

/** '#rgb' | '#rrggbb' | 'rgb(a)(r,g,b[,a])' -> [r,g,b] or null. */
function parseColor(c) {
  if (Array.isArray(c)) return c;
  if (typeof c !== 'string') return null;
  let m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c.trim());
  if (m) {
    let h = m[1];
    if (h.length === 3) h = h.split('').map((ch) => ch + ch).join('');
    const n = parseInt(h, 16);
    return [n >> 16, (n >> 8) & 255, n & 255];
  }
  m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(c.trim());
  return m ? [+m[1], +m[2], +m[3]] : null;
}

function luminance(c) {
  const rgb = parseColor(c);
  if (!rgb) return 0;
  const lin = (v) => { v /= 255; return v <= 0.04 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
}

/** k > 0 lightens toward white, k < 0 darkens toward black. */
const shade = (c, k) => (k >= 0 ? c.map((v) => v + (255 - v) * k) : c.map((v) => v * (1 + k)));
const rgba = (c, a = 1) => (a >= 1 ? `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})` : `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`);

const GLYPH_LIGHT = '#f8f0d8';
const GLYPH_DARK = '#1c1710';
const DEFAULT_BG = '#24384f';
const DEFAULT_RING = '#c9a45c';

// ---------------------------------------------------------------- canvas painting
const compiledCache = new Map();
function compiled(key) {
  let c = compiledCache.get(key);
  if (!c) {
    c = ordered(RAW[key].paths).map((p) => ({ ...p, p2d: new Path2D(p.d) }));
    compiledCache.set(key, c);
  }
  return c;
}

/**
 * Paint the bare glyph of `key` in a gs x gs box centred at (x, y).
 * g: {color, ink, shadowColor, shadowOff (px), halo (px blur, 0 = none)}
 */
function paintGlyph(c, key, x, y, gs, g) {
  const k = gs / 24;
  const paths = compiled(key);
  const rgb = parseColor(g.color);
  c.save();
  c.translate(x - gs / 2, y - gs / 2);
  c.scale(k, k);
  c.lineCap = 'round';
  c.lineJoin = 'round';

  const pass = (fill, { tone = true, main = true } = {}) => {
    for (const p of paths) {
      if (p.detail || (p.tone && !tone) || (!p.tone && !main)) continue;
      c.globalAlpha = p.tone && fill === null ? TONE_ALPHA : 1;
      const style = fill ?? (p.tone ? toneFill : mainFill);
      if (p.stroke) {
        c.strokeStyle = style;
        c.lineWidth = p.width ?? 2;
        c.stroke(p.p2d);
      } else {
        c.fillStyle = p.fill && p.fill !== 'currentColor' ? p.fill : style;
        c.fill(p.p2d, 'evenodd');
      }
    }
    c.globalAlpha = 1;
  };

  // Top-lit gradient on the glyph: a touch brighter at the top, a touch deeper at the foot.
  let mainFill = g.color, toneFill = g.color;
  if (rgb && gs >= 11 && !g.flat) {
    const lg = c.createLinearGradient(0, 1, 0, 23);
    lg.addColorStop(0, rgba(shade(rgb, 0.3)));
    lg.addColorStop(0.55, rgba(rgb));
    lg.addColorStop(1, rgba(shade(rgb, -0.16)));
    mainFill = toneFill = lg;
  }

  // Drop shadow: the main silhouette in an opaque dark tone, offset down-right (opaque so overlaps don't stack).
  if (g.shadowColor && g.shadowOff > 0) {
    c.save();
    c.translate(g.shadowOff / k, g.shadowOff * 1.3 / k);
    pass(g.shadowColor, { tone: false });
    c.restore();
  }
  if (g.halo > 0) {
    c.shadowColor = 'rgba(0,0,0,0.85)';
    c.shadowBlur = g.halo;
  }
  pass(null);
  c.shadowColor = 'transparent';
  c.shadowBlur = 0;

  // Engraved details (skipped when the glyph is too small to resolve them).
  if (gs >= 10 && g.ink) {
    c.strokeStyle = g.ink;
    for (const p of paths) {
      if (!p.detail) continue;
      c.lineWidth = Math.max(p.width, 0.9 * 24 / Math.max(gs, 1)); // never thinner than ~0.9 device px
      c.stroke(p.p2d);
    }
  }
  c.restore();
}

/**
 * The colours a medallion paints for icon `id`, as the painter below uses them. The face is the type colour (opts.bg,
 * else the icon's own bg), deepened when it is bright; the glyph is opts.color, else cream on a dark face and ink on a
 * light one. Returns { bg, face } as [r, g, b] and { color } as a CSS colour.
 */
export function medallionColors(id, { bg = '', color = '' } = {}) {
  const key = resolve(id);
  const bgRGB = parseColor(bg || (key && RAW[key].bg) || DEFAULT_BG) || parseColor(DEFAULT_BG);
  // Bright type colours are deepened so a cream glyph always reads; the highlight keeps the original hue.
  const face = luminance(bgRGB) > 0.3 ? shade(bgRGB, -0.32) : bgRGB;
  return { bg: bgRGB, face, color: color || (luminance(face) > 0.36 ? GLYPH_DARK : GLYPH_LIGHT) };
}

/** Bevelled metal medallion with the glyph. Draws directly into c, centred at (x, y). */
function paintMedallion(c, key, x, y, size, o) {
  const r = size / 2;
  const { bg: bgRGB, face, color } = medallionColors(key, o);
  const ring = parseColor(o.ring || DEFAULT_RING) || parseColor(DEFAULT_RING);
  if (size < 15) {
    paintSmallMedallion(c, key, x, y, size, bgRGB, face, ring, color);
    return;
  }
  const rimW = size * 0.105;

  // soft cast shadow
  c.save();
  c.shadowColor = 'rgba(0,0,0,0.55)';
  c.shadowBlur = Math.max(1.5, size * 0.12);
  c.shadowOffsetY = Math.max(0.6, size * 0.05);
  c.beginPath();
  c.arc(x, y, r - 0.4, 0, TAU);
  c.fillStyle = rgba(shade(ring, -0.8));
  c.fill();
  c.restore();

  // metal rim, lit from the upper left
  const rg = c.createLinearGradient(x - r, y - r, x + r * 0.8, y + r);
  rg.addColorStop(0, rgba(shade(ring, 0.6)));
  rg.addColorStop(0.4, rgba(ring));
  rg.addColorStop(1, rgba(shade(ring, -0.55)));
  c.beginPath();
  c.arc(x, y, r - Math.max(0.55, size * 0.035), 0, TAU);
  c.fillStyle = rg;
  c.fill();

  // inner bevel: the face sits in a recess, so its edge is dark at the top-left and lit at the bottom-right
  const ri = r - rimW;
  const bg2 = c.createLinearGradient(x - ri, y - ri, x + ri, y + ri);
  bg2.addColorStop(0, rgba(shade(ring, -0.7)));
  bg2.addColorStop(1, rgba(shade(ring, 0.35)));
  c.beginPath();
  c.arc(x, y, ri, 0, TAU);
  c.fillStyle = bg2;
  c.fill();

  // face: radial gradient in the type colour, light falling from the upper left
  const rf = ri - Math.max(0.55, size * 0.03);
  const fg = c.createRadialGradient(x - rf * 0.35, y - rf * 0.45, rf * 0.05, x, y, rf * 1.08);
  fg.addColorStop(0, rgba(shade(bgRGB, 0.18)));
  fg.addColorStop(0.5, rgba(face));
  fg.addColorStop(1, rgba(shade(face, -0.45)));
  c.beginPath();
  c.arc(x, y, rf, 0, TAU);
  c.fillStyle = fg;
  c.fill();

  const lightGlyph = luminance(color) > 0.3;
  const gs = size * (size < 20 ? 0.64 : 0.6); // a slightly bigger glyph where the rim takes a bigger share
  paintGlyph(c, key, x, y, gs, {
    color,
    ink: lightGlyph ? rgba(shade(face, -0.35), 0.8) : 'rgba(255,255,255,0.45)',
    shadowColor: size >= 12 ? rgba(shade(face, -0.7)) : null,
    shadowOff: Math.max(0.45, size * 0.03),
    halo: 0,
  });

  // glass sheen across the upper face
  c.save();
  c.beginPath();
  c.arc(x, y, rf, 0, TAU);
  c.clip();
  const sg = c.createLinearGradient(0, y - rf, 0, y);
  sg.addColorStop(0, 'rgba(255,255,255,0.22)');
  sg.addColorStop(1, 'rgba(255,255,255,0)');
  c.beginPath();
  c.ellipse(x - rf * 0.12, y - rf * 0.52, rf * 0.92, rf * 0.58, 0, 0, TAU);
  c.fillStyle = sg;
  c.fill();
  c.restore();
  // specular glint on the rim
  c.beginPath();
  c.arc(x, y, r - rimW * 0.55, Math.PI * 1.1, Math.PI * 1.42);
  c.strokeStyle = 'rgba(255,252,235,0.8)';
  c.lineWidth = Math.max(0.7, size * 0.032);
  c.lineCap = 'round';
  c.stroke();

  // value pips: up to 5 studs along the bottom of the rim, the first `pips` of them lit
  const pips = Math.max(0, Math.min(5, Math.round(o.pips || 0)));
  if (pips > 0 && size >= 16) {
    const pr = Math.max(0.9, size * 0.045), rr = r - rimW * 0.5;
    for (let i = 0; i < 5; i++) {
      const a = Math.PI / 2 + (i - 2) * 0.36;
      const px = x - Math.cos(a) * rr, py = y + Math.sin(a) * rr; // left to right
      c.beginPath();
      c.arc(px, py, pr, 0, TAU);
      c.fillStyle = i < pips ? '#fff1b0' : rgba(shade(ring, -0.6));
      c.fill();
      c.lineWidth = Math.max(0.5, pr * 0.45);
      c.strokeStyle = 'rgba(30,20,6,0.85)';
      c.stroke();
    }
  }
}

/**
 * Medallions under 15px: the full bevel, sheen and engraving turn to mush at that size, so this is a filled disk
 * with a thin metal rim and a large, flat, single-colour glyph (tone parts kept, details dropped), clipped to the face.
 */
function paintSmallMedallion(c, key, x, y, size, bgRGB, face, ring, color) {
  const r = size / 2;
  const rimW = Math.max(1, size * 0.075);
  c.save();
  c.shadowColor = 'rgba(0,0,0,0.6)';
  c.shadowBlur = 1.2;
  c.shadowOffsetY = 0.6;
  c.beginPath();
  c.arc(x, y, r - 0.3, 0, TAU);
  const rg = c.createLinearGradient(x - r, y - r, x + r * 0.7, y + r);
  rg.addColorStop(0, rgba(shade(ring, 0.5)));
  rg.addColorStop(0.5, rgba(ring));
  rg.addColorStop(1, rgba(shade(ring, -0.55)));
  c.fillStyle = rg;
  c.fill();
  c.restore();

  const rf = r - 0.3 - rimW;
  const fg = c.createLinearGradient(0, y - rf, 0, y + rf);
  fg.addColorStop(0, rgba(shade(bgRGB, 0.1)));
  fg.addColorStop(0.5, rgba(face));
  fg.addColorStop(1, rgba(shade(face, -0.35)));
  c.beginPath();
  c.arc(x, y, rf, 0, TAU);
  c.fillStyle = fg;
  c.fill();
  c.lineWidth = 0.6;
  c.strokeStyle = 'rgba(0,0,0,0.55)';
  c.stroke();

  c.save();
  c.beginPath();
  c.arc(x, y, rf, 0, TAU);
  c.clip();
  paintGlyph(c, key, x, y, size * 0.72, {
    color,
    flat: true,
    ink: null,
    shadowColor: luminance(color) > 0.3 ? rgba(shade(face, -0.75)) : null,
    shadowOff: 0.5,
    halo: 0,
  });
  c.restore();
}

function paintIcon(c, key, x, y, size, o) {
  if (o.medallion) {
    paintMedallion(c, key, x, y, size, o);
    return;
  }
  const color = o.color || GLYPH_LIGHT;
  paintGlyph(c, key, x, y, size, {
    color,
    ink: luminance(color) > 0.3 ? 'rgba(0,0,0,0.42)' : 'rgba(255,255,255,0.4)',
    shadowColor: null,
    shadowOff: 0,
    halo: o.shadow ? Math.max(2, size * 0.15) : 0,
  });
}

// ---------------------------------------------------------------- sprite cache
// Every (icon, size, device scale, colours, options) combination is painted once into an offscreen canvas and
// then blitted with drawImage, so a map full of medallions costs one image draw each.
const SPRITE_MAX = 1200;
const sprites = new Map(); // key -> {canvas, logical}

function newCanvas(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    return cv;
  }
  return null;
}

function sprite(key, size, scale, o) {
  const id = `${key}|${size}|${scale}|${o.medallion ? 1 : 0}|${o.shadow ? 1 : 0}|${o.bg || ''}|${o.ring || ''}|${o.color || ''}|${o.pips || 0}`;
  let sp = sprites.get(id);
  if (sp) {
    sprites.delete(id); // LRU: move to the end
    sprites.set(id, sp);
    return sp;
  }
  const pad = Math.ceil(o.medallion ? size * 0.14 + 2 : o.shadow ? size * 0.18 + 2 : 1);
  const logical = size + pad * 2;
  const px = Math.max(1, Math.ceil(logical * scale));
  const canvas = newCanvas(px, px);
  const c = canvas && canvas.getContext('2d');
  if (!c) return null;
  c.scale(px / logical, px / logical);
  paintIcon(c, key, logical / 2, logical / 2, size, o);
  sp = { canvas, logical };
  sprites.set(id, sp);
  if (sprites.size > SPRITE_MAX) sprites.delete(sprites.keys().next().value);
  return sp;
}

/** Drop every cached sprite (e.g. after changing the art at runtime). */
export function clearIconCache() {
  sprites.clear();
}

/**
 * Draw an icon centred at (x, y), `size` px across (in the context's current units).
 * opts: medallion (default true), bg (face colour), ring (rim metal colour), color (glyph colour; auto-contrasts
 *       with the face when omitted), shadow (soft halo when medallion is false, default true),
 *       pips (0..5: lit value studs along the bottom of the rim; medallions of 16px and up).
 * Medallions under 15px switch to a simpler filled disk with a thin rim and a large flat glyph, so they stay legible.
 * Returns false when the id is unknown.
 */
export function drawIcon(ctx, id, x, y, size, opts = {}) {
  const key = resolve(id);
  if (!key || !(size > 0)) return !!key;
  const o = {
    medallion: opts.medallion ?? true,
    shadow: opts.shadow ?? true,
    bg: opts.bg || RAW[key].bg || DEFAULT_BG,
    ring: opts.ring || DEFAULT_RING,
    color: opts.color || '',
    pips: opts.pips || 0,
  };
  const t = typeof ctx.getTransform === 'function' ? ctx.getTransform() : null;
  const scale = t ? Math.hypot(t.a, t.b) || 1 : 1;
  const sizeB = Math.max(4, Math.round(size * 2) / 2);
  const scaleB = Math.max(0.25, Math.round(scale * 4) / 4);
  const sp = sizeB * scaleB <= 256 ? sprite(key, sizeB, scaleB, o) : null;
  if (!sp) {
    paintIcon(ctx, key, x, y, size, o); // huge or no offscreen canvas: paint directly
    return true;
  }
  let dx = x - sp.logical / 2, dy = y - sp.logical / 2;
  if (t && t.b === 0 && t.c === 0 && t.a > 0 && t.d > 0) {
    // snap to the device pixel grid so the sprite stays crisp
    dx = (Math.round(t.a * dx + t.e) - t.e) / t.a;
    dy = (Math.round(t.d * dy + t.f) - t.f) / t.d;
  }
  ctx.drawImage(sp.canvas, dx, dy, sp.logical, sp.logical);
  return true;
}

/** Ids of all drawable icons (canonical + aliases). */
export const ICON_IDS = Object.keys(ICONS);
