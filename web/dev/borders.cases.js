// Self-test cases for the realm borders (web/js/world.js: statePairs, realmLines). Pure logic: no DOM, so the same
// cases run in a browser (dev/selftest.html) and under node (node web/dev/selftest.mjs).
// Each case is [name, fn(assert)]; assert(cond, msg) and assert.equal(a, b, msg) (deep, by JSON).
import { prepareWorld, realmLines } from "../js/world.js";

export const cases = [
  ["realm lines keep only borders between realms", (assert) => {
    const w = { stateLines: [0, 0, 1, 0, 1, 0, 2, 0], statePairs: [0, 1, 1, 2] };
    const A = { id: "a" }, B = { id: "b" };
    const realmOf = (s) => (s === 2 ? B : A);
    assert.equal(realmLines(w, realmOf), [1, 0, 2, 0]);
    // A realm's edge beside a state in no realm counts; two realm-less states share no border.
    const none = (s) => (s === 0 ? A : null);
    assert.equal(realmLines(w, none), [0, 0, 1, 0]);
  }],
  ["prepareWorld records the two owners of every state line", (assert) => {
    const states = ["A", "B", "C"].map((abbr, k) => ({ fips: String(k), abbr, name: abbr }));
    const world = {
      grid: { radius: 10, cols: 3, rows: 1 }, width: 60, height: 10,
      owner: [0, 1, 2], elev: [100, 100, 100], water: [0, 0, 0], relief: [0, 0, 0], cover: [0, 0, 0], states,
    };
    const w = prepareWorld(world, []);
    // One row of three cells: two state lines, 0|1 then 1|2 (each seen once, from its west cell).
    assert.equal(w.stateLines.length, 8);
    assert.equal(w.statePairs, [0, 1, 1, 2]);
    assert.equal(w.statePairs.length, w.stateLines.length / 2);
    assert.equal(w.realmLines, null);
  }],
];
