"""The land's moods in the browser: web/js/lore.js lists the same moods as the lore tables."""

import re
import unittest
from pathlib import Path

from pipeline.lore.moods import MOODS

WEB_JS = Path(__file__).resolve().parent.parent / "web" / "js"
LORE_JS = WEB_JS / "lore.js"


class MoodIdsTest(unittest.TestCase):
    def test_lore_js_lists_the_lore_tables_moods(self):
        src = LORE_JS.read_text()
        block = re.search(r"export const MOOD_IDS = Object\.freeze\(\[(.*?)\]\)", src, re.S)
        self.assertIsNotNone(block, "lore.js does not export MOOD_IDS as a frozen array")
        self.assertEqual(re.findall(r'"([^"]+)"', block.group(1)), [m["id"] for m in MOODS])


class BudgetTest(unittest.TestCase):
    def test_sprite_cache_budgets_are_unchanged(self):
        def has(path, pattern):
            self.assertRegex((WEB_JS / path).read_text(), pattern, f"{path}: {pattern}")

        has("render/art/sprites.js", r"const BUDGET_PX = 24e6;")
        has("render/art/city.js", r"const BUDGET_PX = 14e6;")
        has("render/art/city.js", r"const BIG_BUDGET_PX = 12e6;")
        has("render/art/terrain.js", r"const PLAN_CACHE_ZOOMS = 3, PLAN_CACHE_CELLS = 40000;")


class SeaTest(unittest.TestCase):
    # usaciv's sea: the water table's ocean, coast and lake, the deep ocean, the river body, the lake and the edge mist.
    USACIV_SEA = ["#1b4266", "#2d6d97", "#3a80b0", "#0d2a47", "#3f8cc4", "64, 146, 202", "24,48,74"]

    def test_no_usaciv_sea_colour_is_painted(self):
        squeeze = lambda s: re.sub(r"\s+", "", s.lower())  # "24, 48, 74" is "24,48,74" too
        painted = [
            f"{path}: {colour}"
            for path in ["world.js", "render/map.js", "render/art/water.js"]
            for colour in self.USACIV_SEA
            if squeeze(colour) in squeeze((WEB_JS / path).read_text())
        ]
        self.assertEqual(painted, [], "usaciv's sea colours are still painted")
        lines = re.findall(r"^export const OCEAN_DEEP(?:_CSS)? =.*$", (WEB_JS / "terrain.js").read_text(), re.M)
        self.assertEqual(len(lines), 2, "terrain.js exports OCEAN_DEEP and OCEAN_DEEP_CSS, one line each")
        hex_lines = [line for line in lines if re.search(r"#[0-9a-fA-F]{3,8}", line)]
        self.assertEqual(hex_lines, [], "a hex literal in the sea's lines")


if __name__ == "__main__":
    unittest.main()
