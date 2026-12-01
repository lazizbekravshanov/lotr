"""The page asks for every file startup loads at once, instead of one import level at a time.

Without this the browser finds the modules level by level, and each level is a round trip; behind the proxy at
lazizbek.us/lotr each round trip is longer. The second script in index.html's head lists the files and adds a
preload link for each. It writes the links from script, after the base script has set the folder, because the
browser's preload scanner would fetch <link> tags from the wrong folder under /lotr. These tests keep the lists
equal to what the code loads, so a new import cannot be forgotten and nothing is fetched for nothing.
"""

import json
import re
import shutil
import subprocess
import unittest
from pathlib import Path

WEB = Path(__file__).resolve().parent.parent / "web"
JS = WEB / "js"
# A static import or re-export, single or multi-line, or a bare `import "./x.js"`. Dynamic import() is not one.
STATIC = re.compile(
    r"""^[ \t]*(?:import|export)\b[^;"'`]*?\bfrom[ \t]*["'](\.{1,2}/[^"']+)["']"""
    r"""|^[ \t]*import[ \t]*["'](\.{1,2}/[^"']+)["']""",
    re.M,
)
DYNAMIC = re.compile(r"""\bimport\(\s*["'](\.{1,2}/[^"']+)["']\s*\)""")
LISTS = ("NOW", "LATER", "DATA", "FONTS", "STYLES")


def web_path(path):
    return path.resolve().relative_to(WEB.resolve()).as_posix()


def static_imports(path):
    return {(path.parent / (a or b)).resolve() for a, b in STATIC.findall(path.read_text())}


def closure(roots):
    """Every module the roots load through static imports, the roots included."""
    seen, todo = set(), [Path(r).resolve() for r in roots]
    while todo:
        path = todo.pop()
        if path not in seen:
            seen.add(path)
            todo.extend(static_imports(path) - seen)
    return seen


def preload_script():
    head = (WEB / "index.html").read_text().split("</head>")[0]
    scripts = [s for s in re.findall(r"<script>(.*?)</script>", head, re.S) if "modulepreload" in s]
    if len(scripts) != 1:
        raise AssertionError("index.html's head needs exactly one preload script")
    return scripts[0]


def head_lists():
    script = preload_script()
    out = {}
    for name in LISTS:
        m = re.search(r"\bvar %s = (\[.*?\]);" % name, script, re.S)
        if m is None:
            raise AssertionError(f"the preload script has no `var {name} = [...];`")
        out[name] = json.loads(m.group(1))
    return out


def main_graph():
    return closure([JS / "main.js"])


def later_graph():
    """What startup loads after main.js has run: main.js's top-level import()s and the extensions, with their imports."""
    roots = [JS / spec for spec in DYNAMIC.findall((JS / "main.js").read_text())]
    modules = re.search(r"const MODULES = (\[.*?\]);", (JS / "ext" / "index.js").read_text(), re.S)
    roots += [JS / "ext" / spec for spec in json.loads(modules.group(1))]
    return closure(roots) - main_graph()


