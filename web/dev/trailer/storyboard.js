// The trailer's storyboard: shots, camera moves and the words on screen, for a 15-second clip of The Reunited
// States. Every name, reason and count shown comes from web/data at render time (see `facts` below); nothing here is
// hard-coded data.
//
// To re-render with other words, edit CONFIG and press Render again.
import { siteHost } from "../../js/site.js";

export const CONFIG = {
  title: "The Reunited States",
  subtitle: "The real United States, drawn as a map of legend",
  url: siteHost(), // shown big on the end card ("" shows the cta line instead)
  cta: "Open source · link below", // shown on the end card instead while url is empty ("" hides the line)
  credit: "Built on usaciv by Andrej Karpathy", // the end card's small line, before the count of sources
};

import { titleCard, endCard, caption, pulseRing, vignette, darken, win, smooth, lerp, clamp01 } from "./overlays.js";

export const FPS = 30;
export const W = 1920, H = 1080;
const FADE = 0.45; // crossfade between shots, s

// --- camera -----------------------------------------------------------------------------------------------------
/** Interpolate two camera keys: position linearly, zoom geometrically (so a zoom feels even). */
function camAt(a, b, k) {
  return { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), rpx: Math.exp(lerp(Math.log(a.rpx), Math.log(b.rpx), k)) };
}
/** A zoom between two keys that keeps the ground under the moving point steady (no swing): the position follows
 *  1/zoom, not time. */
function camZoom(a, b, k) {
  const rpx = Math.exp(lerp(Math.log(a.rpx), Math.log(b.rpx), k));
  const u = Math.abs(1 / b.rpx - 1 / a.rpx) < 1e-9 ? k : (1 / rpx - 1 / a.rpx) / (1 / b.rpx - 1 / a.rpx);
  return { x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u), rpx };
}
/** Gentle start, peak speed early, then a long settle to rest (quartic ease-out of k^1.3). */
const easeOutQ = (k) => 1 - (1 - clamp01(k) ** 1.3) ** 4;

