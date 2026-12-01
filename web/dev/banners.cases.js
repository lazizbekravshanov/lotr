// Self-test cases for the banner plates, web/js/render/plates.js, and the banner parts around them
// (render/banners.js bannerParts): a plate for every culture, a name box that stays clear of the cut ends (laid out by
// nameBox, and measured on each outline), a pointer and a yield row every plate carries, name inks that keep 4.5:1
// and crests that keep 3:1. Pure logic: no DOM.
// Each case is [name, fn(assert)]; assert(cond, msg) and assert.equal(a, b, msg) (deep, by JSON).
import { CULTURES, PLATES, plateFor, plateField, nameBox, fieldFor, nameInk, crestRoundel, FULL_H, TEXT_HALF, RIM, RING } from "../js/render/plates.js";
import { LAYOUTS, bannerParts } from "../js/render/banners.js";
import { COLOR, contrast } from "../js/theme.js";
import { STATE_PALETTE, luminance, parseHex } from "../js/color.js";

// The cultures of spec section 6.2.
const SPEC_CULTURES = ["gondor", "arnor", "rohan", "dale", "common", "hobbit", "haven", "wood", "dwarf", "shadow", "wizard", "snow"];
const HEX = /^#[0-9a-f]{6}$/;
const hex = (rgb) => `#${rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}`;

// Every realm's [id, field colour, device colour] in data/legendarium.json, in its order. tests/test_banners.py keeps
// this list equal to the file's.
const REALM_COLOURS = [
  ["lindon", "#5b8fbf", "#eef4fa"], ["arnor", "#6d70b3", "#e3e5f6"], ["shire", "#6f9a3a", "#f0d264"],
  ["eredluin", "#4f7391", "#c98a4b"], ["gondor", "#b9bdc9", "#15181d"], ["rohan", "#2f7a4a", "#f4f1e4"],
  ["ironhills", "#8a4a35", "#e3c08a"], ["forochel", "#8fb3c9", "#f4f8fa"], ["rhovanion", "#b08a3e", "#f0e2b6"],
  ["hithaeglir", "#6c6a8c", "#dcdcec"], ["isengard", "#55585c", "#f5f5f0"], ["harondor", "#c4743e", "#f3dcae"],
  ["mordor", "#2a1210", "#c8372d"], ["lorien", "#c9a227", "#f6eec2"], ["erebor", "#2f8275", "#e2b54a"],
];

/** The lowest point of a polygon on the vertical line at x (the plate's foot there). */
function lowest(pts, x) {
  let y = -Infinity;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, ay] = pts[j], [bx, by] = pts[i];
    if (Math.min(ax, bx) <= x && x <= Math.max(ax, bx)) y = Math.max(y, ax === bx ? Math.max(ay, by) : ay + ((by - ay) * (x - ax)) / (bx - ax));
  }
  return y;
}

