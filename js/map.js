// map.js - everything about drawing the map, styled like an old 17th-century atlas.
//
// The map is built from "layers", drawn bottom to top:
//   paper (sea) -> grid lines -> coastline ripples -> land -> country colours
//   -> fog -> lakes & rivers -> borders -> names -> beer badges
// Labels use MapLibre's built-in collision check: if two names would overlap,
// the less important one is hidden. That is what keeps the map tidy when zoomed out.

const COLORS = {
  paper: "#efe4c6",        // the sea: bare parchment
  land: "#e3d0a2",         // land before it is discovered
  fog: "#a88d62",          // "terra incognita" wash over undiscovered land
  beyond: "#e9ddbd",       // land outside Europe: barely there, fading into the paper
  ink: "#4a3520",          // dark sepia ink for lines and names
  inkSoft: "#7a6040",
  water: "#6f8c8c",        // rivers, ripples and water names
  band: "#b8513a",         // the red-ochre band around discovered land
  grid: "#b59b70",
  arctic: "#b5483a",
  country: "#4a3520",
};

// Hand-tint colours, like watercolour on an old map. Each country has a number
// 1-7 (from Natural Earth) chosen so that neighbouring countries get different colours.
// A country is only coloured in once you've discovered it.
const TINTS = ["#b9c27f", "#e2a593", "#e6cc6e", "#e3b07c", "#c3a3bf", "#a3b47e", "#9fc0ae"];

// Each region gets one of 5 shades of its country's tint (neighbours always differ),
// so regions of one country stand apart. [hue shift °, saturation %, lightness %]
const SHADE_SHIFTS = [[0, 0, 0], [-8, 4, -5], [8, -3, 5], [-4, 6, 8], [5, 3, -8]];

function hexToHsl(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  if (max === min) return [0, 0, l * 100];
  const d = max - min, s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s * 100, l * 100];
}
const hsl = (h, s, l) => `hsl(${(h + 360) % 360}, ${Math.min(100, Math.max(0, s))}%, ${Math.min(95, Math.max(5, l))}%)`;

// Two lookup expressions for MapLibre: "tint-shade" (e.g. "2-3") -> colour.
// The fill is the soft watercolour; the band along the edge is a stronger, darker stroke.
function shadeColorExpression(getter, forBand) {
  const pairs = [];
  TINTS.forEach((hex, t) => SHADE_SHIFTS.forEach(([dh, ds, dl], s) => {
    const [h, sat, l] = hexToHsl(hex);
    pairs.push(`${t + 1}-${s}`, forBand ? hsl(h + dh, sat + ds + 15, l + dl - 20) : hsl(h + dh, sat + ds, l + dl));
  }));
  return ["match", getter, ...pairs, forBand ? COLORS.band : TINTS[0]];
}

// Map label letters come from data/glyphs.js (EB Garamond), served through a
// little "glyphs://" address so they work offline and when opened by double-click.
const GLYPHS = "glyphs://{fontstack}/{range}.pbf";
const FONT = { regular: ["EB Garamond Regular"], bold: ["EB Garamond SemiBold"], italic: ["EB Garamond Italic"] };

maplibregl.addProtocol("glyphs", async (params) => {
  const [, stack, range] = params.url.match(/^glyphs:\/\/(.+)\/(\d+-\d+)\.pbf$/);
  const b64 = (window.MAP_GLYPHS[decodeURIComponent(stack)] || {})[range];
  if (!b64) return { data: new ArrayBuffer(0) };
  return { data: Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer };
});

// Sea names in tiers: [rank from, rank to, visible from zoom, text size].
// Natural Earth ranks seas: 1-2 = oceans and great seas, higher = smaller gulfs and bays.
const SEA_TIERS = [[0, 2.5, 3, 15], [2.5, 4.5, 3.5, 13], [4.5, 6.5, 5, 12], [6.5, 99, 6.5, 11]];

function seaLabelLayer([lo, hi, minzoom, size]) {
  return {
    id: `sea-labels-from-rank-${lo}`, type: "symbol", source: "seaLabels", minzoom,
    filter: ["all", ["get", "eu"], [">", ["get", "rank"], lo], ["<=", ["get", "rank"], hi]],
    layout: { "text-field": ["get", "name"], "text-font": FONT.italic, "text-transform": "uppercase",
              "text-size": ["interpolate", ["linear"], ["zoom"], 3, size, 8, size + 6],
              "text-letter-spacing": 0.3, "text-max-width": 8, "text-line-height": 1.4 },
    paint: { "text-color": COLORS.water, "text-halo-color": "rgba(239,228,198,0.6)", "text-halo-width": 1 },
  };
}

