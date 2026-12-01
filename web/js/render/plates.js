// Banner plates by culture (spec section 7): each of the twelve cultures of legendarium.json cuts its cities' banners
// in an outline and a metal of its own. render/banners.js lays a banner out with nameBox() and paints it.
// Pure module: no DOM, so the self-test can import it.
//
// PLATES[culture] = {outline(ctx, x, y, w, h), inset: {l, r}, metal: [hi, mid, lo], foot: {l, r}}. `foot` is how far in
// from each end the plate's foot runs at its full depth, to within the 1 px a banner's pointer tucks under it (px on a
// full plate), so the pointer keeps under it. Four keys are optional: `edge`, a colour for the outline's edge line
// in place of the dark one; `ring`, a second rim inside the first; `hang`, how far the outline reaches below the
// foot (a share of h), which the pointer and the yield row keep clear of; and `legend`, the {field, ink} the plate
// wears in the legend tongue in place of its realm's colour (plateField).
import { COLOR, contrast } from "../theme.js";
import { luminance, mix, parseHex, shade } from "../color.js";

/** The cultures of spec section 6.2, in its order. */
export const CULTURES = ["gondor", "arnor", "rohan", "dale", "common", "hobbit", "haven", "wood", "dwarf", "shadow", "wizard", "snow"];

// Every cut scales with the plate's height h, and the insets are worked out for the full layout's plate, FULL_H
// tall, so the compact plate's cuts are shallower still. Text and small glyphs (the cap's figures, the star or
// crest, the name, the growth figure) keep within TEXT_HALF of the plate's centre line, and an inset keeps that band
// GAP clear of the rim at its end. The specialty medallion, CONTENT_H across, is a disc on the centre line.
export const FULL_H = 22;
export const CONTENT_H = 18;
export const TEXT_HALF = 7;
export const RIM = 1.6; // the metal rim, inside the outline
export const RING = 0.05; // the wizard's: a groove and a second rim inside the first, as a share of h
const GAP = 1;
const BAND_TOP = FULL_H / 2 - TEXT_HALF; // how far the text band keeps from the top and the foot of a full plate
const STRAIGHT = RIM + GAP; // the inset of an end that is not cut

/** The inset of an end whose corners are rounded with radius r (px on a full plate), inside a rim t wide. */
const rounded = (r, t = RIM) => (r <= BAND_TOP ? t : r - Math.sqrt((r - t) ** 2 - (r - BAND_TOP) ** 2)) + GAP;

/**
 * The inset of an end drawn out to a straight point `depth` long (a share of h): at the band's edge the cut is
 * 2 * TEXT_HALF * depth deep, and the rim along a slanting cut is wider across than RIM.
 */
const pointed = (depth) => 2 * TEXT_HALF * depth + (RIM * Math.hypot(depth, 0.5)) / 0.5 + GAP;
const both = (v) => ({ l: v, r: v });

// Feet, in px on a full plate: where a corner rounded with radius r px comes within 1 px of the foot, and where an end
// drawn out to a point depth * h long does (exactly when straight, sooner when its sides bow out).
const cornerFoot = (r) => (r > 1 ? r - Math.sqrt(r * r - (r - 1) ** 2) : 0);
const pointFoot = (depth) => depth * (FULL_H - 2);

function rect(ctx, x, y, w, h) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x, y + h);
  ctx.closePath();
}

/** A rectangle with its corners rounded by [top left, top right, bottom right, bottom left] px. */
function roundedRect(ctx, x, y, w, h, [tl, tr, br, bl]) {
  ctx.beginPath();
  ctx.moveTo(x + tl, y);
  ctx.lineTo(x + w - tr, y);
  if (tr) ctx.arc(x + w - tr, y + tr, tr, -Math.PI / 2, 0);
  ctx.lineTo(x + w, y + h - br);
  if (br) ctx.arc(x + w - br, y + h - br, br, 0, Math.PI / 2);
  ctx.lineTo(x + bl, y + h);
  if (bl) ctx.arc(x + bl, y + h - bl, bl, Math.PI / 2, Math.PI);
  ctx.lineTo(x, y + tl);
  if (tl) ctx.arc(x + tl, y + tl, tl, Math.PI, Math.PI * 1.5);
  ctx.closePath();
}