/** A rectangle with all four corners rounded by r, drawn through the path calls polygon() reads. */
const roundedFrame = (r) => (ctx, x, y, w, h) => {
  ctx.moveTo(x + r, y);
  ctx.arc(x + w - r, y + r, r, -Math.PI / 2, 0);
  ctx.arc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  ctx.arc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  ctx.arc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
};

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
      const { outline, inset, metal, foot } = PLATES[c];
      assert(typeof outline === "function", `${c}: no outline`);
      assert([inset?.l, inset?.r].every((v) => Number.isFinite(v) && v >= 0), `${c}: insets ${JSON.stringify(inset)}`);
      assert(Array.isArray(metal) && metal.length === 3 && metal.every((m) => HEX.test(m)), `${c}: metal ${JSON.stringify(metal)}`);
      assert([foot?.l, foot?.r].every((v) => Number.isFinite(v) && v >= 0), `${c}: foot ${JSON.stringify(foot)}`);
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

  ["the cut ends and the rim stay off the text, the medallion and the crest", (assert) => {
    // In both layouts (every cut scales with h, and the text band with it): the text band keeps clear of the rim (both
    // rims on the wizard's plate) with room to spare, the specialty medallion at the right end of the name box keeps
    // inside the outer rim, and so does the crest medallion at either end of the name box, so anywhere in it.
    const disc = (pts, cx, cy, r) => {
      let d = Infinity;
      for (let a = 0; a < 2 * Math.PI; a += Math.PI / 90) d = Math.min(d, depth(pts, cx + r * Math.cos(a), cy + r * Math.sin(a)));
      return d;
    };
    for (const L of [LAYOUTS.full, LAYOUTS.compact]) {
      assert(L.crestGlyph >= 12, `the ${L.name} layout draws a crest's device at ${L.crestGlyph} px, under the 12 px where every device holds`);
    }
    for (const c of CULTURES) {
      const p = PLATES[c];
      for (const L of [LAYOUTS.full, LAYOUTS.compact]) {
        const h = L.h, rim = RIM + (p.ring ? RING * h : 0), w = 200, pts = polygon(p.outline, w, h);
        const x0 = p.inset.l, x1 = w - p.inset.r, half = TEXT_HALF * (h / FULL_H);
        let band = Infinity;
        for (let y = h / 2 - half; y <= h / 2 + half + 1e-9; y += 0.25) band = Math.min(band, depth(pts, x0, y), depth(pts, x1, y));
        for (let x = x0; x <= x1; x += 0.5) band = Math.min(band, depth(pts, x, h / 2 - half), depth(pts, x, h / 2 + half));
        assert(band >= rim + 0.5, `${c} at h ${h}: the text band comes within ${band.toFixed(2)} px of the outline (rim ${rim})`);
        const medallion = disc(pts, x1 - L.spec / 2, h / 2, L.spec / 2);
        assert(medallion >= RIM, `${c} at h ${h}: the medallion comes within ${medallion.toFixed(2)} px of the outline`);
        for (const cx of [x0 + L.crest / 2, x1 - L.crest / 2]) {
          const crest = disc(pts, cx, h / 2, L.crest / 2);
          assert(crest >= RIM, `${c} at h ${h}: the crest at ${cx.toFixed(1)} comes within ${crest.toFixed(2)} px of the outline`);
        }
      }
    }
  }],

  ["every plate carries its pointer and its yield row", (assert) => {
    // The pointer, centred or slid to either end (placement keeps it 9 px from the ends, painting under the foot), tucks
    // its top under the plate and shows at least 3 px of its tip below the plate and the plate's 1 px edge. Zoomed in
    // (the full layout, the only one with a yield row), the row's icons start below the plate and its edge but for the
    // half pixel every plate has always taken, and the pointer hangs from the row's frame the same way.
    for (const c of CULTURES) {
      for (const L of [LAYOUTS.full, LAYOUTS.compact]) {
        const w = 200, pts = polygon(PLATES[c].outline, w, L.h);
        for (const ptr of [null, 0, 9, w - 9, w]) {
          const { pointer } = bannerParts(L, w, c, { ptr });
          const at = `${c} at h ${L.h}, pointer ${ptr ?? "centred"} drawn at ${pointer.x.toFixed(1)}`;
          for (const x of [pointer.x - pointer.half, pointer.x + pointer.half]) {
            assert(depth(pts, x, pointer.top) >= -0.01, `${at}: its top corner at ${x.toFixed(1)} is not under the plate`);
          }
          const tip = pointer.tip - (lowest(pts, pointer.x) + 1);
          assert(tip >= 3 - 1e-9, `${at}: only ${tip.toFixed(2)} px of its tip shows`);
        }
      }
      const L = LAYOUTS.full, w = 200, pts = polygon(PLATES[c].outline, w, L.h);
      for (const tierW of [120, w]) {
        for (const ptr of [null, 0, w]) {
          const { tier, pointer } = bannerParts(L, w, c, { tierW, ptr });
          const at = `${c}, a yield row ${tier.w} wide, pointer ${ptr ?? "centred"}`;
          let cover = -Infinity;
          for (let x = tier.x; x <= tier.x + tier.w + 1e-9; x += 0.5) cover = Math.max(cover, lowest(pts, x) + 1 - tier.band[0]);
          assert(cover <= 0.5 + 1e-9, `${at}: the plate covers ${cover.toFixed(2)} px of the row's icons`);
          const frame = polygon(roundedFrame(tier.r), tier.w, tier.h).map(([x, y]) => [x + tier.x, y + tier.y]);
          for (const x of [pointer.x - pointer.half, pointer.x + pointer.half]) {
            assert(depth(frame, x, pointer.top) >= -0.01, `${at}: the pointer's top corner at ${x.toFixed(1)} is not under the row`);
          }
          const tip = pointer.tip - (tier.y + tier.h + 1);
          assert(tip >= 3 - 1e-9, `${at}: only ${tip.toFixed(2)} px of the pointer's tip shows below the row`);
        }
      }
    }
  }],

  ["Gondor's plate is straight silver on black in the legend tongue", (assert) => {
    // Spec section 7. In the legend tongue a city wears its realm's colour, so a Gondor plate would be silver on Gondor's
    // silver, and terracotta in Harondor, whose people are Gondor's too; it is black, with its name in mithril.
    for (const realm of ["#b9bdc9", "#c4743e"]) {
      const { field, ink } = plateField("gondor", parseHex(realm), true);
      assert(field.length === 3 && field.every((v) => Number.isInteger(v) && v >= 0 && v <= 255), `${realm}: field ${JSON.stringify(field)} is not a whole colour`);
      assert(luminance(field) < 0.05, `over ${realm} the field ${hex(field)} is not black (luminance ${luminance(field).toFixed(3)})`);
      assert.equal(ink, COLOR.mithril, `over ${realm} the name is in the palette's silver`);
      assert(contrast(ink, hex(field)) >= 4.5, `${ink} on ${hex(field)} is ${contrast(ink, hex(field)).toFixed(2)}:1`);
    }
    // The real tongue: every plate, Gondor's too, takes its state's colour made safe for a name ink, as before.
    for (const rgb of STATE_PALETTE) {
      assert.equal(plateField("gondor", rgb, false), { field: fieldFor(rgb), ink: nameInk(fieldFor(rgb)) }, `real tongue, ${hex(rgb)}`);
    }
    // Other plates keep their realm's colour: Edhellond's haven plate, in Gondor's realm, stays on its silver.
    const silver = parseHex("#b9bdc9");
    assert.equal(plateField("haven", silver, true), { field: fieldFor(silver), ink: nameInk(fieldFor(silver)) });
    // The crest keeps its 3:1: the tree sits on a roundel of the realm's own colours, not on the plate's field.
    assert(contrast("#15181d", hex(crestRoundel("#b9bdc9", "#15181d"))) >= 3, "Gondor's tree reads on its roundel");
  }],

  ["name ink reaches 4.5:1 on hard fields", (assert) => {
    // Gondor's silver (still a field: Edhellond's haven plate wears it in Gondor's realm, though Gondor's own plates are
    // black), Lórien's gold, Arnor's indigo, Forochel's ice and Mordor's red-black.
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

  ["every realm's device reads at 3:1 on its crest's roundel", (assert) => {
    // WCAG 1.4.11 asks 3:1 of graphics. The roundel is the realm's field colour, stepped toward night, or toward a
    // light tone when the device is the darker of the two.
    for (const [id, field, device] of REALM_COLOURS) {
      const roundel = crestRoundel(field, device);
      assert(roundel.length === 3 && roundel.every((v) => Number.isInteger(v) && v >= 0 && v <= 255), `${id}: roundel ${JSON.stringify(roundel)} is not a whole colour`);
      const ratio = contrast(device, hex(roundel));
      assert(ratio >= 3, `${id}: ${device} on ${hex(roundel)} is ${ratio.toFixed(2)}:1`);
    }
    assert.equal(crestRoundel("#2a1210", "#c8372d"), parseHex("#2a1210"), "Mordor's red eye already reads on its black");
    assert.equal(crestRoundel("#b9bdc9", "#15181d"), parseHex("#b9bdc9"), "Gondor's dark tree already reads on its silver");
    const lorien = crestRoundel("#c9a227", "#f6eec2");
    assert(contrast("#c9a227", "#f6eec2") < 3 && contrast(COLOR.night, hex(lorien)) < contrast(COLOR.night, "#c9a227"),
      "Lórien's pale device does not read on its gold, so the gold is stepped toward night");
  }],
];
