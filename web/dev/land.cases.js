// Self-test cases for the land's moods in web/js/lore.js. Pure logic: no DOM, so the same cases run in a browser
// (dev/selftest.html) and under node (node web/dev/selftest.mjs).
// Each case is [name, fn(assert)]; assert(cond, msg) and assert.equal(a, b, msg) (deep, by JSON).
import { createLore, MOOD_IDS } from "../js/lore.js";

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
];