// The cuts, each as a share of h.
const CHAMFER = 0.2; // arnor: corners cut off at 45 degrees
const TAIL = 0.32; // rohan: how deep the swallow-tail cuts into the right end
const PEG = 0.16; // dale: the radius of the round peg through each end of the plank...
const PLANK = 0.08; // ...and of the plank's softened corners
const NOTCH = 0.22; // common: each corner notched by a quarter circle
const FOOT = 0.06; // haven: the corners of its square foot (the top is arched, with radius h / 2)
const LEAF = 0.55; // wood: the length of each leaf-pointed end...
const LEAF_BOW = [0.5, 0.15]; // ...whose sides bow out through a control point this far along it and down
const POINT = 0.27; // dwarf: how far each end is drawn out to a point
// shadow: the torn right edge, as [in from the end, down] points
const TORN = [[0, 0], [0.2, 0.3], [0.05, 0.52], [0.24, 0.78], [0, 1]];
/** How far in from the end the torn edge is at `down` (a share of h). */
const tornAt = (down) => {
  const k = TORN.findIndex(([, dy]) => dy >= down);
  const [[x0, y0], [x1, y1]] = [TORN[k - 1], TORN[k]];
  return x0 + ((x1 - x0) * (down - y0)) / (y1 - y0);
};
const WALL = 0.3; // wizard: the round corners of its ring-wall
const SNOW_TOP = 0.12; // snow: its top corners...
const SCALLOP = [0.6, 0.08]; // ...and the scallops hanging from its foot: how wide and how deep

