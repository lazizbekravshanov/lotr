// Share popover: copy a link to the current view, or download a 1600×900 PNG of it with a caption strip.
import { drawIcon, hasIcon } from "../icons.js";
import { COLOR, FONT, fontsReady } from "../theme.js";
import { css, parseHex } from "../color.js";
import { SITE, siteHost } from "../site.js";
import { icon } from "../ui/icon.js";

// The address printed on shared images is the site's own (site.js). Should that ever be empty, the page's own
// host and path are used, except on a local dev server, where the source repository's address is printed.
export function siteLabel() {
  const own = siteHost(SITE.url);
  if (own) return own;
  const fallback = siteHost(SITE.source);
  try {
    const { hostname, host, pathname } = location;
    const local = !hostname || /^(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)$/.test(hostname) || /\.(localhost|test|local)$/.test(hostname);
    if (local || !/^https?:$/.test(location.protocol)) return fallback;
    const path = pathname.replace(/\/index\.html?$/, "/").replace(/\/$/, "");
    return (host.replace(/^www\./, "") + path).slice(0, 60);
  } catch {
    return fallback;
  }
}

export const IMG_W = 1600;
export const IMG_H = 900;
export const CAPTION_H = 118;
const SERIF = FONT.display;
const SANS = FONT.sans;
// The words under the emblem, by tongue: the edition's own name, or the real country's.
export const CAPTION = {
  legend: { title: SITE.name, tagline: "The real United States, drawn as a map of legend" },
  real: { title: "United States", tagline: "A strategy-map atlas of the real economy" },
};
export const TITLE_MAX_W = 500; // the widest the title may draw, so it stays clear of the lens block
// The one face the composer needs beyond CANVAS_FACES: the italic tagline.
export const SHARE_FACES = [`italic 400 17px ${FONT.text.split(",")[0].trim()}`];
// The drawIcon options of the brand emblem; the social card draws the same one.
export const EMBLEM = { bg: COLOR.night, ring: COLOR.oldGold, color: COLOR.oldGoldBright };
const CREDIT = "Data: Census ACS, BEA, NOAA, USGS/MRLC, EIA, Natural Earth";

