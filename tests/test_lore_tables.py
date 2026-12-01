"""The hand-written lore tables (pipeline/lore): shape, coverage, and the rules of the map."""

import json
import re
import unittest
from pathlib import Path

from pipeline.lore import TABLES

WEB_DATA = Path(__file__).resolve().parents[1] / "web" / "data"
BASIS = {"place", "likeness", "name", "new", "none"}
HEX = re.compile(r"^#[0-9a-f]{6}$")

# The names given under the owner's ruling of 2026-11-30 (principles 2 and 3): the landmarks on or beside Native
# nations' lands take landform names from the tales, and San Antonio takes a land of Rohan. The Brown Lands and the
# Emyn Muil, first proposed for Trinity Site and Mount Rushmore, were already Kansas and the Grand Canyon.
# (kind, key) -> (name, basis).
RULING = {
    ("sites", "los-alamos"): ("Methedras", "place"),
    ("sites", "trinity-site"): ("The Gap of Rohan", "place"),
    ("wonders", "nps-MORU"): ("The Emyn Duir", "name"),
    ("places", "41700"): ("The Westfold", "place"),
}

# A canonical name is used once (spec 5.3). The names used more than once, each with every entry that uses it.
REPEATS = {
    # The tales' own repeat: Harlond, the South Haven of Lindon, and the Harlond, the harbour of Minas Tirith.
    "harlond": {("places", "35300"), ("places", "12580")},
    # A land named for the chief place inside it, as spec 5.2 and 5.3 name both (Colorado and Denver are
    # Khazad-dûm), the way New York names a state and its city. Oregon's is its map label, Dale.
    "mithlond": {("lands", "MA"), ("places", "14460")},
    "minas tirith": {("lands", "DC"), ("places", "47900")},
    "khazad-dûm": {("lands", "CO"), ("places", "19740")},
    "dale": {("lands", "OR"), ("places", "38900")},
}


def load(name):
    return json.loads((WEB_DATA / f"{name}.json").read_text())


