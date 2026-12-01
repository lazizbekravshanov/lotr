// Drives headless Chrome over the DevTools protocol, for the checks a person would otherwise make by hand.
//
//   node web/dev/shots.mjs shots [--base URL] [--out DIR] [--only TEXT]
//     Every screen of the site at 1440x900 and at 375x812 (a phone: 2x pixels, touch), in both tongues: the top bar,
//     the panels, the lens dock, picker and legend, the minimap, search, the share pop-up, the Almanac, help, two City
//     Views (one the capital's), an Advisor, and views that show every culture's banners; and the top bar at 320 px.
//     Writes <size>-<tongue>-<state>.png, a contact sheet per size and tongue (sheet-<size>-<tongue>.png), and lists
//     each page's console errors.
//   node web/dev/shots.mjs time --a URL --b URL [--runs 5] [--scale 1] [--latency 0]
//     The first draw: ms from navigation until window.__app.extensions is set (ext/index.js sets it once every
//     extension has installed), for two servings of the site. Loads alternate between A and B, each in a fresh
//     browser context with the cache off, at 1440x900 (--scale 2 for a Retina screen). --latency adds that many ms
//     to every request (Chrome's network emulation), so a local server behaves like a distant or proxied one.
//     Prints every sample and the medians.
//   node web/dev/shots.mjs page URL OUT.png [--width 1440] [--height 900] [--wait JS] [--print JS]
//     One page, whole, once it has loaded, its fonts are in and the JS expression --wait is true; then prints the
//     value of --print. The app test, for one: page .../dev/apptest.html out.png --wait window.__apptest
//     --print 'window.__apptest.lines.join("\n")'
//
// Serve web/ first (uv run python -m pipeline serve). CHROME names the browser (default: Google Chrome on macOS).
// Needs Node 22 or newer, for the global WebSocket.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
// `screens`, when given, limits a size to those screens: the smallest phone is checked for its top bar only.
const SIZES = [
  { name: "1440", width: 1440, height: 900, scale: 1, phone: false },
  { name: "375", width: 375, height: 812, scale: 2, phone: true },
  { name: "320", width: 320, height: 568, scale: 2, phone: true, screens: ["home"] },
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// --- Chrome and its protocol ---------------------------------------------------------------------------------------

async function launch() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "shots-"));
  const chrome = spawn(CHROME, [
    "--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check",
    "--hide-scrollbars", "--mute-audio", "about:blank",
  ], { stdio: ["ignore", "ignore", "pipe"] });
  // With port 0 Chrome picks a free port, and says which on stderr.
  const socketUrl = await new Promise((resolve, reject) => {
    let said = "";
    const fail = (why) => reject(new Error(`${why} (${CHROME})\n${said.slice(-2000)}`));
    const timer = setTimeout(() => fail("Chrome did not start within 30 s"), 30000);
    chrome.stderr.on("data", (d) => {
      said += d;
      const m = said.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) {
        clearTimeout(timer);
        resolve(m[1]);
      }
    });
    chrome.on("error", (err) => fail(err.message));
    chrome.on("exit", (code) => fail(`Chrome exited with code ${code}`));
  });
  const ws = new WebSocket(socketUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = () => reject(new Error(`could not open ${socketUrl}`));
  });
  let seq = 0;
  const calls = new Map();
  const listeners = new Set();
  ws.onmessage = ({ data }) => {
    const msg = JSON.parse(data);
    const call = msg.id != null && calls.get(msg.id);
    if (call) {
      calls.delete(msg.id);
      if (msg.error) call.reject(new Error(`${call.method}: ${msg.error.message}`));
      else call.resolve(msg.result);
    } else if (msg.method) for (const fn of [...listeners]) fn(msg);
  };
  ws.onclose = () => {
    for (const call of calls.values()) call.reject(new Error(`${call.method}: Chrome closed the DevTools socket`));
    calls.clear();
  };
  return {
    send: (method, params = {}, sessionId) => new Promise((resolve, reject) => {
      calls.set(++seq, { method, resolve, reject });
      ws.send(JSON.stringify({ id: seq, method, params, sessionId }));
    }),
    on(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    async close() {
      ws.close();
      const exited = new Promise((r) => chrome.once("exit", r));
      chrome.kill();
      await Promise.race([exited, sleep(5000)]);
      fs.rmSync(profile, { recursive: true, force: true });
    },
  };
}

