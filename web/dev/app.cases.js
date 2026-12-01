// App test cases: the whole site in a frame (dev/apptest.html), driven through window.__app and the DOM. These
// cover what the pure self-test (lore.cases.js) cannot: what each screen shows after the Names switch, the
// address-bar keys, and the realm and lens rules of the real tongue.
// Each case is [name, async fn(assert, {open})]; open(hash) loads a fresh copy of the site and resolves {app, win, doc}.
import { hasIcon } from "../js/icons.js";
import { COLOR, contrast } from "../js/theme.js";
import { STATE_PALETTE, parseHex } from "../js/color.js";
import { badgeHtml, districtsHtml } from "../js/ext/cityView/districts.js";
import { render as renderCityView } from "../js/ext/cityView/screen.js";

const NYC = "35620"; // New York: Fornost Erain in the legend tongue
const PHILLY = "37980"; // Philadelphia: Michel Delving
const INDY = "26900"; // Indianapolis: Bree
const DC = "47900"; // Washington: Minas Tirith, the national capital

// The pictographs the chrome once set as text (Ruling 2), and the emoji the City View once gave rent burden.
const PICTOGRAPHS = ["★", "▲", "▼", "✕", "⚖", "◆"];
const pictographs = (el) => PICTOGRAPHS.filter((c) => el.textContent.includes(c));

// A computed CSS colour as [r, g, b, alpha], channels 0-255: rgb(), rgba() or color(srgb …), as Chrome reports them.
function rgbOf(s) {
  let m = /rgba?\(([^)]*)\)/.exec(s || "");
  if (m) { const v = m[1].split(/[\s,/]+/).filter(Boolean).map(Number); return [v[0], v[1], v[2], v[3] ?? 1]; }
  m = /color\(srgb ([^)]*)\)/.exec(s || "");
  if (m) { const v = m[1].split(/[\s/]+/).filter(Boolean).map(Number); return [v[0] * 255, v[1] * 255, v[2] * 255, v[3] ?? 1]; }
  return null;
}
// Every colour stop of a computed background-image, in order.
const stopsOf = (s) => (String(s).match(/rgba?\([^)]*\)|color\(srgb [^)]*\)/g) || []).map(rgbOf);
const hexOf = (c) => `#${c.slice(0, 3).map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("")}`;
// `top` painted over `under` ([r, g, b, alpha] over an opaque colour).
const over = (top, under) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3])).concat(1);
/** What falls short: `ink` under `min`:1 on any stop of `ground` (a ground it cannot judge counts as short too). */
function short(ink, ground, min, what) {
  if (!ink || !ground.length || ground.some((s) => !s)) return [`${what}: no colours to judge (${JSON.stringify([ink, ground])})`];
  return ground.flatMap((s) => {
    if (s[3] < 1) return [`${what}: a translucent ground ${hexOf(s)}`];
    const r = contrast(hexOf(ink), hexOf(s));
    return r < min ? [`${what}: ${hexOf(ink)} on ${hexOf(s)} is ${r.toFixed(2)}:1`] : [];
  });
}

