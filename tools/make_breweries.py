"""
make_breweries.py - builds the starter list of breweries (data/breweries.js).

Where the breweries come from: Wikidata, the free database behind Wikipedia.
It finds every brewery (and brewing company) with a location, then keeps the
5 best-known per country. "Best-known" = written about in the most Wikipedia
languages.

Run it from the project folder:
    py tools\\make_breweries.py

The list it writes is only a starting point. In the app you can add, change and
remove breweries yourself (Breweries tab); your changes are kept on your device
and are not overwritten when this list is rebuilt.
"""

import json
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request

PER_COUNTRY = 5
CANDIDATES = 12   # per country, looked at more closely before picking the best 5
HEADERS = {"User-Agent": "BeerAtlas/1.0 (personal hobby map)", "Accept": "application/json"}

# Step 1 asks Wikidata (through QLever, a fast free copy run by the University of
# Freiburg) for the id, fame and location of every brewery. Only short questions:
# the free service allows about 30 seconds of work per minute.
QLEVER = "https://qlever.dev/api/wikidata"
QUERY = """
PREFIX wd: <http://www.wikidata.org/entity/>
PREFIX wdt: <http://www.wikidata.org/prop/direct/>
PREFIX wikibase: <http://wikiba.se/ontology#>
SELECT ?b ?links ?c1 ?c2 WHERE {
  KIND
  ?b wikibase:sitelinks ?links .            # number of Wikipedia articles about it
  OPTIONAL { ?b wdt:P625 ?c1 }              # its own coordinates
  OPTIONAL { ?b wdt:P159 ?hq . ?hq wdt:P625 ?c2 }  # or its head office's
}"""
KINDS = [
    "?b wdt:P31/wdt:P279* wd:Q131734 .",    # is a brewery (or a kind of brewery)
    "?b wdt:P452 wd:Q869095 .",             # is a company in the brewing business
]

# Step 2 asks Wikidata itself for the names, towns and "closed down" dates.
WIKIDATA_API = "https://www.wikidata.org/w/api.php"
NAME_LANGUAGES = ["en", "mul", "de", "fr", "nl", "es", "it", "pt", "pl", "cs", "sk", "da", "sv", "nb",
                  "fi", "is", "et", "lv", "lt", "hu", "ro", "sl", "hr", "sr", "bs", "sq", "mk", "bg",
                  "el", "uk", "be", "ga", "mt", "lb", "ca"]

# Hand corrections. Wikidata files some places as breweries that aren't really
# (a café, a monastery, a juice company, a holding company): skip those names.
SKIP = {"Els Quatre Gats", "Globus Cannery", "Gaming Charterhouse", "Sumol Compal", "Anheuser-Busch InBev",
        "Cervejaria Solmar, incluindo o património móvel integrado", "Cobra Beer",
        "Dreher Breweries - former Dreher Brewery site"}
# Well-known breweries the automatic search misses (no location on Wikidata, or a
# country with none at all). Each is looked up on Wikidata by name: (search, country).
EXTRA = [
    ("Simonds Farsons Cisk", "Malta"), ("Birra Peja", "Kosovo"),
    ("Efes Vitanta Moldova Brewery", "Moldova"), ("Kronenbourg Brewery", "France"),
    ("Brasserie Meteor", "France"), ("Ölgerðin Egill Skallagrímsson", "Iceland"),
]
# Famous breweries that Wikidata has no usable location for: entered by hand
# (the town's position, which is all the map needs).
HAND_ADDED = [
    {"name": "Guinness St. James's Gate Brewery", "place": "Dublin", "lon": -6.2867, "lat": 53.3433, "country": "Ireland"},
    {"name": "Stella Artois Brewery", "place": "Leuven", "lon": 4.7105, "lat": 50.8890, "country": "Belgium"},
    {"name": "Carlsberg Brewery", "place": "Copenhagen", "lon": 12.5300, "lat": 55.6670, "country": "Denmark"},
    {"name": "KEO Brewery", "place": "Limassol", "lon": 33.0300, "lat": 34.6800, "country": "Cyprus"},
    {"name": "Föroya Bjór", "place": "Klaksvík", "lon": -6.5880, "lat": 62.2260, "country": "Faroe Islands"},
    {"name": "Okell's Brewery", "place": "Douglas", "lon": -4.4900, "lat": 54.1400, "country": "Isle of Man"},
    {"name": "Stallhagen", "place": "Godby", "lon": 19.9700, "lat": 60.2300, "country": "Åland"},
    {"name": "Brasserie de Monaco", "place": "Monaco", "lon": 7.4240, "lat": 43.7350, "country": "Monaco"},
]