// Helpers every page gets before its own scripts run, for the steps below to wait with.
const HELPERS = `window.__shots = {
  async until(fn, what, ms = 30000) {
    const t0 = performance.now();
    for (;;) {
      let v = null;
      try { v = fn(); } catch { v = null; }
      if (v) return v;
      if (performance.now() - t0 > ms) throw new Error("timed out waiting for " + what);
      await new Promise((r) => setTimeout(r, 40));
    }
  },
  frames: (n = 2) => new Promise((r) => { const step = () => (--n > 0 ? requestAnimationFrame(step) : r()); requestAnimationFrame(step); }),
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
};`;

/**
 * A tab in a fresh browser context (its own cache and storage), with the cache off, sized before anything loads.
 * `init` runs in every document before the page's scripts; `log`, when given, collects console errors and warnings,
 * uncaught exceptions and failed loads.
 */
async function openTab(browser, { width, height, scale = 1, phone = false, init = "", log = null, latency = 0 }) {
  const { browserContextId } = await browser.send("Target.createBrowserContext", { disposeOnDetach: true });
  const { targetId } = await browser.send("Target.createTarget", { url: "about:blank", browserContextId });
  const { sessionId } = await browser.send("Target.attachToTarget", { targetId, flatten: true });
  const send = (method, params) => browser.send(method, params, sessionId);
  const stops = [];
  const once = (method) => new Promise((resolve) => {
    const stop = browser.on((msg) => {
      if (msg.sessionId === sessionId && msg.method === method) {
        stop();
        resolve(msg.params);
      }
    });
    stops.push(stop);
  });
  if (log) {
    stops.push(browser.on(({ sessionId: s, method, params: p }) => {
      if (s !== sessionId) return;
      if (method === "Runtime.exceptionThrown") log.push(`uncaught: ${p.exceptionDetails.exception?.description || p.exceptionDetails.text}`);
      if (method === "Runtime.consoleAPICalled" && (p.type === "error" || p.type === "warning")) {
        log.push(`console.${p.type}: ${p.args.map((a) => a.value ?? a.description ?? "").join(" ")}`);
      }
      if (method === "Log.entryAdded" && p.entry.level === "error") log.push(`${p.entry.source}: ${p.entry.text} ${p.entry.url || ""}`.trim());
    }));
    await Promise.all([send("Runtime.enable"), send("Log.enable")]);
  }
  await Promise.all([send("Page.enable"), send("Network.enable")]);
  await send("Network.setCacheDisabled", { cacheDisabled: true });
  if (latency > 0) await send("Network.emulateNetworkConditions", { offline: false, latency, downloadThroughput: -1, uploadThroughput: -1 });
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: scale, mobile: phone });
  if (phone) await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  await send("Emulation.setFocusEmulationEnabled", { enabled: true });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: HELPERS + init });
  return {
    async goto(url) {
      const loaded = once("Page.loadEventFired");
      const { errorText } = await send("Page.navigate", { url });
      if (errorText) throw new Error(`${url}: ${errorText}`);
      await Promise.race([loaded, sleep(60000).then(() => { throw new Error(`${url} did not load within 60 s`); })]);
    },
    async eval(expression) {
      const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    },
    type: (text) => send("Input.insertText", { text }),
    async shot(file, { whole = false } = {}) {
      const params = { format: "png" };
      if (whole) {
        const { cssContentSize: c } = await send("Page.getLayoutMetrics");
        Object.assign(params, { captureBeyondViewport: true, clip: { x: 0, y: 0, width: c.width, height: c.height, scale: 1 } });
      }
      const { data } = await send("Page.captureScreenshot", params);
      fs.writeFileSync(file, Buffer.from(data, "base64"));
    },
    async close() {
      for (const stop of stops) stop();
      await browser.send("Target.disposeBrowserContext", { browserContextId });
    },
  };
}

// Runs `body` in the page as an async function of (app, doc, until, frames, sleep).
const inPage = (body) => `(async () => {
  const { until, frames, sleep } = window.__shots;
  const app = window.__app, doc = document;
  ${body}
})()`;

// The site has started once ext/index.js has set app.extensions. Then the map layers' data arrives, the camera lands,
// and a few frames are drawn.
const SETTLED = inPage(`
  await until(() => window.__app?.extensions, "the site and its extensions");
  const a = window.__app;
  await until(() => ["infrastructure", "military", "wonders", "trade"].every((n) => n in a.data), "the map layers' data");
  await document.fonts.ready;
  await until(() => !a.cam.flight, "the camera to land");
  await sleep(500);
  await frames(3);
`);

// --- the screens ---------------------------------------------------------------------------------------------------

