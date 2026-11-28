"""One-off generator for usaciv_chrome_colours.json. The tests never run it.

Usage: uv run python tests/fixtures/make_usaciv_colours.py c447505

Reads the chrome files of usaciv's last commit with `git show`, and writes every colour they use
(as #rrggbb, black and white dropped) and the colour tokens of the :root block of style.css. Other custom properties
(--adv, --sc, --yc and the like) are local to a component and are not listed.
"""

import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = Path(__file__).with_name("usaciv_chrome_colours.json")
DIRS = ("web/css", "web/js/ui", "web/js/app")
FILES = ("web/index.html", "web/js/main.js", "web/js/ext/advisors/index.js", "web/js/ext/cityView/screen.js")

HEX = re.compile(r"#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})(?![0-9a-zA-Z_-])")
RGB = re.compile(r"rgba?\(\s*([\d.]+)\s*[, ]\s*([\d.]+)\s*[, ]\s*([\d.]+)\s*(?:[,/]\s*[\d.%]+\s*)?\)")
ROOT_TOKEN = re.compile(r"^\s*(--[\w-]+):\s*(.*?);", re.M)


def git(*args):
    return subprocess.run(["git", *args], cwd=ROOT, check=True, capture_output=True, text=True).stdout


def normalise_hex(digits):
    if len(digits) in (3, 4):
        digits = "".join(c * 2 for c in digits[:3])
    return "#" + digits[:6].lower()


def colours_in(text):
    found = {normalise_hex(m.group(1)) for m in HEX.finditer(text)}
    found |= {"#%02x%02x%02x" % tuple(min(255, round(float(v))) for v in m.groups()) for m in RGB.finditer(text)}
    return found - {"#000000", "#ffffff"}


def main(commit):
    paths = list(FILES)
    for d in DIRS:
        paths += git("ls-tree", "-r", "--name-only", commit, d).split()
    colours = set()
    for path in sorted(set(paths)):
        colours |= colours_in(git("show", f"{commit}:{path}"))
    root = re.search(r":root \{(.*?)\n\}", git("show", f"{commit}:web/css/style.css"), re.S).group(1)
    tokens = {name for name, value in ROOT_TOKEN.findall(root) if colours_in(value)}
    out = {"made_by": f"tests/fixtures/make_usaciv_colours.py {commit}", "colours": sorted(colours), "tokens": sorted(tokens)}
    OUT.write_text(json.dumps(out, indent=2) + "\n")
    print(f"{len(colours)} colours, {len(tokens)} tokens -> {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main(sys.argv[1])