export const PLATES = {
  // Straight, square corners. Spec section 7: "Gondor: straight silver on black". The realm's own colour is silver, so
  // in the legend tongue the plate wears night, its name in mithril, under its silver rim and cap.
  gondor: {
    outline: rect,
    inset: both(STRAIGHT),
    metal: ["#f2f0e8", "#c9d6dc", "#6b7078"],
    foot: both(0),
    legend: { field: COLOR.night, ink: COLOR.mithril },
  },
  // Chamfered corners. Across a 45-degree cut the rim is RIM * sqrt 2 wide.
  arnor: {
    outline(ctx, x, y, w, h) {
      const c = CHAMFER * h;
      ctx.beginPath();
      ctx.moveTo(x + c, y);
      ctx.lineTo(x + w - c, y);
      ctx.lineTo(x + w, y + c);
      ctx.lineTo(x + w, y + h - c);
      ctx.lineTo(x + w - c, y + h);
      ctx.lineTo(x + c, y + h);
      ctx.lineTo(x, y + h - c);
      ctx.lineTo(x, y + c);
      ctx.closePath();
    },
    inset: both(Math.max(RIM, CHAMFER * FULL_H + RIM * Math.SQRT2 - BAND_TOP) + GAP),
    metal: ["#d9dce6", "#8d93a8", "#3c4150"],
    foot: both(CHAMFER * FULL_H - 1),
  },
  // A swallow-tail at the right end. Its notch meets the centre line, so the whole cut and the rim inside its apex
  // count; it meets the foot only at the very corner.
  rohan: {
    outline(ctx, x, y, w, h) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y);
      ctx.lineTo(x + w - TAIL * h, y + h / 2);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x, y + h);
      ctx.closePath();
    },
    inset: { l: STRAIGHT, r: TAIL * FULL_H + (RIM * Math.hypot(TAIL, 0.5)) / 0.5 + GAP },
    metal: ["#ecd08e", "#c8a252", "#6b5326"],
    foot: { l: 0, r: 2 * TAIL },
  },
  // A plank with a round peg through each end. The name box starts where the plank does.
  dale: {
    outline(ctx, x, y, w, h) {
      const p = PEG * h, r = PLANK * h, m = y + h / 2;
      ctx.beginPath();
      ctx.moveTo(x + p + r, y);
      ctx.lineTo(x + w - p - r, y);
      ctx.arc(x + w - p - r, y + r, r, -Math.PI / 2, 0);
      ctx.lineTo(x + w - p, m - p);
      ctx.arc(x + w - p, m, p, -Math.PI / 2, Math.PI / 2);
      ctx.lineTo(x + w - p, y + h - r);
      ctx.arc(x + w - p - r, y + h - r, r, 0, Math.PI / 2);
      ctx.lineTo(x + p + r, y + h);
      ctx.arc(x + p + r, y + h - r, r, Math.PI / 2, Math.PI);
      ctx.lineTo(x + p, m + p);
      ctx.arc(x + p, m, p, Math.PI / 2, Math.PI * 1.5);
      ctx.lineTo(x + p, y + r);
      ctx.arc(x + p + r, y + r, r, Math.PI, Math.PI * 1.5);
      ctx.closePath();
    },
    inset: both(PEG * FULL_H + rounded(PLANK * FULL_H)),
    metal: ["#e2c79a", "#a7773f", "#4a3014"],
    foot: both(PEG * FULL_H + cornerFoot(PLANK * FULL_H)),
  },
  // Each corner notched by a quarter circle; the rim follows the notch NOTCH * h + RIM from the corner.
  common: {
    outline(ctx, x, y, w, h) {
      const n = NOTCH * h;
      ctx.beginPath();
      ctx.moveTo(x + n, y);
      ctx.lineTo(x + w - n, y);
      ctx.arc(x + w, y, n, Math.PI, Math.PI / 2, true);
      ctx.lineTo(x + w, y + h - n);
      ctx.arc(x + w, y + h, n, -Math.PI / 2, -Math.PI, true);
      ctx.lineTo(x + n, y + h);
      ctx.arc(x, y + h, n, 0, -Math.PI / 2, true);
      ctx.lineTo(x, y + n);
      ctx.arc(x, y, n, Math.PI / 2, 0, true);
      ctx.closePath();
    },
    inset: both(Math.max(RIM, Math.sqrt(Math.max(0, (NOTCH * FULL_H + RIM) ** 2 - BAND_TOP ** 2))) + GAP),
    metal: ["#ecd08e", "#b08a3e", "#4a3a1a"],
    foot: both(Math.sqrt(Math.max(0, (NOTCH * FULL_H) ** 2 - 1))),
  },
  // A round sign-board: both ends are half circles.
  hobbit: {
    outline: (ctx, x, y, w, h) => roundedRect(ctx, x, y, w, h, [h / 2, h / 2, h / 2, h / 2]),
    inset: both(rounded(FULL_H / 2)),
    metal: ["#f0d264", "#6f9a3a", "#2c3a14"],
    foot: both(cornerFoot(FULL_H / 2)),
  },
  // An arched top on a square foot.
  haven: {
    outline: (ctx, x, y, w, h) => roundedRect(ctx, x, y, w, h, [h / 2, h / 2, FOOT * h, FOOT * h]),
    inset: both(rounded(FULL_H / 2)),
    metal: ["#eef4fa", "#9cb8d4", "#2f5d8c"],
    foot: both(cornerFoot(FOOT * FULL_H)),
  },
  // Pointed leaf ends. Their sides bow outward from a straight point as long, so that point's inset covers them.
  wood: {
    outline(ctx, x, y, w, h) {
      const l = LEAF * h, bx = LEAF_BOW[0] * l, by = LEAF_BOW[1] * h, m = y + h / 2;
      ctx.beginPath();
      ctx.moveTo(x + l, y);
      ctx.lineTo(x + w - l, y);
      ctx.quadraticCurveTo(x + w - l + bx, y + by, x + w, m);
      ctx.quadraticCurveTo(x + w - l + bx, y + h - by, x + w - l, y + h);
      ctx.lineTo(x + l, y + h);
      ctx.quadraticCurveTo(x + l - bx, y + h - by, x, m);
      ctx.quadraticCurveTo(x + l - bx, y + by, x + l, y);
      ctx.closePath();
    },
    inset: both(pointed(LEAF)),
    metal: ["#f6eec2", "#c9a227", "#5e4a12"],
    foot: both(pointFoot(LEAF)),
  },
  // Both ends drawn out to a straight point: a long hexagon.
  dwarf: {
    outline(ctx, x, y, w, h) {
      const p = POINT * h, m = y + h / 2;
      ctx.beginPath();
      ctx.moveTo(x + p, y);
      ctx.lineTo(x + w - p, y);
      ctx.lineTo(x + w, m);
      ctx.lineTo(x + w - p, y + h);
      ctx.lineTo(x + p, y + h);
      ctx.lineTo(x, m);
      ctx.closePath();
    },
    inset: both(pointed(POINT)),
    metal: ["#f0c08a", "#c98a4b", "#5a3518"],
    foot: both(pointFoot(POINT)),
  },
  // A torn right edge with a red rim. Every tear opens at 60 degrees or more, so the rim reaches at most 2 * RIM in
  // from the deepest one.
  shadow: {
    outline(ctx, x, y, w, h) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (const [dx, dy] of TORN) ctx.lineTo(x + w - dx * h, y + dy * h);
      ctx.lineTo(x, y + h);
      ctx.closePath();
    },
    inset: { l: STRAIGHT, r: Math.max(...TORN.map(([dx]) => dx)) * FULL_H + 2 * RIM + GAP },
    metal: ["#8a8d94", "#4a4d55", "#1a1414"],
    foot: { l: 0, r: tornAt(1 - 1 / FULL_H) * FULL_H }, // its last tear runs into the foot's corner
    edge: COLOR.rubric,
  },
  // A double rim, like a ring-wall, with round corners.
  wizard: {
    outline: (ctx, x, y, w, h) => roundedRect(ctx, x, y, w, h, [WALL * h, WALL * h, WALL * h, WALL * h]),
    inset: both(rounded(WALL * FULL_H, RIM + RING * FULL_H)),
    metal: ["#f5f5f0", "#a9acb0", "#4a4d52"],
    foot: both(cornerFoot(WALL * FULL_H)),
    ring: true,
  },
  // A scalloped foot, hanging below the plate, so the name box keeps the plate's full height. The banner lengthens
  // the pointer and lowers the yield row by the scallops' depth (`hang`), so neither loses to them.
  snow: {
    outline(ctx, x, y, w, h) {
      const r = SNOW_TOP * h, n = Math.max(2, Math.round(w / (SCALLOP[0] * h))), step = w / n;
      const hang = y + h + 2 * SCALLOP[1] * h; // a quadratic's control point twice as deep as the curve
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.arc(x + w - r, y + r, r, -Math.PI / 2, 0);
      ctx.lineTo(x + w, y + h);
      for (let i = n - 1; i >= 0; i--) ctx.quadraticCurveTo(x + (i + 0.5) * step, hang, x + i * step, y + h);
      ctx.lineTo(x, y + r);
      ctx.arc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
      ctx.closePath();
    },
    inset: both(rounded(SNOW_TOP * FULL_H)),
    metal: ["#f4f8fa", "#b8d4e3", "#4e7a93"],
    foot: both(0),
    hang: SCALLOP[1],
  },
};