class Preload(unittest.TestCase):
    def test_now_is_main_and_everything_it_imports(self):
        now = head_lists()["NOW"]
        self.assertEqual(len(now), len(set(now)), "a module is listed twice")
        self.assertEqual(sorted(now), sorted(web_path(p) for p in main_graph() - {(JS / "main.js").resolve()}))

    def test_later_is_snapshot_and_the_extensions(self):
        later = head_lists()["LATER"]
        self.assertEqual(len(later), len(set(later)), "a module is listed twice")
        self.assertEqual(sorted(later), sorted(web_path(p) for p in later_graph()))
        self.assertIn("js/ext/cityView/index.js", later)
        self.assertIn("js/render/snapshot.js", later)

    def test_data_is_what_main_loads_before_the_first_draw(self):
        names = re.findall(r'\bloadJSON\("([\w-]+)"', (JS / "main.js").read_text())
        self.assertEqual(len(names), 8)
        self.assertEqual(sorted(head_lists()["DATA"]), sorted(names))

    def test_fonts_are_the_files_of_the_canvas_faces(self):
        theme = (JS / "theme.js").read_text()
        faces = re.findall(r"'(?:(italic) )?(\d+) \d+px \"([^\"]+)\"'", re.search(r"CANVAS_FACES = \[(.*?)\];", theme, re.S).group(1))
        css = (WEB / "css" / "fonts.css").read_text()
        blocks = []
        for body in re.findall(r"@font-face\s*\{(.*?)\}", css, re.S):
            family = re.search(r'font-family:\s*"([^"]+)"', body).group(1)
            style = re.search(r"font-style:\s*(\w+)", body).group(1)
            weights = [int(w) for w in re.search(r"font-weight:\s*([\d ]+);", body).group(1).split()]
            url = re.search(r'url\("\.\./([^"]+)"\)', body).group(1)
            blocks.append((family, style, min(weights), max(weights), url))
        files = set()
        for italic, weight, family in faces:
            style = italic or "normal"
            match = [u for f, s, lo, hi, u in blocks if f == family and s == style and lo <= int(weight) <= hi]
            self.assertEqual(len(match), 1, f"no single @font-face for {style} {weight} {family}")
            files.add(match[0])
        fonts = head_lists()["FONTS"]
        self.assertEqual(len(fonts), len(set(fonts)))
        self.assertEqual(sorted(fonts), sorted(files))

    def test_styles_are_the_ones_the_extensions_add(self):
        found = set()
        for path in sorted((JS / "ext").glob("*/index.js")):
            for href in re.findall(r'new URL\("((?:\.\./)+css/[\w-]+\.css)", import\.meta\.url\)', path.read_text()):
                found.add(web_path(path.parent / href))
        self.assertEqual(sorted(head_lists()["STYLES"]), sorted(found))

    def test_every_listed_file_exists(self):
        lists = head_lists()
        files = lists["NOW"] + lists["LATER"] + lists["FONTS"] + lists["STYLES"] + [f"data/{n}.json" for n in lists["DATA"]]
        self.assertEqual([f for f in files if not (WEB / f).is_file()], [])

    def test_no_preload_tags_in_the_html(self):
        # A <link rel="preload"> in the markup is fetched by the preload scanner before the base script has run,
        # so under /lotr (no slash) it goes to the wrong folder first. The script writes every preload instead.
        html = (WEB / "index.html").read_text()
        self.assertEqual(re.findall(r"<link\b[^>]*\brel=\"(?:preload|modulepreload)\"", html), [])

    def test_script_comes_after_the_base_and_the_charset(self):
        html = (WEB / "index.html").read_text()
        at = html.index(preload_script())
        self.assertGreater(at, html.index('<meta charset="utf-8">'))
        self.assertLess(at, html.index('<link rel="stylesheet"'))

    def test_script_adds_one_link_per_file(self):
        if shutil.which("node") is None:
            self.skipTest("node is not on the PATH")
        harness = (
            "const vm = require('node:vm');\n"
            "const added = [];\n"
            "const document = { createElement: (tag) => ({ tag }), head: { appendChild: (el) => added.push({ ...el }) } };\n"
            "const context = vm.createContext({ document });\n"
            "vm.runInContext(%s, context);\n"
            "console.log(JSON.stringify({ added, leaked: Object.keys(context).filter((k) => k !== 'document') }));\n"
        ) % json.dumps(preload_script())
        run = subprocess.run(["node", "-e", harness], capture_output=True, text=True, timeout=30)
        self.assertEqual(run.returncode, 0, run.stderr)
        result = json.loads(run.stdout)
        self.assertEqual(result["leaked"], [], "the script must not leave globals behind")
        lists = head_lists()
        expected = (
            [{"tag": "link", "rel": "modulepreload", "href": f} for f in lists["NOW"]]
            + [{"tag": "link", "rel": "preload", "as": "fetch", "crossOrigin": "anonymous", "href": f"data/{n}.json"} for n in lists["DATA"]]
            + [{"tag": "link", "rel": "preload", "as": "font", "crossOrigin": "anonymous", "href": f} for f in lists["FONTS"]]
            + [{"tag": "link", "rel": "modulepreload", "fetchPriority": "low", "href": f} for f in lists["LATER"]]
            + [{"tag": "link", "rel": "preload", "as": "style", "fetchPriority": "low", "href": f} for f in lists["STYLES"]]
        )
        self.assertEqual(result["added"], expected)


if __name__ == "__main__":
    unittest.main()
