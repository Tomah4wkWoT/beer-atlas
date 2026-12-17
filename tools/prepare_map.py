"""
prepare_map.py - turns the big Natural Earth files into a small Europe map.

You only need to run this again if you want to change the map area or detail.
Usage:
    py tools/prepare_map.py <folder with the Natural Earth .geojson files>

It writes  data/map-data.js  which the app loads.

How it works, in short:
  1. Keep only the regions (provinces/states) inside a box around Europe.
  2. Some countries have very small units (France has ~100 departments),
     so those are grouped into their larger regions.
  3. Borders shared by two regions are found once ("arcs"), simplified once,
     and then reused by both sides - so neighbours still fit together perfectly.
  4. Every arc becomes a border line: coastline, country border or region border.
"""
import json
import os
import sys
from collections import defaultdict

# ---- settings you could tweak ----------------------------------------------
BOX = (-30, 27, 60, 72)          # lon_min, lat_min, lon_max, lat_max
TOLERANCE = 0.01                 # simplification in degrees (~1 km); larger = smaller file
DECIMALS = 3                     # coordinate precision in the output (~100 m)

# Countries where the Natural Earth units are too small; group them by "region".
GROUP_BY_REGION = {
    "United Kingdom", "Slovenia", "Latvia", "Italy", "France", "Macedonia",
    "Azerbaijan", "Malta", "Hungary", "Spain",
}
# -----------------------------------------------------------------------------

src = sys.argv[1]
here = os.path.dirname(os.path.abspath(__file__))
out_path = os.path.join(here, "..", "data", "map-data.js")

# Regions to put in a different country than Natural Earth does:
# (country code, name) -> (new country code, region to join, or None to keep its own name).
BELONGS_TO = {
    # Crimea follows the internationally recognised border: Ukraine.
    ("RUS", "Crimea"): ("UKR", None),
    ("RUS", "Sevastopol"): ("UKR", None),
    # The whole island of Cyprus is one country on this map: the two British base
    # areas and the north (Turkish Republic of Northern Cyprus) are part of it.
    ("ESB", "Dhekelia"): ("CYP", None),
    ("WSB", "Akrotiri"): ("CYP", None),
    ("CYN", "Northern Cyprus"): ("CYP", None),
}
# Countries drawn as one single region (their municipalities are too small to matter).
ONE_REGION = {"ALD": "Åland", "LIE": "Liechtenstein", "KOS": "Kosovo", "AND": "Andorra", "MCO": "Monaco",
              "MLT": "Malta", "CYP": "Cyprus", "SMR": "San Marino"}

# Countries whose many small districts are grouped by hand into larger regions:
# country code -> { region name: [district names] }. Names are matched without accents.
HAND_GROUPS = {
    "MDA": {  # Moldova: 39 districts -> 12 regions, each named after its main town or area
        "Chișinău": ["Chisinau"],
        "Bălți": ["Balti", "Singerei", "Falesti", "Glodeni", "Riscani"],
        "Edineț": ["Edinet", "Briceni", "Ocnita", "Donduseni"],
        "Soroca": ["Soroca", "Drochia", "Floresti"],
        "Orhei": ["Orhei", "Telenesti", "Soldanesti", "Rezina"],
        "Ungheni": ["Ungheni", "Nisporeni", "Calarasi", "Straseni"],
        "Ialoveni": ["Ialoveni", "Criuleni", "Anenii Noi"],
        "Hîncești": ["Hincesti", "Leova", "Cimislia", "Basarabeasca"],
        "Căușeni": ["Causeni", "Stefan Voda"],
        "Cahul": ["Cahul", "Cantemir", "Taraclia"],
        "Gagauzia": ["Comrat"],
        "Transnistria": ["Transnistria", "Camenca", "Stinga Nistrului", "Grigoriopol", "Bender"],
    },
}


def plain(name):
    """'Bălţi' -> 'balti': lower case, accents removed, for matching names."""
    import unicodedata
    return "".join(c for c in unicodedata.normalize("NFKD", name) if not unicodedata.combining(c)).lower().strip()


HAND_GROUP_OF = {(a3, plain(d)): region for a3, groups in HAND_GROUPS.items()
                 for region, districts in groups.items() for d in districts}

