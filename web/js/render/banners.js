// City banners, drawn in screen space with greedy de-cluttering (selected city first, then biggest cities win).
//
//   ┌────────────┬────────────────────────────┬───┐
//   │ 4.9M ▲    ›  ★ Phoenix          +9.0%    │ ⚙ │   upper tier: the plate of the city's culture (render/plates.js):
//   └────────────┴────────────────────────────┴───┘   its outline in a rim of its metal, a metal cap with the
//          └─ 🌾 12K · ⚙ 310K · 💰 420B · … ─┘           population and a growth chevron (▲, ▲▲, ▼, ▼▼ or ◆ flat), the
//                        ▾                               name on a field of the city's colour, a realm capital's crest
//                                                        (or usaciv's star on Washington), the most specialised industry
//                                                        as a medallion
//                                                        lower tier (zoomed in, big cities only): the yield row
//
//        ╭──────────╮
//        │TECH CITY │                                      city-type tab (only on banners that show the yield row,
//                                                         when state.cityBadges has one: the City View extension
//                                                         fills it from districts.json once the map is zoomed in)
//
// De-cluttering: the selected and hovered cities go first, then cities by population, down to a population floor
// that falls with zoom and a count budget that scales with the screen area. Only the biggest few cities in view
// (plus the selected and hovered ones) get the yield tier. Plates keep a margin from each other, so they never sit
// edge to edge. state.bannerFocus fades every other banner (see drawBanners).
//
// Each banner is painted once into an offscreen sprite (per city, layout, selection, culture, crest and device
// scale) and then blitted, so panning costs one drawImage per banner.
import { css, luminance, parseHex, shade } from "../color.js";
import { COLOR, FONT } from "../theme.js";
import { ICONS, drawIcon, hasIcon } from "../icons.js";
import { compact, popShort } from "../ext/cityView/fmt.js"; // format.js plus a 1000K → 1.0M roll-over fix
import { isCapital } from "../world.js";
import { cityIsDot } from "./art/city.js";
import { CONTENT_H, FULL_H, RIM, RING, crestRoundel, fieldFor, nameBox, nameInk, plateField, plateFor, reads } from "./plates.js";

// Two layouts: the full plate, and a compact one for the national view where plates crowd each other. The name is
// set at one size per layout (the display face has small capitals of its own), letter-spaced by TRACK em. Nothing on
// a plate's row stands taller than the medallion, which plates.js sizes its cut ends for. A realm capital's crest is a
// medallion `crest` across, its device drawn `crestGlyph` px: 12 px or more, where every device keeps its detail.
const TRACK = 0.05;
const lettered = (L) => Object.freeze({ ...L, font: `400 ${L.px}px ${FONT.display}`, track: L.px * TRACK });
export const LAYOUTS = {
  full: lettered({
    name: "full", h: FULL_H, px: 13, pop: `700 10.5px ${FONT.sans}`,
    capMin: 24, spec: CONTENT_H, star: 10, crest: 17, crestGlyph: 14, chev: 7,
    yieldH: 17, yieldIcon: 12, yieldFont: `600 10px ${FONT.sans}`, yieldGap: 13,
  }),
  compact: lettered({
    name: "compact", h: 18, px: 11, pop: `700 9.5px ${FONT.sans}`,
    capMin: 20, spec: 14, star: 8.5, crest: 14.4, crestGlyph: 12, chev: 6,
    yieldH: 15, yieldIcon: 11, yieldFont: `600 9px ${FONT.sans}`, yieldGap: 11,
  }),
};
const BASELINE = 0.3; // the name's baseline, in em below the plate's centre line: small capitals sit as usaciv's did
const POINTER = 4; // height of the little pointer under the banner...
const POINTER_HALF = 4.5; // ...and half its width
const TIER_R = 4; // the yield row's round corners...
const BEVEL = 1.6; // ...and its metal frame
const TAB_H = 11; // the city-type tab above the plate (its foot tucks under the plate's top rim)
const TAB_FONT = `700 7.6px ${FONT.sans}`;
const PAD = 6; // sprite margin for the shadow and the selection glow
const CAP_PAD = 4; // room on each side of the cap's figures
const NAME_PAD = 6; // room between the cap's seam and the name, and after the name
const MARK_GAP = 3; // between the star or crest and the name
const RECESS = 0.9; // a dark line just inside the rim
const GROOVE = 0.45; // of the wizard's RING (plates.js), the groove between its two rims; the rest is the inner rim
const CREST_EDGE = 0.5; // the dark line round a crest; its metal ring fills the rest of the way to the device
const TONE = 0.55; // a glyph's tone parts, at this alpha of its colour (as icons.js draws them)
const HEX = /^#[0-9a-f]{6}$/i;
const GROWTH_FLAT = 0.005; // |growth| (fraction) under this reads as flat
const GROWTH_FAST = 0.05; // ...and at or over this as fast (a double chevron)

// De-cluttering
const TIER_MAX = 7; // yield tiers for at most this many cities in view (plus the selected and hovered ones)...
const TIER_AREA = 250000; // ...and one per this many square px of screen, so a laptop gets about five
const GAP_X = 5, GAP_Y = 4; // collision margin on each side, so placed plates stay 10px / 8px apart
const EDGE = 8; // plates of on-screen cities stay this far inside the screen edges
const FOCUS_FADE = 0.35; // alpha of the other banners while state.bannerFocus is set

