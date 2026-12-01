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
