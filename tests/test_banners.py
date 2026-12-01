"""City banners: none of the colours usaciv's banners used is left in the banner code, and the self-test's crest case
covers every realm's colours."""

import importlib.util
import json
import re
import unittest
from pathlib import Path

WEB = Path(__file__).resolve().parent.parent / "web"
BANNER_FILES = ("js/render/banners.js", "js/render/plates.js")

# Every colour literal in usaciv's banners.js, read from `git show c447505:web/js/render/banners.js` with colours_in
# (tests/fixtures/make_usaciv_colours.py), which skips pure black and white. The test itself never runs git.
USACIV_BANNER_COLOURS = frozenset({
    "#06080c", "#0a0804", "#0c1118", "#0e141b", "#121a24", "#17110a", "#18212d", "#25557e", "#2a3f7a", "#2a5f86",
    "#2b3849", "#3a4a5e", "#4f3a1b", "#4f7a2a", "#5b3a7e", "#6a5038", "#6b4a2f", "#7a2f2f", "#7a6420", "#8a5426",
    "#8d6418", "#8ff07c", "#9be88f", "#a8761c", "#a8833f", "#c9a45c", "#e6b23c", "#e6bd55", "#e8dcb4", "#ecd08a",
    "#ece2c8", "#f4e8c8", "#ff8a72", "#ff9a8a", "#ffd66e", "#ffe28c", "#ffeaa6", "#ffebbe", "#fff3b8", "#fff4c4",
    "#fff8e6", "#fffaf0",
})


def load_reader():
    """The colour reader of the fixture generator, so colours are normalised as the frozen set was made."""
    spec = importlib.util.spec_from_file_location("make_usaciv_colours", WEB.parent / "tests" / "fixtures" / "make_usaciv_colours.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module.colours_in


class NoUsacivBannerColour(unittest.TestCase):
    def test_the_frozen_set(self):
        self.assertEqual(len(USACIV_BANNER_COLOURS), 42)

    def test_none_left(self):
        read = load_reader()
        for name in BANNER_FILES:
            with self.subTest(name):
                found = []
                for n, line in enumerate((WEB / name).read_text().splitlines(), 1):
                    found += [f"{name}:{n} {c}" for c in sorted(read(line) & USACIV_BANNER_COLOURS)]
                self.assertEqual(found, [])


class CrestColourFixture(unittest.TestCase):
    def test_every_realm_is_in_the_crest_case(self):
        # web/dev/banners.cases.js checks each crest's contrast over a copy of the realms' colours; keep it the file's.
        cases = (WEB / "dev" / "banners.cases.js").read_text()
        block = re.search(r"const REALM_COLOURS = \[(.*?)\n\];", cases, re.S).group(1)
        fixture = [list(t) for t in re.findall(r'\["(\w+)", "(#[0-9a-f]{6})", "(#[0-9a-f]{6})"\]', block)]
        realms = json.loads((WEB / "data" / "legendarium.json").read_text())["realms"]
        self.assertEqual(fixture, [[r["id"], *r["colors"][:2]] for r in realms])


if __name__ == "__main__":
    unittest.main()
