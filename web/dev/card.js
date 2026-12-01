// Renders the social card (1200x630) and the tab icon (180x180) from the live map. Open dev/card.html over HTTP, or
// let dev/card.mjs run it in headless Chrome. The site is loaded in a frame; its own share composer draws the card.
import { CARD } from "./card.lib.js";
import { COLOR, fontsReady } from "../js/theme.js";
import { SHARE_FACES, composeImage } from "../js/app/share.js";
import { drawIcon, hasIcon } from "../js/icons.js";

const EAGER_DATA = ["infrastructure", "military", "wonders", "trade"]; // main.js's own list
const TIMEOUT_MS = 40000;
// The tab icon is the glyph alone, filling the square: a medallion turns to a ring around a speck at 16 px.
const TAB_ICON = { medallion: false, shadow: false, color: COLOR.oldGoldBright };

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
// Two animation frames. A page nobody is looking at may never get one (headless Chrome under a virtual time budget),
// so each frame is also given a short timer to fall back on.
const frames = async (n) => {
  for (let i = 0; i < n; i++) await Promise.race([new Promise((resolve) => requestAnimationFrame(resolve)), sleep(50)]);
};

/** Poll until ready() answers true, or fail once the clock passed `deadline`. */
async function until(ready, what, deadline) {
  while (!ready()) {
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${what}`);
    await sleep(25);
  }
}

async function draw() {
  const deadline = Date.now() + TIMEOUT_MS;
  const frame = document.getElementById("site");
  const loaded = new Promise((resolve) => { frame.onload = resolve; });
  frame.src = `../index.html${location.hash}`;
  let timer;
  const late = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("the site did not load")), TIMEOUT_MS); });
  try {
    await Promise.race([loaded, late]);
  } finally {
    clearTimeout(timer); // the losing arm must not reject, unhandled, 40 s after a good load
  }
  await until(() => frame.contentWindow.__app?.extensions, "the site's extensions", deadline);
  const app = frame.contentWindow.__app;

  await Promise.all([...EAGER_DATA.map((name) => app.loadData(name)), fontsReady(), fontsReady({ faces: SHARE_FACES })]);
  await frames(2);

  const composed = composeImage(app.shareInfo(), { height: CARD.composeH });
  const card = document.getElementById("card");
  card.width = CARD.w;
  card.height = CARD.h;
  const ctx = card.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(composed, 0, 0, CARD.w, CARD.h);
  card.style.display = "block";
  document.getElementById("og").textContent = card.toDataURL("image/png");

  if (hasIcon("brand")) {
    const icon = document.getElementById("icon-preview");
    icon.width = CARD.icon;
    icon.height = CARD.icon;
    const ictx = icon.getContext("2d");
    ictx.fillStyle = COLOR.night;
    ictx.fillRect(0, 0, CARD.icon, CARD.icon);
    drawIcon(ictx, "brand", CARD.icon / 2, CARD.icon / 2, 176, TAB_ICON);
    icon.style.display = "block";
    document.getElementById("icon").textContent = icon.toDataURL("image/png");
  }
}

try {
  await draw();
} catch (err) {
  const out = document.createElement("output");
  out.id = "error";
  out.textContent = String(err?.stack || err);
  document.body.appendChild(out);
} finally {
  document.body.dataset.done = "1";
}
