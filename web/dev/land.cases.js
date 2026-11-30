// Self-test cases for the land's moods in web/js/lore.js. Pure logic: no DOM, so the same cases run in a browser
// (dev/selftest.html) and under node (node web/dev/selftest.mjs).
// Each case is [name, fn(assert)]; assert(cond, msg) and assert.equal(a, b, msg) (deep, by JSON).
import { createLore, MOOD_IDS } from "../js/lore.js";
import { MOOD_TINT, moodRGB, moodOf } from "../js/render/art/moods.js";
import { prepareWorld, terrainColors } from "../js/world.js";
import { DEFAULT_TABLES } from "../js/terrain.js";
import { parseHex } from "../js/color.js";

// A 3x2 world: cells 0, 1 → state 0; 2 water; 3, 4 → state 1; 5 foreign land.
function fixture(extra = {}) {
  const world = {
    grid: { radius: 25, cols: 3, rows: 2 },
    owner: [0, 0, -1, 1, 1, -2],
    states: [{ fips: "36", abbr: "NY", name: "New York" }, { fips: "42", abbr: "PA", name: "Pennsylvania" }],
  };
  const doc = {
    version: 1,
    ages: [{ id: "ta", name: "Third Age", default: true }, { id: "fa", name: "Fourth Age" }],
    realms: [{ id: "arnor", name: "Arnor", label: ["ARNOR"], colors: ["#6d70b3", "#e3e5f6"], states: ["36", "42"] }],
    lands: {}, places: {}, wonders: {},
    moods: ["common", "snow", "shire"].map((id) => ({ id, name: id })),
    mood: "010210",
    ...extra,
  };
  return { doc, data: { world, states: world.states, cities: [], nation: { yields: [] } } };
}

const every = (lore, n) => Array.from({ length: n }, (_, i) => lore.moodAt(i));

