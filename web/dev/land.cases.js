// Self-test cases for the land's moods (web/js/lore.js, render/art/moods.js, and the stamp plans, ground textures
// and field groups of render/art/terrain.js) and the sea's colours (terrain.js, world.js and render/art/water.js).
// Pure logic: no DOM, so the same cases run in a browser (dev/selftest.html) and under node (node web/dev/selftest.mjs).
// Each case is [name, fn(assert)]; assert(cond, msg) and assert.equal(a, b, msg) (deep, by JSON).
import {
  planStamps, RELIEF_KINDS, ROCK_STYLES, BASE_FAMILIES, TEXTURE_FAMILIES, textureOf, fieldGroups,
} from "../js/render/art/terrain.js";
import { createLore, MOOD_IDS } from "../js/lore.js";
import {
  MOOD_TINT, moodRGB, moodOf, rockPalette, ROCK_PALETTES, moodTexture, fieldStyle,
} from "../js/render/art/moods.js";
import { prepareWorld, terrainColors } from "../js/world.js";
import { DEFAULT_TABLES, OCEAN_DEEP, SEA_SHELF, SEA_COAST, SEA_LAKE, resolveTables } from "../js/terrain.js";
import { LAKE_RGB, SEA_MIST } from "../js/render/art/water.js";
import { COLOR } from "../js/theme.js";
import { mix, parseHex } from "../js/color.js";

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

  // --- Task 4: rock and relief -----------------------------------------------------------------------------------

  ["relief: moods never move the relief", (assert) => {
    const bare = reliefWorld();
    const far = [];
    for (let i = 0; i < bare.grid.size; i++) far.push(...planStamps(bare, i, { Rpx: 8 }).filter((st) => RELIEF_KINDS.includes(st.name)));
    assert.equal(far.filter((st) => st.v >= 4).length, 0, "the far tier keeps 4 variants of each relief sprite");
    for (const Rpx of [8, 14, 28, 60]) {
      const want = reliefStamps(bare, Rpx);
      assert.equal([...new Set(want.map((st) => st[1]))].sort(), ["hill", "mesa", "mtn"], `the fixture plans every relief kind at R ${Rpx}px`);
      for (const id of MOOD_IDS) assert.equal(reliefStamps(reliefWorld(id), Rpx), want, `${id} at R ${Rpx}px`);
    }
  }],

  ["relief: each mood paints its rock", (assert) => {
    assert.equal([...ROCK_STYLES].sort(), ["arid", "desert", "green", "greensnow", "peak", "rock", "rocksnow"]);
    assert.equal(ROCK_PALETTES[0], "", "plain rock is the empty palette");
    for (const s of ROCK_STYLES) {
      for (const m of MOOD_IDS) assert(ROCK_PALETTES.includes(rockPalette(s, m)), `${s} in ${m}: ${rockPalette(s, m)}`);
    }
    for (const m of MOOD_IDS) assert.equal(rockPalette("desert", m), "", `the plateau's red rock is real (${m})`);
  }],

  ["relief: a stone mountain is granite, an ash range basalt", (assert) => {
    // Cell 0: scrub mountains at 2,600 m (above the plateau band, below the desert snow line): base style `arid`.
    // Cell 1: deciduous mountains at 1,900 m: base style `green`.
    const rock = (mood, i, Rpx) => {
      const w = prepareWorld(rockWorld(), [], mood ? { mood: new Uint8Array(3).fill(MOOD_IDS.indexOf(mood)) } : {});
      const mtn = planStamps(w, i, { Rpx }).filter((st) => st.name === "mtn");
      assert(mtn.length > 0, `cell ${i} plans massifs in ${mood} at R ${Rpx}px`);
      return [...new Set(mtn.map((st) => st.arg.split("|").slice(0, 2).join("|")))];
    };
    for (const Rpx of [8, 28]) {
      for (const [mood, want] of [["stone", "granite"], ["ash", "basalt"], ["sun", "sunrock"], ["wizard", "slate"], ["common", ""], [null, ""]]) {
        assert.equal(rock(mood, 0, Rpx), [`arid|${want}`], `scrub mountains in ${mood}`);
      }
      assert.equal(rock("whitestone", 1, Rpx), ["green|limestone"], "deciduous mountains in whitestone");
      assert.equal(rock("common", 1, Rpx), ["green|"], "deciduous mountains in common");
    }
  }],

  // --- Task 5: the sea --------------------------------------------------------------------------------------------

  ["the sea takes the palette", (assert) => {
    const [deep, shelf, coast, lake] = terrainColors(seaWorld());
    const sea = (key) => parseHex(COLOR[key]);
    const near = (got, key, max, what) => {
      const d = deltaE(got, sea(key));
      assert(d <= max, `${what} is ΔE ${d.toFixed(2)} from ${key} (at most ${max})`);
    };
    near(deep, "seaDeep", 2, "ocean at -4,000 m");
    const [lShelf, lDeep] = [lab(shelf)[0], lab(deep)[0]];
    assert(lShelf > lDeep, `the shelf (L* ${lShelf.toFixed(1)}) is lighter than the deep (L* ${lDeep.toFixed(1)})`);
    near(coast, "seaCoast", 5, "coast at -60 m");
    near(lake, "seaLake", 1, "a lake");
    assert.equal(LAKE_RGB, sea("seaLake"), "LAKE_RGB");
    assert.equal(OCEAN_DEEP, sea("seaDeep"), "OCEAN_DEEP");
    assert.equal(SEA_COAST, sea("seaCoast"), "SEA_COAST");
    assert.equal(SEA_LAKE, sea("seaLake"), "SEA_LAKE");
    assert.equal(SEA_SHELF, mix(sea("seaCoast"), sea("seaDeep"), 0.45), "SEA_SHELF");
    for (let k = 0; k < 3; k++) {
      const [lo, hi] = [sea("seaDeep")[k], sea("seaCoast")[k]].sort((a, b) => a - b);
      assert(SEA_MIST[k] >= lo && SEA_MIST[k] <= hi, `SEA_MIST ${SEA_MIST} is between seaDeep and seaCoast`);
    }
  }],

  ["the water legend shows the palette's sea", (assert) => {
    // The Almanac draws the water table's colours as swatches: they must be the sea the map paints, whatever the
    // data file says. A file like world.json: usaciv's blues on the water rows, and a cover colour of its own.
    const file = {
      water: [
        { id: 1, name: "Open sea", color: "#1b4266" }, { id: 2, name: "Coast", color: "#2d6d97" },
        { id: 3, name: "Lake", color: "#3a80b0" },
      ],
      cover: [{ id: 5, color: "#123456" }],
    };
    const sea = [COLOR.seaDeep, COLOR.seaCoast, COLOR.seaLake];
    const water = (t) => [1, 2, 3].map((id) => t.water.find((e) => e.id === id).color);
    const cover = (t) => t.cover.map((e) => e.color ?? null);
    const defaultCover = DEFAULT_TABLES.cover.map((e) => e.color ?? null);
    const fileCover = DEFAULT_TABLES.cover.map((e) => (e.id === 5 ? "#123456" : e.color ?? null));
    assert.equal(water(resolveTables(null)), sea, "no tables in the file");
    assert.equal(water(resolveTables(file)), sea, "usaciv's blues in the file");
    assert.equal(resolveTables(file).water.find((e) => e.id === 1).name, "Open sea", "the file's names stay");
    assert.equal(cover(resolveTables(null)), defaultCover, "cover colours untouched");
    assert.equal(cover(resolveTables(file)), fileCover, "the file's cover colour stays");
    assert.equal(DEFAULT_TABLES.water.map((e) => e.color ?? null), [null, "#1b4266", "#2d6d97", "#3a80b0"],
      "DEFAULT_TABLES still mirrors the data file");
  }],

  // --- Task 6: the ground and the fields ----------------------------------------------------------------------------

  ["ground: every mood has its textures", (assert) => {
    assert.equal(BASE_FAMILIES, ["grass", "canopy", "sand", "rock", "snowrock", "marsh", "snow"]);
    const used = new Set();
    for (const m of MOOD_IDS) {
      for (const b of BASE_FAMILIES) {
        const f = moodTexture(b, m);
        assert(TEXTURE_FAMILIES.includes(f), `${b} in ${m} is ${f}, a texture family`);
        used.add(f);
      }
    }
    assert.equal(TEXTURE_FAMILIES.filter((f) => !used.has(f)), [], "every family is the ground of some mood");
    assert.equal(TEXTURE_FAMILIES.length, BASE_FAMILIES.length + 14, "the base families and 14 of the moods");
    // "The moods at a glance": what each mood makes of each base family (anything not listed stays as it is).
    const ground = (from, to) => Object.fromEntries(from.map((b) => [b, to]));
    const table = {
      shire: { grass: "turf" }, downs: { grass: "turf" }, mark: { grass: "grasssea" }, wild: { grass: "tussock" },
      darkwood: { canopy: "darkcanopy" }, goldwood: { canopy: "goldcanopy" }, haven: { canopy: "silvercanopy" },
      ash: ground(["grass", "canopy", "sand", "rock", "marsh", "snow"], "ash"),
      snow: { ...ground(["grass", "sand", "rock", "marsh"], "snowfield"), canopy: "snowcanopy" },
      saltmarsh: ground(["grass", "sand", "rock", "marsh"], "salt"),
      sun: ground(["sand", "grass"], "sunsand"),
      stone: { rock: "granite" }, whitestone: { rock: "limestone" }, wizard: ground(["rock", "sand"], "slate"),
    };
    for (const m of MOOD_IDS) {
      for (const b of BASE_FAMILIES) assert.equal(moodTexture(b, m), table[m]?.[b] ?? b, `${b} in ${m}`);
    }
    assert.equal(moodTexture("grass", "lava"), "grass", "an unknown mood keeps the ground");
  }],

  ["ground: the mood shows in the ground from the mid tier", (assert) => {
    // reliefWorld: cell 3 is flat scrub, cell 4 flat grassland.
    assert.equal(textureOf(reliefWorld("mark"), 4, "mid"), "grasssea");
    assert.equal(textureOf(reliefWorld("mark"), 4, "far"), "grass");
    assert.equal(textureOf(reliefWorld("ash"), 3, "near"), "ash");
    // At the far tier every cell keeps its base family in every mood (ruling 8); from mid up it takes its mood's.
    const bare = reliefWorld();
    const wrong = [];
    for (const id of MOOD_IDS) {
      const w = reliefWorld(id);
      for (let i = 0; i < w.grid.size; i++) {
        const base = textureOf(bare, i, "far");
        if (!BASE_FAMILIES.includes(base)) wrong.push(`cell ${i}: ${base} is not a base family`);
        if (textureOf(w, i, "far") !== base) wrong.push(`${id} cell ${i} far: ${textureOf(w, i, "far")}`);
        for (const lod of ["mid", "near", "close"]) {
          if (textureOf(w, i, lod) !== moodTexture(base, id)) wrong.push(`${id} cell ${i} ${lod}: ${textureOf(w, i, lod)}`);
        }
      }
    }
    assert.equal(wrong, []);
    // Moods read US land only: foreign land keeps its plain ground in an ash-land world.
    const ash = tiny({ mood: new Uint8Array(6).fill(MOOD_IDS.indexOf("ash")) });
    assert.equal([textureOf(ash, 0, "near"), textureOf(ash, 5, "near")], ["ash", "grass"]);
  }],

  ["fields: fields keep the survey grid in every mood", (assert) => {
    assert.equal(MOOD_IDS.map(fieldStyle), MOOD_IDS.map((m) => (m === "shire" ? "hedged" : m === "snow" ? "snow" : "plain")));
    assert.equal(fieldStyle("lava"), "plain", "an unknown mood");
    const cells = Array.from({ length: CROP.cols * CROP.rows }, (_, i) => i);
    const byCell = (groups) => {
      const m = new Map();
      for (const [key, g] of groups) for (const i of g.cells) m.set(i, { key, ...g });
      return m;
    };
    const bare = byCell(fieldGroups(cropWorld(), cells, 8));
    const keys = [...new Set([...bare.values()].map((g) => g.reg.key[0]))].sort();
    assert.equal(keys, ["e", "p"], "both survey grids: township-and-range (p) and metes-and-bounds (e)");
    const fields = cells.filter((i) => CROP.cell(i).cover === 7 && CROP.cell(i).relief <= 1);
    assert.equal([...bare.keys()].sort((a, b) => a - b), fields, "the cropland on flat and hilly ground, and nothing else");
    for (const id of MOOD_IDS) {
      const w = cropWorld(id);
      const got = byCell(fieldGroups(w, cells, 8));
      assert.equal(got.size, bare.size, `${id}: the same field cells`);
      const wrong = [];
      for (const [i, g] of got) {
        const b = bare.get(i);
        const foreign = w.raw.owner[i] === -2;
        const style = foreign ? "plain" : fieldStyle(id);
        if (!b || g.reg.key !== b.reg.key || g.reg.ang !== b.reg.ang) wrong.push(`cell ${i}: region ${g.reg.key} ${g.reg.ang}`);
        if (g.style !== style) wrong.push(`cell ${i}: style ${g.style}`);
        if (g.key !== `${g.reg.key}|${style}${foreign ? "|f" : ""}`) wrong.push(`cell ${i}: key ${g.key}`);
      }
      assert.equal(wrong.slice(0, 5), [], `${id} (${wrong.length} wrong)`);
    }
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

// A 4x1 prepared world of water: ocean at -4,000 m and at -300 m, coast at -60 m, a lake at -20 m.
function seaWorld() {
  const world = {
    version: 2, grid: { radius: 25, cols: 4, rows: 1 }, width: 4.5 * Math.sqrt(3) * 25, height: 50, margin: 0,
    owner: [-1, -1, -1, -1], county: new Array(4).fill(-1), elev: [-4000, -300, -60, -20], water: [1, 1, 2, 3],
    relief: new Array(4).fill(0), cover: new Array(4).fill(0), pct: null, states: [], counties: [], rivers: [],
  };
  return prepareWorld(world, []);
}

// A world.json-shaped grid of US land; cell(c, r) → {cover, relief, elev}.
function landWorld(cols, rows, cell) {
  const n = cols * rows, W = Math.sqrt(3) * 25;
  const world = {
    version: 2, grid: { radius: 25, cols, rows }, width: cols * W + W / 2, height: (rows - 1) * 37.5 + 50, margin: 0,
    owner: new Array(n).fill(0), county: new Array(n).fill(-1), elev: [], water: new Array(n).fill(0), relief: [], cover: [],
    pct: null, states: [{ fips: "90", abbr: "AL", name: "Alpha" }], counties: [], rivers: [],
  };
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const d = cell(c, r);
      world.cover.push(d.cover);
      world.relief.push(d.relief);
      world.elev.push(d.elev);
    }
  }
  return world;
}

