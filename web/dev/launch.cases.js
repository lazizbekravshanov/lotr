// Self-test cases for the launch: the site's name and address (web/js/site.js).
// Each case is [name, fn(assert)]; assert(cond, msg) and assert.equal(a, b, msg) (deep, by JSON).
import { SITE, siteHost } from "../js/site.js";
import { FONT } from "../js/theme.js";
import { DISCLAIMER, FAITH_FALLBACK, creditsHTML, faces, publishers } from "../js/app/credits.js";

export const cases = [
  ["siteHost reads an address as people write it", (assert) => {
    assert.equal(siteHost("https://www.example.org/maps/index.html"), "example.org/maps");
    assert.equal(siteHost("https://reunited-states.example/"), "reunited-states.example");
    assert.equal(siteHost("https://github.com/lazizbekravshanov/lotr"), "github.com/lazizbekravshanov/lotr");
    assert.equal(siteHost("https://lazizbek.us/lotr/"), "lazizbek.us/lotr");
    assert.equal(siteHost("https://example.org/myindex.html"), "example.org/myindex.html");
    assert.equal(siteHost(""), "");
    assert.equal(siteHost("not a url"), "");
    assert.equal(siteHost(), siteHost(SITE.url));
  }],

  ["credits: each publisher once, in the order of the sources", (assert) => {
    assert.equal(publishers([{ publisher: "A" }, { publisher: "B" }, { publisher: "A" }, {}]), ["A", "B"]);
  }],

  ["credits: what the data says is escaped", (assert) => {
    const html = creditsHTML({ sources: [{ publisher: "A & B <C>" }] });
    assert(html.includes("A &amp; B &lt;C&gt;"), "the publisher is escaped");
    assert(!html.includes("<C>"), "no raw tag from the data");
  }],

  ["credits: the faith lenses carry their source's own credit", (assert) => {
    const own = creditsHTML({ sources: [{ id: "usrc_2020", publisher: "P", license: "LICENCE TEXT" }] });
    assert(own.includes("LICENCE TEXT"), "the source's own credit");
    assert(!own.includes(FAITH_FALLBACK), "not the fallback");
    assert(creditsHTML({ sources: [] }).includes(FAITH_FALLBACK), "the fallback without sources");
  }],

  ["credits: every face the site draws with, and its licence", (assert) => {
    const first = (list) => list.split(",")[0].trim().replace(/^["']|["']$/g, "");
    assert.equal(faces().map((f) => f.family), [FONT.display, FONT.text, FONT.wordmark, FONT.runic].map(first));
    for (const f of faces()) assert(/^fonts\/[a-z0-9-]+\/OFL\.txt$/.test(f.licence), f.licence);
  }],

  ["credits: usaciv, the source and the terms", (assert) => {
    const html = creditsHTML();
    for (const part of [SITE.upstream, SITE.source, "Andrej Karpathy", "MIT", DISCLAIMER, "It is free, with no ads."]) {
      assert(html.includes(part), `the credits mention ${part}`);
    }
  }],
];
