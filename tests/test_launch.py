"""The launch: the site's name and address (web/js/site.js) and the head of index.html that repeats them."""

import hashlib
import importlib.util
import json
import re
import shutil
import struct
import subprocess
import os
import unittest
from html.parser import HTMLParser
from pathlib import Path

WEB = Path(__file__).resolve().parent.parent / "web"
# A same-origin path that starts at the root: it would escape the /lotr/ prefix the site is served under.
ABSOLUTE = re.compile(
    r"""(?:\bfetch\(\s*|\bimport\(\s*|\bfrom\s+|\bnew URL\(\s*|\b(?:src|href|action|poster)\s*=\s*|\burl\(\s*)["']?/(?!/)"""
)
MARKS = re.compile(r"Tolkien|Middle.?earth|Hobbit|Lord of the Rings|Silmarillion|Rings of Power|\bLOTR\b", re.I)
# The SHA-256 of usaciv's own card: git show c447505:web/og-image.png | shasum -a 256
USACIV_OG_SHA256 = "c8122504376e11249b099fac496f0dc56741165720ec3d2ecf6838b367bad7d8"


def png_size(path):
    """(width, height) from a PNG's IHDR."""
    data = Path(path).read_bytes()
    assert data[:8] == b"\x89PNG\r\n\x1a\n", f"{path} is not a PNG"
    return struct.unpack(">II", data[16:24])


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
        self.assertEqual(s["url"], "https://www.lazizbek.us/lotr")
        self.assertEqual(s["source"], "https://github.com/lazizbekravshanov/lotr")
        self.assertEqual(s["upstream"], "https://karpathy.ai/usaciv")

    def test_head_agrees_with_site(self):
        s, h = site(), head()
        self.assertEqual(h[("link", "canonical")], s["url"])
        self.assertEqual(h[("meta", "og:url")], s["url"])
        self.assertEqual(h[("meta", "og:image")], s["url"] + "/og-image.png")
        self.assertEqual(h[("meta", "twitter:image")], s["url"] + "/og-image.png")
        self.assertEqual(h[("meta", "og:site_name")], s["name"])
        for key in ("title", ("meta", "og:title"), ("meta", "twitter:title")):
            self.assertTrue(h[key].startswith(s["name"]), key)

    def test_address_is_final_and_has_no_trailing_slash(self):
        """The owner's site redirects apex to www (307) and strips a trailing slash (308): this form is final."""
        url = site()["url"]
        self.assertTrue(url.startswith("https://www."), url)
        self.assertFalse(url.endswith("/"), url)
        for key in (("link", "canonical"), ("meta", "og:url")):
            self.assertEqual(head()[key], url, key)
        self.assertNotIn("//", head()[("meta", "og:image")][len("https://"):])

    def test_nothing_composes_a_path_onto_the_address(self):
        """new URL(rel, SITE.url) or SITE.url + path would drop or double "/lotr": only siteHost may read it."""
        hits = []
        for path in sorted(WEB.rglob("*.js")):
            if path.name == "site.js":
                continue
            for n, line in enumerate(path.read_text().splitlines(), 1):
                for m in re.finditer(r"\bSITE\.url\b", line):
                    if not line[: m.start()].rstrip().endswith("siteHost("):
                        hits.append("%s:%d: %s" % (path.relative_to(WEB), n, line.strip()[:100]))
        self.assertEqual(hits, [], "SITE.url is read only through siteHost:\n" + "\n".join(hits))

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
            "The real lower 48 and their public data, recast as realms of legend: every number real, a stated "
            "reason for each renamed state and city, and one switch back to the real names. A free, unofficial fan "
            "map built on Andrej Karpathy's usaciv and inspired by Tolkien.",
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


