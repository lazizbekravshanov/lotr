"""One-off generator for usaciv_glyphs.json. The tests never run it.

Usage: uv run python tests/fixtures/make_usaciv_glyphs.py c447505

Reads usaciv's last commit with `git show` and writes the path data of every glyph usaciv drew, as {d: where it came
from}: each path of its icon set (web/js/icons.js builds them with helper functions, so node runs that file), and each
inline <path d="..."> in its chrome scripts (main.js, ui/, app/, the Advisors and the City View). Path data built at run
time from a template (charts) is not a glyph and is left out. Needs node 22 or newer, as the self-test does.
"""

import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = Path(__file__).with_name("usaciv_glyphs.json")
FILES = ("web/js/main.js",)
DIRS = ("web/js/ui", "web/js/app", "web/js/ext/advisors", "web/js/ext/cityView")
INLINE = re.compile(r"<path\b[^>]*?\sd=\"([^\"]*)\"")

# Prints {d: "icons.js <id>"} for every path of every glyph of the icons.js given as its argument.
ICON_PATHS = """
const { pathToFileURL } = await import("node:url");
const m = await import(pathToFileURL(process.argv[1]).href);
const out = {};
for (const [id, icon] of Object.entries(m.ICONS)) for (const p of icon.paths || []) out[p.d] ??= `icons.js ${id}`;
console.log(JSON.stringify(out));
"""


def git(*args):
    return subprocess.run(["git", *args], cwd=ROOT, check=True, capture_output=True, text=True).stdout


def norm(d):
    return " ".join(d.split())


def icon_paths(commit):
    with tempfile.TemporaryDirectory() as tmp:
        module = Path(tmp) / "icons.mjs"
        module.write_text(git("show", f"{commit}:web/js/icons.js"))
        out = subprocess.run(["node", "--input-type=module", "-e", ICON_PATHS, str(module)], check=True, capture_output=True, text=True).stdout
    return {norm(d): where for d, where in json.loads(out).items()}


def main(commit):
    paths = list(FILES)
    for d in DIRS:
        paths += [p for p in git("ls-tree", "-r", "--name-only", commit, d).split() if p.endswith(".js")]
    glyphs = icon_paths(commit)
    for path in sorted(set(paths)):
        for d in INLINE.findall(git("show", f"{commit}:{path}")):
            if "${" not in d:
                glyphs.setdefault(norm(d), path)
    out = {"made_by": f"tests/fixtures/make_usaciv_glyphs.py {commit}", "paths": dict(sorted(glyphs.items()))}
    OUT.write_text(json.dumps(out, indent=1, ensure_ascii=False) + "\n")
    inline = sum(not where.startswith("icons.js") for where in glyphs.values())
    print(f"{len(glyphs) - inline} icon-set paths, {inline} inline paths -> {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main(sys.argv[1])
