"""Moods: how each stretch of the land is painted. A mood is art, not a name: it is the same in both tongues and every
Age, and it never changes a number.

The builder gives every US land cell one mood from RULES: the first rule whose keys all match wins, and no match is
"common". Water and foreign cells are always "common". A rule has `mood`, `why`, and any of:
    realms  realm ids                  cover   world.json cover keys          relief  relief ids (0-3)
    box     a BOXES id (lat/lon)       site    a legend-site id (that site's own cell)
"""

# In this order, which is also the browser's MOOD_IDS order. moods[0] must be "common".
MOODS = [
    {"id": "common", "name": "The common lands"},
    {"id": "shire", "name": "Shire-country"},
    {"id": "mark", "name": "The grass sea of the Mark"},
    {"id": "darkwood", "name": "The dark woods"},
    {"id": "goldwood", "name": "The Golden Wood"},
    {"id": "ash", "name": "The ash-lands"},
    {"id": "stone", "name": "The stony fells"},
    {"id": "snow", "name": "The snowfields of the North"},
    {"id": "saltmarsh", "name": "The salt marshes"},
    {"id": "sun", "name": "The sun-lands"},
    {"id": "downs", "name": "The downs"},
    {"id": "whitestone", "name": "The white-stone hills"},
    {"id": "wizard", "name": "The Wizard's Vale"},
    {"id": "haven", "name": "The Elven shore"},
    {"id": "wild", "name": "The Wild"},
]

# Named boxes, in real degrees: lat [south, north], lon [west, east].
BOXES = {
    "salt-flats": {"name": "the Great Salt Lake Desert and the Bonneville Salt Flats", "lat": [39.9, 41.5], "lon": [-114.0, -112.2]},
    "pine-barrens": {"name": "the New Jersey Pine Barrens", "lat": [39.3, 40.0], "lon": [-75.0, -74.3]},
}

FORESTS = ["forest_deciduous", "forest_evergreen", "forest_mixed"]

RULES = [
    # Named places first.
    {"mood": "saltmarsh", "cover": ["barren", "wetland"], "box": "salt-flats",
     "why": "Bare and wet ground on the salt flats is a salt marsh."},
    {"mood": "darkwood", "cover": FORESTS, "box": "pine-barrens",
     "why": "The Pine Barrens are a dark, close wood in the middle of farm country."},
    {"mood": "ash", "site": "mount-st-helens",
     "why": "The blast zone of 1980 is the Desolation of Smaug: ash and cinder."},
    # Alpine peaks, then whole realms.
    {"mood": "snow", "relief": [3],
     "why": "Peaks above the snow line are snowfields wherever they stand."},
    {"mood": "snow", "realms": ["forochel"],
     "why": "Forochel is the frozen North."},
    {"mood": "ash", "realms": ["mordor"],
     "why": "Mordor is the ash-land."},
    # A realm with its cover and relief.
    {"mood": "goldwood", "realms": ["lorien"], "cover": FORESTS,
     "why": "The forests of Lothlorien are the Golden Wood."},
    {"mood": "darkwood", "realms": ["erebor"], "cover": FORESTS,
     "why": "The forests round the Lonely Mountain are dark woods."},
    {"mood": "stone", "realms": ["eredluin", "ironhills", "hithaeglir"], "relief": [1, 2],
     "why": "The hills and mountains of the Dwarf-realms are stony fells."},
    {"mood": "whitestone", "realms": ["gondor"], "relief": [1, 2],
     "why": "The hills and mountains of Gondor are white stone."},
    {"mood": "sun", "realms": ["harondor"],
     "cover": ["scrub", "barren", "grassland", "pasture", "cropland", "wetland", "urban"],
     "why": "Harondor is the hot south: its open ground is sun-baked."},
    {"mood": "wizard", "realms": ["isengard"],
     "why": "Nan Curunir is the Wizard's Vale."},
    {"mood": "haven", "realms": ["lindon"],
     "why": "Lindon is the Elven shore."},
    {"mood": "shire", "realms": ["shire"],
     "why": "The Shire is green, tidy farm country."},
    {"mood": "downs", "realms": ["arnor", "rohan", "rhovanion"], "cover": ["grassland", "pasture", "cropland"], "relief": [1],
     "why": "Open, rolling hills of grass and field are downs."},
    {"mood": "mark", "realms": ["rohan"], "cover": ["grassland", "pasture", "cropland", "scrub"],
     "why": "The open plains of Rohan are the grass sea of the Mark."},
    {"mood": "wild", "realms": ["rhovanion"], "cover": ["grassland", "scrub", "barren"],
     "why": "The open plains of Rhovanion are the Wild."},
    {"mood": "wild", "realms": ["rhovanion"], "relief": [2],
     "why": "The mountains of Rhovanion are the Wild."},
]
