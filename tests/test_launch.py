"""The launch: the site's name and address (web/js/site.js) and the head of index.html that repeats them."""

import re
import unittest
from html.parser import HTMLParser
from pathlib import Path

WEB = Path(__file__).resolve().parent.parent / "web"
MARKS = re.compile(r"Tolkien|Middle.?earth|Hobbit|Lord of the Rings|Silmarillion|Rings of Power|\bLOTR\b", re.I)


def site():
    """SITE, read from site.js as text: {key: value}."""
    src = (WEB / "js" / "site.js").read_text()
    block = re.search(r"export const SITE = \{(.*?)\n\};", src, re.S).group(1)
    return dict(re.findall(r'^\s*(\w+): "([^"]*)",?\s*$', block, re.M))


class _Head(HTMLParser):
    def __init__(self):
        super().__init__()
        self.found = {}
        self._in_title = False
        self._done = False

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "title":
            self._in_title = True
        elif tag == "meta" and not self._done:
            key = a.get("name") or a.get("property")
            if key:
                self.found[("meta", key)] = a.get("content", "")
        elif tag == "link" and not self._done:
            self.found[("link", a.get("rel"))] = a.get("href", "")

    def handle_endtag(self, tag):
        if tag == "title":
            self._in_title = False
        elif tag == "head":
            self._done = True

    def handle_data(self, data):
        if self._in_title:
            self.found["title"] = self.found.get("title", "") + data


def head():
    """The head of index.html: "title", ("meta", name or property) -> content and ("link", rel) -> href."""
    parser = _Head()
    parser.feed((WEB / "index.html").read_text())
    return parser.found


TITLE = "The Reunited States: the real United States as a map of legend"
ALT = "Hex map of the lower 48 United States drawn as realms of legend, with city banners"


class SiteAndHead(unittest.TestCase):
    def test_site_values(self):
        s = site()
        self.assertEqual(s["name"], "The Reunited States")
        self.assertRegex(s["url"], r"^https://[^/\s]+/(\S*/)?$")
        self.assertEqual(s["source"], "https://github.com/lazizbekravshanov/lotr")
        self.assertEqual(s["upstream"], "https://karpathy.ai/usaciv")

    def test_head_agrees_with_site(self):
        s, h = site(), head()
        self.assertEqual(h[("link", "canonical")], s["url"])
        self.assertEqual(h[("meta", "og:url")], s["url"])
        self.assertEqual(h[("meta", "og:image")], s["url"] + "og-image.png")
        self.assertEqual(h[("meta", "twitter:image")], s["url"] + "og-image.png")
        self.assertEqual(h[("meta", "og:site_name")], s["name"])
        for key in ("title", ("meta", "og:title"), ("meta", "twitter:title")):
            self.assertTrue(h[key].startswith(s["name"]), key)

    def test_head_copy(self):
        h = head()
        self.assertEqual(h["title"], TITLE)
        self.assertEqual(h[("meta", "og:title")], TITLE)
        self.assertEqual(h[("meta", "twitter:title")], TITLE)
        self.assertEqual(
            h[("meta", "description")],
            "The real United States as a hex map of legend, built from public data. "
            "A free, unofficial fan map built on usaciv and inspired by Tolkien.",
        )
        self.assertEqual(
            h[("meta", "og:description")],
            "The real lower 48 and their public data, recast as realms of legend: every number real, every name "
            "with a stated reason, and one switch back to the real names. A free, unofficial fan map built on "
            "Andrej Karpathy's usaciv and inspired by Tolkien.",
        )
        self.assertEqual(
            h[("meta", "twitter:description")],
            "The real United States and its public data, recast as realms of legend. "
            "A free, unofficial fan map built on usaciv and inspired by Tolkien.",
        )
        self.assertEqual(h[("meta", "og:image:alt")], ALT)
        self.assertEqual(h[("meta", "twitter:image:alt")], ALT)
        self.assertEqual(h[("meta", "og:type")], "website")
        self.assertEqual(h[("meta", "og:image:width")], "1200")
        self.assertEqual(h[("meta", "og:image:height")], "630")
        self.assertEqual(h[("meta", "twitter:card")], "summary_large_image")
        self.assertIn(("meta", "theme-color"), h)

    def test_no_usaciv_address(self):
        h = head()
        for key, value in h.items():
            self.assertNotIn("karpathy.ai", value, key)
        for key in ("title", ("meta", "og:title"), ("meta", "twitter:title"), ("meta", "og:site_name")):
            self.assertNotIn("usaciv", h[key].lower(), key)

    def test_marks_stay_out_of_name_and_titles(self):
        h = head()
        for value in (site()["name"], h["title"], h[("meta", "og:title")], h[("meta", "twitter:title")], h[("meta", "og:site_name")]):
            self.assertIsNone(MARKS.search(value), value)

    def test_description_fits_search_results(self):
        self.assertLessEqual(len(head()[("meta", "description")]), 160)

    def test_storyboard_reads_the_address(self):
        src = (WEB / "dev" / "trailer" / "storyboard.js").read_text()
        self.assertNotIn("karpathy.ai", src)
        self.assertRegex(src, r'import \{[^}]*\bsiteHost\b[^}]*\} from "\.\./\.\./js/site\.js"')


if __name__ == "__main__":
    unittest.main()