export const cases = [
  ["moods: without a legendarium every cell is common", (assert) => {
    const { data } = fixture();
    const lore = createLore(null, data);
    assert.equal(every(lore, 6), Array(6).fill("common"));
    assert.equal(Array.from(lore.moodCells()), [0, 0, 0, 0, 0, 0]);
    assert(lore.moodCells() instanceof Uint8Array, "a Uint8Array");
  }],

  ["moods: each cell reads its mood from the file", (assert) => {
    const { doc, data } = fixture();
    const lore = createLore(doc, data);
    assert.equal(MOOD_IDS.length, 15);
    assert.equal(MOOD_IDS[0], "common");
    assert.equal(lore.moodAt(1), "snow");
    assert.equal(lore.moodAt(3), "shire");
    assert.equal(every(lore, 6), ["common", "snow", "common", "shire", "snow", "common"]);
    assert.equal(lore.moodCells()[1], MOOD_IDS.indexOf("snow"));
    assert.equal(MOOD_IDS.indexOf("snow"), 7);
    assert.equal(lore.moodCells()[3], 1);
    assert.equal(lore.moodCells().length, 6);
  }],

  ["moods: a damaged mood string reads as common", (assert) => {
    const common = Array(6).fill("common");
    const read = (extra) => { const { doc, data } = fixture(extra); return every(createLore(doc, data), 6); };
    assert.equal(read({ mood: "01021" }), common, "one character short");
    assert.equal(read({ mood: "0102100" }), common, "one character long");
    assert.equal(read({ mood: 12 }), common, "not a string");
    assert.equal(read({ mood: "01z210" })[2], "common", "z is past the list");
    assert.equal(read({ mood: "01z210" })[1], "snow", "other cells stay");
    assert.equal(read({ mood: "0-0210" })[1], "common", "a dash");
    assert.equal(read({ moods: [{ id: "common" }, { id: "lava" }, { id: "shire" }] })[1], "common", "an unknown id");
    assert.equal(read({ moods: [{ id: "common" }, { id: "lava" }, { id: "shire" }] })[3], "shire", "known ids stay");
    assert.equal(read({ moods: undefined }), common, "no moods");
    assert.equal(read({ moods: "common" }), common, "moods not an array");
    assert.equal(read({ mood: undefined }), common, "no mood");
    assert.equal(read({ moods: [null, { id: "snow" }, 7] })[1], "snow", "a damaged entry is just common");
    const { doc, data } = fixture();
    delete data.world.owner;
    assert.equal(Array.from(createLore(doc, data).moodCells()), [], "no grid");
  }],

  ["moods: a legendarium the site rejects gives no moods", (assert) => {
    const common = Array(6).fill("common");
    const bad = fixture();
    const badRealm = fixture();
    badRealm.doc.realms = [{ ...badRealm.doc.realms[0], colors: undefined }];
    for (const [what, f] of [["another version", fixture({ version: 2 })], ["a bad realm", badRealm], ["no realms", fixture({ realms: [] })]]) {
      const lore = createLore(f.doc, f.data);
      assert.equal(lore.ok, false, what);
      assert.equal(every(lore, 6), common, what);
      assert.equal(Array.from(lore.moodCells()), [0, 0, 0, 0, 0, 0], what);
    }
    assert.equal(every(createLore(bad.doc, bad.data), 6)[1], "snow", "the valid file still reads");
  }],

  ["moods: art is not a name", (assert) => {
    const { doc, data } = fixture();
    const lore = createLore(doc, data);
    const cells = lore.moodCells();
    const before = every(lore, 6);
    assert(lore.setTongue("real"), "tongue changed");
    assert(lore.setAge("fa"), "age changed");
    assert.equal(every(lore, 6), before);
    assert(lore.moodCells() === cells, "the same object each time");
    assert.equal(Array.from(cells), [0, 7, 0, 1, 7, 0]);
  }],

  ["moods: off the grid is common", (assert) => {
    const { doc, data } = fixture();
    const lore = createLore(doc, data);
    for (const c of [-1, 6, 1.5, NaN, "1", null, undefined]) assert.equal(lore.moodAt(c), "common", `cell ${c}`);
  }],

  // --- Task 3: palettes on the tiles ---------------------------------------------------------------------------

  ["moods: every mood has a palette", (assert) => {
    for (const id of MOOD_IDS) {
      const p = MOOD_TINT[id];
      assert(p, `${id} has a palette`);
      assert(/^#[0-9a-f]{6}$/.test(p.tint), `${id} tint ${p.tint}`);
      assert(p.amount >= 0 && p.amount <= 0.5, `${id} amount ${p.amount}`);
      assert(p.forest === undefined || (p.forest >= 0 && p.forest <= 0.5), `${id} forest ${p.forest}`);
      assert(p.desat >= 0 && p.desat <= 0.4, `${id} desat ${p.desat}`);
      assert(p.value >= -0.1 && p.value <= 0.1, `${id} value ${p.value}`);
    }
    assert.equal(Object.keys(MOOD_TINT).length, 15);
  }],

  ["moods: the common mood is a light touch", (assert) => {
    for (const t of DEFAULT_TABLES.cover.filter((c) => c.id >= 1)) {
      const c = parseHex(t.color);
      const d = deltaE(moodRGB(c, "common", t.id), c);
      assert(d <= 6, `cover ${t.id} moves ${d.toFixed(2)}`);
    }
  }],

  ["moods: a mood never hides the land cover", (assert) => {
    const col = (id) => parseHex(DEFAULT_TABLES.cover.find((c) => c.id === id).color);
    const pairs = [[1, 7], [1, 4], [7, 4], [5, 4], [8, 7], [2, 5], [9, 7], [10, 5], [1, 8], [6, 7], [3, 5], [2, 4]];
    for (const mood of MOOD_IDS) {
      for (const [a, b] of pairs) {
        const before = deltaE(col(a), col(b));
        const after = deltaE(moodRGB(col(a), mood, a), moodRGB(col(b), mood, b));
        assert(after >= 0.4 * before, `${mood}: covers ${a} and ${b} keep ${(after / before).toFixed(2)} of their difference`);
      }
    }
  }],

  ["moods: an unknown mood leaves the colour alone", (assert) => {
    assert.equal(moodRGB([10, 20, 30], "lava", 5), [10, 20, 30]);
  }],

  ["moods: a world without moods paints as common", (assert) => {
    const a = tiny({});
    const b = tiny({ mood: new Uint8Array(6) });
    assert.equal(a.mood, null);
    assert.equal(terrainColors(a), terrainColors(b));
    assert.equal(moodOf(a, 0), "common");
  }],

  ["moods: moods colour only US land", (assert) => {
    const plain = terrainColors(tiny({}));
    const mood = new Uint8Array(6).fill(5);
    const painted = terrainColors(tiny({ mood }));
    assert.equal(painted[2], plain[2], "water");
    assert.equal(painted[5], plain[5], "foreign land");
    assert(JSON.stringify(painted[0]) !== JSON.stringify(plain[0]), "a US land cell does change");
    const w = tiny({ mood });
    assert.equal([moodOf(w, 0), moodOf(w, 2), moodOf(w, 5)], ["ash", "common", "common"]);
  }],

  ["moods: a mood array for another grid is ignored", (assert) => {
    assert.equal(tiny({ mood: new Uint8Array(3) }).mood, null);
    assert.equal(tiny({ mood: "000000" }).mood, null, "a string is not an array");
    assert(tiny({ mood: [0, 1, 2, 3, 4, 5] }).mood !== null, "a plain array of the right length is taken");
    const w = tiny({ mood: new Uint8Array(6).fill(99) });
    assert.equal(moodOf(w, 0), "common", "a code past the list");
  }],
];

// CIE76 ΔE between two sRGB colours, in CIELAB with a D65 white.
function lab([r, g, b]) {
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const X = (0.4124564 * R + 0.3575761 * G + 0.1804375 * B) / 0.95047;
  const Y = 0.2126729 * R + 0.7151522 * G + 0.072175 * B;
  const Z = (0.0193339 * R + 0.119192 * G + 0.9503041 * B) / 1.08883;
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  const [fx, fy, fz] = [f(X), f(Y), f(Z)];
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
function deltaE(a, b) {
  const [p, q] = [lab(a), lab(b)];
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

// A 3x2 prepared world: cells 0, 1, 3, 4 US grassland; 2 water; 5 foreign land.
function tiny(extras) {
  const n = 6;
  const world = {
    version: 2, grid: { radius: 25, cols: 3, rows: 2 }, width: 150, height: 100, margin: 0,
    owner: [0, 0, -1, 0, 0, -2], county: new Array(n).fill(-1), elev: new Array(n).fill(200),
    water: [0, 0, 1, 0, 0, 0], relief: new Array(n).fill(0), cover: [5, 5, 0, 7, 1, 5],
    pct: null, states: [{ fips: "90", abbr: "AL", name: "Alpha" }], counties: [], rivers: [],
  };
  return prepareWorld(world, [], extras);
}