// Lines of latitude and longitude every 5 degrees, plus the Arctic Circle.
function makeGraticule() {
  const lines = [];
  for (let lon = -40; lon <= 70; lon += 5) {
    const coords = [];
    for (let lat = 20; lat <= 80; lat += 1) coords.push([lon, lat]);
    lines.push({ type: "Feature", properties: { kind: "grid" }, geometry: { type: "LineString", coordinates: coords } });
  }
  for (let lat = 25; lat <= 75; lat += 5) {
    const coords = [];
    for (let lon = -40; lon <= 70; lon += 1) coords.push([lon, lat]);
    lines.push({ type: "Feature", properties: { kind: "grid" }, geometry: { type: "LineString", coordinates: coords } });
  }
  const arctic = [];
  for (let lon = -40; lon <= 70; lon += 1) arctic.push([lon, 66.56]);
  lines.push({ type: "Feature", properties: { kind: "arctic" }, geometry: { type: "LineString", coordinates: arctic } });
  return { type: "FeatureCollection", features: lines };
}

// A sheet of parchment: warm base colour with speckles and soft stains.
function makePaperImage() {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = COLORS.paper;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 40; i++) {           // soft stains
    const x = Math.random() * size, y = Math.random() * size, r = 30 + Math.random() * 90;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const dark = Math.random() < 0.5;
    g.addColorStop(0, dark ? "rgba(150,110,50,0.07)" : "rgba(255,250,230,0.10)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  const img = ctx.getImageData(0, 0, size, size);
  for (let i = 0; i < img.data.length; i += 4) { // fine grain
    const n = (Math.random() - 0.5) * 14;
    img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n * 0.8;
  }
  return img;
}

const SMALL_COUNTRIES = [
  "Monaco", "Vatican City", "San Marino", "Andorra", "Liechtenstein", "Gibraltar", "Guernsey",
  "Jersey", "Isle of Man", "Åland", "Malta",
  "Luxembourg",
];

// Beer style -> badge colour. The first matching rule wins.
const STYLE_COLORS = [
  [/stout|porter|schwarz/i, "#2b1d14", "#f4ecd8"],
  [/sour|lambic|gueuze|geuze|kriek|framboise|fruit|gose|berliner/i, "#b8325a", "#ffffff"],
  [/dubbel|bock|brown|bruin|dunkel|quad|amber|red|rood|märzen|marzen|alt|barley|rauch/i, "#8a3f1c", "#ffffff"],
  [/ipa|pale ale|apa|bitter|neipa/i, "#d9822b", "#ffffff"],
  [/wit|weiss|weizen|wheat|blanche/i, "#f3df8a", "#3b2f22"],
  [/tripel|blond|saison|golden|kölsch|kolsch/i, "#e9b949", "#3b2f22"],
  [/pils|lager|helles|keller|zwickel|export/i, "#f0c419", "#3b2f22"],
];

function styleColors(style) {
  for (const [re, bg, ink] of STYLE_COLORS) if (re.test(style || "")) return { bg, ink };
  return { bg: "#7d8b74", ink: "#ffffff" };
}

// Words that just mean "brewery" (in many languages) and are skipped for the badge
// letters, so "Brouwerij Brand" becomes "B" and "Duvel Moortgat" becomes "DM".
const BREWERY_WORDS = new Set([
  "brouwerij", "brewery", "brewing", "brewers", "brewhouse", "brasserie", "brauerei", "bräu", "brau",
  "birrificio", "birra", "cervecería", "cerveceria", "cervejaria", "bryggeri", "bryggeriet", "bryghus",
  "brygghus", "browar", "pivovar", "pivovarna", "panimo", "sörfőzde", "alus", "alaus", "beer", "ales",
  "company", "co", "the", "de", "la", "le", "of", "&", "and",
]);

function breweryInitials(brewery) {
  const words = (brewery || "?").split(/[\s\-]+/).map((w) => w.replace(/[^\p{L}\p{N}]/gu, "")).filter(Boolean);
  const meaningful = words.filter((w) => !BREWERY_WORDS.has(w.toLowerCase()));
  const use = meaningful.length ? meaningful : words;
  return ((use[0] || "?")[0] + (use[1] ? use[1][0] : "")).toUpperCase();
}

// Beers belong to the same brewery badge when the brewery name matches and they
// were placed within about a kilometre of each other.
function breweryKey(beer) {
  return `${(beer.brewery || "").trim().toLowerCase()}|${beer.lon.toFixed(2)},${beer.lat.toFixed(2)}`;
}

// ---- Point-in-polygon: which region is a point in? ----------------------------
function pointInRing(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// Bounding boxes make the search fast: only check shapes whose box contains the point.
const regionIndex = window.MAP_DATA.regions.features.map((f) => {
  let minX = 180, minY = 90, maxX = -180, maxY = -90;
  for (const poly of f.geometry.coordinates)
    for (const [x, y] of poly[0]) {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
  return { f, box: [minX, minY, maxX, maxY] };
});

// Returns { rid, region, country } for a point, or null if it is far from any land.
function findRegion(lon, lat) {
  const pick = (p) => p && { rid: p.rid, region: p.region, country: p.country };
  for (const { f, box } of regionIndex) {
    if (lon < box[0] || lon > box[2] || lat < box[1] || lat > box[3]) continue;
    for (const poly of f.geometry.coordinates) {
      if (pointInRing(lon, lat, poly[0]) && !poly.slice(1).some((hole) => pointInRing(lon, lat, hole))) {
        return pick(f.properties);
      }
    }
  }
  // The map's coastline is simplified, so small islands, capes and harbours can
  // fall just "in the sea". Then use the nearest region, if it is close enough.
  return pick(nearestRegion(lon, lat, MAX_SNAP_KM));
}

const MAX_SNAP_KM = 30;

// ---- What counts as Europe --------------------------------------------------
// Only these countries are drawn as real land with names and borders, and only
// here can beers be placed. Everything else (Africa, Asia, mainland Russia) fades
// into the paper. Add or remove names here to change that.
const EUROPE_COUNTRIES = [
  "Albania", "Andorra", "Austria", "Belarus", "Belgium", "Bosnia and Herzegovina", "Bulgaria",
  "Croatia", "Cyprus", "Czech Republic", "Denmark", "Estonia", "Faroe Islands", "Finland",
  "France", "Germany", "Gibraltar", "Greece", "Guernsey", "Hungary", "Iceland", "Ireland",
  "Isle of Man", "Italy", "Jersey", "Kosovo", "Latvia", "Liechtenstein", "Lithuania",
  "Luxembourg", "Malta", "Moldova", "Monaco", "Montenegro", "Netherlands", "North Macedonia",
  "Norway", "Poland", "Portugal", "Romania", "San Marino", "Serbia", "Slovakia",
  "Slovenia", "Spain", "Sweden", "Switzerland", "Ukraine", "United Kingdom", "Vatican City",
  "Åland",
];
// Countries that are only partly included: just these regions count.
const EUROPE_EXTRA_REGIONS = {
  Turkey: ["Istanbul", "Edirne", "Kirklareli", "Tekirdag"], // East Thrace
  Russia: ["Kaliningrad"],                                  // the part between Poland and Lithuania
};

// Sea names that belong to the faded-out lands, so they are not shown.
const HIDDEN_SEAS = ["Caspian Sea", "Garabogaz Bay", "Gulf of Suez", "Gulf of Aqaba", "Gulf of Sidra",
  "Gulf of Gabès", "Karskiye Strait", "White Sea", "Kangertittivaq"];

// Marks every shape in the map data as inside Europe (eu: true) or not, so the map
// can draw the rest faintly. Runs once, before the map is drawn.
function markEurope(d) {
  const inside = new Set();
  for (const f of d.regions.features) {
    f.properties.eu = isInEurope(f.properties);
    if (f.properties.eu) inside.add(f.properties.rid);
  }
  for (const f of d.borders.features) f.properties.eu = inside.has(f.properties.a) || inside.has(f.properties.b);
  for (const f of d.regionLabels.features) f.properties.eu = inside.has(f.properties.rid);
  for (const f of d.countryLabels.features) f.properties.eu = EUROPE_COUNTRIES.includes(f.properties.name);
  for (const f of d.seaLabels.features) f.properties.eu = !HIDDEN_SEAS.includes(f.properties.name);
  // Rivers and lakes: in Europe if a point on them is.
  const at = ([lon, lat]) => isInEurope(findRegion(lon, lat));
  for (const f of d.rivers.features) f.properties.eu = at(f.geometry.coordinates[Math.floor(f.geometry.coordinates.length / 2)]);
  for (const f of d.lakes.features) f.properties.eu = at(f.geometry.coordinates[0][0][0]);
  for (const f of d.lakeLabels.features) f.properties.eu = at(f.geometry.coordinates);
}

function isInEurope(region) {
  if (!region) return false;
  if (EUROPE_COUNTRIES.includes(region.country)) return true;
  return (EUROPE_EXTRA_REGIONS[region.country] || []).includes(region.region);
}

function nearestRegion(lon, lat, maxKm) {
  const kmPerDegLat = 111.2;
  const kmPerDegLon = 111.2 * Math.cos((lat * Math.PI) / 180);
  const margin = maxKm / kmPerDegLon;
  let best = null, bestKm = maxKm;
  for (const { f, box } of regionIndex) {
    if (lon < box[0] - margin || lon > box[2] + margin || lat < box[1] - margin || lat > box[3] + margin) continue;
    for (const poly of f.geometry.coordinates) {
      const ring = poly[0];
      for (let i = 1; i < ring.length; i++) {
        // Distance in km from the point to this piece of coastline.
        const ax = (ring[i - 1][0] - lon) * kmPerDegLon, ay = (ring[i - 1][1] - lat) * kmPerDegLat;
        const bx = (ring[i][0] - lon) * kmPerDegLon, by = (ring[i][1] - lat) * kmPerDegLat;
        const dx = bx - ax, dy = by - ay;
        const len2 = dx * dx + dy * dy;
        const t = len2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
        const km = Math.hypot(ax + t * dx, ay + t * dy);
        if (km < bestKm) { bestKm = km; best = f.properties; }
      }
    }
  }
  return best;
}

// ---- The map itself -----------------------------------------------------------
const BeerMap = {
  map: null,
  pickHandler: null,
  tempMarker: null,
  breweries: {}, // brewery key -> { name, lon, lat, beers: [...], offset: [x, y] }

  init() {
    const d = window.MAP_DATA;
    markEurope(d);
    const inList = (prop) => ["in", ["get", prop], ["literal", []]];
    const EU = ["get", "eu"];                       // true for shapes inside Europe
    const coastEU = ["all", ["==", ["get", "kind"], "coast"], EU];

    this.map = new maplibregl.Map({
      container: "map",
      center: [10, 51],
      zoom: window.innerWidth < 700 ? 3.1 : 3.6, // phones start a bit more zoomed out
      minZoom: 3,
      maxZoom: 11,
      maxBounds: [[-40, 22], [70, 75]],
      attributionControl: { compact: true, customAttribution: "Borders: Natural Earth" },
      style: {
        version: 8,
        glyphs: GLYPHS,
        sources: {
          regions: { type: "geojson", data: d.regions },
          borders: { type: "geojson", data: d.borders },
          regionLabels: { type: "geojson", data: d.regionLabels },
          countryLabels: { type: "geojson", data: d.countryLabels },
          seaLabels: { type: "geojson", data: d.seaLabels },
          lakes: { type: "geojson", data: d.lakes },
          lakeLabels: { type: "geojson", data: d.lakeLabels },
          rivers: { type: "geojson", data: d.rivers },
          graticule: { type: "geojson", data: makeGraticule() },
          beers: {
            type: "geojson",
            data: { type: "FeatureCollection", features: [] },
            // One point per brewery. Zoomed out, nearby breweries merge into a circle
            // showing how many beers they hold together. From zoom 9 on, every
            // brewery gets its own badge.
            cluster: true, clusterRadius: 36, clusterMaxZoom: 8,
            clusterProperties: { beers: ["+", ["get", "count"]] },
          },
        },
        layers: [
          // ---- the sheet of paper, with its grid of latitude/longitude lines ----
          { id: "sea", type: "background", paint: { "background-color": COLORS.paper } },
          { id: "graticule", type: "line", source: "graticule", filter: ["==", ["get", "kind"], "grid"],
            paint: { "line-color": COLORS.grid, "line-width": 0.6, "line-opacity": 0.55 } },
          { id: "arctic-circle", type: "line", source: "graticule", filter: ["==", ["get", "kind"], "arctic"],
            paint: { "line-color": COLORS.arctic, "line-width": 1.2, "line-opacity": 0.7 } },

          // ---- "water-lining": the ripples old engravers drew along every coast ----
          // (only along Europe's coasts; the lands beyond are left plain)
          // They grow when you zoom in (zoom 4 = as before, zoom 9 and closer = about
          // two and a half times as wide and a little darker), so they stay visible.
          { id: "coast-wash", type: "line", source: "borders", filter: coastEU,
            paint: { "line-color": COLORS.water,
                     "line-width": ["interpolate", ["linear"], ["zoom"], 4, 10, 9, 28],
                     "line-blur": ["interpolate", ["linear"], ["zoom"], 4, 8, 9, 18],
                     "line-opacity": ["interpolate", ["linear"], ["zoom"], 4, 0.14, 9, 0.22] } },
          ...[4, 8, 13].map((gap, i) => ({
            id: `coast-ripple-${i}`, type: "line", source: "borders", filter: coastEU,
            paint: { "line-color": COLORS.water,
                     "line-width": ["interpolate", ["linear"], ["zoom"], 4, 0.6, 9, 1.2],
                     "line-gap-width": ["interpolate", ["linear"], ["zoom"], 4, gap, 9, gap * 2.5],
                     "line-opacity": ["interpolate", ["linear"], ["zoom"], 4, 0.55 - i * 0.15, 9, 0.75 - i * 0.18] },
          })),

          // ---- land: Europe in full colour, the lands beyond barely tinted ----
          { id: "land", type: "fill", source: "regions",
            paint: { "fill-color": ["case", EU, COLORS.land, COLORS.beyond], "fill-antialias": false } },
          // Discovered regions get their own shade of their country's watercolour tint...
          { id: "discovered", type: "fill", source: "regions", filter: inList("rid"),
            paint: {
              "fill-color": shadeColorExpression(["concat", ["to-string", ["get", "tint"]], "-", ["to-string", ["get", "shade"]]], false),
              "fill-opacity": 0.75, "fill-antialias": false,
            } },
          // ...and a stronger band of that colour painted just inside their edge, like the
          // hand-coloured borders on old maps. Each border line can carry two bands:
          // one for the region on side "a" and one for the region on side "b".
          ...["a", "b"].map((side) => ({
            id: `band-${side}`, type: "line", source: "borders", filter: inList(side),
            layout: { "line-join": "round", "line-cap": "round" },
            paint: {
              "line-color": shadeColorExpression(["get", `c${side}`], true),
              "line-width": ["interpolate", ["linear"], ["zoom"], 3, 3, 6, 6, 9, 10],
              "line-blur": ["interpolate", ["linear"], ["zoom"], 3, 2, 6, 4, 9, 7],
              // Shift the band half its width towards the inside of the region.
              "line-offset": ["interpolate", ["linear"], ["zoom"],
                3, ["case", ["==", ["get", "aLeft"], side === "a"], -1.5, 1.5],
                6, ["case", ["==", ["get", "aLeft"], side === "a"], -3, 3],
                9, ["case", ["==", ["get", "aLeft"], side === "a"], -5, 5]],
              "line-opacity": 0.75,
            },
          })),
          // The fog of war ("terra incognita"): an aged brown wash over unknown land.
          { id: "fog", type: "fill", source: "regions", filter: ["all", EU, ["!", inList("rid")]],
            paint: { "fill-color": COLORS.fog, "fill-opacity": 0.28, "fill-antialias": false } },

          // ---- lakes and rivers (Europe only) ----
          { id: "lakes", type: "fill", source: "lakes", paint: { "fill-color": COLORS.paper } },
          { id: "lake-shores", type: "line", source: "lakes", filter: EU,
            paint: { "line-color": COLORS.water, "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.4, 8, 1.2] } },
          { id: "rivers-major", type: "line", source: "rivers", filter: ["all", EU, ["<=", ["get", "rank"], 5]],
            layout: { "line-join": "round", "line-cap": "round" },
            paint: { "line-color": COLORS.water, "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.7, 8, 2.2] } },
          { id: "rivers-minor", type: "line", source: "rivers", filter: ["all", EU, [">", ["get", "rank"], 5]], minzoom: 4.5,
            layout: { "line-join": "round", "line-cap": "round" },
            paint: { "line-color": COLORS.water, "line-width": ["interpolate", ["linear"], ["zoom"], 4.5, 0.4, 8, 1.3] } },

          // ---- borders: dotted, like on engraved maps ----
          { id: "region-borders", type: "line", source: "borders", filter: ["all", EU, ["==", ["get", "kind"], "region"]],
            layout: { "line-cap": "round" },
            paint: { "line-color": COLORS.inkSoft, "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.4, 7, 1],
                      "line-dasharray": [0.1, 2.5], "line-opacity": ["interpolate", ["linear"], ["zoom"], 3, 0.35, 6, 0.8] } },
          { id: "coast", type: "line", source: "borders", filter: ["==", ["get", "kind"], "coast"],
            paint: { "line-color": COLORS.ink,
                     "line-width": ["interpolate", ["linear"], ["zoom"], 3, ["case", EU, 0.7, 0.5], 8, ["case", EU, 1.5, 0.6]],
                     "line-opacity": ["case", EU, 1, 0.3] } },
          { id: "country-borders", type: "line", source: "borders", filter: ["all", EU, ["==", ["get", "kind"], "country"]],
            layout: { "line-cap": "round" },
            paint: { "line-color": COLORS.ink, "line-width": ["interpolate", ["linear"], ["zoom"], 3, 1.1, 8, 2.6],
                      "line-dasharray": [0.1, 1.8] } },

          // ---- names ----
          { id: "river-labels", type: "symbol", source: "rivers", minzoom: 6, filter: ["all", EU, ["!=", ["get", "name"], ""]],
            layout: { "symbol-placement": "line", "text-field": ["get", "name"], "text-font": FONT.italic,
                      "text-size": 12, "text-letter-spacing": 0.1, "symbol-spacing": 400 },
            paint: { "text-color": COLORS.water, "text-halo-color": "rgba(239,228,198,0.8)", "text-halo-width": 1 } },
          { id: "lake-labels", type: "symbol", source: "lakeLabels", minzoom: 5, filter: EU,
            layout: { "text-field": ["get", "name"], "text-font": FONT.italic, "text-size": 12, "text-max-width": 6,
                      "symbol-sort-key": ["get", "rank"] },
            paint: { "text-color": COLORS.water, "text-halo-color": "rgba(239,228,198,0.8)", "text-halo-width": 1 } },
          // Smaller seas and gulfs (the big ones are further down, so they win over country names).
          ...SEA_TIERS.slice(1).map((tier) => seaLabelLayer(tier)),
          { id: "region-labels", type: "symbol", source: "regionLabels", minzoom: 4.3, filter: EU,
            layout: {
              "text-field": ["get", "name"],
              "text-font": FONT.italic,
              "text-size": ["interpolate", ["linear"], ["zoom"], 4.3, 11, 8, 16],
              "text-max-width": 7,
              "text-padding": 6,
              "symbol-sort-key": ["-", ["get", "area"]], // big regions get their name first
            },
            paint: { "text-color": COLORS.inkSoft, "text-halo-color": "rgba(239,228,198,0.75)", "text-halo-width": 1.2 } },
          // Tiny countries only get a name once you zoom in far enough.
          { id: "small-country-labels", type: "symbol", source: "countryLabels", minzoom: 6,
            filter: ["in", ["get", "name"], ["literal", SMALL_COUNTRIES]],
            layout: {
              "text-field": ["get", "name"], "text-font": FONT.bold, "text-transform": "uppercase",
              "text-letter-spacing": 0.2, "text-size": 13, "text-max-width": 8,
            },
            paint: { "text-color": COLORS.ink, "text-halo-color": "rgba(239,228,198,0.85)", "text-halo-width": 1.5 } },
          { id: "country-labels", type: "symbol", source: "countryLabels",
            filter: ["all", EU, ["!", ["in", ["get", "name"], ["literal", SMALL_COUNTRIES]]]],
            layout: {
              "text-field": ["get", "name"],
              "text-font": FONT.bold,
              "text-transform": "uppercase",
              "text-letter-spacing": 0.25,
              "text-size": ["interpolate", ["linear"], ["zoom"], 3, 11, 6, 18, 9, 26],
              "text-max-width": 8,
              "text-padding": 4,
              "symbol-sort-key": ["get", "rank"],
            },
            paint: { "text-color": COLORS.ink, "text-halo-color": "rgba(239,228,198,0.85)", "text-halo-width": 1.5 } },
          // Oceans and the great seas: placed before all other names.
          seaLabelLayer(SEA_TIERS[0]),
          // Clusters (groups of breweries when zoomed out), showing the number of beers.
          { id: "clusters", type: "circle", source: "beers", filter: ["has", "point_count"],
            paint: { "circle-color": COLORS.ink, "circle-radius": ["step", ["get", "beers"], 14, 10, 18, 50, 23],
                     "circle-stroke-color": "#f6efdc", "circle-stroke-width": 2 } },
          { id: "cluster-count", type: "symbol", source: "beers", filter: ["has", "point_count"],
            layout: { "text-field": ["to-string", ["get", "beers"]], "text-font": FONT.bold,
                      "text-size": 14, "text-allow-overlap": true },
            paint: { "text-color": "#f6efdc" } },
          // Breweries sharing one spot (e.g. same town): a small dot marks the real location...
          { id: "beer-spot", type: "circle", source: "beers",
            filter: ["all", ["!", ["has", "point_count"]], [">", ["get", "groupSize"], 1]],
            paint: { "circle-color": COLORS.country, "circle-radius": 3 } },
          // ...and the brewery badges are spread in a ring around it, so each one stays visible.
          // Each badge is a picture (made in makeBadgeImage) shifted by its "offset";
          // the letters are the brewery's initials.
          { id: "beer-badges", type: "symbol", source: "beers", filter: ["!", ["has", "point_count"]],
            layout: {
              "icon-image": ["get", "icon"], "icon-offset": ["get", "offset"],
              "icon-allow-overlap": true, "icon-ignore-placement": true,
              "text-field": ["get", "initials"], "text-font": FONT.bold, "text-size": 12,
              "text-offset": ["get", "textOffset"],
              "text-allow-overlap": true, "text-ignore-placement": true,
            },
            paint: { "text-color": ["get", "ink"] } },
        ],
      },
    });

    this.map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
    this.setupInteraction();
    return new Promise((resolve) => this.map.on("load", async () => {
      // Swap the plain sea colour for a parchment texture.
      this.map.addImage("paper", makePaperImage());
      this.map.setPaintProperty("sea", "background-pattern", "paper");
      // Ships and sea creatures (drawn in js/sea-art.js), under all the names.
      try {
        await loadSeaArt(this.map);
        this.map.addSource("seaArt", { type: "geojson", data: seaArtFeatures() });
        this.map.addLayer({
          id: "sea-art", type: "symbol", source: "seaArt", maxzoom: 8,
          layout: {
            "icon-image": ["get", "icon"],
            "icon-size": ["interpolate", ["linear"], ["zoom"], 3, 0.5, 5, 0.8, 7, 1.1],
            "icon-allow-overlap": true, "icon-ignore-placement": true,
          },
          paint: { "icon-opacity": ["interpolate", ["linear"], ["zoom"], 3, 0.85, 7, 0.85, 8, 0] },
        }, "river-labels");
      } catch (err) {
        console.warn("Sea drawings could not be made:", err); // the map works without them
      }
      resolve();
    }));
  },

  setupInteraction() {
    const map = this.map;
    const hover = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 14, maxWidth: "340px" });

    for (const layer of ["beer-badges", "clusters"]) {
      map.on("mouseenter", layer, () => (map.getCanvas().style.cursor = "pointer"));
      map.on("mouseleave", layer, () => { map.getCanvas().style.cursor = ""; hover.remove(); });
    }
    // Hovering a brewery badge shows the brewery and all its beers.
    // (Only with a mouse: on a touch screen a tap opens the details instead.)
    const canHover = window.matchMedia("(hover: hover)").matches;
    let hoveredKey = null;
    map.on("mousemove", "beer-badges", (e) => {
      if (!canHover) return;
      const key = e.features[0].properties.key;
      if (key === hoveredKey && hover.isOpen()) return;
      hoveredKey = key;
      hover.remove();
      hover.setOffset(this.popupOffset(this.breweries[key].offset));
      hover.setLngLat(e.features[0].geometry.coordinates).setHTML(this.breweryHtml(key)).addTo(map);
    });
    map.on("mouseleave", "beer-badges", () => (hoveredKey = null));

    // Clicking keeps the details open (with a close button).
    map.on("click", "beer-badges", (e) => {
      hover.remove();
      this.showBreweryPopup(e.features[0].properties.key);
    });

    // Clicking a cluster zooms in until its breweries get their own badges.
    // (If that's not possible, it lists them.)
    map.on("click", "clusters", async (e) => {
      const f = e.features[0];
      const src = map.getSource("beers");
      const zoom = await src.getClusterExpansionZoom(f.properties.cluster_id);
      if (zoom <= map.getMaxZoom()) {
        map.easeTo({ center: f.geometry.coordinates, zoom });
        return;
      }
      const leaves = await src.getClusterLeaves(f.properties.cluster_id, 100, 0);
      const html = leaves.map((l) => this.breweryHtml(l.properties.key, null, false)).join("");
      new maplibregl.Popup({ offset: 16, maxWidth: "340px" }).setLngLat(f.geometry.coordinates)
        .setHTML(`<div class="popup">${html}</div>`).addTo(map);
    });

    // While "pick on map" is active, a click chooses the brewery location.
    map.on("click", (e) => {
      if (!this.pickHandler) return;
      const handler = this.pickHandler;
      this.stopPick();
      handler(e.lngLat.lng, e.lngLat.lat);
    });
  },

  // The details for one brewery: name, place and its beers (one can be highlighted).
  breweryHtml(key, highlightId = null, wrap = true) {
    const br = this.breweries[key];
    if (!br) return "";
    const first = br.beers[0];
    const items = br.beers.map((b) => {
      const facts = [b.style, b.abv != null ? `${b.abv}%` : ""].filter(Boolean).map(escapeHtml).join(" · ");
      const c = styleColors(b.style);
      return `<li class="${b.id === highlightId ? "highlight" : ""}">
        <span class="dot" style="background:${c.bg}"></span><b>${escapeHtml(b.name)}</b>
        ${facts ? `<span class="muted"> — ${facts}</span>` : ""} ${ratingHtml(b.rating)}
        ${b.drankAt?.place ? `<div class="muted drank-line">Drank at ${escapeHtml(b.drankAt.place)}</div>` : ""}</li>`;
    }).join("");
    const html = `<h3>${escapeHtml(br.name)}</h3>
      <p class="muted">${escapeHtml([first.region, first.country].filter(Boolean).join(", "))}</p>
      <ul class="beer-list">${items}</ul>`;
    return wrap ? `<div class="popup">${html}</div>` : `<div class="popup-part">${html}</div>`;
  },

  // Popups point at the badge itself, which may be shifted out of a shared spot.
  popupOffset([dx, dy] = [0, 0]) {
    return {
      center: [dx, dy], top: [dx, dy + 18], bottom: [dx, dy - 18], left: [dx + 18, dy], right: [dx - 18, dy],
      "top-left": [dx + 13, dy + 13], "top-right": [dx - 13, dy + 13],
      "bottom-left": [dx + 13, dy - 13], "bottom-right": [dx - 13, dy - 13],
    };
  },

  showBreweryPopup(key, highlightId = null) {
    const br = this.breweries[key];
    if (!br) return;
    new maplibregl.Popup({ offset: this.popupOffset(br.offset), maxWidth: "340px" })
      .setLngLat([br.lon, br.lat]).setHTML(this.breweryHtml(key, highlightId)).addTo(this.map);
  },

  // Redraws the badges and the fog for the given list of beers.
  update(beers) {
    // 1. Collect the beers per brewery.
    this.breweries = {};
    for (const b of beers) {
      const key = breweryKey(b);
      const br = (this.breweries[key] ||= { key, name: b.brewery, lon: b.lon, lat: b.lat, beers: [] });
      br.beers.push(b);
    }
    for (const br of Object.values(this.breweries)) br.beers.sort((a, b) => (a.name || "").localeCompare(b.name || ""));

    // 2. Breweries at the same spot (e.g. both placed by town name) are spread in a ring.
    const spots = {};
    for (const br of Object.values(this.breweries)) (spots[`${br.lon.toFixed(4)},${br.lat.toFixed(4)}`] ||= []).push(br);

    const features = [];
    for (const group of Object.values(spots)) {
      group.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
      const n = group.length;
      const radius = n > 1 ? Math.max(24, (38 * n) / (2 * Math.PI)) : 0; // pixels
      group.forEach((br, i) => {
        const angle = -Math.PI / 2 + (i * 2 * Math.PI) / n;
        br.offset = [Math.round(radius * Math.cos(angle)), Math.round(radius * Math.sin(angle))];
        // Badge colour: the beer style's colour, or a neutral one if the brewery has mixed styles.
        const colors = [...new Set(br.beers.map((b) => styleColors(b.style).bg))];
        const c = colors.length === 1 ? styleColors(br.beers[0].style) : { bg: "#a88d62", ink: "#ffffff" };
        features.push({
          type: "Feature",
          geometry: { type: "Point", coordinates: [br.lon, br.lat] },
          properties: {
            key: br.key, initials: breweryInitials(br.name), ink: c.ink, count: br.beers.length,
            icon: this.makeBadgeImage(c.bg, br.beers.length), offset: br.offset,
            textOffset: [br.offset[0] / 12, br.offset[1] / 12], groupSize: n,
          },
        });
      });
    }
    // The map may still be loading (slow phone): it draws the beers once it's ready.
    if (!this.map.getSource("beers")) return;
    this.map.getSource("beers").setData({ type: "FeatureCollection", features });

    const found = [...new Set(beers.map((b) => b.rid).filter(Boolean))];
    const inFound = (prop) => ["in", ["get", prop], ["literal", found]];
    this.map.setFilter("discovered", inFound("rid"));
    this.map.setFilter("fog", ["all", ["get", "eu"], ["!", inFound("rid")]]);
    // Every discovered region gets its band, also where it touches another discovered one.
    this.map.setFilter("band-a", inFound("a"));
    this.map.setFilter("band-b", inFound("b"));
    this.map.setPaintProperty("region-labels", "text-color",
      ["case", inFound("rid"), COLORS.ink, COLORS.inkSoft]);
  },

  // Draws a round badge (dark rim, white ring, coloured centre) and, for breweries
  // with more than one beer, a small red seal with the number of beers.
  // Hands it to the map as a picture and returns the picture's name.
  makeBadgeImage(color, count = 1) {
    const id = `badge-${color}-${count}`;
    if (this.map.hasImage(id)) return id;
    const scale = 2; // drawn at double size so it stays sharp on high-resolution screens
    const size = 44 * scale;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d");
    const circle = (x, y, r, fill) => { ctx.beginPath(); ctx.arc(x * scale, y * scale, r * scale, 0, 2 * Math.PI); ctx.fillStyle = fill; ctx.fill(); };
    circle(22, 22, 17, "rgba(74, 59, 44, 0.85)");
    circle(22, 22, 15, "#ffffff");
    circle(22, 22, 13, color);
    if (count > 1) {
      circle(35, 9, 8, "#f6efdc");
      circle(35, 9, 7, COLORS.band);
      ctx.fillStyle = "#ffffff";
      ctx.font = `bold ${(count > 9 ? 8 : 10) * scale}px "EB Garamond", Georgia, serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(count), 35 * scale, 9.5 * scale);
    }
    this.map.addImage(id, ctx.getImageData(0, 0, size, size), { pixelRatio: scale });
    return id;
  },

  // Flies to a beer's brewery and opens its details, with that beer highlighted.
  flyTo(beer) {
    this.map.flyTo({ center: [beer.lon, beer.lat], zoom: Math.max(this.map.getZoom(), 9) });
    this.map.once("moveend", () => this.showBreweryPopup(breweryKey(beer), beer.id));
  },

  startPick(handler) {
    this.pickHandler = handler;
    this.map.getCanvas().style.cursor = "crosshair";
    document.getElementById("pick-hint").hidden = false;
  },

  stopPick() {
    this.pickHandler = null;
    this.map.getCanvas().style.cursor = "";
    document.getElementById("pick-hint").hidden = true;
  },

  // Zooms the map to one region (all its pieces, e.g. islands included).
  showRegion(rid) {
    let box = null;
    for (const { f, box: b } of regionIndex) {
      if (f.properties.rid !== rid) continue;
      box = box ? [Math.min(box[0], b[0]), Math.min(box[1], b[1]), Math.max(box[2], b[2]), Math.max(box[3], b[3])] : [...b];
    }
    if (box) this.map.fitBounds([[box[0], box[1]], [box[2], box[3]]], { padding: 60, maxZoom: 9 });
  },

  // A temporary pin showing the location chosen in the form.
  showTempMarker(lon, lat) {
    this.clearTempMarker();
    this.tempMarker = new maplibregl.Marker({ color: COLORS.band }).setLngLat([lon, lat]).addTo(this.map);
    // On phones the form covers the lower part of the map: centre the pin above it.
    const panel = document.querySelector(".panel:not([hidden])");
    const covered = window.innerWidth < 700 && panel ? panel.offsetHeight : 0;
    this.map.easeTo({ center: [lon, lat], zoom: Math.max(this.map.getZoom(), 6),
                      padding: { top: 0, left: 0, right: 0, bottom: covered } });
  },

  clearTempMarker() {
    if (this.tempMarker) this.tempMarker.remove();
    this.tempMarker = null;
    this.map.setPadding({ top: 0, left: 0, right: 0, bottom: 0 });
  },
};

function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}