/** The file-name stem of a tongue's title: "the-reunited-states" or "united-states". */
export function shareStem(tongue) {
  return (CAPTION[tongue] ?? CAPTION.legend).title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

async function copyText(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* fall through to the legacy path */ }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

function spaced(ctx, px) {
  if ("letterSpacing" in ctx) ctx.letterSpacing = px + "px";
}

/**
 * Compose the share image.
 * info: {renderMap(canvas, w, h) → bool, lens (lens object or null), formatValue(lens, t) → string,
 *        selection: {kind, name, sub} | null, tongue: "legend" | "real" (default "legend")}
 */
export function composeImage(info, { height = IMG_H } = {}) {
  const imgH = Math.max(CAPTION_H + 100, Math.round(height)); // a shorter frame serves 1.91:1 social cards
  const cv = document.createElement("canvas");
  cv.width = IMG_W;
  cv.height = imgH;
  const ctx = cv.getContext("2d");
  const mapH = imgH - CAPTION_H;
  const words = CAPTION[info.tongue] ?? CAPTION.legend;
  const gold = (a) => css(parseHex(COLOR.oldGoldBright), a);

  // --- map ---
  ctx.fillStyle = COLOR.seaDeep;
  ctx.fillRect(0, 0, IMG_W, mapH);
  const map = document.createElement("canvas");
  map.width = IMG_W;
  map.height = mapH;
  let ok = false;
  try {
    ok = info.renderMap(map, IMG_W, mapH);
  } catch (err) {
    console.warn("share: map render failed", err);
  }
  if (ok) ctx.drawImage(map, 0, 0);

  // --- caption strip ---
  const y0 = mapH;
  const g = ctx.createLinearGradient(0, y0, 0, imgH);
  g.addColorStop(0, COLOR.nightRaised);
  g.addColorStop(1, COLOR.night);
  ctx.fillStyle = g;
  ctx.fillRect(0, y0, IMG_W, CAPTION_H);
  ctx.fillStyle = COLOR.oldGold;
  ctx.fillRect(0, y0, IMG_W, 3);
  ctx.fillStyle = "rgba(0,0,0,.6)";
  ctx.fillRect(0, y0 + 3, IMG_W, 1);
  ctx.fillStyle = gold(0.25);
  ctx.fillRect(0, y0 + 7, IMG_W, 1);
  const cy = y0 + CAPTION_H / 2 + 3;

  // Emblem + title
  if (hasIcon("brand")) drawIcon(ctx, "brand", 64, cy, 56, EMBLEM);

  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = COLOR.oldGoldBright;
  spaced(ctx, 2);
  let titlePx = 36;
  for (; titlePx > 24; titlePx--) {
    ctx.font = `${titlePx}px ${SERIF}`;
    if (ctx.measureText(words.title).width <= TITLE_MAX_W) break;
  }
  ctx.font = `${titlePx}px ${SERIF}`;
  ctx.fillText(words.title, 112, cy + 2);
  spaced(ctx, 0);
  ctx.fillStyle = COLOR.boneDim;
  ctx.font = `italic 17px ${FONT.text}`;
  ctx.fillText(words.tagline, 114, cy + 28);

  // Lens + legend ramp
  const mx = 640;
  const lens = info.lens;
  const iconOk = (id) => id && hasIcon(id);
  const lensIcon = lens ? (iconOk(lens.icon) ? lens.icon : null) : "terrain";
  if (lensIcon) drawIcon(ctx, lensIcon, mx + 20, cy - 16, 40, { shadow: true });
  ctx.fillStyle = COLOR.oldGoldBright;
  ctx.font = `24px ${SERIF}`;
  spaced(ctx, 1.5);
  ctx.fillText((lens ? lens.name : "Terrain").toUpperCase() + (lens ? " LENS" : ""), mx + 50, cy - 8);
  spaced(ctx, 0);
  if (lens?.ramp?.length) {
    const rx = mx + 50, ry = cy + 4, rw = 330, rh = 12;
    const rg = ctx.createLinearGradient(rx, 0, rx + rw, 0);
    lens.ramp.forEach((c, i) => rg.addColorStop(i / (lens.ramp.length - 1), c));
    ctx.fillStyle = "rgba(0,0,0,.6)";
    ctx.fillRect(rx - 1, ry - 1, rw + 2, rh + 2);
    ctx.fillStyle = rg;
    ctx.fillRect(rx, ry, rw, rh);
    ctx.font = `14px ${SANS}`;
    ctx.fillStyle = COLOR.bone;
    ctx.textAlign = "left";
    ctx.fillText("≤ " + info.formatValue(lens, 0), rx, ry + rh + 18);
    ctx.textAlign = "right";
    ctx.fillText("≥ " + info.formatValue(lens, 1), rx + rw, ry + rh + 18);
    ctx.textAlign = "left";
  } else {
    ctx.font = `15px ${SANS}`;
    ctx.fillStyle = COLOR.boneDim;
    ctx.fillText("Land cover, relief, rivers and resources", mx + 50, cy + 16);
  }

  // Selection, credits, site
  const rx = IMG_W - 44;
  ctx.textAlign = "right";
  const sel = info.selection;
  if (sel?.name) {
    ctx.font = `13px ${SANS}`;
    ctx.fillStyle = COLOR.boneDim;
    spaced(ctx, 2);
    ctx.fillText(sel.kind === "state" ? "STATE" : "CITY", rx, cy - 30);
    spaced(ctx, 0);
    ctx.font = `24px ${SERIF}`;
    ctx.fillStyle = COLOR.bone;
    ctx.fillText(fit(ctx, sel.name, 460), rx, cy - 6);
  }
  ctx.font = `14px ${SANS}`;
  ctx.fillStyle = COLOR.boneDim;
  ctx.fillText(CREDIT, rx, cy + 20);
  ctx.font = `17px ${SERIF}`;
  ctx.fillStyle = COLOR.oldGold;
  spaced(ctx, 1);
  ctx.fillText(siteLabel(), rx, cy + 42);
  spaced(ctx, 0);
  ctx.textAlign = "left";

  // Thin gold frame around the whole picture
  ctx.strokeStyle = css(parseHex(COLOR.oldGold), 0.85);
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, IMG_W - 2, imgH - 2);
  return cv;
}