/** Everything the storyboard reads from the data, gathered once (so the words are checkable in one place). */
function gatherFacts(stage) {
  const { data, w, lore } = stage;
  const g = w.grid;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < g.size; i++) {
    if (w.raw.owner[i] < 0) continue;
    const x = g.cx(i), y = g.cy(i);
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  const land = { x0, y0, x1, y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
  // whole-map zoom: the land fills the 1280×720 css frame with a little margin
  const css = { w: W / stage.dpr, h: H / stage.dpr };
  const homeRpx = Math.min((css.w * 0.94) / (x1 - x0 + 2 * g.R), (css.h * 0.9) / (y1 - y0 + 2 * g.R)) * g.R;
  // A city by its metro id, with its names in both tongues and the legendarium's reason for its name.
  const city = (id) => {
    const c = data.cities.find((k) => String(k.id) === String(id) && k.metro);
    if (!c) throw new Error(`storyboard: no metro ${id}`);
    const entry = lore.entry("places", c.id);
    return { ...c, legend: entry?.name || c.name, real: lore.realName(c), why: entry?.why || "" };
  };
  const realms = (data.legendarium.realms || []).map((r) => r.name);
  return { land, homeRpx, css, city, realms, sources: data.sources.length };
}

/**
 * Build the shot list. Each shot: {id, t0, t1, render(sec) → [{view, alpha}] (map layers to blend, in order),
 * overlay(ctx, sec, frame)} where sec is the shot's local time and frame = {toScreen(x, y) → output px}.
 */
export function buildStoryboard(stage, cfg = CONFIG) {
  const F = gatherFacts(stage);
  const { land, homeRpx } = F;
  const shots = [];
  const shot = (s) => { shots.push(s); return s; };
  const WIDE = { banners: false, resources: false, labels: false }; // the whole-map look: no banners or names

  // Transitions (`trans` on the incoming shot): "dip" = through dark (only out of the title), "cut" = the camera
  // carries on from the previous shot's last frame (one continuous move across the shot boundary). Times are
  // absolute seconds.
  const T_EAST = 3.0, T_SWITCH = 7.2, T_REALMS = 10.0, T_END = 12.8, T_OUT = 15;

  // 1. Title over the whole map in the legend tongue: the realms' moods and borders, a slow push-in. ---------------
  shot({
    id: "title", t0: 0, t1: T_EAST + 0.2,
    render: (t) => [{ view: { ...camAt({ x: land.cx, y: land.cy, rpx: homeRpx * 0.97 }, { x: land.cx + 30, y: land.cy - 10, rpx: homeRpx * 1.08 }, t / 3.2), ...WIDE } }],
    overlay(ctx, t) {
      darken(ctx, W, H, 0.4);
      vignette(ctx, W, H, 0.85);
      titleCard(ctx, W, H, cfg, win(t, -0.5, T_EAST + 0.15, 0.9, 0.4), clamp01((t + 0.4) / 1.6));
    },
  });

  // 2. Down the East: from Fornost Erain (New York) and Michel Delving (Philadelphia) to Minas Tirith (Washington),
  // which rises into the frame as its reason comes up. ---------------------------------------------------------------
  const dc = F.city(47900);
  const EAST_T = T_SWITCH - T_EAST;
  // Keys chosen so Minas Tirith is clear of the caption, up and right of it, once the caption is up (the ease-out
  // has done most of the move by then): Fornost Erain and Michel Delving fill the first second.
  const eastA = { x: 4102, y: 1328, rpx: 46 };
  const eastB = { x: 4040, y: 1450, rpx: 50 };
  const eastCam = (t) => camAt(eastA, eastB, easeOutQ(t / EAST_T));
  shot({
    id: "east", t0: T_EAST, trans: "dip", t1: T_SWITCH,
    cues: [1.4], // Minas Tirith's caption (score.js answers it)
    render: (t) => [{ view: eastCam(t) }],
    overlay(ctx, t, frame) {
      const a = win(t, 1.2, EAST_T + 0.05, 0.5, 0.3);
      const [sx, sy] = frame.toScreen(dc.x, dc.y);
      pulseRing(ctx, sx, sy, frame.cam.scale * stage.R * 1.5 * 2.0, win(t, 1.4, EAST_T, 0.5, 0.4), t);
      caption(ctx, W, H, {
        kicker: "Every name has a reason",
        title: `${dc.real} is ${dc.legend}`,
        sub: dc.why,
        source: "Every renamed state and city says why it has its name",
      }, a, clamp01((t - 1.2) / 0.6));
    },
  });

  // 3. The Names switch: the camera drifts on over the same cities while the map dissolves into the real names. -----
  const SW_T = T_REALMS - T_SWITCH;
  const swB = { x: 4028, y: 1468, rpx: 52 };
  const swCam = (t) => camAt(eastB, swB, t / (SW_T + 0.6));
  const SW_AT = 0.7, SW_LEN = 0.9; // the dissolve, shot-local seconds
  shot({
    id: "switch", t0: T_SWITCH, trans: "cut", t1: T_REALMS,
    cues: [SW_AT + SW_LEN * 0.5], // the names changing over
    render(t) {
      const cam = swCam(t);
      const k = smooth((t - SW_AT) / SW_LEN);
      const out = [{ view: { ...cam } }];
      if (k > 0) out.push({ view: { ...cam, tongue: "real" }, alpha: k });
      return out;
    },
    overlay(ctx, t) {
      caption(ctx, W, H, {
        kicker: "One switch",
        title: "Back to the real names",
        sub: `Every number stays real, from ${F.sources} public data sources`,
        source: "Census · BEA · BLS · NOAA · USGS · EIA and more",
      }, win(t, 0.35, SW_T + 0.05, 0.4, 0.3), clamp01((t - 0.35) / 0.6));
    },
  });

  // 4. The realms: pull out to the whole map as it turns back to the legend tongue. ------------------------------------
  const REALM_T = T_END - T_REALMS;
  const endB = { x: land.cx + 10, y: land.cy + 5, rpx: homeRpx * 1.0 };
  // one pull-out from the cities to the whole map, nearly done by the end of the realms caption and still settling
  // under the end card (no stop at the cut)
  const PULL = 3.8;
  const pullCam = (t) => camZoom(swCam(SW_T), endB, easeOutQ(t / PULL));
  const BACK = 0.8; // the dissolve back to the legend tongue, s
  const realmList = F.realms.filter((n) => ["Lindon", "Arnor", "The Shire", "Gondor", "Rohan", "Mordor"].includes(n));
  shot({
    id: "realms", t0: T_REALMS, trans: "cut", t1: T_END,
    cues: [0.1],
    render(t) {
      const cam = pullCam(t);
      const k = smooth(t / BACK);
      const out = [{ view: { ...cam, tongue: "real" } }];
      if (k > 0) out.push({ view: { ...cam }, alpha: k });
      return out;
    },
    overlay(ctx, t) {
      caption(ctx, W, H, {
        kicker: "The realms",
        title: `${F.realms.length} realms of whole states`,
        sub: `${realmList.map((n) => n.replace(/^The /, "the ")).join(", ")}…`.replace(/^the /, "The "),
        source: "A reading of the map, not a measurement",
      }, win(t, 0.45, REALM_T + 0.1, 0.4, 0.3), clamp01((t - 0.45) / 0.6));
    },
  });

  // 5. End card: the camera keeps settling on the whole map as the card comes up. -----------------------------------
  shot({
    id: "end", t0: T_END, trans: "cut", t1: T_OUT,
    render(t) {
      const cam = pullCam(REALM_T + t);
      return [
        { view: { ...cam } },
        // banners and names step back under the card
        { view: { ...cam, ...WIDE }, alpha: smooth(t / 0.7) },
      ];
    },
    overlay(ctx, t) {
      darken(ctx, W, H, 0.55 * smooth(t / 0.5));
      vignette(ctx, W, H, 0.9 * smooth(t / 0.5));
      endCard(ctx, W, H, cfg, { facts: `${cfg.credit} · ${F.sources} public data sources`, fallback: cfg.cta },
        smooth((t - 0.1) / 0.5), clamp01((t - 0.15) / 0.6));
    },
  });

  const duration = T_OUT;
  return { shots, duration, fps: FPS, frames: Math.round(duration * FPS), fade: FADE, cfg, facts: F };
}

/** Shots visible at absolute time T, each with its transition progress `alpha` (0..1 over the incoming shot's fade).
 * A shot stays on screen until the next one is fully in (whatever its own t1 says), and everything under a fully
 * opaque shot is dropped. Transitions (`trans` on the incoming shot): undefined = crossfade (FADE s); "dip" = through
 * dark (DIP s); "punch" = zoom-through cut (PUNCH s; main.js draws it); "cut" = none (the camera carries on). */
const DIP = 0.6, PUNCH = 0.4;
export const fadeOf = (sb, s) => s.fade ?? ({ dip: DIP, punch: PUNCH, cut: 0 }[s.trans] ?? sb.fade);
export function activeShots(sb, T) {
  const out = [];
  sb.shots.forEach((s, i) => {
    const next = sb.shots[i + 1];
    const end = next ? Math.max(s.t1, next.t0 + fadeOf(sb, next)) : s.t1;
    if (T < s.t0 || T >= end) return;
    const f = fadeOf(sb, s);
    const alpha = i === 0 || f <= 0 ? 1 : clamp01((T - s.t0) / f);
    out.push({ shot: s, alpha: s.trans ? alpha : smooth(alpha), sec: T - s.t0 });
  });
  let k = out.length - 1;
  while (k > 0 && out[k].alpha < 1) k--;
  return out.slice(k);
}