admin0 = json.load(open(os.path.join(src, "ne_10m_admin_0_countries.geojson"), encoding="utf-8"))
admin1 = json.load(open(os.path.join(src, "ne_10m_admin_1_states_provinces.geojson"), encoding="utf-8"))

countries_by_a3 = {f["properties"]["ADM0_A3"]: f["properties"] for f in admin0["features"]}


def q(pt):
    """Round a point so that shared vertices match exactly."""
    return (round(pt[0], 6), round(pt[1], 6))


# ---- 1 + 2: select units and decide their group --------------------------------
units = []   # each: dict(rid, region, country, a3, rings=[[pts], ...] per polygon)
for f in admin1["features"]:
    p = f["properties"]
    lon, lat = p["longitude"], p["latitude"]
    if not (BOX[0] <= lon <= BOX[2] and BOX[1] <= lat <= BOX[3]):
        continue
    country = p["admin"]
    name = p["name"] or p["name_en"] or "?"
    a3 = p["adm0_a3"]
    joins = None
    if (a3, name) in BELONGS_TO:
        a3, joins = BELONGS_TO[(a3, name)]
        country = countries_by_a3[a3]["ADMIN"]
    if joins:
        group = joins
    elif a3 in ONE_REGION:
        group = ONE_REGION[a3]
    elif a3 in HAND_GROUPS:
        group = HAND_GROUP_OF.get((a3, plain(name)))
        if not group:
            sys.exit(f"{name} ({a3}) is not in HAND_GROUPS: add it to one of the regions")
    elif country == "United Kingdom" and p.get("geonunit") != "England":
        group = p["geonunit"]          # Scotland, Wales, Northern Ireland as a whole
    elif country in GROUP_BY_REGION and p.get("region"):
        group = p["region"]
    else:
        group = name
    geom = f["geometry"]
    polys = geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
    clean = []
    for poly in polys:
        rings = []
        for ring in poly:
            pts = []
            for c in ring:
                c = q(c)
                if not pts or pts[-1] != c:
                    pts.append(c)
            if len(pts) >= 4:
                rings.append(pts)
        if rings:
            clean.append(rings)
    units.append({
        "rid": f'{a3}:{group}',
        "region": group,
        "country": countries_by_a3.get(a3, {}).get("NAME_EN", country),
        "a3": a3,
        "lon": lon, "lat": lat,
        "area": p.get("area_sqkm") or 1,
        "polys": clean,
    })
print(f"{len(units)} units selected")

# ---- 3: find shared borders (arcs) -------------------------------------------
neighbours = defaultdict(set)
for u in units:
    for poly in u["polys"]:
        for ring in poly:
            for a, b in zip(ring, ring[1:]):
                neighbours[a].add(b)
                neighbours[b].add(a)
junction = {pt for pt, nb in neighbours.items() if len(nb) > 2}


def split_ring(ring):
    """Cut a closed ring into pieces that start and end at junctions."""
    body = ring[:-1]
    idx = [i for i, pt in enumerate(body) if pt in junction]
    if not idx:
        return [("closed", ring)]
    start = idx[0]
    rot = body[start:] + body[:start] + [body[start]]
    cuts = [i - start for i in idx] + [len(body)]
    return [("open", rot[a:b + 1]) for a, b in zip(cuts, cuts[1:])]


def arc_key(kind, pts):
    """Same border walked in either direction gets the same key."""
    if kind == "open":
        t = tuple(pts)
        r = tuple(reversed(pts))
        return (t, False) if t <= r else (r, True)
    body = pts[:-1]
    best = None
    for seq in (body, list(reversed(body))):
        i = seq.index(min(seq))
        cand = tuple(seq[i:] + seq[:i])
        if best is None or cand < best[0]:
            best = (cand, seq is not body)
    return best