def tidy_place(place):
    """'Faxe Municipality' -> 'Faxe', 'London Borough of Hounslow' -> 'Hounslow'."""
    place = re.sub(r"^(London Borough of|Royal Borough of|City of) ", "", place)
    return re.sub(r" (City Municipality|regional municipality|Municipality|District Municipality)$", "", place)


here = os.path.dirname(os.path.abspath(__file__))
root = os.path.join(here, "..")


def get_json(url, data=None):
    """Fetches JSON, waiting and retrying when the service says 'too busy'."""
    for _ in range(8):
        req = urllib.request.Request(url, data=data, headers=HEADERS)
        if data:
            req.add_header("Content-Type", "application/x-www-form-urlencoded")
        try:
            return json.load(urllib.request.urlopen(req, timeout=120))
        except urllib.error.HTTPError as e:
            if e.code != 429:
                raise
            wait = int(e.headers.get("Retry-After") or 30) + 3
            print(f"  busy, waiting {wait} s…")
            time.sleep(wait)
    raise SystemExit("The service stayed busy. Try again later.")


def point(binding):
    m = binding and re.match(r"POINT\(([-\d.eE]+) ([-\d.eE]+)\)", binding["value"])
    return (float(m.group(1)), float(m.group(2))) if m else None


def fetch_candidates():
    found = {}
    for kind in KINDS:
        body = urllib.parse.urlencode({"query": QUERY.replace("KIND", kind)}).encode()
        for r in get_json(QLEVER, body)["results"]["bindings"]:
            qid = r["b"]["value"].rsplit("/", 1)[1]
            where = point(r.get("c1")) or point(r.get("c2"))
            if where and qid not in found:
                found[qid] = {"qid": qid, "fame": int(r["links"]["value"]), "lon": where[0], "lat": where[1]}
        print(f"  {len(found)} breweries with a location so far")
    return list(found.values())


def entities(ids, props):
    """Wikidata details for many ids, 50 at a time."""
    out = {}
    ids = list(ids)
    for i in range(0, len(ids), 50):
        q = urllib.parse.urlencode({"action": "wbgetentities", "ids": "|".join(ids[i:i + 50]),
                                    "props": props, "languages": "|".join(NAME_LANGUAGES), "format": "json"})
        out.update(get_json(f"{WIKIDATA_API}?{q}").get("entities", {}))
        time.sleep(0.5)
    return out


def coords(entity):
    for c in entity.get("claims", {}).get("P625", []):
        v = c["mainsnak"].get("datavalue", {}).get("value")
        if v:
            return v["longitude"], v["latitude"]
    return None


def find_by_name(search, country, regions):
    """Searches Wikidata for a name; returns the first match located in that country."""
    q = urllib.parse.urlencode({"action": "wbsearchentities", "search": search, "language": "en",
                                "type": "item", "limit": 5, "format": "json"})
    ids = [r["id"] for r in get_json(f"{WIKIDATA_API}?{q}").get("search", [])]
    if not ids:
        return None
    found = entities(ids, "claims|sitelinks")
    for qid in ids:
        e = found.get(qid, {})
        where = coords(e)
        if not where:  # no own coordinates: use the head office's or the town's
            for prop in ("P159", "P131"):
                other = claim_ids(e, prop)
                if other:
                    where = coords(entities(other[:1], "claims").get(other[0], {}))
                if where:
                    break
        if where and country_at(regions, *where) == country:
            return {"qid": qid, "fame": len(e.get("sitelinks", {})), "lon": where[0], "lat": where[1]}
    return None


def label(entity):
    labels = entity.get("labels", {})
    for lang in NAME_LANGUAGES:
        if lang in labels:
            return labels[lang]["value"]
    return None


def claim_ids(entity, prop):
    return [c["mainsnak"]["datavalue"]["value"]["id"] for c in entity.get("claims", {}).get(prop, [])
            if c["mainsnak"].get("datavalue")]


