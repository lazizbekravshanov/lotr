// Renders the social card and the tab icon in headless Chrome:
//   node web/dev/card.mjs [--base http://127.0.0.1:8785] [--out web] [--view <hash>]
// Serve web/ first (uv run python -m pipeline serve --port 8785). CHROME names the browser to use.
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { CARD, errorFromDump, pngFromDump, pngSize } from "./card.lib.js";

const args = { base: "http://127.0.0.1:8785", out: "web", view: "" };
for (let i = 2; i < process.argv.length; i += 2) {
  const key = process.argv[i]?.replace(/^--/, "");
  if (!(key in args) || process.argv[i + 1] === undefined) {
    console.error("usage: node web/dev/card.mjs [--base http://127.0.0.1:8785] [--out web] [--view <hash>]");
    process.exit(2);
  }
  args[key] = process.argv[i + 1];
}

const chrome = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "card-"));
const url = `${args.base.replace(/\/$/, "")}/dev/card.html${args.view ? `#${args.view.replace(/^#/, "")}` : ""}`;

const TIMEOUT_MS = 120000;
let html;
try {
  html = await new Promise((resolve, reject) => {
    execFile(chrome, [
      "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run", `--user-data-dir=${profile}`,
      "--force-device-scale-factor=1", "--window-size=1600,1000", "--virtual-time-budget=60000", "--dump-dom", url,
    ], { maxBuffer: 64 * 1024 * 1024, timeout: TIMEOUT_MS }, (err, stdout, stderr) => {
      if (!err) return resolve(stdout);
      err.stderr = String(stderr || "").trim();
      reject(err);
    });
  });
} catch (err) {
  const why = err.killed ? `Chrome did not finish within ${TIMEOUT_MS / 1000} s (${chrome})` : `could not run Chrome (${chrome}): ${err.message}`;
  console.error(why + (err.stderr ? `\nChrome said:\n${err.stderr.slice(-2000)}` : ""));
  process.exitCode = 1;
} finally {
  fs.rmSync(profile, { recursive: true, force: true });
}
if (process.exitCode) process.exit();

const fail = (why) => {
  const error = errorFromDump(html);
  console.error(why + (error ? `\n${error}` : ""));
  process.exit(1);
};

const og = pngFromDump(html, "og");
const ogSize = pngSize(og);
if (!ogSize || ogSize.width !== CARD.w || ogSize.height !== CARD.h) {
  fail(`the card is missing or not ${CARD.w}x${CARD.h}${ogSize ? ` (it is ${ogSize.width}x${ogSize.height})` : ""}`);
}

fs.mkdirSync(args.out, { recursive: true });
const report = (name, bytes, size) => {
  fs.writeFileSync(path.join(args.out, name), bytes);
  console.log(`${path.join(args.out, name)}: ${size.width}x${size.height}, ${bytes.length} bytes`);
};
report("og-image.png", og, ogSize);

// An error after the card was drawn (the icon branch) must not pass for "no icon yet".
const late = errorFromDump(html);
if (late) fail("the card was drawn, but rendering stopped with an error");

const icon = pngFromDump(html, "icon");
const iconSize = pngSize(icon);
if (iconSize) report("icon.png", icon, iconSize);
else console.log("icon.png: no brand glyph yet (Look's Task 9); skipped");