const NYC = "35620"; // New York: Fornost Erain
const PHILLY = "37980"; // Philadelphia: Michel Delving, in the Shire
const WASHINGTON = "47900"; // Minas Tirith: the national capital, and Gondor's, so it wears a crest
const shown = (id, what) => `await until(() => !doc.getElementById("${id}").hidden, "${what}");`;

// Each screen: an address (with names=real added in the real tongue), then steps run in the page. `tongues` limits a
// screen to one tongue; `type` is typed into whatever has focus after the steps, and `then` runs after the typing.
const SCREENS = [
  { name: "home" },
  { name: "city-panel", hash: `city=${NYC}`, act: `await until(() => doc.querySelector("#city-panel .cp-name"), "the city panel");` },
  { name: "state-panel", hash: "state=Texas", act: `await until(() => doc.querySelector("#city-panel .cp-name"), "the state panel");` },
  { name: "realm-panel", hash: "realm=gondor", tongues: ["legend"], act: `await until(() => doc.querySelector("#city-panel .cp-name"), "the realm panel");` },
  { name: "report", act: `doc.querySelector("#yields [data-report]").click(); ${shown("yield-report", "the national report")}` },
  { name: "lens-legend", hash: "lens=income", act: shown("legend", "the legend") },
  { name: "lens-picker", act: `app.lensDock.openPicker(); ${shown("lens-picker", "the lens picker")}` },
  // (A desktop opens with the minimap shown, so there this screen is the home view.)
  { name: "minimap", act: `const b = doc.getElementById("btn-minimap"); if (b.getAttribute("aria-pressed") !== "true") b.click(); ${shown("minimap-wrap", "the minimap")}` },
  {
    name: "search", act: `doc.getElementById("search-input").focus();`, type: { legend: "Ro", real: "New" },
    then: shown("search-results", "the search results"),
  },
  { name: "share", act: `doc.getElementById("btn-share").click(); ${shown("share-pop", "the share pop-up")}` },
  { name: "almanac", act: `doc.getElementById("btn-pedia").click(); await until(() => doc.querySelector("#pedia-body h2"), "the Almanac");` },
  { name: "help", act: `doc.getElementById("btn-help").click(); ${shown("help", "help")}` },
  { name: "city-view", hash: `city=${PHILLY}&view=city`, act: `await until(() => app.mode === "city" && doc.querySelector(".cv-dock .cv-name"), "the City View");` },
  {
    name: "city-view-washington", hash: `city=${WASHINGTON}&view=city`,
    act: `await until(() => app.mode === "city" && doc.querySelector(".cv-dock .cv-name"), "Washington's City View");`,
  },
  {
    name: "advisor", hash: "advisor=economy",
    act: `await until(() => app.mode === "advisor" && app.advisors.data() && doc.querySelector(".adv-body") && !doc.querySelector(".adv-loading"), "the Economy advisor");`,
  },
];

// Banners of every culture: map views framed on the realms of each, as [x, y, zoom] (map km, and log2 of the scale
// over the home view's). A phone's view is narrow, so it takes more views, closer in, for every plate to show.
const REGIONS = {
  1440: {
    northwest: [800, 690, 1.7], // Erebor (dale), Hithaeglir (dwarf)
    southwest: [960, 1840, 1.7], // Lórien (wood), Mordor (shadow), Harondor (gondor), Isengard (wizard)
    plains: [2720, 1240, 1.6], // Forochel (snow), Rhovanion (common), Arnor, the Iron Hills and Eredluin (dwarf)
    south: [2500, 2330, 1.7], // Rohan, Gondor
    east: [4280, 1200, 1.8], // Lindon (haven), the Shire (hobbit), Arnor, Gondor, Belegost (dwarf)
  },
  375: {
    northwest: [700, 650, 3], // Erebor (dale), Hithaeglir (dwarf)
    southwest: [800, 1900, 3.1], // Lórien (wood), Mordor (shadow), Harondor (gondor)
    rockies: [1700, 1720, 3], // Isengard (wizard), Hithaeglir (dwarf)
    plains: [2680, 1250, 3], // Forochel (snow), Rhovanion (common)
    lakes: [3420, 1380, 3.1], // Arnor, the Iron Hills and Eredluin (dwarf)
    south: [2470, 2450, 3], // Rohan
    northeast: [4420, 1180, 3.2], // Lindon (haven), Arnor, the Shire (hobbit), Gondor
  },
};
const screensFor = (size) => [
  ...SCREENS,
  ...Object.entries(REGIONS[size.name] || {}).map(([name, [x, y, zoom]]) => ({ name: `banners-${name}`, hash: `at=${x},${y},${zoom}` })),
].filter((screen) => !size.screens || size.screens.includes(screen.name));

