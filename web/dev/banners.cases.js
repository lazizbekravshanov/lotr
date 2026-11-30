// Self-test cases for the banner plates, web/js/render/plates.js: a plate for every culture, a name box that stays
// clear of the cut ends (laid out by nameBox, and measured on each outline), and name inks that keep 4.5:1. Pure
// logic: no DOM.
// Each case is [name, fn(assert)]; assert(cond, msg) and assert.equal(a, b, msg) (deep, by JSON).
import { CULTURES, PLATES, plateFor, nameBox, fieldFor, nameInk, FULL_H, CONTENT_H, TEXT_HALF, RIM, RING } from "../js/render/plates.js";
import { COLOR, contrast } from "../js/theme.js";
import { parseHex } from "../js/color.js";

// The cultures of spec section 6.2.
const SPEC_CULTURES = ["gondor", "arnor", "rohan", "dale", "common", "hobbit", "haven", "wood", "dwarf", "shadow", "wizard", "snow"];
const HEX = /^#[0-9a-f]{6}$/;
const hex = (rgb) => `#${rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}`;

/** A plate's outline, w x h at the origin, flattened to a polygon through the path calls the plates use. */
function polygon(outline, w, h) {
  const pts = [];
  const at = (x, y) => pts.push([x, y]);
  outline({
    beginPath() {}, closePath() {}, moveTo: at, lineTo: at,
    arc(cx, cy, r, a0, a1, ccw = false) {
      let sweep = a1 - a0;
      if (!ccw && sweep < 0) sweep += 2 * Math.PI;
      if (ccw && sweep > 0) sweep -= 2 * Math.PI;
      for (let i = 0; i <= 32; i++) at(cx + r * Math.cos(a0 + (sweep * i) / 32), cy + r * Math.sin(a0 + (sweep * i) / 32));
    },
    quadraticCurveTo(qx, qy, x, y) {
      const [sx, sy] = pts[pts.length - 1];
      for (let i = 1; i <= 32; i++) {
        const t = i / 32, u = 1 - t;
        at(u * u * sx + 2 * u * t * qx + t * t * x, u * u * sy + 2 * u * t * qy + t * t * y);
      }
    },
  }, 0, 0, w, h);
  return pts;
}

/** How far (x, y) lies inside the polygon: its distance to the nearest edge, negative outside. */
function depth(pts, x, y) {
  let d = Infinity, inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, ay] = pts[j], [bx, by] = pts[i];
    if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
    const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    d = Math.min(d, Math.hypot(x - ax - t * dx, y - ay - t * dy));
  }
  return inside ? d : -d;
}

export const cases = [
  ["every culture has a plate", (assert) => {
    assert.equal([...CULTURES].sort(), [...SPEC_CULTURES].sort());
    assert.equal(Object.keys(PLATES).sort(), [...SPEC_CULTURES].sort());
    for (const c of CULTURES) {
      const { outline, inset, metal } = PLATES[c];
      assert(typeof outline === "function", `${c}: no outline`);
      assert([inset?.l, inset?.r].every((v) => Number.isFinite(v) && v >= 0), `${c}: insets ${JSON.stringify(inset)}`);
      assert(Array.isArray(metal) && metal.length === 3 && metal.every((m) => HEX.test(m)), `${c}: metal ${JSON.stringify(metal)}`);
    }
    assert(plateFor("nowhere") === PLATES.common, "an unknown culture wears the common plate");
    assert(plateFor(undefined) === PLATES.common, "and so does none");
    assert(plateFor("rohan") === PLATES.rohan);
  }],

  ["the name box stays clear of the cut ends", (assert) => {
    for (const c of CULTURES) {
      const { inset } = PLATES[c];
      for (const contentW of [40, 120, 260]) {
        const { plateW, x0, x1 } = nameBox(contentW, c);
        const at = `${c}, content ${contentW}: box ${x0}..${x1} of ${plateW}`;
        assert(x0 >= inset.l, `${at} starts inside the left inset ${inset.l}`);
        assert(x1 <= plateW - inset.r, `${at} ends inside the right inset ${inset.r}`);
        assert(x1 - x0 >= contentW, `${at} is too narrow`);
      }
    }
  }],

  ["the cut ends and the rim stay off the text and the medallion", (assert) => {
    // On the full plate and on a smaller one with its content scaled alike (every cut scales with h): the text band
    // keeps clear of the rim (both rims on the wizard's plate) with room to spare, and the medallion at the right end
    // of the name box keeps inside the outer rim.
    for (const c of CULTURES) {
      const p = PLATES[c];
      for (const h of [FULL_H, 18]) {
        const rim = RIM + (p.ring ? RING * h : 0);
        const k = h / FULL_H, w = 200, pts = polygon(p.outline, w, h);
        const x0 = p.inset.l, x1 = w - p.inset.r, half = TEXT_HALF * k, r = (CONTENT_H * k) / 2;
        let band = Infinity, disc = Infinity;
        for (let y = h / 2 - half; y <= h / 2 + half + 1e-9; y += 0.25) band = Math.min(band, depth(pts, x0, y), depth(pts, x1, y));
        for (let x = x0; x <= x1; x += 0.5) band = Math.min(band, depth(pts, x, h / 2 - half), depth(pts, x, h / 2 + half));
        for (let a = 0; a < 2 * Math.PI; a += Math.PI / 90) disc = Math.min(disc, depth(pts, x1 - r + r * Math.cos(a), h / 2 + r * Math.sin(a)));
        assert(band >= rim + 0.5, `${c} at h ${h}: the text band comes within ${band.toFixed(2)} px of the outline (rim ${rim})`);
        assert(disc >= RIM, `${c} at h ${h}: the medallion comes within ${disc.toFixed(2)} px of the outline`);
      }
    }
  }],

  ["name ink reaches 4.5:1 on hard fields", (assert) => {
    // Gondor's silver, Lórien's gold, Arnor's indigo, Forochel's ice and Mordor's red-black.
    for (const h of ["#b9bdc9", "#c9a227", "#6d70b3", "#8fb3c9", "#2a1210"]) {
      const field = fieldFor(parseHex(h));
      assert(field.length === 3 && field.every((v) => Number.isInteger(v) && v >= 0 && v <= 255), `${h}: field ${JSON.stringify(field)} is not a whole colour`);
      const ink = nameInk(field);
      assert([COLOR.ironGall, COLOR.bone].includes(ink), `${h}: ink ${ink} is not iron-gall or bone`);
      const ratio = contrast(ink, hex(field));
      assert(ratio >= 4.5, `${h}: ${ink} on ${hex(field)} is ${ratio.toFixed(2)}:1`);
    }
    assert.equal(fieldFor(parseHex("#b9bdc9")), parseHex("#b9bdc9"), "a field that already reads keeps its colour");
    assert(hex(fieldFor(parseHex("#6d70b3"))) !== "#6d70b3", "Arnor's indigo reads with neither ink, so it is darkened");
  }],
];