class Subpath(unittest.TestCase):
    """The site is served at https://lazizbek.us/lotr, with or without the trailing slash."""

    def _first_in_head(self):
        text = (WEB / "index.html").read_text()
        m = re.search(r"<head>\s*<script>(.*?)</script>", text, re.S)
        self.assertIsNotNone(m, "the first element in <head> must be a bare <script>")
        return text, m

    def test_base_script_comes_first(self):
        text, m = self._first_in_head()
        self.assertLess(len(m.group(1).encode()), 300)
        self.assertNotIn("document.write", m.group(1))
        charset = text.index('<meta charset="utf-8">') + len('<meta charset="utf-8">')
        self.assertGreater(charset, m.end())
        self.assertLessEqual(len(text[:charset].encode()), 1024)

    def test_base_script_adds_only_a_missing_slash(self):
        if shutil.which("node") is None:
            self.skipTest("node is not on the PATH")
        script = self._first_in_head()[1].group(1)
        expected = {
            "/": None,
            "/lotr/": None,
            "/lotr": "/lotr/",
            "//host/x": "/host/x/",
            "///a": "/a/",
            "//": None,
            "/a/b": "/a/b/",
            "/index.html": None,
            "/lotr/index.html": None,
            "/dev/apptest.html": None,
        }
        harness = (
            "const vm = require('node:vm');\n"
            "const out = {}, leaked = {};\n"
            "for (const pathname of %s) {\n"
            "  const added = [];\n"
            "  const location = { pathname };\n"
            "  const document = { createElement: (tag) => ({ tag }), head: { appendChild: (el) => added.push(el) } };\n"
            "  const context = vm.createContext({ location, document });\n"
            "  vm.runInContext(%s, context);\n"
            "  out[pathname] = added;\n"
            "  leaked[pathname] = Object.keys(context).filter((k) => k !== 'location' && k !== 'document');\n"
            "}\n"
            "console.log(JSON.stringify({ out, leaked }));\n"
        ) % (json.dumps(list(expected)), json.dumps(script))
        run = subprocess.run(["node", "-e", harness], capture_output=True, text=True, timeout=30)
        self.assertEqual(run.returncode, 0, run.stderr)
        result = json.loads(run.stdout)
        got = result["out"]
        for pathname, names in result["leaked"].items():
            self.assertEqual(names, [], "the script leaks globals at %s" % pathname)
        for pathname, base in expected.items():
            if base is None:
                self.assertEqual(got[pathname], [], pathname)
            else:
                self.assertEqual(got[pathname], [{"tag": "base", "href": base}], pathname)

    def test_absolute_path_detector(self):
        found = [
            'fetch("/data/x.json")', 'import("/js/a.js")', 'from "/js/a.js"', 'src="/a.js"', 'href="/css/a.css"',
            "url(/img.png)", 'url("/img.png")', 'new URL("/a", x)',
        ]
        clean = [
            "url(//cdn.example/a)", 'href="https://x.example/"', 'fetch("data/x.json")', 'href="#"', 'b.href = p + "/"',
        ]
        for line in found:
            self.assertIsNotNone(ABSOLUTE.search(line), line)
        for line in clean:
            self.assertIsNone(ABSOLUTE.search(line), line)

    def test_no_absolute_same_origin_paths(self):
        hits = []
        for path in sorted(WEB.rglob("*")):
            if path.suffix not in (".html", ".js", ".css") or not path.is_file():
                continue
            for n, line in enumerate(path.read_text().splitlines(), 1):
                if ABSOLUTE.search(line):
                    hits.append("%s:%d: %s" % (path.relative_to(WEB), n, line.strip()[:100]))
        self.assertEqual(hits, [], "root-relative paths escape the /lotr/ prefix:\n" + "\n".join(hits))