async function shots(args) {
  const base = (args.base || "http://127.0.0.1:8765").replace(/\/$/, "");
  const out = path.resolve(args.out || "shots");
  fs.mkdirSync(out, { recursive: true });
  const browser = await launch();
  const trouble = [];
  try {
    for (const size of SIZES) {
      for (const tongue of ["legend", "real"]) {
        const files = [];
        for (const screen of screensFor(size)) {
          if (screen.tongues && !screen.tongues.includes(tongue)) continue;
          const name = `${size.name}-${tongue}-${screen.name}`;
          if (args.only && !name.includes(args.only)) continue;
          const hash = [tongue === "real" ? "names=real" : "", screen.hash || ""].filter(Boolean).join("&");
          const log = [];
          const tab = await openTab(browser, { ...size, log });
          try {
            await tab.goto(`${base}/index.html${hash ? `#${hash}` : ""}`);
            await tab.eval(SETTLED);
            if (screen.act) await tab.eval(inPage(screen.act));
            if (screen.type) await tab.type(screen.type[tongue]);
            if (screen.then) await tab.eval(inPage(screen.then));
            await tab.eval(inPage("await frames(3); await sleep(400);"));
            const file = path.join(out, `${name}.png`);
            await tab.shot(file);
            files.push(file);
            console.log(`${name}.png${log.length ? `  (${log.length} console message${log.length > 1 ? "s" : ""})` : ""}`);
          } catch (err) {
            log.push(`not captured: ${err.message}`);
            console.log(`${name}: NOT CAPTURED (${err.message})`);
          } finally {
            await tab.close();
          }
          for (const line of log) trouble.push(`${name}: ${line}`);
        }
        if (files.length > 1 && !args.only) {
          const sheet = path.join(out, `sheet-${size.name}-${tongue}.png`);
          await contactSheet(browser, files, `${size.width}x${size.height}, ${tongue} tongue`, sheet, size.phone ? { cols: 6, tileW: 220 } : { cols: 4, tileW: 420 });
          console.log(path.basename(sheet));
        }
      }
    }
  } finally {
    await browser.close();
  }
  console.log(trouble.length ? `\nConsole errors and warnings:\n${trouble.join("\n")}` : "\nNo console errors or warnings.");
  if (trouble.length) process.exitCode = 1;
}

/** Lays the PNGs out on a page, labelled, and saves the whole page as one PNG. */
async function contactSheet(browser, files, title, out, { cols, tileW }) {
  const gap = 14;
  const page = path.join(path.dirname(out), `.${path.basename(out, ".png")}.html`);
  fs.writeFileSync(page, `<!doctype html><meta charset="utf-8"><style>
    body { margin: 0; padding: 16px; background: #0b1520; color: #efe4c6; font: 13px -apple-system, system-ui, sans-serif; }
    h1 { margin: 0 0 12px; font-size: 16px; }
    .grid { display: grid; grid-template-columns: repeat(${cols}, ${tileW}px); gap: ${gap}px; }
    figure { margin: 0; } img { display: block; width: ${tileW}px; border: 1px solid #3a4a5c; } figcaption { padding-top: 4px; }
  </style><h1>${title}</h1><div class="grid">${files.map((f) => `<figure><img src="${pathToFileURL(f).href}"><figcaption>${path.basename(f, ".png")}</figcaption></figure>`).join("")}</div>`);
  const tab = await openTab(browser, { width: 32 + cols * tileW + (cols - 1) * gap, height: 900 });
  try {
    await tab.goto(pathToFileURL(page).href);
    await tab.eval("Promise.all([...document.images].map((i) => i.decode().catch(() => null)))");
    await tab.shot(out, { whole: true });
  } finally {
    await tab.close();
    fs.rmSync(page, { force: true });
  }
}

// --- the first draw ------------------------------------------------------------------------------------------------

// Notes the moment main.js publishes window.__app and the moment ext/index.js sets app.extensions, by setters put in
// place before any script runs, so nothing polls the page while it starts.
const WATCH = `(() => {
  const marks = (window.__marks = {});
  let done;
  window.__drawn = new Promise((r) => { done = r; });
  let app;
  Object.defineProperty(window, "__app", {
    configurable: true, enumerable: true, get: () => app,
    set(value) {
      app = value;
      marks.app ??= performance.now();
      let ext;
      Object.defineProperty(value, "extensions", {
        configurable: true, enumerable: true, get: () => ext,
        set(list) { ext = list; if (list && marks.extensions == null) { marks.extensions = performance.now(); done(); } },
      });
    },
  });
})();`;

async function firstDraw(browser, base, scale, latency = 0) {
  const tab = await openTab(browser, { ...SIZES[0], scale, init: WATCH, latency });
  try {
    await tab.goto(`${base}/index.html`);
    return await tab.eval(`Promise.race([
      window.__drawn,
      new Promise((_, no) => setTimeout(() => no(new Error("window.__app.extensions was not set within 60 s")), 60000)),
    ]).then(() => {
      const res = performance.getEntriesByType("resource");
      const last = (re) => Math.max(0, ...res.filter((e) => re.test(e.name)).map((e) => e.responseEnd));
      return {
        extensions: window.__marks.extensions, app: window.__marks.app,
        data: last(/\\/data\\/(world|cities|nation|lenses|sources|resources|states|legendarium)\\.json/), fonts: last(/\\.(woff2|ttf)$/),
        kB: Math.round(res.reduce((s, e) => s + (e.encodedBodySize || 0), 0) / 1024),
      };
    })`);
  } finally {
    await tab.close();
  }
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

async function time(args) {
  if (!args.a || !args.b) throw new Error("time needs --a URL and --b URL");
  const sides = { A: args.a.replace(/\/$/, ""), B: args.b.replace(/\/$/, "") };
  const runs = Number(args.runs || 5);
  const scale = Number(args.scale || 1);
  const latency = Number(args.latency || 0);
  const line = (k, label, r) => `${k} ${label}: ${r.extensions.toFixed(0)} ms (window.__app at ${r.app.toFixed(0)}, data in by ${r.data.toFixed(0)}, fonts by ${r.fonts.toFixed(0)}, ${r.kB} kB)`;
  const browser = await launch();
  const samples = { A: [], B: [] };
  try {
    console.log(`A = ${sides.A}\nB = ${sides.B}\n1440x900 at ${scale}x pixels${latency > 0 ? `, ${latency} ms added to every request` : ""}`);
    // One load of each first, not counted: it pays for starting Chrome's renderer and GPU processes.
    for (const k of ["A", "B"]) console.log(line(k, "warm-up, not counted", await firstDraw(browser, sides[k], scale, latency)));
    for (let i = 0; i < runs; i++) {
      for (const k of i % 2 ? ["B", "A"] : ["A", "B"]) {
        const r = await firstDraw(browser, sides[k], scale, latency);
        samples[k].push(r);
        console.log(line(k, `run ${i + 1}`, r));
      }
    }
  } finally {
    await browser.close();
  }
  const [a, b] = ["A", "B"].map((k) => median(samples[k].map((r) => r.extensions)));
  console.log(`median A ${a.toFixed(0)} ms, median B ${b.toFixed(0)} ms, B / A = ${(b / a).toFixed(3)}`);
  console.log(JSON.stringify({ sides, samples }));
}

// --- one page ------------------------------------------------------------------------------------------------------

async function page(args) {
  const [url, out] = args._;
  if (!url || !out) throw new Error("page needs a URL and an output file");
  const browser = await launch();
  const log = [];
  try {
    const tab = await openTab(browser, { width: Number(args.width || 1440), height: Number(args.height || 900), log });
    try {
      await tab.goto(url);
      await tab.eval(inPage(`await document.fonts.ready; ${args.wait ? `await until(() => (${args.wait}), "--wait", 180000);` : ""} await frames(3); await sleep(300);`));
      await tab.shot(path.resolve(out), { whole: true });
      if (args.print) console.log(await tab.eval(`String(${args.print})`));
    } finally {
      await tab.close();
    }
  } finally {
    await browser.close();
  }
  console.log(log.length ? `Console errors and warnings:\n${log.join("\n")}` : "No console errors or warnings.");
}

// --- command line --------------------------------------------------------------------------------------------------

const [command, ...rest] = process.argv.slice(2);
const args = { _: [] };
for (let i = 0; i < rest.length; i++) {
  if (rest[i].startsWith("--")) args[rest[i].slice(2)] = rest[++i];
  else args._.push(rest[i]);
}
const commands = { shots, time, page };
if (!commands[command]) {
  console.error("usage: node web/dev/shots.mjs shots|time|page ... (see the top of this file)");
  process.exit(2);
}
try {
  await commands[command](args);
} catch (err) {
  console.error(err.message);
  process.exit(1);
}
