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


if __name__ == "__main__":
    unittest.main()