def _look():
    """tests/test_look.py, loaded by path so this runs under `discover -s tests` and as tests.test_launch."""
    spec = importlib.util.spec_from_file_location("test_look_by_path", WEB.parent / "tests" / "test_look.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class Credits(unittest.TestCase):
    """The About and credits view in the help dialog (web/js/app/credits.js, web/css/credits.css)."""

    def test_help_links_the_repository(self):
        self.assertNotIn("usaciv-source.zip", (WEB / "js" / "app" / "help.js").read_text())

    def test_copy_claims_only_what_the_data_and_the_almanac_hold(self):
        src = (WEB / "js" / "app" / "credits.js").read_text()
        self.assertNotIn("checksum", src)
        self.assertNotIn("every name", src)
        self.assertIn("whose new names each come with a stated reason", src)
        self.assertIn("The Almanac lists every source, with the address, date and size of each file it drew on.", src)

    def test_licence_files_exist(self):
        fonts = _look().theme_fonts()
        for key in ("display", "text", "wordmark", "runic"):
            family = re.match(r"""\s*["']?([^,"']+)""", fonts[key]).group(1).strip()
            slug = family.lower().replace(" ", "-")
            self.assertTrue((WEB / "fonts" / slug / "OFL.txt").is_file(), family)

    def test_credits_css_wears_the_palette(self):
        css = (WEB / "css" / "credits.css").read_text()
        self.assertIsNone(re.search(r"#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(", css))
        allowed = set(_look().PALETTE) | {"rule"}
        for name in re.findall(r"var\(--([\w-]+)", css):
            self.assertTrue(name in allowed or name.startswith("font-"), name)

    def test_credits_prose_in_the_text_face(self):
        css = (WEB / "css" / "credits.css").read_text()
        for selector in (".help-about p", ".help-about li"):
            rules = [body for sel, body in re.findall(r"([^{}]+)\{([^}]*)\}", css) if selector in [x.strip() for x in sel.split(",")]]
            self.assertTrue(any("var(--font-text)" in body for body in rules), selector)

    def test_head_links_credits_css(self):
        text = (WEB / "index.html").read_text()
        head_text = text[: text.index("</head>")]
        self.assertIn('<link rel="stylesheet" href="css/credits.css">', head_text)
        self.assertLess(head_text.index("css/style.css"), head_text.index("css/credits.css"))


class ShareImage(unittest.TestCase):
    """The downloadable share image (web/js/app/share.js) and the main.js lines that feed it."""

    def test_no_colour_literal(self):
        src = (WEB / "js" / "app" / "share.js").read_text()
        self.assertIsNone(re.search(r"#[0-9a-fA-F]{3,8}\b", src))
        for literal in re.findall(r"rgba?\([^)]*\)?", src):
            self.assertTrue(literal.startswith("rgba(0,0,0,"), literal)

    def test_no_usaciv_address(self):
        src = (WEB / "js" / "app" / "share.js").read_text()
        self.assertNotIn("karpathy", src)
        self.assertNotIn("SITE_URL", src)

    def test_vignette_is_the_deep_sea(self):
        self.assertNotIn("9,24,42", (WEB / "js" / "main.js").read_text())

    def test_tab_icon_is_the_glyph_alone(self):
        src = (WEB / "dev" / "card.js").read_text()
        self.assertIn("TAB_ICON = { medallion: false, shadow: false, color: COLOR.oldGoldBright }", src)
        self.assertIn('drawIcon(ictx, "brand", CARD.icon / 2, CARD.icon / 2, 176, TAB_ICON)', src)
        self.assertNotIn("EMBLEM", src)

    def test_file_name_slug_drops_accents(self):
        src = (WEB / "js" / "main.js").read_text()
        self.assertIn('.normalize("NFD").replace(/[\\u0300-\\u036f]/g, "")', src)

    def test_file_name_names_this_edition(self):
        self.assertNotIn("`united-states-", (WEB / "js" / "main.js").read_text())


@unittest.skipUnless(os.environ.get("LAUNCH") == "1", "set LAUNCH=1 to check the site is ready to launch")
class ReadyToLaunch(unittest.TestCase):
    """Skipped until the launch: the address, the social card and the tab icon are this edition's own."""

    def test_address_is_not_a_placeholder(self):
        host = re.match(r"https?://([^/]+)", site()["url"]).group(1)
        self.assertFalse(host.endswith(".example"), host)
        self.assertNotIn(".example", (WEB / "index.html").read_text().split("</head>")[0])

    def test_social_card_is_this_editions(self):
        card = WEB / "og-image.png"
        self.assertEqual(png_size(card), (1200, 630))
        self.assertNotEqual(hashlib.sha256(card.read_bytes()).hexdigest(), USACIV_OG_SHA256)

    def test_tab_icon_is_this_editions(self):
        text = (WEB / "index.html").read_text().split("</head>")[0]
        self.assertNotIn("data:image/svg+xml", text)
        found = head()
        self.assertEqual(found.get(("link", "icon")), "icon.png")
        self.assertEqual(found.get(("link", "apple-touch-icon")), "icon.png")
        self.assertEqual(png_size(WEB / "icon.png"), (180, 180))


class Deploy(unittest.TestCase):
    """vercel.json and .vercelignore: web/ is served as it is, with no install and no build."""

    ROOT = WEB.parent
    CODE = ["/", "/index.html", "/js/main.js", "/js/app/share.js", "/css/style.css", "/data/world.json", "/og-image.png"]
    FONTS = ["/fonts/eb-garamond/eb-garamond-latin.woff2", "/fonts/eb-garamond/OFL.txt"]

    def config(self):
        return json.loads((self.ROOT / "vercel.json").read_text())

    def rules_for(self, path):
        return [r for r in self.config()["headers"] if re.fullmatch(r["source"], path)]

    def values(self, path, key):
        return [h["value"] for r in self.rules_for(path) for h in r["headers"] if h["key"] == key]

    def test_vercel_serves_web_without_a_build(self):
        cfg = self.config()
        self.assertIsNone(cfg["framework"])
        self.assertEqual(cfg["installCommand"], "")
        self.assertEqual(cfg["buildCommand"], "")
        self.assertEqual(cfg["outputDirectory"], "web")

    def test_code_and_data_revalidate(self):
        for path in self.CODE:
            with self.subTest(path=path):
                self.assertEqual(self.values(path, "Cache-Control"), ["public, max-age=0, must-revalidate"])

    def test_fonts_are_immutable(self):
        for path in self.FONTS:
            with self.subTest(path=path):
                self.assertEqual(self.values(path, "Cache-Control"), ["public, max-age=31536000, immutable"])

    def test_every_response_is_nosniff(self):
        for path in self.CODE + self.FONTS:
            with self.subTest(path=path):
                self.assertIn("nosniff", self.values(path, "X-Content-Type-Options"))

    def test_dev_pages_stay_off_the_site(self):
        lines = (self.ROOT / ".vercelignore").read_text().splitlines()
        self.assertEqual([l for l in lines if l.strip() and not l.startswith("#")], ["/*", "!web", "!vercel.json", "web/dev"])
        from pipeline.package import SITE_SKIP_DIRS

        self.assertEqual(SITE_SKIP_DIRS, {"dev"})


ANNOUNCEMENT = WEB.parent / "docs" / "launch" / "announcement.md"
# X counts every link as 23 characters, however long it is. A link stops before trailing punctuation, as X reads it.
LINK = re.compile(r"""https?://\S*[^\s.,;:!?)\]'"]""")


def announcement(heading):
    """The text of docs/launch/announcement.md under "## <heading>", up to the next "## " heading."""
    text = ANNOUNCEMENT.read_text()
    m = re.search(r"^## %s[ \t]*\n(.*?)(?=^## |\Z)" % re.escape(heading), text, re.M | re.S)
    if m is None:
        raise AssertionError('%s has no "## %s" section' % (ANNOUNCEMENT.name, heading))
    return m.group(1)


def posts():
    """Each ```text block under "## The post": the posts of the thread, as the owner would paste them."""
    return re.findall(r"^```text\n(.*?)\n```[ \t]*$", announcement("The post"), re.M | re.S)


class Announcement(unittest.TestCase):
    """docs/launch/announcement.md: the draft thread for the owner to post, and the checklist before launch."""

    def test_posts_fit(self):
        found = posts()
        self.assertIn(len(found), (3, 4), "the thread is three or four posts")
        for n, post in enumerate(found, 1):
            with self.subTest(post=n):
                self.assertLessEqual(len(LINK.sub("x" * 23, post)), 280, post)

    def test_post_credits_usaciv_and_claims_no_tie(self):
        text = "\n".join(posts())
        for needle in ("usaciv", "Karpathy", "not affiliated", site()["url"]):
            self.assertIn(needle, text)

    def test_post_one_tags_usaciv_author_once(self):
        # The owner chose on 2026-11-30 to tag him: once, in post 1, beside his name. Nobody else is tagged.
        found = posts()
        self.assertIn("Andrej Karpathy (@karpathy)", found[0])
        self.assertEqual(re.findall(r"(?<![\w/.])@\w+", "\n".join(found)), ["@karpathy"])

    def test_post_names_no_place_being_swapped(self):
        text = "\n".join(posts()).lower()
        for name in ("Orthanc", "Argonath", "Hornburg"):
            self.assertNotIn(name.lower(), text)

    def test_checklist_covers_the_launch(self):
        text = announcement("Before launch")
        for needle in ("names swap merged", "LAUNCH=1", "lazizbek-dev", "/lotr/:path*", "owner's yes"):
            self.assertIn(needle, text)

    def test_checklist_fetches_the_final_address(self):
        text = announcement("Before launch")
        self.assertNotIn("https://lazizbek.us/lotr/", text)
        for needle in (site()["url"] + "/og-image.png", "answers 307", "image/png", "Sharing Debugger", "Post Inspector",
                       "Content-Security-Policy", "Deployment Protection", "CASE_FILES", "build legendarium",
                       "iPhone Safari", "Android Chrome", "only `LICENSE`"):
            self.assertIn(needle, text)


if __name__ == "__main__":
    unittest.main()
