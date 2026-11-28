// Self-test cases for web/js/theme.js: waiting for the fonts, and the contrast of the palette.
// Each case is [name, fn(assert)]; assert(cond, msg) and assert.equal(a, b, msg) (deep, by JSON).
import { fontsReady, contrast } from "../js/theme.js";
import { ACCENTS } from "../js/ext/advisors/core/accents.js";

const FACES = ['400 16px "A"', '400 16px "B"', '600 16px "B"'];

export const cases = [
  ["fontsReady resolves at once without a font set", async (assert) => {
    assert.equal(await fontsReady({ fonts: null }), { loaded: [], failed: [] });
  }],
  ["fontsReady gives up after its timeout", async (assert) => {
    const fonts = { load: () => new Promise(() => {}) };
    assert.equal(await fontsReady({ fonts, faces: FACES, timeoutMs: 30 }), { loaded: [], failed: FACES });
  }],
  ["fontsReady reports a face that fails", async (assert) => {
    const fonts = { load: (face) => (face === FACES[1] ? Promise.reject(new Error("no file")) : Promise.resolve([{}])) };
    assert.equal(await fontsReady({ fonts, faces: FACES }), { loaded: [FACES[0], FACES[2]], failed: [FACES[1]] });
  }],
  ["fontsReady reports a face that matches nothing", async (assert) => {
    const fonts = { load: (face) => Promise.resolve(face === FACES[0] ? [] : [{}]) };
    assert.equal(await fontsReady({ fonts, faces: FACES }), { loaded: [FACES[1], FACES[2]], failed: [FACES[0]] });
  }],
  ["contrast is the WCAG ratio", (assert) => {
    assert.equal(Math.round(contrast("#000000", "#ffffff")), 21);
    assert(contrast("#e2633f", "#0e1512") >= 4.5, "rubricOnDark reads on night");
    assert(contrast("#b3331c", "#0e1512") < 4.5, "rubric is for paper, not for night");
  }],
  ["every Advisor accent is a plain #rrggbb for the emblems' SVG attributes", (assert) => {
    const ids = ["energy", "economy", "people", "prosperity", "knowledge", "land", "military", "commerce", "culture", "explorer"];
    assert.equal(Object.keys(ACCENTS), ids);
    for (const [id, a] of Object.entries(ACCENTS)) {
      for (const k of ["color", "dark"]) assert(/^#[0-9a-f]{6}$/.test(a[k]), `${id}.${k} is ${a[k]}`);
    }
  }],
];