function fit(ctx, text, maxW) {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 3 && ctx.measureText(t + "…").width > maxW) t = t.slice(0, -1);
  return t + "…";
}

/**
 * opts: {button, getInfo() → composeImage info, fileName() → string, onToast(msg)}
 */
export function initShare(opts) {
  const btn = opts.button;
  const pop = document.getElementById("share-pop");
  if (!btn || !pop) return { close() {}, get isOpen() { return false; } };
  let restore = null;

  pop.innerHTML = `
    <div class="sp-title">Share this view</div>
    <button class="sp-item" data-act="copy">${icon("share", "🔗", { size: 16 })}<span>Copy link</span></button>
    <button class="sp-item" data-act="image">${icon("terrain", "🖼️", { size: 16 })}<span>Download image <span class="muted">1600×900 PNG</span></span></button>
    <div class="sp-status" role="status" aria-live="polite"></div>
    <input class="sp-url" type="text" readonly hidden aria-label="Link to this view">`;
  const status = pop.querySelector(".sp-status");
  const urlBox = pop.querySelector(".sp-url");

  function position() {
    const r = btn.getBoundingClientRect();
    const w = pop.offsetWidth || 250;
    pop.style.top = r.bottom + 8 + "px";
    pop.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.right - w)) + "px";
  }
  function open() {
    restore = document.activeElement;
    status.textContent = "";
    urlBox.hidden = true;
    pop.hidden = false;
    btn.setAttribute("aria-expanded", "true");
    position();
    pop.querySelector(".sp-item")?.focus();
  }
  function close(restoreFocus = true) {
    if (pop.hidden) return;
    pop.hidden = true;
    btn.setAttribute("aria-expanded", "false");
    if (restoreFocus && restore && document.contains(restore)) restore.focus();
  }
  btn.addEventListener("click", () => (pop.hidden ? open() : close()));
  document.addEventListener("pointerdown", (e) => {
    if (!pop.hidden && !pop.contains(e.target) && !btn.contains(e.target)) close(false);
  });
  window.addEventListener("resize", () => !pop.hidden && position());

  pop.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    if (b.dataset.act === "copy") {
      opts.beforeCopy?.();
      const link = location.href;
      if (await copyText(link)) {
        status.textContent = "Link copied to the clipboard";
        opts.onToast?.("Link copied");
      } else {
        status.textContent = "Copy this link:";
        urlBox.hidden = false;
        urlBox.value = link;
        urlBox.focus();
        urlBox.select();
      }
    } else if (b.dataset.act === "image") {
      status.textContent = "Drawing the map…";
      await new Promise((r) => setTimeout(r, 30)); // let the status paint
      try {
        await fontsReady({ faces: SHARE_FACES });
        const cv = composeImage(opts.getInfo());
        const blob = await new Promise((r) => cv.toBlob(r, "image/png"));
        if (!blob) throw new Error("toBlob failed");
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = opts.fileName();
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        status.textContent = `Saved ${a.download}`;
      } catch (err) {
        console.warn(err);
        status.textContent = "Could not create the image in this browser.";
      }
    }
  });

  return {
    open,
    close,
    get isOpen() { return !pop.hidden; },
  };
}