// Inks, all from the palette (theme.js). Pure black or white with alpha is kept for small lifts and recess lines.
const NIGHT = parseHex(COLOR.night);
const DARK_EDGE = css(NIGHT, 0.75); // the line round a plate, the yield tier and the pointer
const SELECT = parseHex(COLOR.rubricOnDark); // the selection glow: rubric is the colour of names and selection on dark
const SEPARATOR = css(parseHex(COLOR.oldGold), 0.55); // the diamonds between yields
const NEUTRAL = parseHex(COLOR.boneDim); // a city without a state colour, a badge without a valid colour

// Industry → icon for the "most specialised industry" badge. An `i-<industry>` icon from icons.js wins when one
// exists; industries without a fitting glyph are skipped.
const INDUSTRY_ICON = {
  agriculture: "y-food", mining: "r-coal_mine", construction: "y-production", manufacturing: "y-production",
  wholesale: "y-gold", retail: "y-gold", utilities: "r-hydro", information: "y-science", finance: "y-gold",
  real_estate: "l-home", professional: "y-science", education: "l-degrees", health: "l-uninsured", arts: "y-culture",
  accommodation: "y-culture",
};
const MIN_SHARE = 0.02; // an industry must hold at least 2% of a city's jobs to count as its specialty

const nationShares = new WeakMap(); // nation object -> {industry: share}
function sharesOf(jobs) {
  if (!jobs) return null;
  let tot = 0;
  for (const v of Object.values(jobs)) if (Number.isFinite(v)) tot += v;
  if (!(tot > 0)) return null;
  const out = {};
  for (const [k, v] of Object.entries(jobs)) if (Number.isFinite(v)) out[k] = v / tot;
  return out;
}

/**
 * The city's most over-represented industry by location quotient vs the nation: {key, lq, icon} or null. The banner
 * shows it on the icon set's own medallion.
 */
export function specialty(city, nation) {
  const nj = nation?.nation?.jobs ?? nation?.jobs;
  if (!nj || !city.jobs) return null;
  let ns = nationShares.get(nj);
  if (ns === undefined) {
    ns = sharesOf(nj);
    nationShares.set(nj, ns);
  }
  const cs = sharesOf(city.jobs);
  if (!ns || !cs) return null;
  let best = null;
  for (const [k, share] of Object.entries(cs)) {
    if (share < MIN_SHARE || !(ns[k] > 0)) continue;
    const icon = hasIcon(`i-${k}`) ? `i-${k}` : INDUSTRY_ICON[k];
    if (!icon || !hasIcon(icon)) continue;
    const lq = share / ns[k];
    if (!best || lq > best.lq) best = { key: k, lq, icon };
  }
  return best && best.lq >= 1.15 ? best : null;
}

/** city.growth as a fraction (accepts a number, a percent > 1.5, or {rate|pct|value}); null when absent. */
function growthOf(city) {
  let g = city.growth;
  if (g && typeof g === "object") g = g.rate ?? (g.pct != null ? g.pct / 100 : g.value);
  if (!Number.isFinite(g)) return null;
  return Math.abs(g) > 1.5 ? g / 100 : g;
}

// --- measuring ------------------------------------------------------------------------------------------------------

// The seam between the cap and the field: a chevron this far across, pointing at the name.
const seamChev = (L) => Math.min(5, L.h * 0.24);

// `${city.id}|${layout}` -> measured layout. Fonts are fixed, so a city is measured again only when its name,
// population, culture or crest changes (a change of tongue changes the name and the crest).
const metrics = new Map();

/**
 * Lay a banner out: the name's width as painted (measured without spacing, plus TRACK em after every character), the
 * cap, the star or crest, and the plate's width from its culture's name box (plates.js nameBox). `crestKey` names the
 * crest as shown ("" for none; drawBanners), so the width, the sprite key and the pixels agree.
 */
function measure(ctx, city, yields, nation, L, culture, crestKey) {
  const key = `${city.id}|${L.name}`;
  const ref = `${city.name}|${city.population}|${culture}|${crestKey}`;
  let m = metrics.get(key);
  if (m && m.nation === nation && m.yields === yields && m.ref === ref) return m;
  ctx.save();
  if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
  ctx.font = L.font;
  const chars = [...city.name].length;
  const nameW = ctx.measureText(city.name).width + chars * L.track;
  const capital = isCapital(city);
  const markW = crestKey ? L.crest + MARK_GAP : capital ? L.star + MARK_GAP : 0;
  ctx.font = L.pop;
  const pop = popShort(city.population);
  const popW = ctx.measureText(pop).width;
  const growth = growthOf(city);
  const chevW = growth == null ? 0 : L.chev + 3;
  ctx.font = L.yieldFont;
  const parts = (yields || []).map((yd) => {
    const t = compact(city.yields?.[yd.key]);
    return { yd, t, w: ctx.measureText(t).width };
  });
  const yieldsW = parts.reduce((a, p) => a + L.yieldIcon + 2 + p.w + L.yieldGap, 0) - L.yieldGap;
  const growthTxt = growth == null ? "" : `${growth >= 0 ? "+" : "−"}${Math.abs(growth * 100).toFixed(1)}%`;
  const growthW = growthTxt ? ctx.measureText(growthTxt).width : 0;
  ctx.restore();
  const spec = specialty(city, nation);
  // Left to right inside the name box: the cap's figures and its seam, the star or crest and the name, the medallion.
  const capIn = Math.ceil(Math.max(L.capMin, popW + chevW + 2 * CAP_PAD)) + seamChev(L);
  const contentW = capIn + NAME_PAD + markW + nameW + NAME_PAD + (spec ? L.spec : 0);
  const { plateW, x0 } = nameBox(contentW, culture);
  const tierW = parts.length ? Math.ceil(yieldsW + 18) : 0;
  m = {
    name: city.name, chars, nameW, capital, markW, pop, popW, chevW, capW: x0 + capIn, parts, yieldsW, tierW, spec, plateW,
    growth, growthTxt, growthW, nation, yields, ref,
  };
  metrics.set(key, m);
  return m;
}