@unittest.skipUnless((WEB_DATA / "states.json").exists(), "needs the shipped data")
class LoreTablesTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.abbrs = {s["abbr"] for s in load("states")}
        cls.city_ids = {c["id"] for c in load("cities")}
        cls.wonder_ids = {w["id"] for w in load("wonders")["wonders"]}
        cls.rivers = {r["name"] for r in load("world")["rivers"] if r["name"]}

    def test_every_state_is_in_exactly_one_realm(self):
        listed = [a for r in TABLES["realms"] for a in r["states"]]
        self.assertEqual(len(self.abbrs), 49)
        self.assertEqual(sorted(listed), sorted(self.abbrs))

    def test_every_state_has_a_land(self):
        self.assertEqual(set(TABLES["lands"]), self.abbrs)

    def test_every_entry_has_a_basis_and_a_reason(self):
        groups = {"lands": TABLES["lands"].values(), "places": TABLES["places"].values(),
                  "wonders": TABLES["wonders"].values(), "sites": TABLES["sites"], "rivers": TABLES["rivers"].values()}
        for kind, entries in groups.items():
            for e in entries:
                with self.subTest(kind=kind, name=e.get("name")):
                    self.assertIn(e["basis"], BASIS)
                    self.assertTrue(e["name"].strip())
                    self.assertTrue(e["why"].strip())
        self.assertEqual(set(TABLES["basis"]), BASIS)

    def test_keys_exist_in_the_data(self):
        self.assertLessEqual(set(TABLES["places"]), self.city_ids)
        self.assertLessEqual({r["capital"] for r in TABLES["realms"]}, self.city_ids)
        self.assertLessEqual(set(TABLES["wonders"]), self.wonder_ids)
        self.assertLessEqual(set(TABLES["rivers"]), self.rivers)

    def test_place_names_are_unique(self):
        names = [p["name"] for p in TABLES["places"].values()]
        self.assertEqual(sorted(names), sorted(set(names)))

    def test_a_canonical_name_is_used_once(self):
        # Across lands (with their map labels), places, wonders, sites and rivers; the builder only looks within one
        # kind. A name kept as it is (basis "none") is not from the tales. Realms are left out, since each takes the
        # name of the land at its heart, and so are the cartographic labels, which name a range or a sea itself.
        self.maxDiff = None
        uses = {}
        for kind, key, e in self.entries():
            if e["basis"] == "none":
                continue
            for name in (e["name"], e.get("label") or e["name"]):
                uses.setdefault(re.sub(r"^the ", "", name.lower()), set()).add((kind, key))
        self.assertEqual({name: where for name, where in uses.items() if len(where) > 1}, REPEATS)

    def test_kept_names(self):
        self.assertEqual(TABLES["kept"], {"nhl-66000496", "nhl-66000899"})  # Taos Pueblo, Cahokia Mounds
        for wid in TABLES["kept"]:
            self.assertEqual(TABLES["wonders"][wid]["basis"], "none")

    def entries(self):
        for kind in ("lands", "places", "wonders", "rivers"):
            for key, e in TABLES[kind].items():
                yield kind, key, e
        for s in TABLES["sites"]:
            yield "sites", s["id"], s

    def test_reasons_carry_no_editors_notes(self):
        notes = re.compile(r"second choice|\btodo\b|\btbd\b|fixme|\(\?|\?\?", re.I)
        for kind, key, e in self.entries():
            with self.subTest(kind=kind, key=key):
                self.assertIsNone(notes.search(e["why"]), e["why"])

    def test_new_made_names_say_so(self):
        for kind, key, e in self.entries():
            if e["basis"] == "new":
                with self.subTest(kind=kind, key=key):
                    self.assertIn("The name is ours.", e["why"])

    def test_no_adaptation_names(self):
        self.assertIn("Thorin's Halls", TABLES["forbidden"])
        names = [r["name"] for r in TABLES["realms"]]
        for table in ("lands", "places", "wonders", "rivers"):
            names += [e["name"] for e in TABLES[table].values()]
        names += [s["name"] for s in TABLES["sites"]] + [b["text"] for b in TABLES["labels"]]
        for n in names:
            for bad in TABLES["forbidden"]:
                self.assertNotIn(bad.lower(), n.lower())

    def entry(self, kind, key):
        if kind == "sites":
            return next(s for s in TABLES["sites"] if s["id"] == key)
        return TABLES[kind][key]

    def all_names(self):
        """Every name the map can show: entries (and a land's short label), realms, and cartographic labels."""
        names = [e["name"] for _, _, e in self.entries()]
        names += [e["label"] for e in TABLES["lands"].values() if "label" in e]
        names += [r["name"] for r in TABLES["realms"]] + [" ".join(r["label"]) for r in TABLES["realms"]]
        names += [f"{b['text']} {b.get('sub', '')}" for b in TABLES["labels"]]
        return names

    def test_the_ruling_of_2026_11_30(self):
        got = {k: (self.entry(*k)["name"], self.entry(*k)["basis"]) for k in RULING}
        self.assertEqual(got, RULING)
        self.assertEqual(self.entry("sites", "los-alamos")["real"], "Los Alamos, 'the Hill'",
                         "the real-place card stays")

    def test_the_alamo_keeps_its_real_name(self):
        # A mission and a battlefield of real people: no name from the tales fits it, so it keeps its own, as
        # principle 5 has cities without a strong match do.
        alamo = TABLES["wonders"]["nhl-66000808"]
        real = next(w["name"] for w in load("wonders")["wonders"] if w["id"] == "nhl-66000808")
        self.assertEqual((alamo["name"], alamo["basis"]), (real, "none"))

    def test_the_ruled_names_are_used_once(self):
        # A canonical name is used once (spec 5.3). The builder only looks within one kind, so look across all of
        # them: no land, place, wonder, site, river, realm or label may carry one of these names as well.
        names = [n.lower() for n in self.all_names()]
        for name, _ in RULING.values():
            core = re.sub(r"^the ", "", name.lower())
            with self.subTest(name=name):
                self.assertEqual([n for n in names if core in n], [name.lower()])

    def test_orthanc_the_argonath_and_the_hornburg_are_retired(self):
        # Retired by the owner on 2026-11-30 (principles 2 and 3). The guard is map-wide, names and reasons alike, so
        # that they cannot come back by accident; only the owner lifts it.
        retired = re.compile(r"orthanc|argonath|hornburg", re.I)
        texts = [(kind, key, f"{e['name']} {e['why']}") for kind, key, e in self.entries()]
        texts += [("realms", r["id"], f"{r['name']} {r['gloss']}") for r in TABLES["realms"]]
        texts += [("labels", b["text"], f"{b['text']} {b.get('sub', '')}") for b in TABLES["labels"]]
        for kind, key, text in texts:
            with self.subTest(kind=kind, key=key):
                self.assertIsNone(retired.search(text), text)

    def test_what_the_ruling_rules_out(self):
        # In the name or the reason: no kings and no carvings at Mount Rushmore, nor in the reason of its land, which
        # pointed at them; no secret new fire at Los Alamos, nor in the reason of its land, which told the same story;
        # no fire and no stronghold at Trinity Site; no battle and no last stand at San Antonio.
        noes = {
            ("wonders", "nps-MORU"): r"\bkings?\b|carv",
            ("lands", "SD"): r"\bkings?\b|carv",
            ("sites", "los-alamos"): r"fire|secret",
            ("lands", "NM"): r"fire|secret|hidden",
            ("sites", "trinity-site"): r"fire|stronghold|fortress|tower|isengard",
            ("places", "41700"): r"battle|last stand|fortress|helm",
        }
        for (kind, key), pattern in noes.items():
            e = self.entry(kind, key)
            with self.subTest(kind=kind, key=key):
                self.assertIsNone(re.search(pattern, f"{e['name']} {e['why']}", re.I), e["why"])

    def test_three_ages_and_the_third_is_default(self):
        self.assertEqual([a["id"] for a in TABLES["ages"]], ["ta", "sa", "fa"])
        self.assertEqual([a["id"] for a in TABLES["ages"] if a.get("default")], ["ta"])

    def test_realms_are_complete(self):
        self.assertEqual(len(TABLES["realms"]), 15)
        ids = [r["id"] for r in TABLES["realms"]]
        self.assertEqual(len(ids), len(set(ids)))
        for r in TABLES["realms"]:
            with self.subTest(realm=r["id"]):
                self.assertEqual(len(r["colors"]), 2)
                self.assertTrue(all(HEX.match(c) for c in r["colors"]))
                self.assertTrue(r["label"] and all(isinstance(x, str) for x in r["label"]))
                for key in ("name", "gloss", "people", "culture", "device"):
                    self.assertTrue(r[key].strip())

    def test_vocabulary_covers_the_five_yields(self):
        self.assertEqual(set(TABLES["vocab"]["yields"]), {y["key"] for y in load("nation")["yields"]})


class MoodTablesTest(unittest.TestCase):
    def test_moods_are_the_fifteen_of_the_spec(self):
        ids = [m["id"] for m in TABLES["moods"]]
        self.assertEqual(ids, ["common", "shire", "mark", "darkwood", "goldwood", "ash", "stone", "snow",
                               "saltmarsh", "sun", "downs", "whitestone", "wizard", "haven", "wild"])
        names = [m["name"] for m in TABLES["moods"]]
        self.assertTrue(all(n.strip() for n in names))
        self.assertEqual(len(names), len(set(names)))

    def test_every_mood_rule_says_why(self):
        ids = {m["id"] for m in TABLES["moods"]}
        for rule in TABLES["mood_rules"]:
            with self.subTest(mood=rule["mood"], why=rule.get("why")):
                self.assertIn(rule["mood"], ids)
                self.assertTrue(str(rule.get("why") or "").strip())
                self.assertLessEqual(set(rule), {"mood", "why", "realms", "cover", "relief", "box", "site"})


if __name__ == "__main__":
    unittest.main()