/** The plate of a culture; an unknown culture, or none, wears the common plate. */
export const plateFor = (culture) => (Object.hasOwn(PLATES, culture) ? PLATES[culture] : PLATES.common);

/** Lays a plate out around contentW px of content: the plate's width, and where the content starts and ends on it. */
export function nameBox(contentW, culture) {
  const { inset } = plateFor(culture);
  const plateW = Math.ceil(inset.l + contentW + inset.r);
  return { plateW, x0: inset.l, x1: plateW - inset.r };
}

// --- inks -----------------------------------------------------------------------------------------------------------

const STEPS = 20; // fieldFor darkens in twentieths of the way to night
const NIGHT = parseHex(COLOR.night);
const hex = (rgb) => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
const ratio = (ink, rgb) => contrast(ink, hex(rgb));

/** Does text in ink ("#rrggbb") read on rgb, at 4.5:1 or more (WCAG AA)? */
export const reads = (ink, rgb) => ratio(ink, rgb) >= 4.5;

/** The name ink for a field: iron-gall or bone, whichever contrasts more. */
export function nameInk(rgb) {
  return ratio(COLOR.ironGall, rgb) >= ratio(COLOR.bone, rgb) ? COLOR.ironGall : COLOR.bone;
}

/** The field colour for rgb: rgb itself, or darkened step by step toward night until a name ink reaches 4.5:1. */
export function fieldFor(rgb) {
  for (let k = 0; k < STEPS; k++) {
    const c = mix(rgb, NIGHT, k / STEPS).map(Math.round);
    if (reads(nameInk(c), c)) return c;
  }
  return [...NIGHT];
}

/**
 * The field and the name's ink of a `culture` plate over a city's colour rgb. In the legend tongue (`legend`, where the
 * city wears its realm's colour) a plate with colours of its own wears them, its own ink where that reaches 4.5:1;
 * otherwise the field is rgb made safe for a name ink (fieldFor), and the ink is that one (nameInk).
 */
export function plateField(culture, rgb, legend = false) {
  const own = legend ? plateFor(culture).legend : null;
  const field = fieldFor(own ? parseHex(own.field) : rgb);
  return { field, ink: own && reads(own.ink, field) ? own.ink : nameInk(field) };
}

/**
 * The top and the foot of a top-lit ground for text in `ink` on `field` ([r, g, b] each): the field shaded only away
 * from the ink, lighter at the top under iron-gall and deeper at the foot under bone, so no part of it reads below the
 * contrast the field itself reaches.
 */
export const groundStops = (field, ink) => (ink === COLOR.ironGall ? [shade(field, 0.2), field] : [field, shade(field, -0.25)]);

/**
 * A ground for text over a colour rgb, as a banner's plate is painted, for the chrome's coloured badges: rgb made safe
 * for a name ink (fieldFor), that ink (nameInk), and the ground's top and foot (groundStops), each as "#rrggbb".
 */
export function textGround(rgb) {
  const field = fieldFor(rgb), ink = nameInk(field);
  const [top, foot] = groundStops(field, ink).map(hex);
  return { ink, top, foot };
}

const LIGHT = parseHex(COLOR.bone);
const SEEN = 3; // WCAG 1.4.11: graphics, such as a crest's device, at 3:1 or more

/**
 * The roundel behind a realm's crest ("#rrggbb" field and device colours): the field colour, stepped toward night
 * (or toward bone when the device is the darker of the two) until the device reaches 3:1 against it.
 */
export function crestRoundel(field, device) {
  const f = parseHex(field), toward = luminance(parseHex(device)) < luminance(f) ? LIGHT : NIGHT;
  for (let k = 0; k < STEPS; k++) {
    const c = mix(f, toward, k / STEPS).map(Math.round);
    if (contrast(device, hex(c)) >= SEEN) return c;
  }
  return [...toward];
}