arcs = {}            # key -> {"users": [unit index...]}
unit_rings = []      # per unit: per polygon: per ring: list of (key, reversed, closed)
for ui, u in enumerate(units):
    up = []
    for poly in u["polys"]:
        pr = []
        for ring_index, ring in enumerate(poly):
            # Which side of this ring is the inside? (Outer rings and holes run opposite ways.)
            signed_area = sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(ring, ring[1:]))
            inside_left = (ring_index == 0) == (signed_area > 0)
            parts = []
            for kind, pts in split_ring(ring):
                key, rev = arc_key(kind, pts)
                arc = arcs.setdefault(key, {"users": [], "closed": kind == "closed"})
                if not arc["users"]:
                    # Remember on which side of the stored line the first region lies,
                    # so the map can paint a band just inside each region's edge.
                    arc["a_left"] = inside_left != rev
                arc["users"].append(ui)
                parts.append((key, rev, kind == "closed"))
            pr.append(parts)
        up.append(pr)
    unit_rings.append(up)
print(f"{len(arcs)} unique border pieces")


def perp_dist(p, a, b):
    (x, y), (x1, y1), (x2, y2) = p, a, b
    dx, dy = x2 - x1, y2 - y1
    if dx == dy == 0:
        return ((x - x1) ** 2 + (y - y1) ** 2) ** 0.5
    t = max(0, min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)))
    return ((x - x1 - t * dx) ** 2 + (y - y1 - t * dy) ** 2) ** 0.5


def simplify(pts, tol):
    """Douglas-Peucker line simplification (iterative)."""
    if len(pts) < 3:
        return list(pts)
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        s, e = stack.pop()
        best, bi = 0, None
        for i in range(s + 1, e):
            d = perp_dist(pts[i], pts[s], pts[e])
            if d > best:
                best, bi = d, i
        if bi is not None and best > tol:
            keep[bi] = True
            stack += [(s, bi), (bi, e)]
    return [p for p, k in zip(pts, keep) if k]


def r(pt):
    return [round(pt[0], DECIMALS), round(pt[1], DECIMALS)]


simple = {}
for key, info in arcs.items():
    pts = list(key)
    if info["closed"]:
        s = simplify(pts + [pts[0]], TOLERANCE)
        if len(s) < 4:        # tiny island: keep a little more detail
            s = simplify(pts + [pts[0]], TOLERANCE / 10)
        simple[key] = s
    else:
        simple[key] = simplify(pts, TOLERANCE)

# ---- shades: neighbouring regions of one country get different shade numbers ----
neighbours_of = defaultdict(set)
for info in arcs.values():
    users = list(dict.fromkeys(info["users"]))
    if len(users) > 1:
        a, b = units[users[0]], units[users[1]]
        if a["a3"] == b["a3"] and a["rid"] != b["rid"]:
            neighbours_of[a["rid"]].add(b["rid"])
            neighbours_of[b["rid"]].add(a["rid"])
SHADES = 5
shade = {}
for rid in sorted({u["rid"] for u in units}, key=lambda x: -len(neighbours_of[x])):
    taken = {shade[n] for n in neighbours_of[rid] if n in shade}
    shade[rid] = next((s for s in range(SHADES) if s not in taken), len(shade) % SHADES)
tint_of = {u["rid"]: countries_by_a3.get(u["a3"], {}).get("MAPCOLOR7", 1) for u in units}

# ---- rebuild region polygons from the simplified arcs --------------------------
region_feats = []
for u, up in zip(units, unit_rings):
    polys = []
    for pr in up:
        rings = []
        for parts in pr:
            ring = []
            for key, rev, closed in parts:
                seg = simple[key][::-1] if rev else simple[key]
                ring.extend(seg if not ring else seg[1:])
            ring = [r(p) for p in ring]
            if len(ring) >= 4:
                rings.append(ring)
        if rings:
            polys.append(rings)
    if polys:
        region_feats.append({
            "type": "Feature",
            "properties": {"rid": u["rid"], "region": u["region"], "country": u["country"],
                       # tint 1-7: the country's colour (neighbouring countries differ)
                       # shade 0-4: a variation of it (neighbouring regions differ)
                       "tint": tint_of[u["rid"]], "shade": shade[u["rid"]]},
            "geometry": {"type": "MultiPolygon", "coordinates": polys},
        })

