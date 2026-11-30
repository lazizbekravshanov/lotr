"""The land's moods in the browser: web/js/lore.js lists the same moods as the lore tables."""

import re
import unittest
from pathlib import Path

from pipeline.lore.moods import MOODS

LORE_JS = Path(__file__).resolve().parent.parent / "web" / "js" / "lore.js"


class MoodIdsTest(unittest.TestCase):
    def test_lore_js_lists_the_lore_tables_moods(self):
        src = LORE_JS.read_text()
        block = re.search(r"export const MOOD_IDS = Object\.freeze\(\[(.*?)\]\)", src, re.S)
        self.assertIsNotNone(block, "lore.js does not export MOOD_IDS as a frozen array")
        self.assertEqual(re.findall(r'"([^"]+)"', block.group(1)), [m["id"] for m in MOODS])


if __name__ == "__main__":
    unittest.main()
