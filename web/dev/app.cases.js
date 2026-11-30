// App test cases: the whole site in a frame (dev/apptest.html), driven through window.__app and the DOM. These
// cover what the pure self-test (lore.cases.js) cannot: what each screen shows after the Names switch, the
// address-bar keys, and the realm and lens rules of the real tongue.
// Each case is [name, async fn(assert, {open})]; open(hash) loads a fresh copy of the site and resolves {app, win, doc}.
import { hasIcon } from "../js/icons.js";

const NYC = "35620"; // New York: Fornost Erain in the legend tongue
const PHILLY = "37980"; // Philadelphia: Michel Delving
const INDY = "26900"; // Indianapolis: Bree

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
];