// --- painting -------------------------------------------------------------------------------------------------------

function roundRect(ctx, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function vGrad(ctx, y0, y1, stops) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
  return g;
}

/** A bevelled frame (the yield tier): metal rim (top-lit), dark inner well. Returns the inner rect [x, y, w, h, r]. */
function bevelFrame(ctx, x, y, w, h, r, metal, well) {
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = vGrad(ctx, y, y + h, metal);
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = DARK_EDGE;
  roundRect(ctx, x - 0.5, y - 0.5, w + 1, h + 1, r + 0.5);
  ctx.stroke();
  const b = BEVEL;
  const inner = [x + b, y + b, w - 2 * b, h - 2 * b, Math.max(1, r - b)];
  roundRect(ctx, ...inner);
  ctx.fillStyle = vGrad(ctx, inner[1], inner[1] + inner[3], well);
  ctx.fill();
  // recess: a dark line under the top rim and a faint light one above the bottom rim
  ctx.lineWidth = 0.8;
  ctx.strokeStyle = "rgba(0,0,0,0.55)";
  ctx.beginPath();
  ctx.moveTo(inner[0] + inner[4], inner[1] + 0.4);
  ctx.lineTo(inner[0] + inner[2] - inner[4], inner[1] + 0.4);
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  ctx.beginPath();
  ctx.moveTo(inner[0] + inner[4], inner[1] + inner[3] - 0.4);
  ctx.lineTo(inner[0] + inner[2] - inner[4], inner[1] + inner[3] - 0.4);
  ctx.stroke();
  return inner;
}

