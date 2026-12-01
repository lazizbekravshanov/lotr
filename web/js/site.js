// The name and address of the site, in one place. Keep this a plain literal of double-quoted strings, one key per
// line: tests/test_launch.py reads it as text, and index.html repeats the address because crawlers run no script.
export const SITE = {
  name: "The Reunited States",
  // The final form of the owner's address, after their site's apex-to-www 307 and Next.js's slash-stripping 308,
  // with no trailing slash. People type and see "lazizbek.us/lotr" (siteHost). It changes here and in the head of
  // index.html together; tests/test_launch.py keeps the two equal.
  url: "https://www.lazizbek.us/lotr",
  source: "https://github.com/lazizbekravshanov/lotr",
  upstream: "https://karpathy.ai/usaciv",
};

/**
 * An address as people write it: no scheme, no leading "www.", no trailing "index.html" and no trailing slash.
 * Returns "" for an empty or unparsable address; never throws.
 */
export function siteHost(url = SITE.url) {
  try {
    const u = new URL(url);
    const path = u.pathname.replace(/(^|\/)index\.html$/, "$1").replace(/\/+$/, "");
    return u.host.replace(/^www\./, "") + path;
  } catch {
    return "";
  }
}
