// Self-test cases for the launch: the site's name and address (web/js/site.js).
// Each case is [name, fn(assert)]; assert(cond, msg) and assert.equal(a, b, msg) (deep, by JSON).
import { SITE, siteHost } from "../js/site.js";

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
];
