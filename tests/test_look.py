"""The look of the site: fonts and canvas colours have one home, web/js/theme.js."""

import re
import unittest
from pathlib import Path

WEB = Path(__file__).resolve().parent.parent / "web"
FONT_KEYS = ("display", "text", "wordmark", "sans", "runic")
FONT_NAMES = re.compile(r"Palatino|Georgia|Book Antiqua|Garamond|IM Fell|Uncial|-apple-system|Segoe UI|system-ui")


def theme_fonts():
    """The FONT object of theme.js, read as text: {key: font list}."""
    src = (WEB / "js" / "theme.js").read_text()
    block = re.search(r"export const FONT = \{(.*?)\n\};", src, re.S).group(1)
    return dict(re.findall(r"^\s*(\w+): '(.*)',?\s*$", block, re.M))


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


if __name__ == "__main__":
    unittest.main()
