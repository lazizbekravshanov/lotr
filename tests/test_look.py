"""The look of the site: fonts and canvas colours have one home, web/js/theme.js."""

import hashlib
import importlib.util
import json
import re
import unicodedata
import unittest
from pathlib import Path
from urllib.parse import unquote

WEB = Path(__file__).resolve().parent.parent / "web"
# A font licence that reserves a font name (OFL section 3) forbids a Modified Version under that name, and a subset or
# a converted file is one. Such a face ships as the upstream file itself, pinned here by its git blob hash and size,
# as GitHub's contents API reports them for google/fonts.
UNMODIFIED = {
    "uncial-antiqua/UncialAntiqua-Regular.ttf": ("4e801dc5faa225e11cab23ebe99c7daa47e0a76d", 63404),
}
FONT_SUFFIXES = (".woff2", ".woff", ".ttf", ".otf")
FONT_KEYS = ("display", "text", "wordmark", "sans", "runic")
FONT_NAMES = re.compile(r"Palatino|Georgia|Book Antiqua|Garamond|IM Fell|Uncial|-apple-system|Segoe UI|system-ui")


def load_generator():
    """The colour reader of the fixture generator, so the tests normalise colours as the fixture was made."""
    spec = importlib.util.spec_from_file_location("make_usaciv_colours", WEB.parent / "tests" / "fixtures" / "make_usaciv_colours.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def kebab(name):
    return re.sub(r"([A-Z0-9])", lambda m: "-" + m.group(1).lower(), name)


def theme_colours():
    """The COLOR object of theme.js, read as text: {key: #rrggbb}."""
    src = (WEB / "js" / "theme.js").read_text()
    block = re.search(r"export const COLOR = \{(.*?)\n\};", src, re.S).group(1)
    return dict(re.findall(r"^\s*(\w+): '(#[0-9a-f]{6})',?\s*$", block, re.M))


def theme_fonts():
    """The FONT object of theme.js, read as text: {key: font list}."""
    src = (WEB / "js" / "theme.js").read_text()
    block = re.search(r"export const FONT = \{(.*?)\n\};", src, re.S).group(1)
    return dict(re.findall(r"^\s*(\w+): '(.*)',?\s*$", block, re.M))


def theme_text_pairs():
    """The TEXT_PAIRS list of theme.js, read as text: [(text token, ground token)] in CSS names; None without one."""
    src = (WEB / "js" / "theme.js").read_text()
    m = re.search(r"export const TEXT_PAIRS = \[(.*?)\n\];", src, re.S)
    if not m:
        return None
    entry = r"\['(\w+)', '(\w+)'\]"
    rest = re.sub(r"[\s,]+", " ", re.sub(r"//.*", "", re.sub(entry, "", m.group(1)))).strip()
    if rest:
        raise ValueError(f"theme.js TEXT_PAIRS holds an entry this reader cannot parse: {rest}")
    return [(kebab(a), kebab(b)) for a, b in re.findall(entry, m.group(1))]


def root_block(css):
    return re.search(r":root \{(.*?)\n\}", css, re.S).group(0)


class OneFontHome(unittest.TestCase):
    def test_no_font_stack_outside_theme(self):
        # fonts.css holds the @font-face rules, which must name the families.
        found = []
        for path in sorted((WEB / "js").rglob("*.js")):
            if path.name == "theme.js":
                continue
            found += [f"{path.relative_to(WEB)}:{n}" for n, line in enumerate(path.read_text().splitlines(), 1) if FONT_NAMES.search(line)]
        for path in sorted((WEB / "css").glob("*.css")):
            if path.name == "fonts.css":
                continue
            text = path.read_text()
            if path.name == "style.css":
                text = text.replace(root_block(text), "")
            found += [f"{path.relative_to(WEB)}:{n}" for n, line in enumerate(text.splitlines(), 1) if FONT_NAMES.search(line)]
        self.assertEqual(found, [])

    def test_css_tokens_match_theme(self):
        root = root_block((WEB / "css" / "style.css").read_text())
        fonts = theme_fonts()
        self.assertEqual(sorted(fonts), sorted(FONT_KEYS))
        for key in FONT_KEYS:
            m = re.search(rf"--font-{key}:\s*(.*?);", root)
            self.assertIsNotNone(m, f"--font-{key} missing from :root")
            self.assertEqual(m.group(1), fonts[key], key)

    def test_old_font_tokens_gone(self):
        found = []
        for path in sorted(WEB.glob("css/*.css")) + sorted(WEB.glob("js/**/*.js")):
            found += [f"{path.relative_to(WEB)}:{n}" for n, line in enumerate(path.read_text().splitlines(), 1) if re.search(r"--(serif|sans)\b", line)]
        self.assertEqual(found, [])


def font_files():
    """Every font file under web/fonts, as paths relative to it."""
    return sorted(p.relative_to(WEB / "fonts").as_posix() for p in (WEB / "fonts").rglob("*") if p.suffix in FONT_SUFFIXES)


def git_blob_sha(data):
    return hashlib.sha1(b"blob %d\0" % len(data) + data).hexdigest()


class Fonts(unittest.TestCase):
    def test_budget(self):
        files = font_files()
        # woff2 throughout, except a face that must ship as its unmodified upstream file.
        self.assertEqual([f for f in files if not f.endswith(".woff2") and f not in UNMODIFIED], [])
        total = sum((WEB / "fonts" / f).stat().st_size for f in files)
        self.assertGreater(total, 0, "no fonts under web/fonts")
        self.assertLess(total, 250_000)

    def test_reserved_names_ship_unmodified(self):
        reserving = [p.parent.name for p in sorted((WEB / "fonts").glob("*/OFL.txt"))
                     if re.search(r'with Reserved Font Names?\s+"', p.read_text())]
        self.assertIn("uncial-antiqua", reserving)
        for folder in reserving:
            with self.subTest(folder=folder):
                shipped = [f for f in font_files() if f.startswith(folder + "/")]
                self.assertTrue(shipped, f"{folder} ships no font")
                self.assertEqual([f for f in shipped if f not in UNMODIFIED], [], "only the upstream file may ship")
                for f in shipped:
                    data = (WEB / "fonts" / f).read_bytes()
                    self.assertEqual((git_blob_sha(data), len(data)), UNMODIFIED[f], f)

    def test_licences(self):
        folders = {(WEB / "fonts" / f).parent for f in font_files()}
        self.assertTrue(folders, "no fonts under web/fonts")
        for folder in folders:
            licence = folder / "OFL.txt"
            self.assertTrue(licence.is_file(), f"{folder.name} has no OFL.txt")
            self.assertIn("SIL OPEN FONT LICENSE", licence.read_text())

    def test_css_points_at_files(self):
        css = (WEB / "css" / "fonts.css").read_text()
        for url in re.findall(r"url\(['\"]?(.*?)['\"]?\)", css):
            self.assertTrue((WEB / "css" / url).resolve().is_file(), f"fonts.css points at {url}")
        faced = {m.strip("'\"") for m in re.findall(r"font-family:\s*(.*?);", css)}
        fonts = theme_fonts()
        for key in ("display", "text", "wordmark", "runic"):
            first = fonts[key].split(",")[0].strip().strip("'\"")
            self.assertIn(first, faced, f"no @font-face for {first}")

    def test_prose_is_in_the_text_face(self):
        # Running prose in the chrome is set in EB Garamond; labels, tables and figures keep the sans, names the display face.
        # The legend is the only place lens descriptions show (the picker's tiles carry names; descriptions are title
        # attributes). The map tooltip's own labels and figures stay sans; its sentences are .tip-note (the source and
        # caveat line that ext/layers/tips.js prints) and .tip-why (a lore reason).
        prose = ["#pedia-body", ".help-row", ".help-foot", ".legend .desc", ".lg-note", ".yr-def", ".yr-ctx", ".lore-card",
                 ".tooltip .tip-note", ".tooltip .tip-why"]
        css = "".join((WEB / "css" / name).read_text() for name in ("style.css", "cityview.css"))
        css = re.sub(r"/\*.*?\*/", "", css, flags=re.S)
        face = {}
        for selectors, body in re.findall(r"([^{}]+)\{([^{}]*)\}", css):
            m = re.search(r"(?<![\w-])font(?:-family)?:\s*[^;]*?(var\(--font-\w+\))", body)
            if m:
                for sel in selectors.split(","):
                    face[sel.strip()] = m.group(1)
        self.assertEqual({sel: face.get(sel) for sel in prose}, {sel: "var(--font-text)" for sel in prose})

    def test_figures_are_not_in_the_display_face(self):
        # IM Fell has no tabular figures, so dense numbers are set in the sans (spec section 7).
        found = []
        for path in sorted(WEB.glob("css/*.css")):
            for selector, body in re.findall(r"([^{}]+)\{([^{}]*)\}", path.read_text()):
                if "tabular-nums" in body and "--font-display" in body:
                    found.append(f"{path.name}: {selector.strip()}")
        self.assertEqual(found, [])


# The art-direction palette, as CSS token -> value. Every one is also a COLOR key, except --rule.
PALETTE = {
    "night": "#0e1512", "night-raised": "#17221d", "bone": "#e8e2cf", "bone-dim": "#b3ab92",
    "old-gold": "#c8a252", "old-gold-bright": "#ecd08e", "rubric": "#b3331c", "rubric-on-dark": "#e2633f",
    "mithril": "#c9d6dc", "sea-deep": "#0b2030", "sea-coast": "#1c4c63", "sea-lake": "#2a6884",
    "paper": "#f2e8cf", "paper-2": "#e6d6ae", "iron-gall": "#1f1a17", "sepia": "#3b2a1e",
    "rise": "#8fc47a", "fall": "#e58a6a",
}
RULE = "color-mix(in srgb, var(--old-gold) 55%, transparent)"

# Colours that usaciv used and the palette keeps on purpose, each with its reason.
ALLOWED = {"#ecd08e": "spec section 7 names it"}


# Rules whose `color` paints no text, with the reason each is exempt from the contrast check.
RULE_CONTRAST_EXEMPT = {}


# Rules whose translucent `color` is not text (or is a state WCAG exempts), with the reason each is exempt.
TRANSLUCENT_EXEMPT = {}


def translucent_over_night(value, tokens):
    """A colour with alpha, composited over night as #rrggbb; None when it is opaque or not a colour this test knows."""
    value = value.strip()
    rgba = re.fullmatch(r"rgba\(\s*(\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\s*\)", value)
    if rgba:
        r, g, b, alpha = rgba.groups()
        return translucent_over_night(f"color-mix(in srgb, #{int(r):02x}{int(g):02x}{int(b):02x} {float(alpha) * 100}%, transparent)", tokens)
    m = re.fullmatch(r"color-mix\(in srgb,\s*(.*)\)", value)
    if not m:
        return None
    (a, b) = split_top(m.group(1))
    pa = re.fullmatch(r"(.*?)\s+([\d.]+)%", a)
    if b != "transparent" or not pa:
        return None
    ca = resolve(pa.group(1), tokens)
    if not ca:
        return None
    return resolve(f"color-mix(in srgb, {ca} {pa.group(2)}%, {PALETTE['night']})", tokens)


def lum(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    c = [x / 12.92 if x <= 0.03928 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]


def ratio(a, b):
    hi, lo = sorted((lum(a), lum(b)), reverse=True)
    return (hi + 0.05) / (lo + 0.05)


def split_top(text):
    """Splits on commas outside brackets."""
    parts, depth, cur = [], 0, ""
    for ch in text:
        depth += (ch == "(") - (ch == ")")
        if ch == "," and depth == 0:
            parts.append(cur.strip())
            cur = ""
        else:
            cur += ch
    return parts + [cur.strip()]


def resolve(value, tokens):
    """A CSS colour as #rrggbb, or None when it is not opaque or not a colour this test knows."""
    value = value.strip()
    if value.startswith("var("):
        return resolve(tokens.get(value[4:-1].split(",")[0].strip()), tokens) if value[4:-1].split(",")[0].strip() in tokens else None
    if re.fullmatch(r"#[0-9a-fA-F]{6}", value):
        return value.lower()
    m = re.fullmatch(r"color-mix\(in srgb,\s*(.*)\)", value)
    if not m:
        return None
    (a, b) = split_top(m.group(1))
    pa = re.fullmatch(r"(.*?)\s+([\d.]+)%", a)
    ca, cb = resolve(pa.group(1), tokens), resolve(b, tokens)
    if not (ca and cb):
        return None
    p = float(pa.group(2)) / 100
    return "#" + "".join("%02x" % round(int(ca[i:i + 2], 16) * p + int(cb[i:i + 2], 16) * (1 - p)) for i in (1, 3, 5))


def background_stops(value, tokens):
    """The opaque colours a background value paints; stops with alpha or that are not colours are skipped."""
    m = re.fullmatch(r"(?:linear|radial)-gradient\((.*)\)", value.strip())
    parts = split_top(m.group(1))[1:] if m else [value]
    stops = []
    for part in parts:
        part = re.sub(r"\s+\d+(\.\d+)?%$", "", part.strip())
        c = resolve(part, tokens)
        if c:
            stops.append(c)
    return stops


def main_chrome_files():
    """The files wearing the palette so far: the main chrome, the City View and the Advisors."""
    files = [WEB / "index.html", WEB / "css" / "style.css", WEB / "js" / "main.js"]
    files += sorted((WEB / "js" / "ui").glob("*.js"))
    files += [p for p in sorted((WEB / "js" / "app").glob("*.js")) if p.name != "share.js"]
    files += [WEB / "css" / "cityview.css", WEB / "css" / "advisors.css"]
    files += [WEB / "js" / "ext" / "advisors" / "index.js", WEB / "js" / "ext" / "cityView" / "screen.js"]
    return files


class Palette(unittest.TestCase):
    def test_root_tokens(self):
        root = root_block((WEB / "css" / "style.css").read_text())
        for name, value in PALETTE.items():
            m = re.search(rf"--{name}:\s*(.*?);", root)
            self.assertIsNotNone(m, f"--{name} missing from :root")
            self.assertEqual(m.group(1).lower(), value, name)
        m = re.search(r"--rule:\s*(.*?);", root)
        self.assertIsNotNone(m, "--rule missing from :root")
        self.assertEqual(m.group(1), RULE)

    def test_theme_matches_css(self):
        root = root_block((WEB / "css" / "style.css").read_text())
        colours = theme_colours()
        self.assertEqual(sorted(kebab(k) for k in colours), sorted(PALETTE))
        for key, value in colours.items():
            self.assertEqual(re.search(rf"--{kebab(key)}:\s*(.*?);", root).group(1).lower(), value, key)

    def test_no_usaciv_colour(self):
        fixture = json.loads((WEB.parent / "tests" / "fixtures" / "usaciv_chrome_colours.json").read_text())
        old = set(fixture["colours"])
        read = load_generator().colours_in
        found = []
        for path in main_chrome_files():
            for n, line in enumerate(path.read_text().splitlines(), 1):
                # A data: URL writes # as %23, so each line is read decoded as well.
                found += [f"{path.relative_to(WEB)}:{n} {c}" for c in sorted(read(unquote(line)) & old) if c not in ALLOWED]
        self.assertEqual(found, [])
        self.assertTrue(all(ALLOWED.values()), "every ALLOWED entry gives a reason")

    def test_no_usaciv_token_names(self):
        fixture = json.loads((WEB.parent / "tests" / "fixtures" / "usaciv_chrome_colours.json").read_text())
        names = "|".join(re.escape(t) for t in fixture["tokens"])
        found = []
        for path in sorted(WEB.glob("css/*.css")) + sorted(WEB.glob("js/**/*.js")):
            found += [f"{path.relative_to(WEB)}:{n}" for n, line in enumerate(path.read_text().splitlines(), 1) if re.search(rf"(?<![\w-])({names})(?![\w-])", line)]
        self.assertEqual(found, [])

    def test_text_pairs(self):
        # The pairs of text and ground that must reach 4.5:1 live in theme.js, where the gallery's Palette sheet
        # reads them too.
        for fg, bg in theme_text_pairs():
            self.assertGreaterEqual(ratio(PALETTE[fg], PALETTE[bg]), 4.5, f"{fg} on {bg}")

    def test_text_pairs_live_in_theme(self):
        pairs = theme_text_pairs()
        self.assertTrue(pairs, "theme.js exports no TEXT_PAIRS")
        self.assertEqual([p for p in pairs if not set(p) <= set(PALETTE)], [], "every pair names two palette tokens")
        self.assertEqual(len(set(pairs)), len(pairs), "no pair is listed twice")

    def test_rule_contrast(self):
        # A rule that sets both color and a background must keep its text readable on every opaque stop.
        style = (WEB / "css" / "style.css").read_text()
        tokens = dict(re.findall(r"^\s*(--[\w-]+):\s*(.*?);", root_block(style), re.M))
        found = []
        for name in ("style.css", "cityview.css", "advisors.css"):
            css = (WEB / "css" / name).read_text().replace(root_block(style), "")
            for selector, body in re.findall(r"([^{}]+)\{([^{}]*)\}", css):
                props = dict(re.findall(r"(?<![\w-])([\w-]+):\s*(.*?)(?:;|$)", body.replace("\n", " ")))
                if "color" not in props or "background" not in props or selector.strip() in RULE_CONTRAST_EXEMPT:
                    continue
                fg = resolve(props["color"], tokens)
                for bg in background_stops(props["background"], tokens) if fg else []:
                    if ratio(fg, bg) < 4.5:
                        found.append(f"{name}: {selector.strip()}: {props['color']} on {bg} is {ratio(fg, bg):.1f}:1")
        self.assertEqual(found, [])

    def test_translucent_text_contrast(self):
        # Text whose colour has alpha and whose rule paints no opaque background sits on a panel; composite it over night.
        style = (WEB / "css" / "style.css").read_text()
        tokens = dict(re.findall(r"^\s*(--[\w-]+):\s*(.*?);", root_block(style), re.M))
        found = []
        for name in ("style.css", "cityview.css", "advisors.css"):
            css = (WEB / "css" / name).read_text().replace(root_block(style), "")
            for selector, body in re.findall(r"([^{}]+)\{([^{}]*)\}", css):
                sel = selector.strip().split("*/")[-1].strip()
                props = dict(re.findall(r"(?<![\w-])([\w-]+):\s*(.*?)(?:;|$)", body.replace("\n", " ")))
                color = props.get("color", "")
                if not color or sel in TRANSLUCENT_EXEMPT or background_stops(props.get("background", ""), tokens):
                    continue
                fg = translucent_over_night(color, tokens)
                if fg and ratio(fg, PALETTE["night"]) < 4.5:
                    found.append(f"{name}: {sel}: {color} over night is {ratio(fg, PALETTE['night']):.1f}:1")
        self.assertEqual(found, [])

    def test_rubric_only_on_paper(self):
        found = []
        for path in sorted(WEB.glob("css/*.css")):
            found += [f"{path.relative_to(WEB)}:{n}" for n, line in enumerate(path.read_text().splitlines(), 1) if re.search(r"(?<![\w-])color:\s*var\(--rubric\)", line)]
        self.assertEqual(found, [])


def chrome_scripts():
    """The chrome's scripts (Ruling 1): main.js, ui/, app/, and the City View and the Advisors with every module they build."""
    files = [WEB / "js" / "main.js"]
    files += sorted((WEB / "js" / "ui").glob("*.js")) + sorted((WEB / "js" / "app").glob("*.js"))
    files += sorted((WEB / "js" / "ext" / "advisors").rglob("*.js")) + sorted((WEB / "js" / "ext" / "cityView").glob("*.js"))
    return files


# usaciv's own inline glyphs that stay in the chrome, each with its reason: a file whose every one stays, or one path.
INLINE_KEPT = {
    "js/ext/advisors/core/emblems.js": "the Advisors' emblems are left for Words (the plan's Left for later)",
    "M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5": "the Advisors' focus bracket (core/view.js frameBtn), ruled an interface mark in the final review",
}


class Glyphs(unittest.TestCase):
    def test_no_pictographs_in_chrome(self):
        # Every pictograph (Unicode category So) is drawn from the icon set; only the Mac key, copyright and degree stay as
        # text, and the two-way arrow between a freight route's ends, which the final review ruled typography.
        allowed = "\u2318\u00a9\u00b0\u21c4"
        files = [WEB / "index.html"] + chrome_scripts() + sorted((WEB / "css").glob("*.css"))
        found = []
        for path in files:
            for n, line in enumerate(path.read_text().splitlines(), 1):
                found += [f"{path.relative_to(WEB)}:{n}: U+{ord(c):04X}" for c in line if unicodedata.category(c) == "So" and c not in allowed]
        self.assertEqual(found, [])

    def test_no_usaciv_glyph_inline(self):
        # An inline <svg> is a glyph too: no chrome script outside icons.js draws one of usaciv's own, from its icon set or
        # from its chrome (tests/fixtures/usaciv_glyphs.json, made from c447505).
        old = json.loads((WEB.parent / "tests" / "fixtures" / "usaciv_glyphs.json").read_text())["paths"]
        found = []
        for path in chrome_scripts():
            name = str(path.relative_to(WEB))
            if name in INLINE_KEPT:
                continue
            for n, line in enumerate(path.read_text().splitlines(), 1):
                for d in (" ".join(d.split()) for d in re.findall(r"<path\b[^>]*?\sd=\"([^\"]*)\"", line)):
                    if d in old and d not in INLINE_KEPT:
                        found.append(f"{name}:{n}: usaciv's {old[d]}")
        self.assertEqual(found, [])
        self.assertTrue(all(INLINE_KEPT.values()), "every INLINE_KEPT entry gives a reason")


if __name__ == "__main__":
    unittest.main()