async function until(fn, what, ms = 10000) {
  const t0 = performance.now();
  for (;;) {
    let v = null;
    try { v = fn(); } catch { v = null; }
    if (v) return v;
    if (performance.now() - t0 > ms) throw new Error(`timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 30));
  }
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const text = (doc, sel) => doc.querySelector(sel)?.textContent.trim() ?? "";
const stateIdx = (app, abbr) => app.w.raw.states.findIndex((s) => s.abbr === abbr);
// The Names button, used the way a person uses it: focus it, press it.
function pressNames(doc) {
  const b = doc.getElementById("btn-names");
  b.focus();
  b.click();
}
const advisorUp = (app, doc) => app.mode === "advisor" && app.advisors.data() && doc.querySelector(".adv-body") && !doc.querySelector(".adv-loading");
// Every string `icon` field anywhere in a data file.
function iconFields(o, out = []) {
  if (Array.isArray(o)) for (const v of o) iconFields(v, out);
  else if (o && typeof o === "object") {
    for (const [k, v] of Object.entries(o)) {
      if (k === "icon" && typeof v === "string") out.push(v);
      else iconFields(v, out);
    }
  }
  return out;
}

export const cases = [
  // --- Launch
  ["help: About and credits opens in the dialog and goes back", async (assert, { open }) => {
    const { DISCLAIMER } = await import("../js/app/credits.js");
    const sources = await (await fetch("../data/sources.json")).json();
    const { app, doc } = await open("");
    app.help.open();
    const shown = (sel) => !doc.querySelector(sel).hidden;
    assert(shown(".help-cols") && !shown(".help-about"), "starts on the controls");
    doc.querySelector(".help-about-btn").click();
    assert(shown(".help-about") && !shown(".help-cols"), "About replaces the controls");
    const body = doc.querySelector(".help-about").textContent.replace(/\s+/g, " ");
    for (const p of new Set(sources.map((x) => x.publisher).filter(Boolean))) assert(body.includes(p), `lists ${p}`);
    for (const part of ["Andrej Karpathy", DISCLAIMER, "Association of Religion Data Archives", "SIL Open Font License"]) {
      assert(body.includes(part), `says ${part}`);
    }
    assert(doc.activeElement === doc.getElementById("help-about-title"), "focus is on the About heading");
    assert.equal(doc.querySelector(".help-card").getAttribute("aria-labelledby"), "help-about-title");
    doc.querySelector(".help-back").click();
    assert(shown(".help-cols") && !shown(".help-about"), "back to the controls");
    assert(doc.activeElement === doc.querySelector(".help-about-btn"), "focus returns to the About button");
    assert.equal(doc.querySelector(".help-card").getAttribute("aria-labelledby"), "help-title");
    doc.querySelector(".help-about-btn").click();
    app.help.close();
    app.help.open();
    assert(shown(".help-cols") && !shown(".help-about"), "open() starts on the controls");
  }],

  ["share image: this edition's name, address, palette and lettering", async (assert) => {
    const { composeImage, CAPTION, TITLE_MAX_W } = await import("../js/app/share.js");
    const { siteHost } = await import("../js/site.js");
    const { COLOR, FONT } = await import("../js/theme.js");
    const proto = CanvasRenderingContext2D.prototype;
    const original = { fillText: proto.fillText, fillRect: proto.fillRect, strokeRect: proto.strokeRect };
    const palette = new Set(Object.values(COLOR).map((hex) => hex.slice(1).toLowerCase()));
    palette.add("000000");
    // "#rrggbb" or "rgba(r, g, b, a)" as the browser reads a colour back -> "rrggbb"; null for a gradient.
    const rgb = (v) => {
      if (typeof v !== "string") return null;
      const m = /^#([0-9a-f]{6})$/i.exec(v);
      if (m) return m[1].toLowerCase();
      const c = /^rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)/.exec(v);
      return c ? c.slice(1, 4).map((n) => Number(n).toString(16).padStart(2, "0")).join("") : v;
    };
    const drawn = [];
    const strokes = [];
    proto.fillText = function (text, ...rest) {
      drawn.push({ text: String(text), font: this.font, fill: rgb(this.fillStyle), width: this.measureText(String(text)).width });
      return original.fillText.call(this, text, ...rest);
    };
    proto.fillRect = function (...args) {
      drawn.push({ text: null, font: this.font, fill: rgb(this.fillStyle) });
      return original.fillRect.apply(this, args);
    };
    proto.strokeRect = function (...args) {
      strokes.push(rgb(this.strokeStyle));
      return original.strokeRect.apply(this, args);
    };
    const family = /^\s*["']?([^,"']+)/.exec(FONT.text)[1].trim();
    try {
      for (const tongue of ["legend", "real"]) {
        drawn.length = 0;
        strokes.length = 0;
        composeImage({ renderMap: () => false, lens: null, formatValue: () => "", selection: { kind: "city", name: "Springfield" }, tongue });
        const texts = drawn.filter((d) => d.text !== null);
        const find = (t) => texts.find((d) => d.text === t);
        for (const t of [CAPTION[tongue].title, CAPTION[tongue].tagline, "Springfield", siteHost()]) assert(find(t), `${tongue}: draws "${t}"`);
        assert(!texts.some((d) => /usaciv|karpathy|civ-usa/i.test(d.text)), `${tongue}: no upstream name or address`);
        const tag = find(CAPTION[tongue].tagline);
        assert(tag && tag.font.startsWith("italic") && tag.font.includes(family), `${tongue}: the tagline is italic ${family} (${tag?.font})`);
        const title = find(CAPTION[tongue].title);
        assert(title && title.width <= TITLE_MAX_W, `${tongue}: the title fits ${TITLE_MAX_W}px (${title?.width})`);
        for (const c of [...drawn.map((d) => d.fill), ...strokes]) {
          if (c === null) continue;
          assert(palette.has(c), `${tongue}: ${c} is a palette colour or black`);
        }
      }
    } finally {
      Object.assign(proto, original);
    }
  }],

  ["share image: the tagline's italic face loads", async (assert, { open }) => {
    const { SHARE_FACES } = await import("../js/app/share.js");
    const { fontsReady } = await import("../js/theme.js");
    const { doc } = await open("");
    const { failed } = await fontsReady({ fonts: doc.fonts, faces: SHARE_FACES });
    assert.equal(JSON.stringify(failed), "[]");
  }],

  ["help: Tab and Shift+Tab stay in the dialog and reach every control", async (assert, { open }) => {
    const { SITE } = await import("../js/site.js");
    const { app, win, doc } = await open("");
    const visible = () => [...doc.querySelectorAll(".help-card a[href], .help-card button")].filter((el) => !el.closest("[hidden]"));
    const press = (shiftKey) => doc.activeElement.dispatchEvent(new win.KeyboardEvent("keydown", { key: "Tab", shiftKey, bubbles: true, cancelable: true }));
    const walk = (what) => {
      const els = visible();
      assert(els.length > 2, `${what}: some controls`);
      assert(doc.activeElement === els[0], `${what}: starts on the first control`);
      const seen = [els[0]];
      for (let i = 1; i < els.length; i++) { press(false); seen.push(doc.activeElement); }
      assert(els.every((el, i) => seen[i] === el), `${what}: Tab reaches each control once, in order`);
      press(false);
      assert(doc.activeElement === els[0], `${what}: the last Tab wraps to the first`);
      press(true);
      assert(doc.activeElement === els[els.length - 1], `${what}: Shift+Tab from the first goes to the last`);
      return els;
    };
    app.help.open();
    const hrefs = (els) => els.map((el) => el.getAttribute("href"));
    const controls = walk("controls");
    assert(hrefs(controls).includes(SITE.source) && hrefs(controls).includes(SITE.upstream), "the source and usaciv are linked");
    doc.querySelector(".help-about-btn").click();
    doc.activeElement.blur();
    visible()[0].focus();
    walk("about");
  }],

  ["help: the About view fits a phone", async (assert, { open }) => {
    const { app, win, doc } = await open("");
    const frame = win.frameElement;
    try {
      frame.style.width = "375px";
      await until(() => win.innerWidth === 375, "a 375px frame");
      app.help.open();
      doc.querySelector(".help-about-btn").click();
      await wait(100);
      const card = doc.querySelector(".help-card");
      assert(card.scrollWidth <= card.clientWidth, `no sideways scroll (${card.scrollWidth} > ${card.clientWidth})`);
    } finally {
      frame.style.width = "";
    }
  }],

  ["address bar: names, realm and unknown values", async (assert, { open }) => {
    let { app, win, doc } = await open("names=real");
    assert.equal(app.lore.tongue, "real");
    ({ app, doc } = await open("realm=gondor"));
    assert.equal(app.state.selectedRealm, "gondor");
    assert.equal(text(doc, "#city-panel .cp-name"), "Gondor");
    ({ app } = await open("realm=gondor&names=real"));
    assert.equal(app.state.selectedRealm, null, "no realms in the real tongue");
    ({ app, win } = await open("names=bogus&age=zz&realm=nowhere"));
    assert.equal([app.lore.tongue, app.lore.age, app.state.selectedRealm], ["legend", "ta", null]);
    app.lore.setTongue("real");
    app.url.flush();
    assert(win.location.hash.includes("names=real"), `the app writes names=real (${win.location.hash})`);
  }],

  ["#state= takes the real state name in either tongue", async (assert, { open }) => {
    for (const hash of ["state=Texas", "names=real&state=Texas", "state=Rohan", "state=TX", "state=48"]) {
      const { app } = await open(hash);
      assert.equal(app.state.selectedState, stateIdx(app, "TX"), hash);
    }
  }],

  ["names switch: reports are built again", async (assert, { open }) => {
    const { app, doc } = await open("");
    const top = () => app.reports.build("population").boards.modes[0].metros.slice(0, 3).map((r) => r.name);
    assert(top().includes("Fornost Erain"), `legend report: ${top()}`);
    pressNames(doc);
    assert(top().includes("New York") && !top().includes("Fornost Erain"), `real report: ${top()}`);
  }],

  ["names switch: an open panel beside an advisor shows the new names", async (assert, { open }) => {
    const { app, doc } = await open("advisor=economy");
    await until(() => advisorUp(app, doc), "the Economy advisor");
    app.selectCity(NYC, { fly: false });
    await until(() => text(doc, "#city-panel .cp-name") === "Fornost Erain", "the quick panel in the legend tongue");
    pressNames(doc);
    await until(() => text(doc, "#city-panel .cp-name") === "New York", `the panel in real names (it says "${text(doc, "#city-panel .cp-name")}")`, 3000);
  }],

  ["names switch: the advisors show the new names", async (assert, { open }) => {
    const { app, doc } = await open("advisor=economy");
    await until(() => advisorUp(app, doc), "the Economy advisor");
    const row = () => app.advisors.data()?.levels.metros.byKey.get(NYC)?.name;
    assert.equal(row(), "Fornost Erain");
    assert(text(doc, ".adv-main").includes("Fornost Erain"), "the legend name is in the dock");
    pressNames(doc);
    await until(() => row() === "New York" && advisorUp(app, doc), `the advisor's rows in real names (row says "${row()}")`, 5000);
    assert(!text(doc, ".adv-main").includes("Fornost Erain"), "no legend name left in the dock");
    assert.equal(app.mode, "advisor");
  }],

  ["names switch: the City View keeps its city, camera and focus", async (assert, { open }) => {
    const { app, doc } = await open(`city=${NYC}&view=city`);
    await until(() => app.mode === "city" && app.cityView.city?.id === NYC, "the City View");
    app.cityView.open(app.cityById.get(PHILLY)); // switch city inside the view, as a banner click does
    await until(() => app.cityView.city?.id === PHILLY, "Philadelphia");
    await wait(100);
    // Where the camera is going (a hidden page draws no frames, so a flight may never land while this runs).
    const aim = () => (app.cam.flight ? [app.cam.flight.x1, app.cam.flight.y1, app.cam.flight.s1] : [app.cam.x, app.cam.y, app.cam.scale]);
    const before = aim();
    pressNames(doc);
    await wait(400);
    assert.equal(app.mode, "city");
    assert.equal(app.cityView.city?.id, PHILLY, "still Philadelphia");
    assert.equal(text(doc, ".cv-dock .cv-name"), "Philadelphia");
    assert.equal(aim(), before, "the camera keeps its course");
    assert.equal(doc.activeElement?.id, "btn-names", "focus stays on the Names button");
  }],

  ["a frame that arrives late leaves focus where it was put", async (assert, { open }) => {
    const { app, win, doc } = await open(`city=${NYC}&view=city`);
    await until(() => app.mode === "city" && app.cityView.city?.id === NYC, "the City View");
    // Hold animation frames back, as a hidden or busy page does, and run them when the case says.
    const held = [];
    const raf = win.requestAnimationFrame;
    win.requestAnimationFrame = (cb) => held.push(cb) + 1e9;
    const release = () => { for (const cb of held.splice(0)) cb(win.performance.now()); };
    try {
      app.cityView.open(app.cityById.get(PHILLY));
      await until(() => app.cityView.city?.id === PHILLY, "Philadelphia");
      release();
      assert(doc.activeElement?.classList.contains("cv-name"), "with nothing else focused, the new city's name takes focus");
      app.cityView.open(app.cityById.get(INDY));
      await until(() => app.cityView.city?.id === INDY, "Indianapolis");
      pressNames(doc);
      release();
      assert.equal(doc.activeElement?.id, "btn-names", "the late frame must not take focus off the Names button");
    } finally {
      win.requestAnimationFrame = raf;
    }
  }],

  ["the City View says why a city has its name", async (assert, { open }) => {
    let { app, doc } = await open(`city=${INDY}&view=city`);
    await until(() => app.mode === "city" && doc.querySelector(".cv-dock .cv-name"), "the City View");
    assert.equal(text(doc, ".cv-dock .cv-name"), "Bree");
    assert(text(doc, ".cv-dock .lore-card").includes("crossroads"), `the reason (${text(doc, ".cv-dock .lore-card")})`);
    const chip = doc.querySelector('.cv-dock [data-realm="arnor"]');
    assert(chip, "a realm chip for Arnor");
    chip.click();
    await until(() => app.state.selectedRealm === "arnor" && app.mode == null, "the realm of Arnor, City View closed");
    ({ app, doc } = await open(`city=${INDY}&view=city&names=real`));
    await until(() => app.mode === "city" && doc.querySelector(".cv-dock .cv-name"), "the City View in real names");
    assert.equal(text(doc, ".cv-dock .cv-name"), "Indianapolis");
    assert.equal(doc.querySelector(".cv-dock .lore-card, .cv-dock [data-realm]"), null, "no lore in the real tongue");
  }],

  ["real names: the Realms lens cannot be reached", async (assert, { open }) => {
    let { app, win, doc } = await open("");
    app.setLens("realms");
    assert.equal(app.state.lens?.id, "realms", "the legend tongue has it");
    app.lensDock.remember("realms");
    app.setLens(null);
    pressNames(doc);
    assert.equal(doc.querySelector('#lens-quick [data-id="realms"]'), null, "not in the quick row");
    app.setLens("realms");
    assert.equal(app.state.lens, null, "setLens refuses it");
    for (let k = 0; k < 25; k++) {
      win.dispatchEvent(new win.KeyboardEvent("keydown", { key: "l", shiftKey: k % 2 === 1 }));
      assert(app.state.lens?.id !== "realms", "the L key never lands on it");
    }
    app.lensDock.openPicker();
    assert.equal(doc.querySelector('#lens-picker [data-id="realms"]'), null, "not in the picker");
    app.lensDock.closePicker();
    app.pedia.open("Lenses");
    assert(!text(doc, "#pedia-body").includes("Realms"), "not in the Almanac");
    app.pedia.close();
    ({ app, win } = await open("names=real"));
    win.location.hash = "lens=realms&names=real";
    await wait(150);
    assert.equal(app.state.lens, null, "a lens=realms link is refused in the real tongue");
  }],

  ["a realm leaves other highlights alone", async (assert, { open }) => {
    const { app } = await open("realm=gondor");
    assert.equal(app.state.selectedRealm, "gondor");
    const mine = { cells: new Set([0]) }; // as an extension sets one
    app.setHighlight(mine);
    app.selectCity(NYC, { fly: false });
    assert.equal(app.state.selectedRealm, null);
    assert(app.state.highlight === mine, "selecting a city must not wipe another's highlight");
  }],

  ["the canvas faces are loaded before the first draw", async (assert, { open }) => {
    const { app, doc } = await open("");
    assert.equal(JSON.stringify(app.fonts.failed), "[]", "no canvas face failed");
    assert(app.fonts.loaded.length > 0, "fontsReady reported its faces");
    assert(doc.fonts.check('16px "IM Fell English SC"'), "IM Fell English SC is loaded");
  }],

  ["every icon id the data names has a drawing", async (assert, { open }) => {
    const { app } = await open("");
    const data = { nation: app.data.nation, lenses: app.data.lenses, resources: app.data.resources, districts: await app.loadData("districts") };
    const missing = [];
    for (const [name, file] of Object.entries(data)) {
      const ids = iconFields(file);
      assert(ids.length > 0, `the ${name} data names icons`);
      missing.push(...ids.filter((id) => !hasIcon(id)).map((id) => `${name}: ${id}`));
    }
    assert.equal(missing, []);
  }],

  ["every realm device has a glyph", async (assert, { open }) => {
    const { app } = await open("");
    const realms = app.lore.realms;
    assert(realms.length > 0, "the legendarium names realms");
    const missing = realms.filter((r) => !hasIcon(`device-${r.device}`)).map((r) => `${r.id}: device-${r.device}`);
    assert(realms.every((r) => hasIcon(`device-${r.device}`)), `no glyph for ${missing.join(", ")}`);
  }],

  ["the wordmark in both tongues", async (assert, { open }) => {
    let { doc } = await open("");
    assert.equal(text(doc, ".brand"), "The Reunited States");
    assert(doc.querySelector(".brand svg"), "the brand holds the emblem");
    ({ doc } = await open("names=real"));
    assert.equal(text(doc, ".brand"), "United States");
    assert(doc.querySelector(".brand svg"), "the emblem stays in the real tongue");
  }],

  ["the city-type badge reads on every district colour", async (assert, { open }) => {
    // Every badge the data can give (one per district in the catalog, a district the catalog lacks, and Diversified),
    // drawn by the City View's own badgeHtml under its own stylesheet: its text needs 4.5:1 on every stop of its ground
    // and its glyph 3:1 (WCAG 1.4.11) on its disc there. The Districts lead's label of the same type, set in the
    // district's colour on the dock, needs 4.5:1 on the dock's night and raised night.
    const { app, win, doc } = await open(`city=${DC}&view=city`);
    const slot = await until(() => app.mode === "city" && doc.querySelector(".cv-dock [data-ctype] .cv-type") && doc.querySelector(".cv-dock [data-ctype]"),
      "the City View with its badge", 20000);
    const ddata = await app.loadData("districts");
    const badges = [...ddata.catalog.map((c) => ({ district: c.id, label: c.name })), { district: "unlisted", label: "Unlisted" }, null];
    const lead = doc.createElement("div");
    doc.querySelector(".cv-dock").appendChild(lead);
    const style = (el) => win.getComputedStyle(el);
    const dock = [parseHex(COLOR.nightRaised), parseHex(COLOR.night)].map((c) => [...c, 1]);
    const faint = [];
    for (const badge of badges) {
      const what = badge?.label ?? "Diversified";
      const data = { ...ddata, cities: { X: badge ? { badge: { ...badge, text: "" }, emp: 1000, avg_pay: 50000 } : { emp: 1000, avg_pay: 50000 } } };
      slot.innerHTML = badgeHtml({ city: { id: "X" } }, data);
      const el = slot.querySelector(".cv-type"), ic = el.querySelector(".cv-type-ic");
      const ground = stopsOf(style(el).backgroundImage);
      faint.push(...short(rgbOf(style(el).color), ground, 4.5, `${what} badge`));
      const disc = rgbOf(style(ic).backgroundColor);
      faint.push(...short(rgbOf(style(ic).color), disc ? ground.map((s) => s && over(disc, s)) : ground, 3, `${what} badge's glyph`));
      lead.innerHTML = districtsHtml({ city: { id: "X", name: "X" } }, data, null);
      const label = lead.querySelector(".cv-type-l");
      if (label) faint.push(...short(rgbOf(style(label).color), dock, 4.5, `${what} label`));
    }
    assert.equal(faint, []);
  }],

  ["the City View crest's figure reads on every realm and state colour", async (assert, { open }) => {
    // The crest behind the population figure takes the city's colour: its realm's in the legend tongue, its state's from
    // usaciv's palette in the real one, or the gold the model falls back to. Each is drawn by the City View's own render()
    // under its own stylesheet, into a dock of its own off screen; the figure needs 4.5:1 on every stop of the crest.
    const { app, win, doc } = await open(`city=${DC}&view=city`);
    await until(() => app.mode === "city" && app.cityView.model && doc.querySelector(".cv-dock .cv-crest"), "the City View", 20000);
    const m = app.cityView.model;
    const host = doc.createElement("div");
    host.style.cssText = "position: fixed; left: -3000px; top: 0; width: 440px; height: 600px; overflow: auto";
    doc.body.appendChild(host);
    const quiet = { onClose() {}, onState() {}, onRealm() {}, onPeer() {}, onSite() {}, onSiteHover() {}, onPedia() {}, loadCounties: () => null, loadData: () => null };
    const colours = [...app.lore.realms.map((r) => [r.name, parseHex(r.colors[0])]), ...STATE_PALETTE.map((c, k) => [`state colour ${k + 1}`, c]), ["no state", [201, 164, 92]]];
    const faint = [];
    try {
      for (const [what, rgb] of colours) {
        renderCityView(host, { ...m, stateRGB: rgb }, quiet);
        const crest = host.querySelector(".cv-crest");
        faint.push(...short(rgbOf(win.getComputedStyle(crest.querySelector("span")).color), stopsOf(win.getComputedStyle(crest, "::before").backgroundImage), 4.5, what));
      }
    } finally {
      host.remove();
    }
    assert.equal(faint, []);
  }],

  ["the Names switch and the Almanac draw different glyphs", async (assert, { open }) => {
    // Both labels hide on phones and laptops, so the glyphs alone must tell the two buttons apart.
    const { doc } = await open("");
    const strokes = (id) => [...doc.querySelectorAll(`#${id} svg path`)].map((p) => p.getAttribute("d"));
    const names = strokes("btn-names"), pedia = strokes("btn-pedia");
    assert(names.length && pedia.length, "both buttons draw a glyph");
    assert.equal(names.filter((d) => pedia.includes(d)), [], "the Names switch shares no stroke with the Almanac's book");
  }],

  ["the top bar fits a phone", async (assert, { open }) => {
    const { win, doc } = await open("", { width: 375 });
    const right = doc.querySelector(".tb-buttons").getBoundingClientRect().right;
    assert(right <= 375, `the buttons end at ${right}`);
    const input = doc.getElementById("search-input");
    assert(input.getBoundingClientRect().width > 0, "the search input is visible");
    assert.equal(win.getComputedStyle(doc.querySelector(".brand-text")).display, "none");
    assert(doc.querySelector(".brand").getAttribute("aria-label"), "the name moves to the brand's label");
  }],

  ["no fallback emoji in the chrome", async (assert, { open }) => {
    const none = (doc, what) => assert.equal(doc.querySelectorAll(".emoji").length, 0, `${what} shows no fallback emoji`);
    let { doc } = await open(`city=${NYC}`);
    await until(() => doc.querySelector("#city-panel .cp-name"), "the city panel");
    none(doc, "a city panel");
    ({ doc } = await open("state=Texas"));
    await until(() => doc.querySelector("#city-panel .cp-name"), "the state panel");
    none(doc, "a state panel");
    doc.querySelector(".lens-more").click();
    await wait(100);
    none(doc, "the lens picker");
    doc.getElementById("btn-pedia").click();
    await until(() => doc.querySelector("#pedia-body h2"), "the Almanac");
    none(doc, "the Almanac");
  }],

  ["no usaciv glyph in the City View or the Advisors", async (assert, { open }) => {
    // Washington: the national capital, with a growth figure; its citizens and districts arrive with their files.
    const { app, doc } = await open(`city=${DC}&view=city`);
    const dock = await until(() => app.mode === "city" && doc.querySelector(".cv-dock .cv-cz-legend") && doc.querySelector(".cv-dock .cv-schematic") && doc.querySelector(".cv-dock"),
      "the City View of Washington, with its citizens and districts", 20000);
    assert.equal(doc.querySelectorAll(".emoji").length, 0, "the City View shows no fallback emoji");
    assert.equal(pictographs(dock), [], "no pictograph in the City View's text");
    assert(dock.querySelector('.cv-name svg[aria-label="National capital"]'), "the capital wears the panels' mark");
    // An Advisor with a sorted table, filtered to a state so that its filter chip shows.
    app.advisors.open("energy");
    await until(() => app.advisors.current === "energy" && advisorUp(app, doc), "the Energy advisor", 20000);
    doc.querySelector('.adv-srow[data-key="TX"]').click();
    const chip = await until(() => doc.querySelector(".adv-fchip"), "the state filter's chip");
    const root = doc.querySelector(".adv-root");
    assert.equal(doc.querySelectorAll(".emoji").length, 0, "the Advisors show no fallback emoji");
    assert.equal(pictographs(root), [], "no pictograph in the Advisors' text");
    const clear = chip.querySelector("button");
    assert(clear.querySelector("svg"), "the chip's button draws the close glyph");
    assert.equal(clear.getAttribute("aria-label"), "Clear the state filter");
    clear.click();
    assert.equal(doc.querySelector(".adv-fchip"), null, "the chip's button still clears the filter");
    const sorted = () => root.querySelector('.adv-thead [aria-sort="descending"], .adv-thead [aria-sort="ascending"]');
    assert(sorted()?.querySelector(".arr svg.icon-delta-down"), "a column sorted downward wears the down mark");
    sorted().querySelector("button").click();
    assert(sorted()?.getAttribute("aria-sort") === "ascending" && sorted().querySelector(".arr svg.icon-delta-up"), "sorted again, it turns upward and wears the up mark");
    assert(doc.querySelector("#btn-advisors svg.icon-g-people"), "the Advisors' top-bar button draws the set's glyph");
  }],

  ["realm chips wear their crest", async (assert, { open }) => {
    const { doc } = await open(`state=Texas`);
    const chip = await until(() => doc.querySelector("#city-panel [data-realm]"), "the realm chip");
    assert(chip.querySelector("svg"), "the chip holds a device");
    const real = await open("names=real&state=Texas");
    await until(() => real.doc.querySelector("#city-panel .cp-name"), "the real-tongue state panel");
    assert.equal(real.doc.querySelectorAll("#city-panel [data-realm]").length, 0, "no chip in the real tongue");
  }],
];

// --- Land --------------------------------------------------------------------------------------------------------
cases.push(
  ["the map wears the legendarium's moods", async (assert, { open }) => {
    const { MOOD_IDS } = await import("../js/lore.js");
    const { app } = await open("");
    const n = app.w.grid.size;
    assert.equal(app.w.mood?.length, n, "one mood per cell");
    let wrong = 0;
    const seen = new Set();
    for (let c = 0; c < n; c++) {
      seen.add(MOOD_IDS[app.w.mood[c]]);
      if (MOOD_IDS[app.w.mood[c]] !== app.lore.moodAt(c)) wrong++;
    }
    assert.equal(wrong, 0, "cells whose mood differs from the lore's");
    assert.equal(MOOD_IDS.filter((id) => !seen.has(id)), [], "moods missing from the map");
  }],

  ["the land does not change with the tongue or the Age", async (assert, { open }) => {
    const { app, doc } = await open("");
    const snap = () => JSON.stringify([app.w.terrainColors.map((c) => c.map(Math.round)), Array.from(app.w.mood)]);
    const before = snap();
    pressNames(doc);
    assert.equal(app.lore.tongue, "real");
    assert(snap() === before, "the real tongue paints the same land");
    app.lore.setAge("fa");
    assert(snap() === before, "the Fourth Age paints the same land");
  }],

  ["moods never move the relief on the real map", async (assert, { open }) => {
    const { planStamps, RELIEF_KINDS } = await import("../js/render/art/terrain.js");
    const { app } = await open("");
    const bare = Object.create(app.w);
    bare.mood = null;
    const r6 = (v) => Math.round(v * 1e6) / 1e6;
    const relief = (w, i) => planStamps(w, i, { Rpx: 28 }).filter((st) => RELIEF_KINDS.includes(st.name))
      .map((st) => [st.name, r6(st.x), r6(st.y), r6(st.k), r6(st.z)]);
    let land = 0, moved = 0, stamps = 0, mesas = 0;
    for (let i = 0; i < app.w.grid.size; i++) {
      if (app.w.water[i]) continue;
      land++;
      const got = relief(app.w, i), want = relief(bare, i);
      if (JSON.stringify(got) !== JSON.stringify(want)) moved++;
      stamps += got.length;
      mesas += got.filter((st) => st[0] === "mesa").length;
    }
    assert(land > 4000 && stamps > 1000, `${land} land cells, ${stamps} relief stamps`);
    assert.equal(moved, 0, "cells whose relief moves with the mood");
    assert(mesas > 0, "the Colorado Plateau plans mesas");
  }],

  ["the ash-lands keep their basins", async (assert, { open }) => {
    // Nevada is the ash-lands, and still basin and range: about a third of its high cells are drawn as the basin
    // between two ranges, now with an ash pan where the dry lake was; no plain cracks are left anywhere in the state.
    const { planStamps } = await import("../js/render/art/terrain.js");
    const { app } = await open("");
    const nv = stateIdx(app, "NV");
    let high = 0, basins = 0;
    const cracked = [];
    for (let i = 0; i < app.w.grid.size; i++) {
      if (app.w.water[i] || app.w.raw.owner[i] !== nv) continue;
      const names = planStamps(app.w, i, { Rpx: 28 }).map((st) => st.name);
      if (names.includes("cracks")) cracked.push(i);
      if (app.w.relief[i] < 2) continue;
      high++;
      if (names.includes("ashpan") && !names.includes("mtn")) basins++;
    }
    assert(high >= 20, `${high} Nevada cells of relief 2 or more`);
    assert(basins >= 5, `${basins} of them are basins with an ash pan`);
    assert.equal(cracked, [], "Nevada cells with plain cracks");
  }],

  ["the gallery shows every mood at four zooms", async (assert) => {
    // The Land milestone's proof: the art gallery paints every mood on every cover and relief at the four zoom tiers,
    // and on the real map at two zooms.
    const { MOOD_IDS } = await import("../js/lore.js");
    const frame = document.createElement("iframe");
    frame.title = "The art gallery's mood sections";
    frame.src = new URL("art.html?only=moods,moodmap", import.meta.url).href;
    document.body.appendChild(frame);
    try {
      const doc = await until(() => {
        const d = frame.contentDocument;
        return d?.getElementById("status")?.textContent.startsWith("Rendered") && d;
      }, "the gallery's mood sections", 60000);
      assert.equal([...doc.querySelectorAll(".err")].map((p) => p.textContent), [], "sections that failed");
      for (const id of MOOD_IDS) {
        const tiers = [...doc.querySelectorAll(`canvas[data-mood="${id}"][data-tier]`)].map((cv) => +cv.dataset.tier);
        assert.equal(tiers.sort((a, b) => a - b), [8, 14, 28, 60], `${id}: the matrix's tiers`);
        assert.equal(doc.querySelectorAll(`canvas[data-mood="${id}"][data-map]`).length, 2, `${id}: crops of the real map`);
      }
      // And each canvas has the land drawn on it. Sampled 48 × 48 over its art (a matrix's, right of its row labels
      // and below its cover names; a map crop's, all of it), at least 2% of the samples are painted (the far tier's
      // small hexes give about 5%), in at least 8 colours (it gives about 30).
      const probe = document.createElement("canvas");
      probe.width = probe.height = 48;
      const pg = probe.getContext("2d", { willReadFrequently: true });
      const blank = [];
      for (const cv of doc.querySelectorAll("canvas[data-mood]")) {
        const k = cv.width / parseFloat(cv.style.width); // device px per css px
        const [x0, y0] = cv.dataset.map ? [0, 0] : [120 * k, 40 * k];
        pg.clearRect(0, 0, 48, 48);
        pg.drawImage(cv, x0, y0, cv.width - x0, cv.height - y0, 0, 0, 48, 48);
        const px = pg.getImageData(0, 0, 48, 48).data;
        let painted = 0;
        const colours = new Set();
        for (let p = 0; p < px.length; p += 4) {
          if (!px[p + 3]) continue;
          painted++;
          colours.add(((px[p] >> 4) << 8) | ((px[p + 1] >> 4) << 4) | (px[p + 2] >> 4));
        }
        if (painted < 0.02 * 48 * 48 || colours.size < 8) {
          const what = cv.dataset.map ? `the map at R ${cv.dataset.map}px` : `the matrix at R ${cv.dataset.tier}px`;
          blank.push(`${cv.dataset.mood}, ${what}: ${painted} painted samples in ${colours.size} colours`);
        }
      }
      assert.equal(blank.slice(0, 3), [], `${blank.length} canvases with next to nothing drawn`);
    } finally {
      frame.remove();
    }
  }],

  ["mood art stays within the sprite budget", async (assert, { open }) => {
    // The terrain sprites one static render needs must fit the sprite cache with room to spare. The draw path caches
    // each stamp's sprite as terrain:${name}:${arg}:${v} in one canvas of ceil(box width × upx) by
    // ceil(box height × upx) device px (sprites.js getSprite), upx being the zoom's size bucket, bucketPx(Rpx × dpr),
    // held at the sprite's own ceiling (terrain.js spriteUpx, which the draw path uses too). At DPR 2, at the first
    // zoom of the near and the close tier and of every size bucket up to the camera's deepest zoom, and at that deepest
    // zoom, a window of the cells one static render covers (a 1440 × 900 view and main.js's margin round it) slides
    // over the map a quarter window at a time. The largest window's distinct sprites must stay within 80% of
    // sprites.js's BUDGET_PX (24e6), the low-water mark its eviction runs down to, so terrain alone never forces an
    // eviction pass within a render.
    // It proves that one configuration only. The budget and the margin below are copies (neither sprites.js's BUDGET_PX
    // nor main.js's CACHE_MARGIN is exported) and the screen is fixed at DPR 2 and 1440 × 900, so another budget,
    // margin, DPR or screen size needs the case run again with its own numbers.
    const { planStamps, SPRITE_BOXES, spriteUpx } = await import("../js/render/art/terrain.js");
    const { bucketPx } = await import("../js/render/art/sprites.js");
    const { lodFor, LOD_MIN_RPX } = await import("../js/render/art/lod.js");
    const { app } = await open("");
    const LIMIT = 0.8 * 24e6, DPR = 2, VIEW_W = 1440, VIEW_H = 900;
    // main.js CACHE_MARGIN: the static canvas reaches this far (css px) past each edge of the view.
    const CACHE_MARGIN = 160;
    const { grid } = app.w;
    const bare = Object.create(app.w);
    bare.mood = null;
    const upxAt = (Rpx) => bucketPx(Rpx * DPR, { min: 6, max: 256 });
    // The zooms: the first Rpx of the near and the close tier, the first Rpx of every size bucket after the near
    // tier's (its lower edge, nudged into it), and the deepest zoom: camera.js's maxScale (css px per km) × the hex
    // radius (km).
    const maxRpx = app.cam.maxScale * grid.R;
    const zooms = new Set([LOD_MIN_RPX.near, LOD_MIN_RPX.close, maxRpx]);
    for (let k = Math.round(4 * Math.log2(upxAt(LOD_MIN_RPX.near))) + 1; 2 ** (k / 4) <= upxAt(maxRpx); k++) {
      zooms.add((2 ** ((k - 0.5) / 4) / DPR) * (1 + 1e-9));
    }
    // Every land cell's sprites at hex radius Rpx, as ids into `area`, each sprite's canvas in device px.
    const plan = (w, Rpx) => {
      const upx = upxAt(Rpx);
      const ids = new Map(), area = [], cells = new Array(grid.size);
      for (let i = 0; i < grid.size; i++) {
        if (w.water[i]) continue;
        const own = new Set();
        for (const st of planStamps(w, i, { Rpx, lod: lodFor(Rpx) })) {
          const key = `${st.name}|${st.arg}|${st.v}`;
          if (!ids.has(key)) {
            const b = SPRITE_BOXES[st.name], su = spriteUpx(st.name, upx);
            ids.set(key, area.length);
            area.push(Math.ceil((b.x1 - b.x0) * su) * Math.ceil((b.y1 - b.y0) * su));
          }
          own.add(ids.get(key));
        }
        cells[i] = [...own];
      }
      return { keys: ids.size, area, cells };
    };
    // A window's first row or column along an axis of n cells: every `step` from 0, then the far edge.
    const starts = (n, size, step) => {
      const out = [];
      for (let s = 0; s < n - size; s += step) out.push(s);
      out.push(Math.max(0, n - size));
      return out;
    };
    // The window with the largest working set at Rpx: {px, Rpx, col, row}.
    const largest = ({ area, cells }, Rpx) => {
      const cols = Math.ceil((VIEW_W + 2 * CACHE_MARGIN) / (Math.sqrt(3) * Rpx)) + 2;
      const rows = Math.ceil((VIEW_H + 2 * CACHE_MARGIN) / (1.5 * Rpx)) + 2;
      const seen = new Int32Array(area.length).fill(-1);
      let best = { px: 0 }, gen = 0;
      for (const row of starts(grid.rows, rows, Math.max(1, Math.round(rows / 4)))) {
        for (const col of starts(grid.cols, cols, Math.max(1, Math.round(cols / 4)))) {
          gen++;
          let px = 0;
          for (let r = row; r < Math.min(grid.rows, row + rows); r++) {
            for (let c = col; c < Math.min(grid.cols, col + cols); c++) {
              for (const id of cells[r * grid.cols + c] || []) {
                if (seen[id] !== gen) {
                  seen[id] = gen;
                  px += area[id];
                }
              }
            }
          }
          if (px > best.px) best = { px, Rpx, col, row };
        }
      }
      return best;
    };
    const mpx = (v) => `${(v / 1e6).toFixed(2)}M px`;
    const each = [];
    let moods = { px: 0 }, plain = { px: 0 }, keys = null;
    for (const Rpx of [...zooms].sort((p, q) => p - q)) {
      const a = plan(app.w, Rpx), b = plan(bare, Rpx);
      if (Rpx === LOD_MIN_RPX.near) keys = [a.keys, b.keys];
      const la = largest(a, Rpx), lb = largest(b, Rpx);
      each.push(`R ${Rpx.toFixed(1)} (upx ${upxAt(Rpx).toFixed(1)}) ${mpx(la.px)} / ${mpx(lb.px)}`);
      if (la.px > moods.px) moods = la;
      if (lb.px > plain.px) plain = lb;
    }
    const where = (b) => `${mpx(b.px)} (R ${b.Rpx.toFixed(1)} px, the window from column ${b.col}, row ${b.row})`;
    const msg = `the largest working set is ${where(moods)} with moods and ${where(plain)} without; ` +
      `with moods / without, ${each.join("; ")}; the whole country has ${keys[0]} distinct sprites at the near ` +
      `tier (R ${LOD_MIN_RPX.near} px) with moods and ${keys[1]} without`;
    assert(keys[0] > keys[1], `the moods must be on the map: ${msg}`);
    assert(moods.px <= LIMIT, `over ${mpx(LIMIT)}: ${msg}`);
  }],

  ["the sprite warm-up waits for the extensions", async (assert) => {
    // main.js paints the next zoom's sprites in idle time after a frame. That work must not hold up the extensions'
    // install, so it starts only once they have settled, installed or failed (or after 3 s, should one never settle;
    // here they settle in about a tenth of a second). A fresh copy of the site is watched from the moment it publishes
    // window.__app, before its first frame: no warm-up strip (app.perf.warm) may end before app.extensions is set.
    // The watched site stands in a visible page with frames of its own, so the order is checked alike in a visible
    // page and a hidden one. A hidden page (a background tab, the desktop app's hidden pane) holds
    // requestAnimationFrame back and may say it is hidden, and then its warm-up may never run. A headless run's virtual
    // time can race past real frames, and a warm-up dropped for a newer view (a layer's data arriving) waits for a
    // frame to schedule it again. So as soon as the site's document exists, before its scripts run, its frames come
    // from a 16 ms timer and it reads as visible. (The checks run on message ticks, which no hidden page throttles.)
    const frame = document.createElement("iframe");
    frame.title = "The site, watched from its start";
    document.body.appendChild(frame);
    try {
      const src = new URL(`../index.html?warmup=${Date.now()}`, import.meta.url).href;
      const visible = (win) => {
        win.requestAnimationFrame = (cb) => win.setTimeout(() => cb(win.performance.now()), 16);
        win.cancelAnimationFrame = (id) => win.clearTimeout(id);
        for (const [key, value] of [["hidden", false], ["visibilityState", "visible"]]) {
          Object.defineProperty(win.document, key, { configurable: true, get: () => value });
        }
      };
      let shim = "";
      frame.src = src;
      const app = await new Promise((resolve, reject) => {
        const t0 = performance.now(), tick = new MessageChannel();
        tick.port1.onmessage = () => {
          const win = frame.contentWindow, a = win?.__app;
          if (!shim && frame.contentDocument?.URL === src) {
            visible(win);
            shim = a ? "late, after the site's scripts ran" : "before the site's scripts ran";
          }
          if (shim && a?.perf) resolve(a);
          else if (performance.now() - t0 > 30000) reject(new Error("the site did not start"));
          else tick.port2.postMessage(0);
        };
        tick.port2.postMessage(0);
      });
      let early = app.perf.warm.length && !app.extensions ? "before the case could watch" : null;
      const push = app.perf.warm.push;
      app.perf.warm.push = function (...ms) {
        if (!app.extensions && !early) early = `strip ${this.length + 1}`;
        return push.apply(this, ms);
      };
      await until(() => app.extensions, "the extensions", 30000);
      await until(() => app.perf.warm.length > 0, `the warm-up (the frame shim came ${shim})`, 10000);
      assert.equal(early, null, "a warm-up strip ended before the extensions settled");
    } finally {
      frame.remove();
    }
  }],
);