# ---- Which country a spot is in, using the app's own map ---------------------------
def load_regions():
    text = open(os.path.join(root, "data", "map-data.js"), encoding="utf-8").read()
    data = json.loads(text[text.index("{"):].rstrip().rstrip(";"))
    regions = []
    for f in data["regions"]["features"]:
        polys = f["geometry"]["coordinates"]
        xs = [x for poly in polys for x, _ in poly[0]]
        ys = [y for poly in polys for _, y in poly[0]]
        regions.append((f["properties"]["country"], polys, (min(xs), min(ys), max(xs), max(ys))))
    return regions


def europe_countries():
    """The country list from js/map.js, so both always agree."""
    text = open(os.path.join(root, "js", "map.js"), encoding="utf-8").read()
    block = re.search(r"const EUROPE_COUNTRIES = \[(.*?)\];", text, re.S).group(1)
    return set(re.findall(r'"([^"]+)"', block))


def in_ring(x, y, ring):
    inside = False
    j = len(ring) - 1
    for i in range(len(ring)):
        xi, yi = ring[i]
        xj, yj = ring[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            inside = not inside
        j = i
    return inside


def country_at(regions, x, y):
    for country, polys, (x0, y0, x1, y1) in regions:
        if x0 <= x <= x1 and y0 <= y <= y1:
            for poly in polys:
                if in_ring(x, y, poly[0]) and not any(in_ring(x, y, hole) for hole in poly[1:]):
                    return country
    return None


def main():
    print("Step 1: breweries and their locations")
    regions, europe = load_regions(), europe_countries()
    by_country = {}
    for b in fetch_candidates():
        if not (-30 <= b["lon"] <= 60 and 27 <= b["lat"] <= 72):
            continue
        country = country_at(regions, b["lon"], b["lat"])
        if country in europe:
            by_country.setdefault(country, []).append(b)
    for country in by_country:
        by_country[country] = sorted(by_country[country], key=lambda b: -b["fame"])[:CANDIDATES]

    print("Step 1b: the hand-picked extras")
    for search, country in EXTRA:
        b = find_by_name(search, country, regions)
        if b:
            # put it first, so it is always among the country's 5
            by_country.setdefault(country, []).insert(0, b)
        else:
            print(f"  not found on Wikidata: {search} ({country})")

    print("Step 2: names and towns")
    cands = [b for bs in by_country.values() for b in bs]
    info = entities([b["qid"] for b in cands], "labels|claims")
    town_ids = {t for b in cands for t in (claim_ids(info.get(b["qid"], {}), "P131") or
                                           claim_ids(info.get(b["qid"], {}), "P159"))[:1]}
    towns = entities(town_ids, "labels")

    out = []
    for country in sorted(set(by_country) | {h["country"] for h in HAND_ADDED}):
        kept = [{**h, "wikidata": "", "fame": "hand"} for h in HAND_ADDED if h["country"] == country]
        seen = {h["name"].lower() for h in kept}
        by_country.setdefault(country, [])
        for b in by_country[country]:
            e = info.get(b["qid"], {})
            name = label(e)
            if not name or e.get("claims", {}).get("P576") or name in SKIP:  # no name, closed, or not a brewery
                continue
            if name.lower() in seen or b["qid"] in seen:
                continue
            seen.update({name.lower(), b["qid"]})
            town = (claim_ids(e, "P131") or claim_ids(e, "P159") or [None])[0]
            place = tidy_place(label(towns.get(town, {})) or "") if town else ""
            kept.append({"name": name, "place": place, "lon": round(b["lon"], 5), "lat": round(b["lat"], 5),
                         "wikidata": b["qid"], "fame": b["fame"]})
            if len(kept) == PER_COUNTRY:
                break
        print(f"{country}: " + ", ".join(f'{b["name"]} ({b["place"]}, {b["fame"]})' for b in kept))
        out += [{k: b[k] for k in ("name", "place", "lon", "lat", "wikidata")} for b in kept]
    missing = sorted(europe - {c for c, bs in by_country.items() if bs} - {h["country"] for h in HAND_ADDED})
    print(f"\n{len(out)} breweries in {len(by_country)} countries. None found for: {', '.join(missing)}")

    with open(os.path.join(root, "data", "breweries.js"), "w", encoding="utf-8") as fh:
        fh.write("// Generated by tools/make_breweries.py from Wikidata (CC0). Do not edit by hand:\n")
        fh.write("// add, change or remove breweries in the app's Breweries tab instead.\n")
        fh.write("window.STARTER_BREWERIES = [\n")
        fh.write(",\n".join("  " + json.dumps(b, ensure_ascii=False) for b in out))
        fh.write("\n];\n")


main()