# ---- 4: border lines ----------------------------------------------------------
line_feats = []
for key, info in arcs.items():
    users = list(dict.fromkeys(info["users"]))
    a = units[users[0]]
    b = units[users[1]] if len(users) > 1 else None
    if b is None:
        kind = "coast"
    elif a["a3"] != b["a3"]:
        kind = "country"
    elif a["rid"] != b["rid"]:
        kind = "region"
    else:
        continue  # line inside one grouped region: not drawn
    line_feats.append({
        "type": "Feature",
        "properties": {
            "kind": kind, "a": a["rid"], "b": b["rid"] if b else "",
            # colour of each side, and whether side "a" lies left of the line
            "ca": f'{tint_of[a["rid"]]}-{shade[a["rid"]]}',
            "cb": f'{tint_of[b["rid"]]}-{shade[b["rid"]]}' if b else "",
            "aLeft": info["a_left"],
        },
        "geometry": {"type": "LineString", "coordinates": [r(p) for p in simple[key]]},
    })

# ---- labels -------------------------------------------------------------------
groups = defaultdict(list)
for u in units:
    groups[u["rid"]].append(u)
region_labels = []
for rid, us in groups.items():
    w = sum(x["area"] for x in us)
    lon = sum(x["lon"] * x["area"] for x in us) / w
    lat = sum(x["lat"] * x["area"] for x in us) / w
    region_labels.append({
        "type": "Feature",
        "properties": {"name": us[0]["region"], "rid": rid, "area": round(w)},
        "geometry": {"type": "Point", "coordinates": [round(lon, 3), round(lat, 3)]},
    })

used_a3 = {u["a3"] for u in units}
country_labels = []
for a3 in used_a3:
    p = countries_by_a3.get(a3)
    if not p or p.get("LABEL_X") is None:
        continue
    country_labels.append({
        "type": "Feature",
        "properties": {"name": p["NAME_EN"], "rank": p.get("MIN_LABEL") or 5},
        "geometry": {"type": "Point", "coordinates": [round(p["LABEL_X"], 3), round(p["LABEL_Y"], 3)]},
    })


# ---- water: seas, lakes, rivers -------------------------------------------------
def in_box(lon, lat):
    return BOX[0] <= lon <= BOX[2] and BOX[1] <= lat <= BOX[3]


def polys_of(geom):
    return geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]


def seg_dist(px, py, a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    l2 = dx * dx + dy * dy
    t = 0 if l2 == 0 else max(0, min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / l2))
    return ((px - a[0] - t * dx) ** 2 + (py - a[1] - t * dy) ** 2) ** 0.5


def ring_contains(px, py, ring):
    inside = False
    for (x1, y1), (x2, y2) in zip(ring, ring[1:] + ring[:1]):
        if (y1 > py) != (y2 > py) and px < (x2 - x1) * (py - y1) / (y2 - y1) + x1:
            inside = not inside
    return inside


def label_point(geom, steps=24):
    """A point well inside the largest part of a shape: good for placing its name."""
    def area(ring):
        return abs(sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(ring, ring[1:] + ring[:1]))) / 2
    best_ring = max((simplify([tuple(c) for c in p[0]], 0.05) for p in polys_of(geom)), key=area)
    xs, ys = [p[0] for p in best_ring], [p[1] for p in best_ring]
    best, best_d = None, -1
    for i in range(1, steps):
        for j in range(1, steps):
            x = min(xs) + (max(xs) - min(xs)) * i / steps
            y = min(ys) + (max(ys) - min(ys)) * j / steps
            if not ring_contains(x, y, best_ring):
                continue
            d = min(seg_dist(x, y, a, b) for a, b in zip(best_ring, best_ring[1:]))
            if d > best_d:
                best, best_d = (x, y), d
    return best


# Seas whose automatic label spot looks odd get a hand-picked one (lon, lat).
SEA_LABEL_SPOTS = {
    "Mediterranean Sea": (17.5, 35.0),
    "Baltic Sea": (18.6, 55.4),
    "Norwegian Sea": (2.0, 66.0),
    "Black Sea": (34.6, 43.2),        # the widest open water, clear of every coast
}

