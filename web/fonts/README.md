# Self-hosted fonts

All four families are under the SIL Open Font License 1.1; each folder holds its OFL.txt. Three were fetched on
2026-11-28 from Google Fonts' static host, subset to latin (and, for Noto Sans Runic, the runic block only). The
`unicode-range` of each face in `../css/fonts.css` is the one Google serves for that subset.

Uncial Antiqua is the exception. Its licence reserves the name "Uncial Antiqua", and the OFL counts a subset or a
converted file as a Modified Version, which may not carry a reserved name. So it ships as the upstream TrueType file,
byte for byte, fetched on 2026-11-30 from github.com/google/fonts; `tests/test_look.py` pins its git blob hash.

| File | Source | Date | Subset | Size (bytes) |
|---|---|---|---|---|
| im-fell-english-sc/im-fell-english-sc-latin.woff2 | https://fonts.gstatic.com/s/imfellenglishsc/v16/a8IENpD3CDX-4zrWfr1VY879qFF05pZ7PIIPoUgxzQ.woff2 | 2026-11-28 | latin | 56956 |
| eb-garamond/eb-garamond-latin.woff2 | https://fonts.gstatic.com/s/ebgaramond/v33/SlGUmQSNjdsmc35JDF1K5GR1SDk_YAPI.woff2 | 2026-11-28 | latin, roman, weights 400-600 | 44172 |
| eb-garamond/eb-garamond-italic-latin.woff2 | https://fonts.gstatic.com/s/ebgaramond/v33/SlGFmQSNjdsmc35JDF1K5GRwUjcdlttVFm-rI7e8QL99U6i1hGFJRvw.woff2 | 2026-11-28 | latin, italic 400 | 25412 |
| uncial-antiqua/UncialAntiqua-Regular.ttf | https://raw.githubusercontent.com/google/fonts/main/ofl/uncialantiqua/UncialAntiqua-Regular.ttf | 2026-11-30 | none (unmodified) | 63404 |
| noto-sans-runic/noto-sans-runic-runic.woff2 | https://fonts.gstatic.com/s/notosansrunic/v18/H4c_BXWPl9DZ0Xe_nHUaus7W68WmWBBuPNsYY4xL.woff2 | 2026-11-28 | runic (U+16A0-16F8) | 3532 |
| im-fell-english-sc/OFL.txt | https://raw.githubusercontent.com/google/fonts/main/ofl/imfellenglishsc/OFL.txt | 2026-11-28 | licence | 4452 |
| eb-garamond/OFL.txt | https://raw.githubusercontent.com/google/fonts/main/ofl/ebgaramond/OFL.txt | 2026-11-28 | licence | 4398 |
| uncial-antiqua/OFL.txt | https://raw.githubusercontent.com/google/fonts/main/ofl/uncialantiqua/OFL.txt | 2026-11-28 | licence | 4437 |
| noto-sans-runic/OFL.txt | https://raw.githubusercontent.com/google/fonts/main/ofl/notosansrunic/OFL.txt | 2026-11-28 | licence | 4381 |

The font files total 193,476 bytes, under the 250,000 byte budget, so EB Garamond italic is kept.

The files are cached for a year as immutable (vercel.json), so a changed font must get a new file name.
