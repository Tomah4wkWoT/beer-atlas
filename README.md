# Beer Atlas

A poster-style map of Europe where every beer you add lifts the fog from the region its brewery is in.

## Using it

Double-click `index.html` to open it in your browser (Chrome or Edge work best). Everything is
included in the folder; only the place search needs an internet connection.

- **+ Add beer**: fill in name, brewery, style and ABV, then search the brewery's town, or click the spot on the map.
- **List**: search, filter and sort your beers. Click a row to see it on the map.
- **Export**: saves all beers to a `.json` backup file. Do this now and then.
- **Import**: loads a backup file and replaces the current beers.
- **How it works**: shows the short introduction again (it opens by itself the first time).

Your beers are stored in this browser on this PC. Another browser starts with an empty atlas,
but you can move your beers over with Export/Import.

## On your phone

Beer Atlas is an installable web app: on a phone it gets its own icon and opens full-screen.
A phone can't open files from your PC, so the folder must be put on a web address (HTTPS) first,
for example with GitHub Pages or Netlify (both free). Then open that address on the phone and:

- **iPhone (Safari):** Share button, then **Add to Home Screen**.
- **Android (Chrome):** the ⋮ menu, then **Add to Home screen** / **Install app**.

After the first visit the app also opens without internet (only the place search needs it).
The phone keeps its own collection, separate from the PC; Export/Import moves beers between them.

## How the code is organised

| File | What it does |
|---|---|
| `index.html` | The page layout: top bar, map, list and the add form |
| `css/style.css` | Colours, fonts and layout. The colours are at the top |
| `js/storage.js` | Saving, loading, export and import |
| `js/map.js` | The map: layers, fog, glow, badge colours per beer style |
| `js/sea-art.js` | The ships and sea creatures in the seas, and where they go |
| `js/flags.js` | The small flags in the list and on the crowns |
| `js/achievements.js` | The Achievements tab: a crown for every country you complete |
| `js/breweries.js` | The Breweries tab, and brewery suggestions in the beer form |
| `js/rating.js` | The 1–5 foamy beer glasses for rating a beer |
| `js/share.js` | "Share map" and the Share button on the achievement popup: makes a picture and shares or saves it |
| `data/breweries.js` | The starter list: the 5 best-known breweries per country (from Wikidata) |
| `js/app.js` | Buttons, the list view and the add/edit form |
| `data/map-data.js` | Borders, seas, lakes, rivers and label positions (generated, don't edit by hand) |
| `data/glyphs.js` | The map's lettering in EB Garamond (generated) |
| `fonts/` | EB Garamond font files for the page itself, and their licence |
| `tools/prepare_map.py` | Builds `data/map-data.js` from Natural Earth data |
| `tools/make_breweries.py` | Builds `data/breweries.js` from Wikidata (`py tools\make_breweries.py`) |
| `tools/make_glyphs.py` | Builds `data/glyphs.js` from the font files |
| `manifest.webmanifest` | Tells phones the app's name, icon and colours, so it can be installed |
| `service-worker.js` | Keeps a copy of the app on the phone so it opens without internet |
| `icons/` | The app icon (a compass rose), made by `tools/make_icons.py` |
| `vendor/maplibre/` | MapLibre GL JS 5.24.2, the map library (BSD licence, see its LICENSE.txt) |

Easy first changes to try: the colours in `COLORS` and the watercolour `TINTS` at the
top of `js/map.js`, or the badge colour per style in `STYLE_COLORS`.

Map data: [Natural Earth](https://www.naturalearthdata.com/) (public domain).
Typeface: [EB Garamond](https://github.com/octaviopardo/EBGaramond12) by Georg Duffner and Octavio Pardo (SIL Open Font License).
Place search: [OpenStreetMap Nominatim](https://nominatim.openstreetmap.org/).