sea_labels = []
marine = json.load(open(os.path.join(src, "ne_10m_geography_marine_polys.geojson"), encoding="utf-8"))
for f in marine["features"]:
    p = f["properties"]
    if not p.get("name") or p["featurecla"] == "generic" or p["name"] == "Inner Seas":
        continue
    pt = SEA_LABEL_SPOTS.get(p["name"]) or label_point(f["geometry"])
    if pt and in_box(*pt):
        sea_labels.append({"type": "Feature",
                           "properties": {"name": p["name"], "rank": p.get("min_label") or 7},
                           "geometry": {"type": "Point", "coordinates": r(pt)}})
# The open ocean is not in that file as a usable shape, so place it by hand.
for name, pt in [("Atlantic Ocean", (-14.5, 47)), ("Atlantic Ocean", (-17, 37)), ("Arctic Ocean", (15, 73.5))]:
    sea_labels.append({"type": "Feature", "properties": {"name": name, "rank": 1},
                       "geometry": {"type": "Point", "coordinates": list(pt)}})

lake_feats, lake_labels = [], []
lakes = json.load(open(os.path.join(src, "ne_10m_lakes.geojson"), encoding="utf-8"))
for f in lakes["features"]:
    p = f["properties"]
    polys = polys_of(f["geometry"])
    lon0, lat0 = polys[0][0][0]
    if not in_box(lon0, lat0):
        continue
    out_polys = []
    for poly in polys:
        rings = [[r(q) for q in simplify([tuple(c) for c in ring], TOLERANCE / 2)] for ring in poly]
        rings = [ring for ring in rings if len(ring) >= 4]
        if rings:
            out_polys.append(rings)
    if not out_polys:
        continue
    lake_feats.append({"type": "Feature", "properties": {},
                       "geometry": {"type": "MultiPolygon", "coordinates": out_polys}})
    if p.get("name") and (p.get("scalerank") or 9) <= 6:
        pt = label_point(f["geometry"])
        if pt:
            lake_labels.append({"type": "Feature",
                                "properties": {"name": p["name"], "rank": p.get("scalerank") or 9},
                                "geometry": {"type": "Point", "coordinates": r(pt)}})

river_feats = []
rivers = json.load(open(os.path.join(src, "ne_10m_rivers_lake_centerlines.geojson"), encoding="utf-8"))
for f in rivers["features"]:
    p = f["properties"]
    if p["featurecla"] != "River" or (p.get("scalerank") or 99) > 9:
        continue
    lines = f["geometry"]["coordinates"] if f["geometry"]["type"] == "MultiLineString" else [f["geometry"]["coordinates"]]
    for line in lines:
        if not any(in_box(*c[:2]) for c in line):
            continue
        pts = [r(q) for q in simplify([tuple(c[:2]) for c in line], TOLERANCE)]
        if len(pts) >= 2:
            river_feats.append({"type": "Feature",
                                "properties": {"name": p.get("name") or "", "rank": p["scalerank"]},
                                "geometry": {"type": "LineString", "coordinates": pts}})
print(f"{len(sea_labels)} sea names, {len(lake_feats)} lakes, {len(river_feats)} river lines")


def fc(feats):
    return {"type": "FeatureCollection", "features": feats}


data = {
    "regions": fc(region_feats),
    "borders": fc(line_feats),
    "regionLabels": fc(region_labels),
    "countryLabels": fc(country_labels),
    "seaLabels": fc(sea_labels),
    "lakes": fc(lake_feats),
    "lakeLabels": fc(lake_labels),
    "rivers": fc(river_feats),
}
os.makedirs(os.path.dirname(out_path), exist_ok=True)
with open(out_path, "w", encoding="utf-8") as fh:
    fh.write("// Generated by tools/prepare_map.py from Natural Earth (public domain). Do not edit by hand.\n")
    fh.write("window.MAP_DATA = ")
    json.dump(data, fh, ensure_ascii=False, separators=(",", ":"))
    fh.write(";\n")
print(f"{len(region_feats)} region shapes, {len(line_feats)} border lines, "
      f"{len(region_labels)} region labels, {len(country_labels)} country labels")
print(f"wrote {os.path.getsize(out_path) / 1e6:.1f} MB to data/map-data.js")