function star(ctx, cx, cy, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r;
    ctx[i ? "lineTo" : "moveTo"](cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  ctx.closePath();
}

/**
 * Growth mark centred at (cx, cy), s px wide: one chevron up or down, two when growth is fast, a small diamond
 * when it is flat. Filled in the palette's rise, fall or bone with a dark outline, so it reads on any cap.
 */
function growthMark(ctx, cx, cy, s, g) {
  const flat = Math.abs(g) < GROWTH_FLAT;
  const fast = Math.abs(g) >= GROWTH_FAST;
  const up = g >= 0;
  ctx.beginPath();
  if (flat) {
    const d = s * 0.36;
    ctx.moveTo(cx, cy - d);
    ctx.lineTo(cx + d, cy);
    ctx.lineTo(cx, cy + d);
    ctx.lineTo(cx - d, cy);
    ctx.closePath();
  } else {
    const hw = s / 2, h = s * (fast ? 0.42 : 0.6), t = h * 0.55; // half width, height, stroke thickness
    const dir = up ? -1 : 1;
    const one = (oy) => {
      const Y = (v) => cy + oy + dir * (h / 2 - v); // v runs from the tip (0) to the back (h)
      ctx.moveTo(cx, Y(0));
      ctx.lineTo(cx + hw, Y(h - t));
      ctx.lineTo(cx + hw, Y(h));
      ctx.lineTo(cx, Y(t));
      ctx.lineTo(cx - hw, Y(h));
      ctx.lineTo(cx - hw, Y(h - t));
      ctx.closePath();
    };
    if (fast) {
      one(-h * 0.55);
      one(h * 0.55);
    } else one(0);
  }
  ctx.lineJoin = "round";
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = css(NIGHT, 0.8);
  ctx.stroke();
  ctx.fillStyle = flat ? COLOR.bone : up ? COLOR.rise : COLOR.fall;
  ctx.fill();
}

// Under text, a lift only ever moves away from the ink: lighter under iron-gall, darker under bone.
const liftOf = (ink) => (ink === COLOR.ironGall ? "rgba(255,255,255,0.35)" : "rgba(0,0,0,0.75)");

/** Text with a 1px lift beneath it: a light one under dark ink, a drop shadow under light ink. */
function liftedText(ctx, t, x, y, ink) {
  ctx.fillStyle = liftOf(ink);
  ctx.fillText(t, x, y + 1);
  ctx.fillStyle = ink;
  ctx.fillText(t, x, y);
}

/**
 * A top-lit fill for a ground that carries text in `ink` (plates.js nameInk): the ground's own colour, shaded only
 * away from the ink, so nothing under the text reads below the 4.5:1 that the flat colour reaches.
 */
function groundFill(ctx, y0, y1, rgb, ink) {
  const stops = ink === COLOR.ironGall ? [shade(rgb, 0.2), rgb] : [rgb, shade(rgb, -0.25)];
  return vGrad(ctx, y0, y1, stops.map((c) => css(c)));
}

// A device's paths from the icon set, as Path2D in its paint order (tone, then the glyph, then engraved detail).
const deviceLayers = new Map(); // glyph id -> [{...path entry, path: Path2D}]
const rank = (p) => (p.tone ? 0 : p.detail ? 2 : 1);

/**
 * A realm capital's crest, a medallion L.crest across centred at (cx, cy): the device, L.crestGlyph px, flat in the
 * realm's device colour on a roundel of its field colour made safe for it (plates.js crestRoundel), ringed in the
 * plate's metal. The device is drawn from the icon set's own paths, not through drawIcon, whose top-lit shading would
 * take the device below 3:1 on its roundel.
 */
function paintCrest(ctx, cx, cy, L, crest, metal) {
  let layers = deviceLayers.get(crest.id);
  if (!layers) {
    layers = [...ICONS[crest.id].paths].sort((a, b) => rank(a) - rank(b)).map((p) => ({ ...p, path: new Path2D(p.d) }));
    deviceLayers.set(crest.id, layers);
  }
  const r = L.crest / 2, face = L.crestGlyph / 2, k = L.crestGlyph / 24;
  const disc = (radius, style) => {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = style;
    ctx.fill();
  };
  ctx.save();
  disc(r, DARK_EDGE);
  disc(r - CREST_EDGE, vGrad(ctx, cy - r, cy + r, metal));
  disc(face, css(crestRoundel(crest.field, crest.device)));
  ctx.clip();
  ctx.translate(cx - face, cy - face);
  ctx.scale(k, k);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const engraving = luminance(parseHex(crest.device)) > 0.3 ? "rgba(0,0,0,0.42)" : "rgba(255,255,255,0.4)";
  for (const p of layers) {
    ctx.globalAlpha = p.tone ? TONE : 1;
    if (p.detail) {
      ctx.strokeStyle = engraving;
      ctx.lineWidth = Math.max(p.width, (0.9 * 24) / L.crestGlyph); // never thinner than about 0.9 px
      ctx.stroke(p.path);
    } else if (p.stroke) {
      ctx.strokeStyle = crest.device;
      ctx.lineWidth = p.width ?? 2;
      ctx.stroke(p.path);
    } else {
      ctx.fillStyle = p.fill && p.fill !== "currentColor" ? p.fill : crest.device;
      ctx.fill(p.path, "evenodd");
    }
  }
  ctx.restore();
}

const tabWidths = new Map(); // label → measured text width (the font is fixed)
function tabTextWidth(ctx, label) {
  let w = tabWidths.get(label);
  if (w == null) {
    ctx.save();
    ctx.font = TAB_FONT;
    w = ctx.measureText(label.toUpperCase()).width + label.length * 0.5; // + the letter spacing
    ctx.restore();
    tabWidths.set(label, w);
  }
  return w;
}

/**
 * The city-type tab: a small coloured ribbon above the plate, centred on it (W wide), framed in the culture's metal,
 * its text in capitals.
 */
function paintTab(ctx, ox, oy, W, badge, metal) {
  const txt = badge.label.toUpperCase();
  const tw = Math.min(W - 16, Math.ceil(tabTextWidth(ctx, badge.label) + 12));
  const x = ox + (W - tw) / 2, y = oy - TAB_H + 1;
  const fill = fieldFor(badge.rgb), ink = nameInk(fill);
  ctx.save();
  ctx.shadowColor = css(NIGHT, 0.55);
  ctx.shadowBlur = 3;
  ctx.shadowOffsetY = 1;
  roundRect(ctx, x, y, tw, TAB_H + 4, 3.5);
  ctx.fillStyle = vGrad(ctx, y, y + TAB_H + 4, metal);
  ctx.fill();
  ctx.restore();
  roundRect(ctx, x + 1.2, y + 1.2, tw - 2.4, TAB_H + 2, 2.6);
  ctx.fillStyle = groundFill(ctx, y, y + TAB_H, fill, ink);
  ctx.fill();
  ctx.save();
  roundRect(ctx, x + 1.2, y + 1.2, tw - 2.4, TAB_H - 1.2, 2.6);
  ctx.clip();
  ctx.font = TAB_FONT;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if ("letterSpacing" in ctx) ctx.letterSpacing = "0.5px";
  liftedText(ctx, txt, x + tw / 2, y + 1.2 + (TAB_H - 1.2) / 2 + 0.3, ink);
  ctx.restore();
}

/**
 * Where the parts around a plate W wide sit, in the plate's own frame (its top left at 0, 0), in layout L: with a
 * yield row (tierW > 0, its contents' width) the row's frame, its round corners' radius r and the band its icons fill;
 * the pointer (its centre x, its top tucked under what it hangs from, its tip, its half width), aimed at ptr (null for
 * the middle) but kept under the foot of the plate or of the row; and the banner's height without the pointer. A plate
 * whose outline hangs below its foot (plates.js `hang`) lowers the row and lengthens the pointer by as much.
 * paintBanner draws by it, drawBanners sizes the banner by it, and the self-test checks it against every outline.
 */
export function bannerParts(L, W, culture, { tierW = 0, ptr = null } = {}) {
  const plate = plateFor(culture), NH = L.h;
  const hang = (plate.hang ?? 0) * NH;
  let tier = null, lo, hi;
  if (tierW > 0) {
    const w = Math.min(W - 10, tierW), x = (W - w) / 2, y = NH - 4 + hang, h = L.yieldH + 2;
    const cy = y + BEVEL + 2 + (h - 2 * BEVEL - 2) / 2; // the frame's top 2px sit under the plate
    tier = { x, y, w, h, r: TIER_R, cy, band: [cy - L.yieldIcon / 2, cy + L.yieldIcon / 2] };
    const corner = TIER_R - Math.sqrt(TIER_R ** 2 - (TIER_R - 1) ** 2); // where its round corner nears the foot
    [lo, hi] = [x + corner + POINTER_HALF, x + w - corner - POINTER_HALF];
  } else {
    [lo, hi] = [plate.foot.l + POINTER_HALF, W - plate.foot.r - POINTER_HALF];
  }
  const foot = tier ? tier.y + tier.h : NH;
  const tip = foot + (tier ? 0 : hang) + POINTER;
  const pointer = { x: Math.max(lo, Math.min(hi, ptr ?? W / 2)), top: foot - 1, tip, half: POINTER_HALF };
  return { tier, pointer, height: tier ? foot : NH + hang };
}

/**
 * Paint one banner with its upper-left plate corner at (ox, oy). W = plate width. flags: selected, showYields, ptr
 * (the pointer's x on the plate; null for its middle), badge (the city-type tab), culture (whose plate it is), crest
 * (the crest as shown, {id, field, device}, or null) and inks (the field and the name's ink, plates.js plateField).
 */
function paintBanner(ctx, ox, oy, W, m, L, col, { selected, showYields, ptr = null, badge = null, culture, crest = null, inks }) {
  const NH = L.h;
  const plate = plateFor(culture);
  const { metal } = plate;
  if (badge) paintTab(ctx, ox, oy, W, badge, metal); // first: the plate covers its foot
  const { tier, pointer } = bannerParts(L, W, culture, { tierW: showYields ? m.tierW : 0, ptr });

  // soft drop shadow for both tiers and the pointer
  ctx.save();
  ctx.shadowColor = css(NIGHT, 0.6);
  ctx.shadowBlur = 5;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = css(NIGHT, 0.9);
  plate.outline(ctx, ox, oy, W, NH);
  ctx.fill();
  if (tier) {
    roundRect(ctx, ox + tier.x, oy + tier.y, tier.w, tier.h, tier.r);
    ctx.fill();
  }
  ctx.restore();
  if (selected) {
    // the glow follows the outline; the plate, painted over it, leaves the outer part showing
    ctx.save();
    ctx.shadowColor = css(SELECT, 0.95);
    ctx.shadowBlur = 7;
    ctx.strokeStyle = css(SELECT, 0.9);
    ctx.lineWidth = 4;
    ctx.lineJoin = "miter";
    plate.outline(ctx, ox, oy, W, NH);
    ctx.stroke();
    ctx.restore();
  }

  // pointer down to the city
  const pcx = ox + pointer.x, top = oy + pointer.top, tip = oy + pointer.tip;
  ctx.beginPath();
  ctx.moveTo(pcx - pointer.half, top);
  ctx.lineTo(pcx + pointer.half, top);
  ctx.lineTo(pcx, tip);
  ctx.closePath();
  ctx.fillStyle = vGrad(ctx, top, tip, [metal[1], metal[2]]);
  ctx.fill();
  ctx.lineWidth = 0.8;
  ctx.strokeStyle = DARK_EDGE;
  ctx.stroke();

  // lower tier: yield row, tucked under the plate
  if (tier) {
    const tx = ox + tier.x, tw = tier.w;
    const [ix, iy, iw, ih] = bevelFrame(ctx, tx, oy + tier.y, tw, tier.h, tier.r, [metal[1], metal[2], metal[2]],
      [COLOR.night, COLOR.nightRaised]);
    ctx.save();
    roundRect(ctx, ix, iy, iw, ih, 3);
    ctx.clip();
    ctx.font = L.yieldFont;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const cy = oy + tier.cy;
    let yx = tx + (tw - m.yieldsW) / 2;
    m.parts.forEach((p, i) => {
      if (i) {
        // a small diamond between entries
        const dx = yx - L.yieldGap / 2;
        ctx.beginPath();
        ctx.moveTo(dx, cy - 1.8);
        ctx.lineTo(dx + 1.8, cy);
        ctx.lineTo(dx, cy + 1.8);
        ctx.lineTo(dx - 1.8, cy);
        ctx.closePath();
        ctx.fillStyle = SEPARATOR;
        ctx.fill();
      }
      const icx = yx + L.yieldIcon / 2;
      if (!drawIcon(ctx, p.yd.icon || `y-${p.yd.key}`, icx, cy, L.yieldIcon,
        { medallion: false, color: p.yd.color, shadow: false })) {
        ctx.fillStyle = p.yd.color;
        ctx.beginPath();
        ctx.arc(icx, cy, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      liftedText(ctx, p.t, yx + L.yieldIcon + 2, cy + 0.5, COLOR.bone);
      yx += L.yieldIcon + 2 + p.w + L.yieldGap;
    });
    ctx.restore();
  }

  paintPlate(ctx, ox, oy, W, m, L, inks ?? plateField(culture, col), plate, crest, showYields);

  // most specialised industry, as a medallion at the right end of the name box
  if (m.spec) drawIcon(ctx, m.spec.icon, ox + W - plate.inset.r - L.spec / 2, oy + NH / 2, L.spec);
}

/**
 * The upper tier: an edge round the culture's outline, then inside it the field, in the city's colour made safe for
 * the name's ink or in the plate's own (plates.js plateField), the cap in the culture's metal with the population and
 * the growth mark, the metal rim, and on the field the star or crest, the name and (zoomed in) the growth figure.
 */
function paintPlate(ctx, ox, oy, W, m, L, { field, ink }, plate, crest, showYields) {
  const NH = L.h;
  const outline = () => plate.outline(ctx, ox, oy, W, NH);
  // the edge: a dark line round the outline (red round the shadow plate), half of it under the plate
  ctx.save();
  ctx.lineJoin = "miter";
  ctx.lineWidth = 2;
  ctx.strokeStyle = plate.edge || DARK_EDGE;
  outline();
  ctx.stroke();
  ctx.restore();

  ctx.save();
  outline();
  ctx.clip();
  // The field runs out to the outline and the cap fills the left end up to its seam; both reach below the foot, for
  // a plate that hangs past it (snow's scallops).
  const foot = oy + NH * 1.5;
  ctx.fillStyle = groundFill(ctx, oy, oy + NH, field, ink);
  ctx.fillRect(ox - 1, oy - 1, W + 2, foot - oy + 1);
  const cap = fieldFor(parseHex(plate.metal[0])), capInk = nameInk(cap);
  const cx1 = ox + m.capW, chev = seamChev(L);
  ctx.beginPath();
  ctx.moveTo(ox - 1, oy - 1);
  ctx.lineTo(cx1 - chev, oy - 1);
  ctx.lineTo(cx1, oy + NH / 2);
  ctx.lineTo(cx1 - chev, oy + NH + 1);
  ctx.lineTo(cx1 - chev, foot);
  ctx.lineTo(ox - 1, foot);
  ctx.closePath();
  ctx.fillStyle = groundFill(ctx, oy, oy + NH, cap, capInk);
  ctx.fill();
  // the seam: a dark line with a lit lip
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = "rgba(0,0,0,0.6)";
  ctx.beginPath();
  ctx.moveTo(cx1 - chev + 0.8, oy - 1);
  ctx.lineTo(cx1 + 0.8, oy + NH / 2);
  ctx.lineTo(cx1 - chev + 0.8, oy + NH + 1);
  ctx.stroke();
  ctx.lineWidth = 0.8;
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.beginPath();
  ctx.moveTo(cx1 - chev - 0.9, oy - 1);
  ctx.lineTo(cx1 - 0.9, oy + NH / 2);
  ctx.lineTo(cx1 - chev - 0.9, oy + NH + 1);
  ctx.stroke();

  // The rim, stroked along the outline so that only its inner half shows: a recess, then the metal, top-lit. The
  // wizard's plate has a groove and a second rim inside the first.
  const metal = vGrad(ctx, oy, oy + NH, plate.metal);
  const band = (width, style) => {
    ctx.lineWidth = 2 * width;
    ctx.strokeStyle = style;
    outline();
    ctx.stroke();
  };
  const ring = plate.ring ? RING * NH : 0;
  ctx.lineJoin = "round";
  band(RIM + ring + RECESS, "rgba(0,0,0,0.35)");
  if (ring) {
    band(RIM + ring, metal);
    band(RIM + ring * GROOVE, "rgba(0,0,0,0.55)");
  }
  band(RIM, metal);

  // population, and the growth chevron beside it, centred on the cap inside the name box
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.font = L.pop;
  const capMid = (ox + plate.inset.l + cx1 - chev) / 2;
  const px0 = Math.round(capMid - (m.popW + m.chevW) / 2);
  liftedText(ctx, m.pop, px0, oy + NH / 2 + 0.5, capInk);
  if (m.growth != null) growthMark(ctx, px0 + m.popW + 3 + L.chev / 2, oy + NH / 2, L.chev, m.growth);

  // the crest (or usaciv's star) and the name, centred between the cap's seam and the medallion
  const nx0 = cx1 + NAME_PAD, nx1 = ox + W - plate.inset.r - NAME_PAD - (m.spec ? L.spec : 0);
  let tx = (nx0 + nx1) / 2 - (m.markW + m.nameW) / 2;
  const ty = oy + NH / 2 + 0.5;
  if (crest) {
    paintCrest(ctx, tx + L.crest / 2, oy + NH / 2, L, crest, plate.metal);
    tx += L.crest + MARK_GAP;
  } else if (m.capital) {
    const sr = L.star / 2, scx = tx + sr, scy = ty - 0.5;
    star(ctx, scx, scy + 0.8, sr);
    ctx.fillStyle = liftOf(ink);
    ctx.fill();
    star(ctx, scx, scy, sr);
    ctx.fillStyle = ink;
    ctx.fill();
    tx += L.star + MARK_GAP;
  }
  ctx.font = L.font;
  ctx.textBaseline = "alphabetic";
  // The slot is measured for the letter-spaced name; a context without letterSpacing centres the plain name in it.
  const spaced = "letterSpacing" in ctx;
  if (spaced) ctx.letterSpacing = `${L.track}px`;
  liftedText(ctx, m.name, spaced ? tx : tx + (m.chars * L.track) / 2, ty + L.px * BASELINE, ink);
  if (spaced) ctx.letterSpacing = "0px";

  // Zoomed in the plate is as wide as the yield row: spell the growth out where there is room beside the name, in the
  // rise or fall colour where that reads on the field, otherwise in the name's ink.
  if (showYields && m.growthTxt && (nx1 - nx0 - m.markW - m.nameW) / 2 > m.growthW + 10) {
    const tone = m.growth >= 0 ? COLOR.rise : COLOR.fall;
    ctx.font = L.yieldFont;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    liftedText(ctx, m.growthTxt, nx1, ty, reads(tone, field) ? tone : ink);
  }
  ctx.restore();
}

// --- sprite cache ---------------------------------------------------------------------------------------------------

const SPRITE_MAX = 500;
const sprites = new Map(); // key -> {m, canvas, cssW, cssH}

function newCanvas(w, h) {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(w, h);
  if (typeof document === "undefined") return null;
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  return cv;
}

function bannerSprite(key, m, L, col, W, H, scale, flags) {
  let sp = sprites.get(key);
  if (sp && sp.m === m) {
    sprites.delete(key);
    sprites.set(key, sp);
    return sp;
  }
  const top = flags.badge ? TAB_H : 0; // the tab stands above the plate
  const cssW = W + PAD * 2, cssH = H + PAD * 2 + POINTER + top;
  const canvas = newCanvas(Math.ceil(cssW * scale), Math.ceil(cssH * scale));
  const c = canvas && canvas.getContext("2d");
  if (!c) return null;
  c.scale(scale, scale);
  paintBanner(c, PAD, PAD + top, W, m, L, col, flags);
  sp = { m, canvas, cssW, cssH };
  sprites.set(key, sp);
  if (sprites.size > SPRITE_MAX) sprites.delete(sprites.keys().next().value);
  return sp;
}

// --- public ---------------------------------------------------------------------------------------------------------

/** Is `city` one of state.bannerFocus: true (the selected city), a city, an id, or an array / Set of those? */
function inFocus(focus, city, sel) {
  if (focus === true) return city === sel;
  if (focus instanceof Set) return focus.has(city) || focus.has(city.id);
  if (Array.isArray(focus)) return focus.some((f) => f === city || f === city.id || (f && f.id === city.id));
  if (typeof focus === "object") return focus === city || focus.id === city.id;
  return focus === city.id;
}

const badgeRGB = new Map(); // "#rrggbb" → [r, g, b]
/** The city's type badge from state.cityBadges, with its colour as rgb; null when it has none. */
function badgeFor(badges, city) {
  const b = badges.get?.(city.id);
  if (!b || !b.label) return null;
  let rgb = badgeRGB.get(b.color);
  if (!rgb) {
    rgb = HEX.test(b.color || "") ? parseHex(b.color) : NEUTRAL;
    badgeRGB.set(b.color, rgb);
  }
  return { label: b.label, color: b.color, rgb };
}

/**
 * The crest a city's banner shows, {id, field, device}: a realm capital's (lore.crestOf) once icons.js has its glyph,
 * in its realm's two colours (lore.realmOfCity); null otherwise.
 */
function shownCrest(lore, city) {
  const id = lore?.crestOf?.(city) ?? null;
  const [field, device] = (id && hasIcon(id) && lore.realmOfCity?.(city)?.colors) || [];
  return HEX.test(field ?? "") && HEX.test(device ?? "") ? { id, field, device } : null;
}

/** Population floor for a hex radius in screen px: national view shows the big metros, close zoom everything. */
function popFloor(Rpx) {
  return Rpx < 5 ? 2e6 : Rpx < 8 ? 7e5 : Rpx < 14 ? 2.5e5 : Rpx < 24 ? 1.5e5 : Rpx < 40 ? 1e5 : Rpx < 70 ? 4e4 : 0;
}

/**
 * Draw the banners and return the hit list: [{x, y, w, h, city, specialty}] in screen css px.
 * `nation` (nation.json) is optional; it falls back to state.nation. Without it there is no specialty icon.
 *
 * w.lore (optional, js/lore.js): each city's culture picks its plate (the common plate without it), a realm capital's
 * crest, in its realm's colours, takes the star's place once icons.js has its glyph, and in the legend tongue the field
 * takes the realm's colour, or the plate's own where it has one (Gondor's is black: plates.js plateField).
 *
 * State read: selectedCity (placed first whatever its size, a glow round it, tiered when zoomed in), hoverCell (that
 * cell's city gets the yield tier when its banner is shown, at full opacity), and bannerFocus (optional: true for the
 * selected city, or a city / id / array / Set; while set, the other banners fade to 35% and only focus cities get
 * the yield tier, for the City View). A tiered banner that would collide falls back to the one-line plate.
 * cityBadges (optional Map id → {label, color "#rrggbb"}): a tiered banner of such a city carries its city-type tab
 * above the plate (the hit rect includes it).
 * bannerBounds (optional {x0, x1} css px): plates of cities near or just past those edges (default: the screen) are
 * slid inside them, with the pointer still aimed at the city.
 */
export function drawBanners(ctx, cam, w, state, yields, nation = state.nation) {
  const { grid } = w;
  const Rpx = grid.R * cam.scale;
  const minPop = popFloor(Rpx);
  const showYields = Rpx > 24;
  const L = Rpx < 8 ? LAYOUTS.compact : LAYOUTS.full;
  // count budget: about 0.3 plates per plate-sized patch of screen (the plates themselves stay well under that)
  const unit = L === LAYOUTS.compact ? 170 * 50 : 320 * 90;
  const budget = Math.max(6, Math.round(((cam.w * cam.h) / unit) * 0.3));
  const tierMax = Math.max(3, Math.min(TIER_MAX, Math.round((cam.w * cam.h) / TIER_AREA)));
  const t = typeof ctx.getTransform === "function" ? ctx.getTransform() : null;
  const scale = t ? Math.max(0.5, Math.round(Math.hypot(t.a, t.b) * 4) / 4) : 1;
  const placed = [];
  const hits = [];
  const sel = state.selectedCity || null;
  const hov = state.hoverCell >= 0 ? w.cityByCell?.get(state.hoverCell) ?? null : null;
  const focus = state.bannerFocus || null;
  const cities = state.cities;
  // Horizontal room for plates: the screen, or state.bannerBounds {x0, x1} (css px) beside an open dock.
  const bx0 = state.bannerBounds?.x0 ?? 0, bx1 = state.bannerBounds?.x1 ?? cam.w;
  const badges = state.cityBadges || null; // Map id → {label, color}: the city-type tab on tiered banners
  const blocked = (r) => placed.some((p) => r.x < p.x + p.w && p.x < r.x + r.w && r.y < p.y + p.h && p.y < r.y + r.h);
  let shown = 0, tiers = 0;

  for (let k = sel ? -1 : 0; k < cities.length; k++) {
    const pinned = k < 0; // the selected city goes first, whatever its size
    const city = pinned ? sel : cities[k];
    if (!pinned) {
      if (city === sel) continue; // already placed
      if (city.population < minPop || shown >= budget) break; // cities are sorted by population
    }
    if (city.cell == null) continue;
    const [sx, sy] = cam.toScreen(grid.cx(city.cell), grid.cy(city.cell));
    if (sx < -200 || sy < -80 || sx > cam.w + 200 || sy > cam.h + 100) continue;

    const focused = focus == null || inFocus(focus, city, sel);
    // The plate is the city's culture's; a realm capital's crest shows only once its glyph exists, in its realm's
    // colours. Both are decided here, once, so the measured width, the sprite key and the pixels agree.
    const culture = w.lore?.cultureOf?.(city) ?? "common";
    const crest = shownCrest(w.lore, city);
    const crestKey = crest ? `${crest.id}|${crest.field}|${crest.device}` : "";
    const m = measure(ctx, city, yields, nation, L, culture, crestKey);
    // the yield tier: the selected and hovered cities, then the biggest few in view (or the focus cities)
    const tierOk = pinned || city === hov || (focus != null ? focused : tiers < tierMax);
    let tiered = showYields && m.parts.length > 0 && tierOk;
    const badge0 = badges && showYields ? badgeFor(badges, city) : null;
    let width, height, x, y, rect, ptr, tab;
    const layout = () => {
      width = Math.ceil(tiered ? Math.max(m.plateW, m.tierW + 12) : m.plateW);
      height = bannerParts(L, width, culture, { tierW: tiered ? m.tierW : 0 }).height;
      x = Math.round(sx - width / 2);
      // A city near the screen edge keeps its whole plate on screen; the pointer still aims at the city.
      ptr = null;
      if (sx >= bx0 - 24 && sx <= bx1 + 24 && bx1 - bx0 > width + 16) {
        const cx = Math.max(bx0 + EDGE, Math.min(bx1 - EDGE - width, x));
        if (cx !== x) {
          x = cx;
          ptr = Math.round(Math.max(9, Math.min(width - 9, sx - x))); // at the plate's end when the city is just off screen
        }
      }
      // Full city tiles (towers, the capitol dome) stand taller than a dot: lift the plate clear of them.
      y = Math.round(sy - Math.max(10, Rpx * (cityIsDot(city, Rpx) ? 0.55 : 0.75)) - height);
      tab = tiered && badge0 ? TAB_H : 0;
      rect = { x: x - GAP_X, y: y - GAP_Y - tab, w: width + 2 * GAP_X, h: height + POINTER + 2 * GAP_Y + tab };
    };
    layout();
    if (blocked(rect) && tiered) {
      tiered = false; // no room for the yield row: try the one-line plate
      layout();
    }
    if (blocked(rect)) continue;
    placed.push(rect);
    const onScreen = x + width > 0 && x < cam.w && y + height > 0 && y < cam.h;
    if (!pinned && onScreen) {
      shown++;
      if (tiered && city !== hov) tiers++;
    }

    // In the legend tongue a city wears its realm's colour, which is its first-listed state's, not always the
    // colour of the hex its banner sits on (js/lore.js cityColor), and a plate with colours of its own wears those.
    const realmCol = w.lore?.cityColor(city) || null;
    const col = realmCol || w.stateColor[w.raw.owner[city.cell]] || NEUTRAL;
    const inks = plateField(culture, col, realmCol != null);
    const selected = sel === city;
    const dimmed = !selected && w.dim && w.dim[city.cell];
    const alpha = Math.min(focused || city === hov ? 1 : FOCUS_FADE, dimmed ? 0.5 : 1);
    const badge = tab ? badge0 : null;
    const flags = { selected, showYields: tiered, ptr, badge, culture, crest, inks };
    const key = `${city.id}|${city.name}|${L.name}|${tiered ? 1 : 0}|${selected ? 1 : 0}|${scale}|${col.join(",")}|${width}|${ptr ?? ""}|${badge ? `${badge.label}|${badge.color}` : ""}|${culture}|${crestKey}|${inks.field.join(",")}|${inks.ink}`;
    const sp = bannerSprite(key, m, L, col, width, height, scale, flags);
    if (alpha < 1) ctx.globalAlpha = alpha;
    if (sp) {
      let dx = x - PAD, dy = y - PAD - tab;
      if (t && t.b === 0 && t.c === 0 && t.a > 0 && t.d > 0) {
        dx = (Math.round(t.a * dx + t.e) - t.e) / t.a;
        dy = (Math.round(t.d * dy + t.f) - t.f) / t.d;
      }
      ctx.drawImage(sp.canvas, dx, dy, sp.cssW, sp.cssH);
    } else {
      ctx.save();
      paintBanner(ctx, x, y, width, m, L, col, flags);
      ctx.restore();
    }
    ctx.globalAlpha = 1;

    hits.push({ x, y: y - tab, w: width, h: height + tab, city, specialty: m.spec?.key ?? null });
  }
  return hits;
}