// Every cover (1-11) on every relief (0-3) at the gallery's elevations, then two rows of desert (scrub and barren)
// mountains and hills at 1,800 m for the plateau branch, which a world without a projection picks by hash. With
// `mood`, every cell is in that mood.
function reliefWorld(mood) {
  const ELEV = [250, 650, 1900, 3200];
  const world = landWorld(11, 6, (c, r) => (r < 4
    ? { cover: c + 1, relief: r, elev: ELEV[r] }
    : { cover: c % 2 ? 4 : 10, relief: r === 4 ? 2 : 1, elev: 1800 }));
  return prepareWorld(world, [], mood ? { mood: new Uint8Array(66).fill(MOOD_IDS.indexOf(mood)) } : {});
}

// Scrub mountains at 2,600 m, deciduous mountains at 1,900 m, flat grassland.
const rockWorld = () => landWorld(3, 1, (c) => [{ cover: 4, relief: 2, elev: 2600 }, { cover: 1, relief: 2, elev: 1900 }, { cover: 5, relief: 0, elev: 250 }][c]);

// A grid the size of the shipped one (117 x 90 cells, margin 200), so terrain.js takes the shipped projection and both
// survey grids appear. Mostly cropland, flat or hilly; every 7th cell is grassland and every 9th mountains, neither
// of them fields. The first row is foreign land. With `mood`, every cell is in that mood.
const CROP = {
  cols: 117, rows: 90,
  cell: (i) => ({ cover: i % 7 === 3 ? 5 : 7, relief: i % 9 === 4 ? 2 : i % 5 === 0 ? 1 : 0, elev: 300 }),
};
function cropWorld(mood) {
  const world = landWorld(CROP.cols, CROP.rows, (c, r) => CROP.cell(r * CROP.cols + c));
  world.margin = 200;
  world.owner.fill(-2, 0, CROP.cols);
  return prepareWorld(world, [], mood ? { mood: new Uint8Array(CROP.cols * CROP.rows).fill(MOOD_IDS.indexOf(mood)) } : {});
}

// The relief stamps of every cell: [cell, name, x, y, k, z], rounded to 1e-6.
function reliefStamps(w, Rpx) {
  const r6 = (v) => Math.round(v * 1e6) / 1e6;
  const out = [];
  for (let i = 0; i < w.grid.size; i++) {
    for (const st of planStamps(w, i, { Rpx })) {
      if (RELIEF_KINDS.includes(st.name)) out.push([i, st.name, r6(st.x), r6(st.y), r6(st.k), r6(st.z)]);
    }
  }
  return out;
}
