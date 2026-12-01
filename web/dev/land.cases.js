// Self-test cases for the land's moods (web/js/lore.js, render/art/moods.js, and the stamp plans, woods, ground
// textures, field groups and the open and hard lands' stamps of render/art/terrain.js) and the sea's colours
// (terrain.js, world.js and render/art/water.js).
// Pure logic: no DOM, so the same cases run in a browser (dev/selftest.html) and under node (node web/dev/selftest.mjs).
// Each case is [name, fn(assert)]; assert(cond, msg) and assert.equal(a, b, msg) (deep, by JSON).
import {
  planStamps, RELIEF_KINDS, ROCK_STYLES, BASE_FAMILIES, TEXTURE_FAMILIES, textureOf, fieldGroups, TREE_SETS, tileDpr,
  spriteUpx, SPRITE_BOXES, paintStamp, drawTerrainGlyphs,
} from "../js/render/art/terrain.js";
import { bucketPx } from "../js/render/art/sprites.js";
import { createLore, MOOD_IDS } from "../js/lore.js";
import {
  MOOD_TINT, moodRGB, moodOf, rockPalette, ROCK_PALETTES, moodTexture, fieldStyle, treeSet,
} from "../js/render/art/moods.js";
import { prepareWorld, terrainColors } from "../js/world.js";
import { DEFAULT_TABLES, OCEAN_DEEP, SEA_SHELF, SEA_COAST, SEA_LAKE, resolveTables } from "../js/terrain.js";
import { LAKE_RGB, SEA_MIST } from "../js/render/art/water.js";
import { COLOR } from "../js/theme.js";
import { mix, parseHex } from "../js/color.js";
import { lodFor } from "../js/render/art/lod.js";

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
    // A water id the contract does not name is open sea, as usaciv's fell back to its ocean: never a lake.
    assert.equal(terrainColors(seaWorld([4, 1, 2, 3]))[0], OCEAN_DEEP, "an unknown water id");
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
    // At the far tier every cell keeps its base family in every mood (ruling 8); from mid up it takes its mood's, but
    // for the snow's broadleaf woods (Task 9): they stand bare, so their ground is the snowfield, not snowy crowns.
    const bare = reliefWorld();
    const wrong = [];
    for (const id of MOOD_IDS) {
      const w = reliefWorld(id);
      for (let i = 0; i < w.grid.size; i++) {
        const base = textureOf(bare, i, "far");
        if (!BASE_FAMILIES.includes(base)) wrong.push(`cell ${i}: ${base} is not a base family`);
        if (textureOf(w, i, "far") !== base) wrong.push(`${id} cell ${i} far: ${textureOf(w, i, "far")}`);
        const want = id === "snow" && base === "canopy" && w.cover[i] === 1 ? "snowfield" : moodTexture(base, id);
        for (const lod of ["mid", "near", "close"]) {
          if (textureOf(w, i, lod) !== want) wrong.push(`${id} cell ${i} ${lod}: ${textureOf(w, i, lod)}`);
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

  // --- Task 7: the woods --------------------------------------------------------------------------------------------

  ["woods: every mood has a tree set", (assert) => {
    assert.equal(TREE_SETS, ["plain", "bright", "dark", "gold", "silver", "snow", "ash", "dry", "slate"]);
    for (const m of MOOD_IDS) assert(TREE_SETS.includes(treeSet(m)), `${m}: ${treeSet(m)} is a tree set`);
    // "The moods at a glance": each mood's woods; every other mood's are plain.
    const woods = {
      shire: "bright", downs: "bright", darkwood: "dark", goldwood: "gold", haven: "silver", snow: "snow", ash: "ash",
      sun: "dry", wizard: "slate",
    };
    for (const m of MOOD_IDS) assert.equal(treeSet(m), woods[m] ?? "plain", m);
    assert.equal(TREE_SETS.filter((s) => !MOOD_IDS.some((m) => treeSet(m) === s)), [], "every set is some mood's");
    assert.equal(treeSet("lava"), "plain", "an unknown mood");
  }],

  ["woods: the Golden Wood grows mallorns", (assert) => {
    // reliefWorld: cell 0 is flat deciduous forest.
    const clumps = planStamps(reliefWorld("goldwood"), 0, { Rpx: 28 }).filter((st) => st.name === "clump");
    assert(clumps.length > 0, "the cell plans clumps at the near tier");
    assert.equal([...new Set(clumps.map((st) => st.arg.split("@")[1]))], ["gold"]);
    assert.equal([...new Set(clumps.map((st) => st.arg))], ["decid@gold"]);
  }],

  ["woods: the dark woods stand denser", (assert) => {
    const clumps = (w, i, Rpx) => planStamps(w, i, { Rpx }).filter((st) => st.name === "clump").length;
    // reliefWorld: cell 0 is flat deciduous forest, 70% forest (a world without pct counts a forest cover as 70%).
    const [dark, common] = [clumps(reliefWorld("darkwood"), 0, 14), clumps(reliefWorld("common"), 0, 14)];
    assert(dark > common, `${dark} clumps in darkwood, ${common} in common, at the mid tier`);
    // Mist: pale, low wisps on the ground of about 30% of the dark woods' forest cells, at the close tier only.
    const mist = (mood, Rpx) => {
      const w = forestWorld(mood);
      const cells = [];
      for (let i = 0; i < w.grid.size; i++) {
        const st = planStamps(w, i, { Rpx }).filter((s) => s.name === "mist");
        assert(st.every((s) => s.layer === "ground"), `cell ${i}: mist lies on the ground`);
        if (st.length) cells.push(i);
      }
      return cells.length;
    };
    const n = forestWorld().grid.size;
    assert(n > 40, `${n} forest cells`);
    const m = mist("darkwood", 60);
    assert(m >= 0.15 * n && m <= 0.45 * n, `mist on ${m} of ${n} dark forest cells at the close tier`);
    assert.equal([mist("darkwood", 28), mist("common", 60), mist("goldwood", 60)], [0, 0, 0], "nowhere else");
  }],

  ["woods: snow lies on the northern woods", (assert) => {
    // reliefWorld: cell 1 is flat evergreen forest.
    for (const Rpx of [8, 14, 28, 60]) {
      const clumps = planStamps(reliefWorld("snow"), 1, { Rpx }).filter((st) => st.name === "clump");
      assert(clumps.length > 0, `clumps at R ${Rpx}px`);
      assert.equal([...new Set(clumps.map((st) => st.arg.split("@")[1]))], ["snow"], `R ${Rpx}px`);
    }
  }],

  ["woods: the ash-lands' woods are sparse", (assert) => {
    const clumps = (w, i, Rpx) => planStamps(w, i, { Rpx }).filter((st) => st.name === "clump").length;
    let fewer = 0;
    // reliefWorld: cells 0-2 are flat deciduous, evergreen and mixed forest.
    for (const Rpx of [8, 14, 28, 60]) {
      for (const i of [0, 1, 2]) {
        const [ash, common] = [clumps(reliefWorld("ash"), i, Rpx), clumps(reliefWorld("common"), i, Rpx)];
        assert(ash <= common, `cell ${i} at R ${Rpx}px: ${ash} clumps in ash, ${common} in common`);
        assert(ash >= Math.min(1, common), `cell ${i} at R ${Rpx}px: at least one clump`);
        if (ash < common) fewer++;
      }
    }
    assert(fewer > 0, "fewer clumps somewhere");
  }],

  ["woods: every tree takes its mood's set", (assert) => {
    // Flat-forest clumps and single trees, scattered trees, clumps on hill tops, wooded hills, foothills and the
    // trees inside wooded massifs (the styles with trees: their arg gains `|${set}`, other styles' does not). One
    // exception (ruling T7-1): at the far tier a massif's trees are a few pixels wide, so massifs keep plain trees
    // there and the tint carries the mood (ruling 8); from the mid tier up they take the mood's set.
    for (const id of [null, ...MOOD_IDS]) {
      const w = woodsWorld(id), set = id ? treeSet(id) : "plain";
      const wrong = [], seen = new Set();
      for (const Rpx of [8, 14, 28, 60]) {
        const massifSet = lodFor(Rpx) === "far" ? "plain" : set;
        for (let i = 0; i < w.grid.size; i++) {
          const row = Math.floor(i / 11);
          for (const st of planStamps(w, i, { Rpx })) {
            if (st.name === "clump" || st.name === "tree") {
              const [kind, s, ...more] = st.arg.split("@");
              if (!TREE_KINDS.includes(kind) || s !== set || more.length) wrong.push(`cell ${i} at R ${Rpx}px: ${st.name} ${st.arg}`);
              seen.add(`${st.name} ${row}`);
            } else if (st.name === "mtn") {
              const [style, , s, ...more] = st.arg.split("|");
              const trees = style === "green" || style === "greensnow";
              if ((trees ? s !== massifSet : s !== undefined) || more.length) wrong.push(`cell ${i} at R ${Rpx}px: mtn ${st.arg}`);
              seen.add(`${style} ${row}`);
            }
          }
        }
      }
      assert.equal(wrong.slice(0, 5), [], `${id}: ${wrong.length} wrong`);
      // Row 1's clumps stand on hill tops, which the downs keep bare (Task 8).
      const places = ["clump 0", "tree 0", "tree 1", "clump 1", "tree 2", "green 3", "clump 3", "greensnow 4", "clump 4", "rocksnow 4", "clump 5", "tree 6"]
        .filter((p) => !(id === "downs" && p === "clump 1"));
      assert.equal(places.filter((p) => !seen.has(p)), [], `${id}: the fixture plans trees in every place`);
    }
    // The home view stays cheap (ruling 8): the far tier keeps 3 variants of each clump and of each tree.
    const far = [];
    for (const id of MOOD_IDS) {
      const w = woodsWorld(id);
      for (let i = 0; i < w.grid.size; i++) far.push(...planStamps(w, i, { Rpx: 8 }).filter((st) => st.name === "clump" || st.name === "tree"));
    }
    assert(far.some((st) => st.name === "clump") && far.some((st) => st.name === "tree"), "the far tier plans clumps and trees");
    assert.equal(far.filter((st) => st.v >= 3).map((st) => `${st.name} ${st.arg} ${st.v}`), []);
  }],

  ["woods: a mood moves no tree but the dark woods', the ash-lands' and the downs' clumps", (assert) => {
    // Tree stamps keep their kind, place and size in every mood; only the flat forests' clump count changes, in the
    // dark woods (one more from the mid tier, at most 5) and the ash-lands (half, at least one), and the downs keep
    // their hill tops bare (Task 8). The Shire's farm-woods lose a clump too, where they have fields: woodsWorld has
    // none (its cells have no crop or pasture), so the Shire is unchanged here ("the Shire hedges its farm-woods").
    const flatForest = (w, i) => w.relief[i] === 0 && w.cover[i] >= 1 && w.cover[i] <= 3;
    const clumpsIn = (list, i) => list.filter((st) => st[0] === i && st[1] === "clump").length;
    const bare = woodsWorld();
    for (const Rpx of [8, 14, 28, 60]) {
      const want = treeStamps(bare, Rpx);
      for (const id of MOOD_IDS) {
        const got = treeStamps(woodsWorld(id), Rpx);
        if (id === "downs") {
          // On hills (relief 1) every clump stands on a hill top: wooded hills grow single trees.
          const hillTop = (st) => st[1] === "clump" && bare.relief[st[0]] === 1;
          assert(Rpx < 10 || want.some(hillTop), `R ${Rpx}px: the fixture has hill-top clumps`);
          assert.equal(got.filter(hillTop).length, 0, `downs at R ${Rpx}px: clumps on hill tops`);
          assert.equal(got, want.filter((st) => !hillTop(st)), `downs at R ${Rpx}px: every tree but the hill-top clumps`);
          continue;
        }
        if (id !== "darkwood" && id !== "ash") {
          assert.equal(got, want, `${id} at R ${Rpx}px`);
          continue;
        }
        const rest = (list) => list.filter((st) => !(st[1] === "clump" && flatForest(bare, st[0])));
        assert.equal(rest(got), rest(want), `${id} at R ${Rpx}px: every tree but the flat forests' clumps`);
        for (let i = 0; i < bare.grid.size; i++) {
          if (!flatForest(bare, i)) continue;
          const n = clumpsIn(want, i);
          const expect = id === "darkwood" ? (Rpx >= 10 ? Math.min(5, n + 1) : n) : n && Math.max(1, Math.floor(n / 2));
          assert.equal(clumpsIn(got, i), expect, `${id} cell ${i} at R ${Rpx}px (${n} clumps in common)`);
        }
      }
    }
  }],

  // --- Task 8: the open lands ----------------------------------------------------------------------------------------

  ["horses graze in the Mark, near and close only", (assert) => {
    const mark = openWorld("mark"), n = mark.grid.size; // flat grassland
    const [mid, near, close] = [14, 28, 60].map((Rpx) => tally(mark, Rpx, "herd"));
    assert(n >= 40, `${n} grassland cells`);
    assert(near.total >= 10, `${near.total} herds over ${n} grassland cells at the near tier`);
    assert.equal(mid.total, 0, "no herd at the mid tier");
    assert.equal(tally(openWorld("common"), 28, "herd").total, 0, "no herd in common");
    // One herd on about 45% of the cells at near; one or two on about 70% at close, where the herds seen at near stay.
    assert(near.cells.length >= 0.3 * n && near.cells.length <= 0.6 * n, `a herd on ${near.cells.length} of ${n} cells at near`);
    assert(close.cells.length >= 0.55 * n && close.cells.length <= 0.85 * n, `herds on ${close.cells.length} of ${n} cells at close`);
    assert.equal(near.cells.filter((i) => !close.cells.includes(i)), [], "the herds seen at near stay at close");
    assert.equal([near.most, close.most], [1, 2], "one herd a cell at near, up to two at close");
    assert(tally(openWorld("mark", { cover: 6 }), 28, "herd").total >= 10, "herds on the Mark's pastures too");
    assert.equal([5, 6].map((cover) => tally(openWorld("mark", { cover, relief: 1 }), 60, "herd").total), [0, 0], "herds graze the flats only");
  }],

  ["sea-grass, not meadow, in the Mark", (assert) => {
    // Tufts grow on flat grassland from the mid tier and on its hill tops from the near tier.
    for (const [relief, tiers] of [[0, [14, 28, 60]], [1, [28, 60]]]) {
      for (const Rpx of tiers) {
        const names = new Set(allStamps(openWorld("mark", { relief }), Rpx).map((st) => st.name));
        const where = `${relief ? "hills" : "flat"} at R ${Rpx}px`;
        assert(names.has("seagrass"), `sea-grass on ${where}`);
        assert(!names.has("tuft") && !names.has("meadow"), `no tuft or meadow on ${where}`);
      }
    }
    const common = new Set(allStamps(openWorld("common"), 28).map((st) => st.name));
    assert(common.has("tuft") && common.has("meadow") && !common.has("seagrass"), "common grassland keeps its tufts and meadow");
  }],

  ["the Shire hedges its farm-woods", (assert) => {
    // farmWoods: deciduous forest, 60% forest, with crop% cropland (cell 0 flat, cell 1 a wooded hill).
    const plan = (mood, crop, Rpx, i = 0) => planStamps(farmWoods(mood, crop), i, { Rpx });
    const has = (list, name) => list.some((st) => st.name === name);
    const clumps = (list) => list.filter((st) => st.name === "clump").length;
    assert(has(plan("shire", 25, 14), "hedges"), "a Shire farm-wood plans hedges at the mid tier");
    assert(!has(plan("shire", 5, 14), "hedges"), "not with 5% cropland");
    assert(!has(plan("common", 25, 14), "hedges"), "not in common");
    assert(!has(plan("shire", 25, 8), "hedges"), "not at the far tier");
    assert(has(plan("shire", 25, 28, 1), "hedges"), "under a wooded hill too");
    assert.equal(plan("shire", 25, 14).filter((st) => st.name === "hedges").map((st) => st.layer), ["ground"], "one hedges stamp, on the ground");
    // The forest clumps there drop by one (at least one), so the fields show; the far tier keeps its clump.
    for (const Rpx of [8, 14, 28, 60]) {
      const [shire, common] = [clumps(plan("shire", 25, Rpx)), clumps(plan("common", 25, Rpx))];
      assert.equal(shire, Rpx >= 10 ? Math.max(1, common - 1) : common, `R ${Rpx}px: ${shire} clumps in the Shire, ${common} in common`);
    }
    // Pasture counts with the crops; on the Shire's pastures the hedges replace the pasture.
    assert(has(planStamps(farmWoods("shire", 10, 10), 0, { Rpx: 14 }), "hedges"), "10% crop and 10% pasture");
    const pasture = new Set(allStamps(openWorld("shire", { cover: 6 }), 28).map((st) => st.name));
    assert(pasture.has("hedges") && !pasture.has("pasture"), `the Shire's pastures: ${[...pasture].join(", ")}`);
  }],

  ["standing stones on the downs, near and close", (assert) => {
    const downs = openWorld("downs", { relief: 1 }), n = downs.grid.size; // grassland hills
    const [mid, near, close] = [14, 28, 60].map((Rpx) => tally(downs, Rpx, "stones"));
    assert(near.total >= 4, `${near.total} rows or rings of stones over ${n} hill cells at the near tier`);
    assert.equal(mid.total, 0, "no stones at the mid tier");
    assert(near.cells.length <= 0.35 * n, `stones on ${near.cells.length} of ${n} hill cells (about 20%)`);
    assert.equal(close.cells, near.cells, "the same stones up close");
    assert.equal(tally(openWorld("common", { relief: 1 }), 28, "stones").total, 0, "no stones in common");
    // A hill with stones keeps its tops to them: no tufts beside them.
    const crowded = near.cells.filter((i) => planStamps(downs, i, { Rpx: 28 }).some((st) => st.name !== "hill" && st.name !== "stones"));
    assert.equal(crowded, [], "hills with stones and something else on their tops");
    // Barrows: about 12% of the hill cells, at the close tier only.
    const barrows = tally(downs, 60, "barrow");
    assert(barrows.cells.length >= 2 && barrows.cells.length <= 0.25 * n, `barrows on ${barrows.cells.length} of ${n} hill cells at close`);
    assert.equal(tally(downs, 28, "barrow").total, 0, "no barrow at the near tier");
    const suburb = openWorld("downs", { cover: 9, relief: 1 });
    assert.equal(tally(suburb, 60, "stones").total + tally(suburb, 60, "barrow").total, 0, "no stones or barrow among a suburb's houses");
    // The downs' hill tops are bare of woods: no forest clumps on them where common grows some.
    const wooded = (mood) => tally(openWorld(mood, { relief: 1, pct: { forest: 35 } }), 28, "clump").total;
    assert(wooded("common") > 0 && wooded("downs") === 0, `hill-top clumps: ${wooded("common")} in common, ${wooded("downs")} on the downs`);
  }],

  ["a butte has no hill top for the downs' stones, in any mood", (assert) => {
    // butteWorld: scrub and barren hills at 1,900 m with no projection, where about a sixth of the cells are drawn as
    // a butte (planHills gives it no tops). Every mood plans every cell at the near and close tiers without throwing,
    // and no stones or barrow stand on a butte.
    const thrown = [], perched = [];
    let buttes = 0, monuments = 0;
    for (const id of MOOD_IDS) {
      const w = butteWorld(id);
      for (const Rpx of [28, 60]) {
        for (let i = 0; i < w.grid.size; i++) {
          let st;
          try {
            st = planStamps(w, i, { Rpx });
          } catch (err) {
            thrown.push(`${id} cell ${i} at R ${Rpx}px: ${err.message}`);
            continue;
          }
          const names = st.map((s) => s.name), monument = names.includes("stones") || names.includes("barrow");
          if (names.includes("mesa")) {
            buttes++;
            if (monument) perched.push(`${id} cell ${i} at R ${Rpx}px`);
          } else if (monument) monuments++;
        }
      }
    }
    assert.equal(thrown.slice(0, 3), [], `${thrown.length} cells throw`);
    assert.equal(perched.slice(0, 3), [], "stones or a barrow on a butte");
    assert(buttes >= 100 && monuments > 0, `the fixture draws ${buttes} buttes, and the downs raise ${monuments} monuments on its other hills`);
  }],

  ["the Wild has no wildflowers", (assert) => {
    for (const relief of [0, 1]) {
      const st = allStamps(openWorld("wild", { relief }), 60);
      const where = relief ? "hills" : "flat";
      assert.equal(st.filter((s) => s.arg === "flowers").length, 0, `no flowers on the Wild's ${where} at the close tier`);
      assert(st.some((s) => s.name === "tussock"), `tussocks on the Wild's ${where}`);
      assert(!st.some((s) => s.name === "tuft" || s.name === "meadow"), `no tuft or meadow on the Wild's ${where}`);
    }
    assert(allStamps(openWorld("common"), 60).some((s) => s.arg === "flowers"), "common grassland does flower up close");
    // Boulders on about 30% of the cells and a thicket on about 25%, from the near tier.
    const wild = openWorld("wild"), n = wild.grid.size;
    const [rocks, thickets] = [tally(wild, 28, "rocks"), tally(wild, 28, "thicket")];
    assert(rocks.cells.length >= 0.15 * n && rocks.cells.length <= 0.45 * n, `boulders on ${rocks.cells.length} of ${n} cells`);
    assert(thickets.cells.length >= 0.12 * n && thickets.cells.length <= 0.4 * n, `thickets on ${thickets.cells.length} of ${n} cells`);
    assert.equal([tally(wild, 14, "rocks").total, tally(wild, 14, "thicket").total], [0, 0], "neither at the mid tier");
    assert.equal([tally(openWorld("common"), 28, "rocks").total, tally(openWorld("common"), 28, "thicket").total], [0, 0], "neither on common grassland");
    // Zooming in from near to close, they stay where they stand.
    const where = (Rpx, name) => allStamps(wild, Rpx).filter((s) => s.name === name).map((s) => [s.x, s.y, s.k].map((u) => Math.round(u * 1e6)));
    for (const name of ["rocks", "thicket"]) assert.equal(where(60, name), where(28, name), `the ${name} stay put from near to close`);
  }],

  ["a city keeps its hex in every mood", (assert) => {
    // cityWorld: every cover, flat and on hills, each cell holding a city of 5 million (a full tile from R 9px).
    for (const id of [null, ...MOOD_IDS]) {
      const w = cityWorld(id);
      const wrong = [];
      for (const Rpx of [14, 28, 60]) {
        for (let i = 0; i < w.grid.size; i++) {
          const names = planStamps(w, i, { Rpx }).map((st) => st.name);
          if (names.length > 1 || names.some((nm) => nm !== "suburbGround")) wrong.push(`cell ${i} at R ${Rpx}px: ${names.join(", ")}`);
        }
      }
      assert.equal(wrong.slice(0, 3), [], `${id}: ${wrong.length} city cells plan more than a suburban lawn`);
      // A town drawn as a dot (50,000 people at the mid tier) keeps only its relief: hills, and a wooded hill's trees.
      const town = cityWorld(id, 5e4), keep = new Set([...RELIEF_KINDS, "tree"]);
      const extra = [];
      for (let i = 0; i < town.grid.size; i++) {
        const names = planStamps(town, i, { Rpx: 14 }).map((st) => st.name).filter((nm) => !keep.has(nm));
        if (names.length) extra.push(`cell ${i}: ${names.join(", ")}`);
      }
      assert.equal(extra.slice(0, 3), [], `${id}: ${extra.length} town cells plan more than their relief`);
    }
  }],

  // --- Task 9: the hard lands ----------------------------------------------------------------------------------------

  ["the ash-lands bear no green", (assert) => {
    // Scrub at 250 m (low enough for cacti and dunes in common), flat and on hills, at the near and close tiers: ash
    // scrub in place of sage, slag in place of rocks, ash dunes, and no tuft, meadow or cactus.
    const names = (list) => new Set(list.map((st) => st.name));
    for (const Rpx of [28, 60]) {
      for (const relief of [0, 1]) {
        const where = `${relief ? "scrub hills" : "scrub flats"} at R ${Rpx}px`;
        const ash = allStamps(openWorld("ash", { cover: 4, relief }), Rpx), common = names(allStamps(openWorld("common", { cover: 4, relief }), Rpx));
        assert(common.has("sage") && common.has("rocks") && (relief || common.has("cactus")), `common ${where}: ${[...common].join(", ")}`);
        const got = names(ash);
        assert.equal(["sage", "tuft", "meadow", "cactus", "rocks"].filter((n) => got.has(n)), [], `ash ${where}`);
        assert(got.has("ashscrub") && got.has("slag"), `ash ${where}: ${[...got].join(", ")}`);
        if (!relief) {
          const dunes = ash.filter((st) => st.name === "dune");
          assert(dunes.length > 0 && dunes.every((st) => st.arg === "ash"), `ash ${where}: ${dunes.length} dunes, all of ash`);
        }
      }
      // The ash-lands' grass is leafless scrub too, flat and on hills; no green tufts under the dead woods either.
      for (const [cover, relief] of [[5, 0], [5, 1], [1, 0]]) {
        const got = allStamps(openWorld("ash", { cover, relief }), Rpx);
        assert.equal(got.filter((st) => ["tuft", "meadow", "sage", "cactus"].includes(st.name)).map((st) => st.name).slice(0, 3), [], `ash cover ${cover} relief ${relief} at R ${Rpx}px`);
      }
      assert(names(allStamps(openWorld("ash", { cover: 5 }), Rpx)).has("ashscrub"), `ash scrub on the ash-lands' grass at R ${Rpx}px`);
    }
    assert(tally(openWorld("common", { cover: 1 }), 60, "tuft").total > 0, "common broadleaf woods have tufts up close");
    // Cinder cones on about a quarter of the open flats, from the near tier; none in common, at mid or on the hills.
    for (const cover of [4, 5, 10]) {
      const ash = openWorld("ash", { cover }), n = ash.grid.size;
      const [mid, near, close] = [14, 28, 60].map((Rpx) => tally(ash, Rpx, "cinder"));
      assert(near.cells.length >= 0.1 * n && near.cells.length <= 0.4 * n, `cover ${cover}: cinder cones on ${near.cells.length} of ${n} flats at near`);
      assert.equal([mid.total, near.most], [0, 1], `cover ${cover}: none at mid, one a cell`);
      assert.equal(close.cells, near.cells, `cover ${cover}: the same cones up close`);
    }
    assert.equal(tally(openWorld("common", { cover: 4 }), 28, "cinder").total + tally(openWorld("ash", { cover: 4, relief: 1 }), 60, "cinder").total, 0, "no cone in common or on a hill");
  }],

  ["salt pans only in the salt marsh", (assert) => {
    // A barren flat's pan, from the mid tier: salt in the salt marsh, plain cracks in common, ash in the ash-lands. The
    // salt marsh's wetland is a salt pan too, in place of the marsh.
    const pans = (mood, cover, Rpx) => [...new Set(allStamps(openWorld(mood, { cover }), Rpx).map((st) => st.name)
      .filter((nm) => ["cracks", "saltpan", "ashpan", "marsh", "frozen"].includes(nm)))];
    for (const Rpx of [14, 28, 60]) {
      for (const [mood, want] of [["saltmarsh", "saltpan"], ["common", "cracks"], ["ash", "ashpan"], ["snow", "cracks"]]) {
        assert.equal(pans(mood, 10, Rpx), [want], `barren flats in ${mood} at R ${Rpx}px`);
      }
      assert.equal(pans("saltmarsh", 8, Rpx), ["saltpan"], `wetland in the salt marsh at R ${Rpx}px`);
    }
    assert(allStamps(openWorld("saltmarsh", { cover: 10 }), 28).filter((st) => st.name === "saltpan").every((st) => st.layer === "ground"), "a salt pan lies on the ground");
    // Dead reeds from the near tier: one clump on every pan at near, two up close; none at mid, and none in common.
    for (const cover of [8, 10]) {
      const salt = openWorld("saltmarsh", { cover }), n = salt.grid.size;
      const [mid, near, close] = [14, 28, 60].map((Rpx) => tally(salt, Rpx, "reeds"));
      assert.equal([mid.total, near.cells.length, near.most, close.cells.length, close.most], [0, n, 1, n, 2], `cover ${cover}`);
    }
    assert.equal(tally(openWorld("common", { cover: 8 }), 28, "reeds").total, 0, "no reeds in a common marsh");
  }],

  ["saguaros crowd the low sun-lands", (assert) => {
    // 64 scrub flats at 600 m, the low desert, at the near tier: cacti are about 55% of the small stamps in the sun-lands
    // and about 30% in common.
    const cacti = (mood, opts = {}) => tally(openWorld(mood, { cover: 4, rows: 8, elev: 600, ...opts }), 28, "cactus").total;
    const [sun, common] = [cacti("sun"), cacti("common")];
    assert(common > 0 && sun >= 1.5 * common, `${sun} cacti in the sun-lands, ${common} in common`);
    // Below 1,200 m only, where saguaros grow: none at 1,300 m; and on the low hills' tops too, where common has none.
    assert(cacti("sun", { elev: 1100 }) > 0 && cacti("common", { elev: 1100 }) === 0, "from 800 m to 1,200 m in the sun-lands only");
    assert.equal(cacti("sun", { elev: 1300 }), 0, "no saguaros at 1,300 m");
    assert(cacti("sun", { relief: 1 }) > 0 && cacti("common", { relief: 1 }) === 0, "on the low hills' tops in the sun-lands only");
    // Red rocks and olive sage in the sun-lands; common's are plain.
    const args = (mood, name) => [...new Set(allStamps(openWorld(mood, { cover: 4, rows: 8, elev: 600 }), 28).filter((st) => st.name === name).map((st) => st.arg))];
    assert.equal([args("sun", "rocks"), args("sun", "sage"), args("common", "rocks"), args("common", "sage")], [["red"], ["olive"], [""], [""]]);
  }],

  ["tors stand on stone hills, near and close", (assert) => {
    const stone = openWorld("stone", { cover: 4, relief: 1 }), n = stone.grid.size; // 48 scrub hills at 650 m
    const [mid, near, close] = [14, 28, 60].map((Rpx) => tally(stone, Rpx, "tor"));
    assert(n >= 40 && near.total >= 8, `${near.total} tors over ${n} hill cells at the near tier`);
    assert.equal(mid.total, 0, "no tor at the mid tier");
    assert.equal(tally(openWorld("common", { cover: 4, relief: 1 }), 28, "tor").total, 0, "no tor in common");
    // One on about 40% of the hills at near; up close on about 60%, two on some, the tors seen at near staying.
    assert(near.cells.length >= 0.25 * n && near.cells.length <= 0.55 * n, `a tor on ${near.cells.length} of ${n} hills at near`);
    assert(close.cells.length >= 0.45 * n && close.cells.length <= 0.75 * n, `tors on ${close.cells.length} of ${n} hills at close`);
    assert.equal(near.cells.filter((i) => !close.cells.includes(i)), [], "the tors seen at near stay at close");
    assert.equal([near.most, close.most], [1, 2], "one a hill at near, up to two at close");
    // A tor keeps the hill's tops to itself, as the downs' stones do: no sage or rocks beside it.
    const crowded = close.cells.filter((i) => planStamps(stone, i, { Rpx: 60 }).some((st) => st.name !== "hill" && st.name !== "tor"));
    assert.equal(crowded, [], "hills with a tor and something else on their tops");
    // The woods still grow there: on hills that are 30% forest a clump of trees stands on the tops too, behind the tor.
    for (const Rpx of [28, 60]) {
      const front = inFront(openWorld("stone", { cover: 4, relief: 1, pct: { forest: 30 } }), Rpx, "tor");
      assert(front.shared >= 8, `${front.shared} tors share their top with a clump at R ${Rpx}px`);
      assert.equal(front.hidden.slice(0, 3), [], `${front.hidden.length} tors drawn under a clump at R ${Rpx}px`);
    }
    // The stone's boulders are granite: on its scrub flats and hills alike.
    for (const relief of [0, 1]) {
      const rocks = allStamps(openWorld("stone", { cover: 4, relief }), 60).filter((st) => st.name === "rocks");
      assert(rocks.length > 0 && rocks.every((st) => st.arg === "granite"), `${rocks.length} rocks, all granite (relief ${relief})`);
    }
  }],

  ["white scars on Gondor's hills", (assert) => {
    // Grassland hills, and wooded hills of broadleaf forest (a forest cover with no pct counts 70% forest): limestone
    // scars on about 35% of the white stone's hills at near, two on about 55% up close; none at mid and none in common.
    for (const cover of [5, 1]) {
      const white = openWorld("whitestone", { cover, relief: 1 }), n = white.grid.size;
      const [mid, near, close] = [14, 28, 60].map((Rpx) => tally(white, Rpx, "outcrop"));
      const what = cover === 1 ? "wooded hills" : "grassland hills";
      assert(near.cells.length >= 0.2 * n && near.cells.length <= 0.5 * n, `${what}: scars on ${near.cells.length} of ${n} at near`);
      assert(close.cells.length >= 0.4 * n && close.cells.length <= 0.7 * n, `${what}: scars on ${close.cells.length} of ${n} at close`);
      assert.equal([mid.total, near.most, close.most], [0, 1, 2], `${what}: none at mid, one a hill at near, two at close`);
      assert.equal(near.cells.filter((i) => !close.cells.includes(i)), [], `${what}: the scars seen at near stay at close`);
      assert.equal(tally(openWorld("common", { cover, relief: 1 }), 28, "outcrop").total, 0, `${what}: none in common`);
    }
    // On the wooded hills a scar stands among the trees, which stay where they stood.
    const trees = (mood) => allStamps(openWorld(mood, { cover: 1, relief: 1 }), 60).filter((st) => st.name === "tree").map((st) => [st.x, st.y, st.k]);
    assert.equal(trees("whitestone"), trees("common"), "the wooded hills' trees");
    // On grassland hills that are 30% forest a clump of trees stands on the tops too, behind the scars.
    for (const Rpx of [28, 60]) {
      const front = inFront(openWorld("whitestone", { cover: 5, relief: 1, pct: { forest: 30 } }), Rpx, "outcrop");
      assert(front.shared >= 8, `${front.shared} scars share their top with a clump at R ${Rpx}px`);
      assert.equal(front.hidden.slice(0, 3), [], `${front.hidden.length} scars drawn under a clump at R ${Rpx}px`);
    }
  }],

  ["a frozen marsh in the snow", (assert) => {
    const names = (mood, Rpx) => new Set(allStamps(openWorld(mood, { cover: 8 }), Rpx).map((st) => st.name));
    for (const Rpx of [14, 28, 60]) {
      const snow = names("snow", Rpx);
      assert(snow.has("frozen") && !snow.has("marsh"), `a wetland in the snow at R ${Rpx}px: ${[...snow].join(", ")}`);
    }
    assert(names("common", 14).has("marsh") && !names("common", 14).has("frozen"), "a common wetland keeps its marsh");
  }],

  ["nothing green on the snowfields", (assert) => {
    // Grassland and pasture flats lie under wind drifts from the mid tier: no tuft, meadow, flower or green pasture.
    for (const cover of [5, 6]) {
      for (const Rpx of [14, 28, 60]) {
        const st = allStamps(openWorld("snow", { cover }), Rpx);
        assert(st.some((s) => s.name === "drift"), `drifts on cover ${cover} at R ${Rpx}px`);
        assert.equal(st.filter((s) => ["tuft", "meadow", "pasture"].includes(s.name) || s.arg === "flowers").map((s) => s.name).slice(0, 3), [], `cover ${cover} at R ${Rpx}px`);
      }
    }
    assert.equal(tally(openWorld("snow", { cover: 5 }), 8, "drift").total + tally(openWorld("common", { cover: 5 }), 28, "drift").total, 0, "no drift at the far tier or in common");
    // Nor on the snow's hills, its scrub (frosted sage, no saguaros) or under its bare broadleaves.
    assert.equal(tally(openWorld("snow", { cover: 5, relief: 1 }), 60, "tuft").total, 0, "tufts on snowy hill tops");
    assert.equal(tally(openWorld("snow", { cover: 1 }), 60, "tuft").total, 0, "tufts under the bare broadleaves");
    const scrub = allStamps(openWorld("snow", { cover: 4 }), 60);
    assert(!scrub.some((s) => s.name === "cactus") && scrub.some((s) => s.name === "sage") && scrub.filter((s) => s.name === "sage").every((s) => s.arg === "snow"), "snowy scrub");
    // No green centre pivots on its cropland (a world without a projection is pivot country).
    assert(tally(openWorld("common", { cover: 7 }), 28, "pivot").total > 0, "common cropland has pivots");
    assert.equal(tally(openWorld("snow", { cover: 7 }), 28, "pivot").total, 0, "pivots on the snow's cropland");
    // Its farmsteads have snowy roofs and a bare yard tree; the ash-lands' a dead one.
    const barns = (mood, cover) => [...new Set(allStamps(openWorld(mood, { cover }), 60).filter((s) => s.name === "barn").map((s) => s.arg))];
    assert.equal([7, 6].map((cover) => [barns("snow", cover), barns("ash", cover), barns("common", cover)]), [[["snow"], ["ash"], [""]], [["snow"], ["ash"], [""]]], "barns");
    // The ground under the bare broadleaves is the snowfield from the mid tier; the evergreen and mixed woods keep
    // their snowy canopy.
    assert.equal(["far", "mid", "near", "close"].map((lod) => textureOf(openWorld("snow", { cover: 1 }), 0, lod)), ["canopy", "snowfield", "snowfield", "snowfield"]);
    assert.equal([2, 3].map((cover) => textureOf(openWorld("snow", { cover }), 0, "near")), ["snowcanopy", "snowcanopy"]);
    assert.equal(textureOf(openWorld("common", { cover: 1 }), 0, "near"), "canopy", "common broadleaf woods");
  }],

  ["the wizard's rings are rare and close", (assert) => {
    const wiz = openWorld("wizard", { cover: 4, rows: 8, elev: 1600 }), n = wiz.grid.size; // 64 scrub flats
    const [near, close] = [28, 60].map((Rpx) => tally(wiz, Rpx, "cairns"));
    assert(n > 60 && close.total >= 3 && close.total <= 20, `${close.total} rings of cairns over ${n} flats at the close tier`);
    assert.equal([near.total, close.most], [0, 1], "none at near, one a cell up close");
    assert.equal(tally(openWorld("common", { cover: 4, rows: 8, elev: 1600 }), 60, "cairns").total, 0, "none in common");
    // On its hills too, alone on the top.
    const hills = openWorld("wizard", { cover: 4, relief: 1, rows: 8 });
    const ringed = tally(hills, 60, "cairns");
    assert(ringed.cells.length >= 3 && ringed.cells.length <= 20, `rings on ${ringed.cells.length} hills`);
    const crowded = ringed.cells.filter((i) => planStamps(hills, i, { Rpx: 60 }).some((st) => st.name !== "hill" && st.name !== "cairns"));
    assert.equal(crowded, [], "hills with a ring and something else on their tops");
    // But for the woods: on hills that are 30% forest a clump of trees stands on the tops too, behind the ring.
    const front = inFront(openWorld("wizard", { cover: 4, relief: 1, rows: 8, pct: { forest: 30 } }), 60, "cairns");
    assert(front.shared >= 3, `${front.shared} rings share their top with a clump`);
    assert.equal(front.hidden.slice(0, 3), [], `${front.hidden.length} rings drawn under a clump`);
    // Nan Curunír's sage is silver.
    const sage = allStamps(wiz, 60).filter((st) => st.name === "sage");
    assert(sage.length > 0 && sage.every((st) => st.arg === "silver"), `${sage.length} sage bushes, all silver`);
  }],

  ["a butte has no hill top for a tor, a scar or a ring of cairns", (assert) => {
    // butteWorld (see "a butte has no hill top for the downs' stones"): in the stone, the white stone and the Wizard's
    // Vale, every cell plans at the near and close tiers without throwing, and no tor, scar or ring stands on a butte,
    // while the fixture's other hills raise them.
    for (const [id, name] of [["stone", "tor"], ["whitestone", "outcrop"], ["wizard", "cairns"]]) {
      const w = butteWorld(id), thrown = [], perched = [];
      let raised = 0;
      for (const Rpx of [28, 60]) {
        for (let i = 0; i < w.grid.size; i++) {
          let names;
          try {
            names = planStamps(w, i, { Rpx }).map((st) => st.name);
          } catch (err) {
            thrown.push(`cell ${i} at R ${Rpx}px: ${err.message}`);
            continue;
          }
          if (!names.includes(name)) continue;
          if (names.includes("mesa")) perched.push(`cell ${i} at R ${Rpx}px`);
          else raised++;
        }
      }
      assert.equal(thrown.slice(0, 3), [], `${id}: ${thrown.length} cells throw`);
      assert.equal(perched.slice(0, 3), [], `${id}: a ${name} on a butte`);
      assert(raised > 0, `${id}: the other hills raise ${raised}`);
    }
  }],

  ["pattern tiles are keyed by the screen's own DPR at every zoom", (assert) => {
    // A canvas keeps its transform in float32, so the device scale terrain.js reads back is DPR × zoom rounded to
    // float32, and dividing by the zoom gives 1.9999999… for a DPR of 2, a little different at every zoom. The pattern
    // tiles are cached by that number, so each zoom painted a new set. tileDpr gives back the DPR itself.
    const wrong = [];
    let noisy = 0;
    for (const dpr of [1, 1.5, 2, 2.625, 3]) {
      for (let k = 0; k < 300; k++) {
        const s = 0.03 * 1.022 ** k * (1 + (k % 7) / 97); // css px per km, from the whole country to deep in
        const dev = Math.fround(dpr * s);
        if (dev / s !== dpr) noisy++;
        if (tileDpr(dev, s) !== dpr) wrong.push([dpr, s, tileDpr(dev, s)]);
      }
    }
    assert(noisy > 500, `float32 rounding moves the plain quotient at ${noisy} of 1500 zooms`);
    assert.equal(wrong.slice(0, 3), [], `${wrong.length} of 1500 zooms give back another DPR`);
    assert.equal(tileDpr(0, 0.4), 1, "no transform reads as DPR 1");
  }],

  ["the deepest zooms paint massifs at the 181 bucket, and every other sprite at its zoom's", (assert) => {
    // spriteUpx is the draw path's rule for the size bucket a sprite is painted at. Massifs (mtn) stop at the 181
    // bucket, itself a bucket, so the deepest zooms reuse the canvases of the zoom that paints at 181; every other
    // sprite takes its zoom's bucket all the way to 256.
    const ceiling = bucketPx(181);
    assert.equal(ceiling, 2 ** 7.5, "the ceiling is a size bucket");
    for (const v of [45, 128, 152, 181]) assert.equal(spriteUpx("mtn", bucketPx(v)), bucketPx(v), `massifs at ${v}`);
    for (const v of [215, 256]) assert.equal(spriteUpx("mtn", bucketPx(v)), ceiling, `massifs at ${v}`);
    const others = Object.keys(SPRITE_BOXES).filter((name) => name !== "mtn");
    const kinds = ["mesa", "hill", "clump", "ridge", "hedges"];
    assert(kinds.every((name) => others.includes(name)), "the registry's other sprites");
    assert.equal(others.filter((name) => spriteUpx(name, 256) !== 256 || spriteUpx(name, 90.5) !== 90.5), [],
      "sprites other than massifs held below their zoom's bucket");
  }],

  // --- the final review's fixes --------------------------------------------------------------------------------------

  ["a massif keeps its peaks and trees at every zoom", (assert) => {
    // A massif is painted once per size bucket, so a zoom repaints it. Its shapes must come out the same at every
    // bucket, as usaciv's did: only the marks that come with the size (hatching, the snow line's ink, limestone's
    // cliffs, sage dots) may change. Recorded at five buckets from the far tier to the massifs' ceiling, for every
    // style and rock, a set of woods each and all 12 variants: each peak's silhouette and snow (the Path2D fills) and
    // where every tree stands and how tall it is (its ground shadow, the one translate a tree makes) must not move.
    const UPX = [8, 14, 28, 60, 181];
    const shape = ([op, ...a]) => (op === "translate" ? [["translate", ...a]]
      : op === "fill" && a[0] instanceof RecPath ? [["fill", ...a[0].ops]] : []);
    const shapes = (arg, v, upx) => JSON.stringify(recordPaint("mtn", upx, v, arg).flatMap(shape));
    const moved = [];
    let trees = 0;
    ROCK_STYLES.forEach((style) => ROCK_PALETTES.forEach((rock, p) => {
      for (let v = 0; v < 12; v++) {
        const arg = `${style}|${rock}|${TREE_SETS[(v + p) % TREE_SETS.length]}`;
        const want = shapes(arg, v, UPX[0]);
        const n = JSON.parse(want).filter(([op]) => op === "translate").length - 1;
        assert(JSON.parse(want).some(([op]) => op === "fill") && n >= 0, `${arg} variant ${v} records its peaks`);
        trees += n;
        for (const upx of UPX.slice(1)) {
          if (shapes(arg, v, upx) !== want) moved.push(`${arg} variant ${v} at upx ${upx}`);
        }
      }
    }));
    assert(trees > 500, `${trees} trees on the wooded massifs`);
    assert.equal(moved.slice(0, 4), [], `${moved.length} massifs whose peaks or trees move from upx ${UPX[0]}`);
  }],

  ["a hill keeps its mounds, and a snowy clump its bare trees, at every zoom", (assert) => {
    // Like a massif, a hill sprite and a clump are painted once per size bucket, and their shapes must come out the
    // same at every bucket: only the marks that come with the size may change (a hill's surface dots or grass, chalk
    // scars, rocky facets and hatching; a bare tree's twigs). Recorded at the buckets from the far tier to the
    // deepest zoom, for hills of dry, green, barren and icy cover in the moods that mark them their own way (all 12
    // variants), and for the snow's broadleaf and mixed clumps (all 8 variants): each mound's outline (the Path2D
    // fills) and where each mound and tree stands (the shadows' translates), and the curves of every bare tree's limbs
    // and every conifer's tiers, must not move.
    const rgb = (cv) => parseHex(DEFAULT_TABLES.cover.find((t) => t.id === cv).color).join(".");
    const keep = (names) => ([op, ...a]) => (op === "translate" ? [["translate", ...a]]
      : op === "fill" && a[0] instanceof RecPath && names.includes("fill") ? [["fill", ...a[0].ops]]
      : op === "quadraticCurveTo" && names.includes("curves") ? [["quadraticCurveTo", ...a]] : []);
    const moved = [];
    const check = (name, arg, nv, UPX, names) => {
      for (let v = 0; v < nv; v++) {
        const shapes = (upx) => JSON.stringify(recordPaint(name, upx, v, arg).flatMap(keep(names)));
        const want = shapes(UPX[0]);
        for (const upx of UPX.slice(1)) {
          if (shapes(upx) !== want) moved.push(`${name} ${arg} variant ${v} at upx ${upx}`);
        }
      }
    };
    for (const cv of [4, 5, 10, 11]) {
      for (const mood of ["common", "downs", "stone", "snow", "ash", "wizard", "sun"]) {
        check("hill", `${cv}.${rgb(cv)}.${mood}`, 12, [8, 14, 28, 60, 128, 256], ["fill"]);
      }
    }
    for (const kind of ["decid", "mixed"]) check("clump", `${kind}@snow`, 8, [8, 14, 28, 60, 181], ["curves"]);
    const curves = recordPaint("clump", 60, 0, "decid@snow").filter(([op]) => op === "quadraticCurveTo").length;
    assert(curves >= 20, `${curves} limb curves in a snowy broadleaf clump`);
    assert.equal(moved.slice(0, 4), [], `${moved.length} hills and clumps whose shapes move from the first bucket`);
  }],

  ["the land fills every zoom of a screen from one set of pattern tiles", (assert) => {
    // drawTerrainGlyphs reads the device scale back from its context and keys the pattern tiles (textures and
    // fields) by tileDpr of it: the screen's DPR. Keyed by the plain quotient (device scale over zoom), which float32
    // makes a new number at most zooms, each zoom would paint a tile set of its own and keep it (makePattern never
    // drops one). A stub screen whose transform reads back in float32, as a canvas's does, at 12 zooms of the far tier
    // on DPR 1, 2 and 3, over 48 cells of flat grassland (one texture, no stamps): every zoom on one DPR must fill
    // with the same tile.
    const w = openWorld(null, { cover: 5 }), cells = Array.from({ length: w.grid.size }, (_, i) => i);
    const wrong = [];
    let noisy = 0;
    withCanvas(() => {
      for (const dpr of [1, 2, 3]) {
        const tiles = new Set();
        for (let k = 0; k < 12; k++) {
          const Rpx = 7.2 + k * 0.23, s = Rpx / w.grid.R, dev = Math.fround(dpr * s);
          if (dev / s !== dpr) noisy++;
          const screen = {
            getTransform: () => ({ a: dev, b: 0, c: 0, d: dev, e: 0, f: 0, is2D: true }),
            createPattern: (tile) => (tiles.add(tile), { setTransform() {} }),
            save() {}, restore() {}, fill() {}, drawImage() {},
          };
          drawTerrainGlyphs(screen, cells, w, { Rpx, s });
        }
        if (tiles.size !== 1) wrong.push(`DPR ${dpr}: ${tiles.size} tiles over 12 zooms`);
      }
    });
    assert(noisy >= 6, `float32 moves the plain quotient at ${noisy} of 36 zooms`);
    assert.equal(wrong, [], "screens whose zooms fill from tiles of their own");
  }],

  ["a mood's rock always changes the massifs it paints", (assert) => {
    // A massif's rock palette is part of its sprite key, so a palette that paints a style exactly as plain rock
    // does keeps two copies of one picture in the sprite cache (the snow's heavier snow did, on a style with no
    // snow). Every palette rockPalette gives must change the paint (recordPaint, at the near tier's bucket), for every
    // style and mood.
    const same = [];
    for (const style of ROCK_STYLES) {
      for (const mood of MOOD_IDS) {
        const rock = rockPalette(style, mood);
        if (!rock) continue;
        for (const v of [0, 7]) {
          const paint = (pal) => JSON.stringify(recordPaint("mtn", 45.25, v, `${style}|${pal}|plain`));
          if (paint(rock) === paint("")) same.push(`${style} in ${mood} (${rock}), variant ${v}`);
        }
      }
    }
    assert.equal(same.slice(0, 4), [], `${same.length} massifs a mood's rock paints as plain rock`);
    const snowy = ROCK_STYLES.filter((style) => rockPalette(style, "snow") === "snowheavy");
    assert.equal(snowy.sort(), ["greensnow", "peak", "rocksnow"], "heavier snow only on the styles with snow");
  }],
];

const TREE_KINDS = ["decid", "conif", "mixed", "conifsnow"];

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

// A 4x1 prepared world of water: ocean at -4,000 m and at -300 m, coast at -60 m, a lake at -20 m (or the water ids
// `water`).
function seaWorld(water = [1, 1, 2, 3]) {
  const world = {
    version: 2, grid: { radius: 25, cols: 4, rows: 1 }, width: 4.5 * Math.sqrt(3) * 25, height: 50, margin: 0,
    owner: [-1, -1, -1, -1], county: new Array(4).fill(-1), elev: [-4000, -300, -60, -20], water,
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

// Every place a tree grows: covers 1-11 across, and down the rows (relief, elevation, % forest on the forest covers
// and on the others):
//   0  flat, 250 m, 90 / 35: flat forest (clumps, single trees up close); scattered trees elsewhere
//   1  hills, 650 m, 35 / 35: wooded hills on the forest covers; clumps on the hill tops elsewhere
//   2  hills, 650 m, 50 / 50: wooded hills on every cover
//   3  mountains, 1,900 m, 70 / 70: green massifs, with foothill clumps on the forest covers
//   4  mountains, 3,200 m, 70 / 70: snowy massifs (greensnow, rocksnow on the desert covers), conifsnow foothills
//   5  flat, 2,400 m, 90 / 35: conifsnow clumps on the evergreen cover
//   6  flat, 1,600 m, 90 / 35: scattered conifers
// With `mood`, every cell is in that mood.
const WOODS_ROWS = [[0, 250, 90, 35], [1, 650, 35, 35], [1, 650, 50, 50], [2, 1900, 70, 70], [2, 3200, 70, 70], [0, 2400, 90, 35], [0, 1600, 90, 35]];
function woodsWorld(mood) {
  const world = landWorld(11, WOODS_ROWS.length, (c, r) => ({ cover: c + 1, relief: WOODS_ROWS[r][0], elev: WOODS_ROWS[r][1] }));
  world.pct = { forest: world.cover.map((cv, i) => WOODS_ROWS[Math.floor(i / 11)][cv <= 3 ? 2 : 3]) };
  return prepareWorld(world, [], mood ? { mood: new Uint8Array(world.cover.length).fill(MOOD_IDS.indexOf(mood)) } : {});
}

// 48 cells of flat forest (deciduous, evergreen and mixed in turn) at 250 m, 70% forest (no pct). With `mood`, every
// cell is in that mood.
function forestWorld(mood) {
  const world = landWorld(8, 6, (c, r) => ({ cover: 1 + ((c + r) % 3), relief: 0, elev: 250 }));
  return prepareWorld(world, [], mood ? { mood: new Uint8Array(48).fill(MOOD_IDS.indexOf(mood)) } : {});
}

// The tree stamps (clump, tree) of every cell, without their set: [cell, name, kind, x, y, k, z], rounded to 1e-6.
function treeStamps(w, Rpx) {
  const r6 = (v) => Math.round(v * 1e6) / 1e6;
  const out = [];
  for (let i = 0; i < w.grid.size; i++) {
    for (const st of planStamps(w, i, { Rpx })) {
      if (st.name === "clump" || st.name === "tree") out.push([i, st.name, st.arg.split("@")[0], r6(st.x), r6(st.y), r6(st.k), r6(st.z)]);
    }
  }
  return out;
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

// 8 x `rows` cells (48 by default) of one cover on one relief, at `elev` (by default 250 m flat, 650 m on hills), each
// with the shares in `pct` (by world.json pct key) or none. With `mood`, every cell is in that mood.
function openWorld(mood, { cover = 5, relief = 0, pct = null, elev = relief ? 650 : 250, rows = 6 } = {}) {
  const n = 8 * rows;
  const world = landWorld(8, rows, () => ({ cover, relief, elev }));
  if (pct) world.pct = Object.fromEntries(Object.entries(pct).map(([key, v]) => [key, new Array(n).fill(v)]));
  return prepareWorld(world, [], mood ? { mood: new Uint8Array(n).fill(MOOD_IDS.indexOf(mood)) } : {});
}

// Deciduous forest, 60% forest, with `crop`% cropland and `pasture`% pasture: cell 0 flat at 250 m, cell 1 a wooded
// hill at 650 m, cell 2 flat. With `mood`, every cell is in that mood.
function farmWoods(mood, crop, pasture = 0) {
  const world = landWorld(3, 1, (c) => ({ cover: 1, relief: c === 1 ? 1 : 0, elev: c === 1 ? 650 : 250 }));
  world.pct = { forest: [60, 60, 60], crop: [crop, crop, crop], pasture: [pasture, pasture, pasture] };
  return prepareWorld(world, [], mood ? { mood: new Uint8Array(3).fill(MOOD_IDS.indexOf(mood)) } : {});
}

// Covers 1-11, flat (row 0) and on hills (row 1), every cell holding a city of `population` (5 million: a full tile
// from R 9px); the forests are farm-woods (60% forest, 25% crop), the other covers 35% forest. With `mood`, every cell
// is in that mood.
function cityWorld(mood, population = 5e6) {
  const world = landWorld(11, 2, (c, r) => ({ cover: c + 1, relief: r, elev: r ? 650 : 250 }));
  world.pct = { forest: world.cover.map((cv) => (cv <= 3 ? 60 : 35)), crop: new Array(22).fill(25) };
  const cities = world.cover.map((_, i) => ({ id: `t${i}`, name: `Town ${i}`, cell: i, population }));
  return prepareWorld(world, cities, mood ? { mood: new Uint8Array(22).fill(MOOD_IDS.indexOf(mood)) } : {});
}

// 100 desert hills (scrub and barren in turn) at 1,900 m, in the plateau's height band: with no projection, terrain.js
// picks about half of them as plateau by hash and draws a third of those as a butte. With `mood`, every cell is in it.
function butteWorld(mood) {
  const world = landWorld(10, 10, (c, r) => ({ cover: (c + r) % 2 ? 4 : 10, relief: 1, elev: 1900 }));
  return prepareWorld(world, [], mood ? { mood: new Uint8Array(100).fill(MOOD_IDS.indexOf(mood)) } : {});
}

// Every stamp of every cell at R `Rpx`.
const allStamps = (w, Rpx) => Array.from({ length: w.grid.size }, (_, i) => planStamps(w, i, { Rpx })).flat();

// The stamps named `name` at R `Rpx`: the cells that plan any (cells), how many in all (total) and the most in a cell.
function tally(w, Rpx, name) {
  const cells = [];
  let total = 0, most = 0;
  for (let i = 0; i < w.grid.size; i++) {
    const k = planStamps(w, i, { Rpx }).filter((st) => st.name === name).length;
    if (k) cells.push(i);
    total += k;
    most = Math.max(most, k);
  }
  return { cells, total, most };
}

// The monuments named `name` (tor, outcrop, cairns) on the hill tops of w at R `Rpx`, against the clumps of trees on the
// same top: `shared` counts the pairs, `hidden` lists the cells where a clump is drawn after its top's monument, over it.
// planStamps lists the upright stamps in drawing order; whatever stands on a top is a few thousandths of R in front of
// its mound's base line (z), and the cell's other mounds stand a tenth of R or more away.
function inFront(w, Rpx, name) {
  const hidden = [];
  let shared = 0;
  for (let i = 0; i < w.grid.size; i++) {
    const up = planStamps(w, i, { Rpx }).filter((st) => st.layer === "upright");
    up.forEach((m, k) => {
      if (m.name !== name) return;
      up.forEach((c, j) => {
        if (c.name !== "clump" || Math.abs(c.z - m.z) > 0.01 * w.grid.R) return;
        shared++;
        if (j > k) hidden.push(`cell ${i}`);
      });
    });
  }
  return { shared, hidden };
}

// Runs fn with stand-ins for the canvas classes node lacks (Path2D, DOMMatrix, OffscreenCanvas): objects that take any
// call and do nothing. A browser keeps its own. Each OffscreenCanvas is a new object, so a test can tell tiles apart.
function withCanvas(fn) {
  const nothing = new Proxy(function () {}, {
    get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : nothing),
    apply: () => nothing, construct: () => nothing, set: () => true,
  });
  const stand = { Path2D: nothing, DOMMatrix: nothing, OffscreenCanvas: class { getContext() { return nothing; } } };
  const added = Object.keys(stand).filter((name) => typeof globalThis[name] === "undefined");
  for (const name of added) globalThis[name] = stand[name];
  try {
    return fn();
  } finally {
    for (const name of added) delete globalThis[name];
  }
}

// A path that records how it is built ([op, ...args] in `ops`), standing in for Path2D while recordPaint paints.
class RecPath {
  constructor(from) {
    this.ops = from instanceof RecPath ? [...from.ops] : [];
  }
}
for (const op of "moveTo lineTo quadraticCurveTo bezierCurveTo arc arcTo ellipse rect closePath".split(" ")) {
  RecPath.prototype[op] = function (...args) {
    this.ops.push([op, ...args]);
  };
}

// What sprite `name` (variant v, arg) does to its canvas when painted at `upx` (terrain.js paintStamp): every call as
// [method, ...args] and every property it sets as [`${property}=`, value], in order; the paths it builds are RecPaths.
// No canvas is needed, so it runs under node too; Path2D is swapped for RecPath only while the sprite paints.
function recordPaint(name, upx, v, arg) {
  const ops = [];
  const gradient = { addColorStop: (...args) => ops.push(["addColorStop", ...args]) };
  const g = new Proxy({}, {
    get: (_, key) => (typeof key !== "string" ? undefined
      : key.startsWith("create") ? (...args) => (ops.push([key, ...args]), gradient)
      : (...args) => { ops.push([key, ...args]); }),
    set: (_, key, value) => (ops.push([`${String(key)}=`, value]), true),
  });
  const own = Object.getOwnPropertyDescriptor(globalThis, "Path2D");
  globalThis.Path2D = RecPath;
  try {
    paintStamp(g, name, upx, v, arg);
  } finally {
    if (own) Object.defineProperty(globalThis, "Path2D", own);
    else delete globalThis.Path2D;
  }
  return ops;
}
