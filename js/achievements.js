// achievements.js - the Achievements tab.
//
// Achievement line 1: crowns. Drink a beer from every region of a country and
// you become "King/Queen of" that country. Each country has a round badge with
// its flag and a crown on top. The gold ring around the flag fills up as you
// discover more of its regions. Click a badge to see all its regions.

// Every country you can conquer, with its regions: { country: [{ rid, region }] }.
// Read once from the map data. Countries only partly on the map (Turkey, Russia) are left out.
const COUNTRY_REGIONS = (() => {
  const byCountry = {};
  const seen = new Set();
  for (const f of window.MAP_DATA.regions.features) {
    const { rid, region, country } = f.properties;
    if (!EUROPE_COUNTRIES.includes(country) || seen.has(rid)) continue;
    seen.add(rid);
    (byCountry[country] ||= []).push({ rid, region });
  }
  for (const list of Object.values(byCountry)) list.sort((a, b) => a.region.localeCompare(b.region));
  return byCountry;
})();

// Achievement line 2: titles of Europe, earned by the number of crowns you hold.
// "need: null" means every country. The picture in the medal grows grander with each rank:
// a sword for the knight, then coronets with more and more points.
const EUROPE_TITLES = [
  { need: 1, title: "Knight", icon: "sword" },
  { need: 2, title: "Lord/Lady", points: 2 },
  { need: 3, title: "Baron/Baroness", points: 3 },
  { need: 4, title: "Viscount/Viscountess", points: 4 },
  { need: 5, title: "Count/Countess", points: 5 },
  { need: 6, title: "Marquis/Marquise", points: 5, leaves: true },
  { need: 7, title: "Duke/Duchess", points: 7, leaves: true },
  { need: 10, title: "Prince/Princess", points: 5, arches: true },
  { need: 25, title: "King/Queen", points: 7, arches: true, orb: true },
  { need: null, title: "Emperor/Empress", points: 7, leaves: true, arches: true, orb: true, cap: true },
];

// The emblem inside a title medal, drawn around (0, 0), about 36 wide.
function titleEmblem(t) {
  if (t.icon === "sword") {
    return `<path d="M0,-17 L3,-12 L3,8 L-3,8 L-3,-12 Z" class="em-blade"/>
            <rect x="-10" y="7" width="20" height="3.5" rx="1.5" class="em-gold"/>
            <rect x="-1.8" y="10" width="3.6" height="7" class="em-gold"/><circle cx="0" cy="18.5" r="2.4" class="em-gold"/>`;
  }
  const n = t.points, w = 30, base = 8, top = t.arches ? -4 : -2;
  let tips = "";
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (w * i) / (n - 1);
    tips += t.leaves && i % 2 === 0
      ? `<path d="M${x},${top - 6} q4,3 0,7 q-4,-4 0,-7 Z" class="em-gold"/>`       // strawberry leaf
      : `<circle cx="${x}" cy="${top - 3}" r="2.3" class="em-pearl"/>`;            // pearl
  }
  // the emperor's crown: red velvet cap under the arches
  const cap = t.cap ? `<path d="M-14,${top} Q-12,-16 0,-15 Q12,-16 14,${top} Z" fill="#b8202e"/>` : "";
  const arches = t.arches
    ? cap + `<path d="M-14,${top} Q-12,-16 0,-15 Q12,-16 14,${top} M-6,${top} Q-5,-13 0,-15 Q5,-13 6,${top}" fill="none" class="em-line"/>`
    : "";
  const orb = t.orb ? `<circle cx="0" cy="-17" r="3" class="em-gold"/><path d="M0,-23 v4 M-2,-21 h4" class="em-line"/>` : "";
  return `${arches}${orb}${tips}
    <path d="M${-w / 2},${top} L${w / 2},${top} L${w / 2 - 2},${base} L${-w / 2 + 2},${base} Z" class="em-gold"/>
    <rect x="${-w / 2 - 1}" y="${base}" width="${w + 2}" height="4" rx="1.5" class="em-gold"/>
    <circle cx="0" cy="${(top + base) / 2}" r="2" class="em-jewel"/>
    <circle cx="-8" cy="${(top + base) / 2}" r="1.5" class="em-jewel"/><circle cx="8" cy="${(top + base) / 2}" r="1.5" class="em-jewel"/>`;
}

// A round medal in Europe's blue with a ring of twelve gold stars around the emblem.
function titleMedalSvg(t) {
  const stars = Array.from({ length: 12 }, (_, i) => {
    const a = (i * Math.PI) / 6;
    return fl.star(50 + 34 * Math.cos(a), 50 + 34 * Math.sin(a), 3.4, "#ffcc00");
  }).join("");
  return `<svg class="medal-art" viewBox="0 0 100 100" aria-hidden="true">
    <circle cx="50" cy="50" r="47" class="medal-rim"/>
    <circle cx="50" cy="50" r="42" fill="#1d3f8f" stroke="#0e2560" stroke-width="1"/>
    <g class="medal-stars">${stars}</g>
    <g transform="translate(50 52)">${titleEmblem(t)}</g>
  </svg>`;
}

// Achievement line 3: Beer Depth. One medal for each strength you've tasted.
// A beer counts when its ABV is at least "min" and below "max"
// (Cuirassier includes 12% itself; Bombardier is anything over 12%).
const BEER_DEPTH = [
  { title: "Serf",       min: 0,   max: 3.5, label: "under 3.5%", icon: "pitchfork" },
  { title: "Squire",     min: 3.5, max: 5,   label: "3.5–5%",     icon: "shield" },
  { title: "Swordsman",  min: 5,   max: 6.5, label: "5–6.5%",     icon: "swords" },
  { title: "Halberdier", min: 6.5, max: 8,   label: "6.5–8%",     icon: "halberd" },
  { title: "Grenadier",  min: 8,   max: 10,  label: "8–10%",      icon: "grenade" },
  { title: "Cuirassier", min: 10,  max: 12,  label: "10–12%",     icon: "cuirass", includeMax: true },
  { title: "Bombardier", min: 12,  over: true, label: "over 12%", icon: "cannon" },
];

function inDepth(abv, d) {
  if (abv == null || !Number.isFinite(abv)) return false;
  if (d.over) return abv > d.min;
  return abv >= d.min && (abv < d.max || (d.includeMax && abv === d.max));
}

// Achievement line 4: Beer Exploration, earned by the number of different beers.
const EXPLORER_RANKS = [
  { need: 1, title: "Hobo" }, { need: 5, title: "Drifter" }, { need: 10, title: "Wanderer" },
  { need: 20, title: "Traveler" }, { need: 30, title: "Voyager" }, { need: 40, title: "Pathfinder" },
  { need: 50, title: "Pioneer" }, { need: 75, title: "Trailblazer" }, { need: 100, title: "Cartographer" },
  { need: 150, title: "Master Explorer" }, { need: 250, title: "The Odyssean" },
];

// "Different beers": the same name from the same brewery counts once.
function differentBeers(beers) {
  return new Set(beers.map((b) => `${b.name}|${b.brewery}`.trim().toLowerCase().replace(/\s+/g, " "))).size;
}

// The weapons in the Beer Depth medals, drawn around (0, 0), about 36 wide.
function depthEmblem(icon) {
  switch (icon) {
    case "pitchfork": return `<path d="M0,-4 V20" class="em-wood"/>
      <path d="M-9,-18 V-6 Q-9,-2 0,-2 Q9,-2 9,-6 V-18 M0,-20 V-2" class="em-steel-line"/>`;
    case "shield": return `<path d="M-13,-15 H13 V-2 Q13,12 0,19 Q-13,12 -13,-2 Z" class="em-gold"/>
      <path d="M0,-15 V19 M-13,-1 H13" class="em-red-line"/>`;
    case "swords": return [-1, 1].map((s) => `<g transform="rotate(${s * 35})">
      <path d="M0,-20 L2.5,-15 V7 H-2.5 V-15 Z" class="em-blade"/>
      <rect x="-7" y="6" width="14" height="3" rx="1.3" class="em-gold"/><rect x="-1.5" y="9" width="3" height="7" class="em-gold"/></g>`).join("");
    case "halberd": return `<path d="M0,-22 V20" class="em-wood"/>
      <path d="M0,-22 L2,-15 L-2,-15 Z" class="em-blade"/>
      <path d="M1,-14 Q12,-16 13,-8 Q12,-1 1,-4 Z" class="em-blade"/><path d="M-1,-12 L-8,-9 L-1,-7 Z" class="em-blade"/>`;
    case "grenade": return `<circle cx="0" cy="4" r="12" class="em-iron"/>
      <rect x="-4" y="-11" width="8" height="5" rx="1" class="em-gold"/>
      <path d="M0,-11 Q3,-16 7,-17" fill="none" class="em-fuse"/>
      <path d="M7,-17 l2,-4 l1,4 l4,-1 l-3,3 l3,3 l-4,-1 l-1,4 l-1,-4 l-4,1 l3,-3 Z" class="em-spark"/>`;
    case "cuirass": return `<path d="M-14,-16 Q-6,-12 -4,-16 H4 Q6,-12 14,-16 L12,4 Q10,16 0,19 Q-10,16 -12,4 Z" class="em-blade"/>
      <path d="M0,-14 V18 M-11,2 Q0,7 11,2" fill="none" class="em-steel-line"/>`;
    case "cannon": return `<path d="M-15,-2 L13,-13 L16,-7 L-12,5 Z" class="em-iron"/>
      <circle cx="-4" cy="8" r="8" class="em-wheel"/><circle cx="-4" cy="8" r="2" class="em-gold"/>
      <path d="M-4,0 V16 M-12,8 H4" class="em-gold-line"/>`;
  }
  return "";
}

// A round medal: coloured disc, ring of small dots, and the emblem or a number.
function roundMedalSvg(disc, edge, inner) {
  const dots = Array.from({ length: 24 }, (_, i) => {
    const a = (i * Math.PI) / 12;
    return `<circle cx="${(50 + 36 * Math.cos(a)).toFixed(1)}" cy="${(50 + 36 * Math.sin(a)).toFixed(1)}" r="1.4"/>`;
  }).join("");
  return `<svg class="medal-art" viewBox="0 0 100 100" aria-hidden="true">
    <circle cx="50" cy="50" r="47" class="medal-rim"/>
    <circle cx="50" cy="50" r="42" fill="${disc}" stroke="${edge}" stroke-width="1"/>
    <g class="medal-dots">${dots}</g>
    ${inner}
  </svg>`;
}

const depthMedalSvg = (d) => roundMedalSvg("#7a1f2b", "#4a0f18", `<g transform="translate(50 50)">${depthEmblem(d.icon)}</g>`);
// Master Brewer: a golden tankard with foam and two hop cones, on the same red as Beer Depth.
const masterBrewerMedalSvg = () => roundMedalSvg("#7a1f2b", "#4a0f18", `<g transform="translate(50 52)">
  <path d="M-10,-12 H8 V16 Q8,19 5,19 H-7 Q-10,19 -10,16 Z" class="em-gold"/>
  <path d="M8,-6 Q16,-6 16,2 Q16,10 8,10" fill="none" class="em-gold-thick"/>
  <path d="M-12,-12 Q-12,-19 -6,-18 Q-3,-23 2,-19 Q8,-21 10,-15 Q12,-12 9,-11 H-11 Q-13,-11 -12,-12 Z" class="em-pearl"/>
  <path d="M-5,-6 V14 M1,-6 V14" class="em-dark-line"/>
  <path d="M-16,18 q-4,-6 0,-11 q4,5 0,11 Z M17,18 q-4,-6 0,-11 q4,5 0,11 Z" class="em-hop"/>
</g>`);
const explorerMedalSvg = (r) => roundMedalSvg("#24563a", "#123220",
  `<text x="50" y="${r.need >= 100 ? 58 : 60}" text-anchor="middle" class="medal-number"
         font-size="${r.need >= 100 ? 24 : 30}">${r.need}</text>`);

// Achievement line 5: Country Achievements. Add 5 beers from a country (from any
// of its regions) to earn that country's title, inspired by its own history.
const COUNTRY_BEERS_NEEDED = 5;
const COUNTRY_TITLES = {
  "Spain": "Conquistador", "Portugal": "Navigator", "France": "Chevalier", "Germany": "Landsknecht",
  "Austria": "Archduke/Archduchess", "Switzerland": "Pikeman", "Liechtenstein": "Prince of the Empire",
  "Italy": "Condottiero", "San Marino": "Captain Regent", "Monaco": "Lord of the Rock",
  "Andorra": "Co-Prince/Co-Princess", "Luxembourg": "Grand Duke/Grand Duchess", "Belgium": "Abbot/Abbess",
  "Netherlands": "Stadtholder", "United Kingdom": "Knight of the Round Table", "Ireland": "High King/High Queen",
  "Isle of Man": "Lord of Mann", "Jersey": "Seigneur", "Guernsey": "Bailiff", "Gibraltar": "Keeper of the Pillars",
  "Iceland": "Lawspeaker", "Norway": "Jarl", "Denmark": "Viking", "Sweden": "Varangian", "Finland": "Hakkapeliitta",
  "Faroe Islands": "Lawman", "Åland": "Steward of the Isles", "Estonia": "Hanseatic Merchant",
  "Latvia": "Livonian Knight", "Lithuania": "Vytis Rider", "Belarus": "Boyar", "Poland": "Winged Hussar",
  "Czech Republic": "Hussite", "Slovakia": "Zbojník", "Hungary": "Magyar Horseman", "Slovenia": "Duke of Carantania",
  "Croatia": "Uskok", "Bosnia and Herzegovina": "Ban", "Serbia": "Grand Župan", "Montenegro": "Vladika",
  "Kosovo": "Bajraktar", "Albania": "Eagle Lord", "North Macedonia": "Hajduk", "Bulgaria": "Khan",
  "Romania": "Voivode", "Moldova": "Hospodar", "Ukraine": "Cossack Hetman", "Greece": "Strategos",
  "Cyprus": "Crusader", "Malta": "Knight Hospitaller",
};

// Round medal for a country title: the flag in a gold rim, a ring filling up
// with every beer (0..1), and a small banner on top.
function countryMedalSvg(country, progress) {
  const id = `badge-clip-${badgeCounter++}`;
  const r = 36, ring = 2 * Math.PI * (r + 6);
  return `<svg class="badge-art country-art" viewBox="0 0 100 100" aria-hidden="true">
    <defs><clipPath id="${id}"><circle cx="50" cy="54" r="${r}"/></clipPath></defs>
    <g class="badge-flag" clip-path="url(#${id})">
      <svg x="14" y="18" width="72" height="72" viewBox="0 0 30 20" preserveAspectRatio="xMidYMid slice">${FLAGS[country] || ""}</svg>
    </g>
    <circle cx="50" cy="54" r="${r}" fill="none" class="badge-edge"/>
    <circle cx="50" cy="54" r="${r + 6}" fill="none" class="badge-track"/>
    <circle cx="50" cy="54" r="${r + 6}" fill="none" class="badge-ring"
            stroke-dasharray="${(progress * ring).toFixed(1)} ${ring.toFixed(1)}" transform="rotate(-90 50 54)"/>
    <g class="badge-pennant" transform="translate(50 6)">
      <path d="M0,-4 V12"/><path d="M0,-3 H14 L10,1.5 L14,6 H0 Z"/>
    </g>
  </svg>`;
}

// A crown, drawn on a 40 x 24 grid.
function crownSvg(cls = "") {
  return `<svg class="crown ${cls}" viewBox="0 0 40 24" aria-hidden="true">
    <path d="M4,20 L2,6 L11,13 L20,2 L29,13 L38,6 L36,20 Z" />
    <rect x="4" y="19" width="32" height="4" rx="1" />
    <circle cx="2" cy="6" r="2" /><circle cx="20" cy="2" r="2" /><circle cx="38" cy="6" r="2" />
  </svg>`;
}

// The round badge: crown on top, the flag in a circle, and a ring showing progress (0..1).
let badgeCounter = 0;
function crownBadgeSvg(country, progress) {
  const id = `badge-clip-${badgeCounter++}`;
  const r = 40, ring = 2 * Math.PI * (r + 5);
  return `<svg class="badge-art" viewBox="0 0 100 118" aria-hidden="true">
    <defs><clipPath id="${id}"><circle cx="50" cy="66" r="${r}"/></clipPath></defs>
    <g class="badge-flag" clip-path="url(#${id})">
      <svg x="10" y="26" width="80" height="80" viewBox="0 0 30 20" preserveAspectRatio="xMidYMid slice">${FLAGS[country] || ""}</svg>
    </g>
    <circle cx="50" cy="66" r="${r}" fill="none" class="badge-edge"/>
    <circle cx="50" cy="66" r="${r + 5}" fill="none" class="badge-track"/>
    <circle cx="50" cy="66" r="${r + 5}" fill="none" class="badge-ring"
            stroke-dasharray="${(progress * ring).toFixed(1)} ${ring.toFixed(1)}" transform="rotate(-90 50 66)"/>
    <g class="badge-crown" transform="translate(28 0) scale(1.1)">${crownSvg().replace(/<\/?svg[^>]*>/g, "")}</g>
  </svg>`;
}

const Achievements = {
  openCountry: null, // the country whose regions are shown, or null for the overview

  // Beers per region id, counting only beers that are on the map.
  countsByRegion(beers) {
    const counts = {};
    for (const b of beers) if (b.rid) counts[b.rid] = (counts[b.rid] || 0) + 1;
    return counts;
  },

  // Progress for every country: found regions, total regions, beers.
  progress(beers) {
    const counts = this.countsByRegion(beers);
    return Object.entries(COUNTRY_REGIONS).map(([country, regions]) => {
      const found = regions.filter((r) => counts[r.rid]).length;
      const beerCount = regions.reduce((n, r) => n + (counts[r.rid] || 0), 0);
      return { country, regions, found, total: regions.length, beers: beerCount, done: found === regions.length };
    });
  },

  // Every country with a title: how many of your beers come from it.
  countryTitles(beers) {
    return Object.keys(COUNTRY_REGIONS).filter((c) => COUNTRY_TITLES[c]).map((country) => {
      const count = beers.filter((b) => b.country === country).length;
      return { country, title: COUNTRY_TITLES[country], count, done: count >= COUNTRY_BEERS_NEEDED };
    });
  },

  // ---- Announcing new achievements ------------------------------------------------
  // Every achievement you currently hold, with its medal and a line about it.
  earnedList(beers, allBeers) {
    const list = [];
    const all = this.progress(beers);
    const crowns = all.filter((p) => p.done);
    for (const p of crowns) {
      list.push({ id: `crown:${p.country}`, name: `King/Queen of ${p.country}`, art: crownBadgeSvg(p.country, 1),
                  text: `A beer from every region of ${p.country}.` });
    }
    for (const t of EUROPE_TITLES) {
      const need = t.need ?? all.length;
      if (crowns.length >= need) {
        list.push({ id: `title:${t.title}`, name: `${t.title} of Europe`, art: titleMedalSvg(t),
                    text: need === all.length ? "Every crown in Europe." : `${need} crown${need === 1 ? "" : "s"} won.` });
      }
    }
    for (const c of this.countryTitles(beers)) {
      if (c.done) {
        list.push({ id: `country:${c.country}`, name: c.title, art: countryMedalSvg(c.country, 1),
                    text: `${COUNTRY_BEERS_NEEDED} beers from ${c.country}.` });
      }
    }
    const tasted = differentBeers(allBeers);
    for (const r of EXPLORER_RANKS) {
      if (tasted >= r.need) {
        list.push({ id: `explore:${r.title}`, name: r.title, art: explorerMedalSvg(r),
                    text: r.need === 1 ? "Your first beer." : `${r.need} different beers.` });
      }
    }
    let strengths = 0;
    for (const d of BEER_DEPTH) {
      if (allBeers.some((b) => inDepth(b.abv, d))) {
        strengths++;
        list.push({ id: `depth:${d.title}`, name: d.title, art: depthMedalSvg(d),
                    text: /^(under|over)/.test(d.label) ? `A beer ${d.label}.` : `A beer of ${d.label}.` });
      }
    }
    if (strengths === BEER_DEPTH.length) {
      list.push({ id: "depth:Master Brewer", name: "Master Brewer", art: masterBrewerMedalSvg(),
                  text: "A beer of every strength." });
    }
    return list;
  },

  // Compares with what you held last time and shows a popup for anything new.
  // silent: just remember the current state (first start, or after an import).
  checkNew(beers, allBeers, silent = false) {
    const KEY = "beer-atlas.earned.v1";
    const list = this.earnedList(beers, allBeers);
    let before = null;
    try { before = JSON.parse(localStorage.getItem(KEY)); } catch { /* nothing saved yet */ }
    localStorage.setItem(KEY, JSON.stringify(list.map((a) => a.id)));
    if (silent || !Array.isArray(before) || !this.popupsOn()) return;
    const fresh = list.filter((a) => !before.includes(a.id));
    if (fresh.length) this.announce(fresh);
  },

  // The "Show a popup" tick at the top of the Achievements tab (on unless you untick it).
  popupsOn() {
    return localStorage.getItem("beer-atlas.popups.v1") !== "off";
  },
  setPopups(on) {
    localStorage.setItem("beer-atlas.popups.v1", on ? "on" : "off");
  },

  announce(items) {
    this.shown = items; // remembered for the Share button
    const box = document.getElementById("achievement-popup");
    // Several at once (e.g. a crown and a title): listed crowns first, then titles, exploration, depth.
    box.querySelector(".pop-heading").textContent = items.length === 1 ? "Achievement earned!" : `${items.length} achievements earned!`;
    box.querySelector(".pop-list").innerHTML = items.map((a) => `
      <li>
        <div class="pop-art">${a.art}</div>
        <div><b>${escapeHtml(a.name)}</b><span>${escapeHtml(a.text)}</span></div>
      </li>`).join("");
    box.hidden = false;
    box.querySelector(".pop-ok").focus();
  },

  closePopup() {
    document.getElementById("achievement-popup").hidden = true;
  },

  // beers: the ones on the map (for crowns); allBeers: every beer, also those
  // still waiting for a location (for Beer Depth and Beer Exploration).
  render(beers, allBeers = beers) {
    this.beers = beers;
    this.allBeers = allBeers;
    if (this.openCountry) this.renderCountry(this.openCountry);
    else this.renderOverview();
  },

  renderOverview() {
    badgeCounter = 0;
    const all = this.progress(this.beers);
    // Crowns first, then the countries you're closest to completing, then A-Z.
    all.sort((a, b) => (b.done - a.done) || (b.found / b.total - a.found / a.total) || a.country.localeCompare(b.country));
    const crowns = all.filter((p) => p.done).length;

    // Titles of Europe: which ones are earned, and what's next.
    const titles = EUROPE_TITLES.map((t) => ({ ...t, need: t.need ?? all.length }));
    const earned = titles.filter((t) => crowns >= t.need);
    const current = earned[earned.length - 1];
    const next = titles.find((t) => crowns < t.need);
    const toGo = next ? next.need - crowns : 0;

    // Country Achievements: earned first, then the ones you're closest to, then A-Z.
    const countries = this.countryTitles(this.beers)
      .sort((a, b) => (b.done - a.done) || (b.count - a.count) || a.country.localeCompare(b.country));
    const countryDone = countries.filter((c) => c.done).length;

    // Beer Exploration: your rank by number of different beers.
    const tasted = differentBeers(this.allBeers);
    const explorer = EXPLORER_RANKS.filter((r) => tasted >= r.need).pop();
    const nextRank = EXPLORER_RANKS.find((r) => tasted < r.need);
    const beersToGo = nextRank ? nextRank.need - tasted : 0;

    // Beer Depth: how many of your beers fall in each strength.
    const depth = BEER_DEPTH.map((d) => ({ ...d, count: this.allBeers.filter((b) => inDepth(b.abv, d)).length }));
    const depthDone = depth.filter((d) => d.count).length;
    const master = depthDone === depth.length; // Master Brewer: every strength tasted

    document.getElementById("achievements-body").innerHTML = `
      <label class="ach-setting">
        <input type="checkbox" id="popups-toggle" ${this.popupsOn() ? "checked" : ""}>
        Show a popup when I earn an achievement
      </label>
      <section class="titles">
        <h2 class="ach-heading">Titles of Europe</h2>
        <p class="ach-intro">${current
          ? `You are <b>${current.title} of Europe</b>.`
          : "You hold no title yet. Earn your first crown to be knighted."}
          ${next ? `${toGo} more crown${toGo === 1 ? "" : "s"} to become ${next.title} of Europe.` : "Every crown in Europe is yours!"}</p>
        <div class="title-ladder">
          ${titles.map((t) => `
            <div class="title-medal ${crowns >= t.need ? "earned" : "locked"} ${t === current ? "current" : ""}">
              ${titleMedalSvg(t)}
              <span class="badge-title">${t.title} of Europe</span>
              <span class="badge-progress">${t.need === all.length ? `all ${all.length} crowns` : `${t.need} crown${t.need === 1 ? "" : "s"}`}</span>
            </div>`).join("")}
        </div>
      </section>

      <h2 class="ach-heading">${crownSvg("inline")} Crowns <span class="ach-count">${crowns} of ${all.length}</span></h2>
      <p class="ach-intro">Have a beer from every region of a country to be crowned its King or Queen.</p>
      <div class="badge-grid">
        ${all.map((p) => `
          <button class="crown-badge ${p.done ? "done" : p.found ? "started" : "locked"}" data-country="${escapeHtml(p.country)}">
            ${crownBadgeSvg(p.country, p.found / p.total)}
            <span class="badge-title">${p.done ? `King/Queen of ${escapeHtml(p.country)}` : escapeHtml(p.country)}</span>
            <span class="badge-progress">${p.found} of ${p.total} region${p.total === 1 ? "" : "s"}</span>
          </button>`).join("")}
      </div>

      <section class="titles below">
        <h2 class="ach-heading">Country Achievements <span class="ach-count">${countryDone} of ${countries.length}</span></h2>
        <p class="ach-intro">Add ${COUNTRY_BEERS_NEEDED} beers from a country, from any of its regions, to earn its title.</p>
        <div class="badge-grid">
          ${countries.map((c) => `
            <div class="crown-badge country-badge ${c.done ? "done" : c.count ? "started" : "locked"}">
              ${countryMedalSvg(c.country, Math.min(c.count / COUNTRY_BEERS_NEEDED, 1))}
              <span class="badge-title">${escapeHtml(c.title)}</span>
              <span class="badge-progress">${escapeHtml(c.country)} · ${c.done ? `${c.count} beers` : `${c.count} of ${COUNTRY_BEERS_NEEDED} beers`}</span>
            </div>`).join("")}
        </div>
      </section>

      <section class="titles below">
        <h2 class="ach-heading">Beer Exploration <span class="ach-count">${tasted} different beer${tasted === 1 ? "" : "s"}</span></h2>
        <p class="ach-intro">${explorer ? `You are <b>${explorer.title === "The Odyssean" ? "The Odyssean" : `a ${explorer.title}`}</b>.`
                                        : "Add your first beer to set out on the road."}
          ${nextRank ? `${beersToGo} more beer${beersToGo === 1 ? "" : "s"} to become ${nextRank.title === "The Odyssean" ? "The Odyssean" : `a ${nextRank.title}`}.` : "There is no road left untravelled."}</p>
        <div class="title-ladder">
          ${EXPLORER_RANKS.map((r) => `
            <div class="title-medal ${tasted >= r.need ? "earned" : "locked"} ${r === explorer ? "current" : ""}">
              ${explorerMedalSvg(r)}
              <span class="badge-title">${r.title}</span>
              <span class="badge-progress">${r.need === 1 ? "your first beer" : `${r.need} different beers`}</span>
            </div>`).join("")}
        </div>
      </section>

      <section class="titles below">
        <h2 class="ach-heading">Beer Depth <span class="ach-count">${depthDone + (master ? 1 : 0)} of ${depth.length + 1}</span></h2>
        <p class="ach-intro">${master ? "You are a <b>Master Brewer</b>: every strength tasted, from the lightest to the heaviest."
          : `Taste a beer of every strength, from the lightest to the heaviest. ${depth.length - depthDone} more to become Master Brewer.`}</p>
        <div class="title-ladder">
          ${depth.map((d) => `
            <div class="title-medal ${d.count ? "earned" : "locked"}">
              ${depthMedalSvg(d)}
              <span class="badge-title">${d.title}</span>
              <span class="badge-progress">${d.label}${d.count ? ` · ${d.count} beer${d.count === 1 ? "" : "s"}` : ""}</span>
            </div>`).join("")}
          <div class="title-medal ${master ? "earned current" : "locked"}">
            ${masterBrewerMedalSvg()}
            <span class="badge-title">Master Brewer</span>
            <span class="badge-progress">all ${depth.length} strengths</span>
          </div>
        </div>
      </section>`;
    document.querySelectorAll("button.crown-badge").forEach((el) =>
      el.addEventListener("click", () => this.showCountry(el.dataset.country)));
  },

  showCountry(country) {
    this.openCountry = country;
    this.renderCountry(country);
    document.getElementById("view-achievements").scrollTop = 0;
  },

  renderCountry(country) {
    badgeCounter = 0;
    const p = this.progress(this.beers).find((x) => x.country === country);
    if (!p) { this.openCountry = null; return this.renderOverview(); }
    const counts = this.countsByRegion(this.beers);

    document.getElementById("achievements-body").innerHTML = `
      <button class="link ach-back">← All countries</button>
      <div class="ach-detail ${p.done ? "done" : p.found ? "started" : "locked"}">
        <div class="crown-badge big">${crownBadgeSvg(country, p.found / p.total)}</div>
        <div>
          <h2>${p.done ? `King/Queen of ${escapeHtml(country)}` : escapeHtml(country)}</h2>
          <p class="ach-intro">${p.found} of ${p.total} regions discovered · ${p.beers} beer${p.beers === 1 ? "" : "s"}
            ${p.done ? "<br>Crowned! Every region has been tasted." : `<br>${p.total - p.found} to go for the crown.`}</p>
        </div>
      </div>
      <ul class="region-list">
        ${p.regions.map((r) => {
          const n = counts[r.rid] || 0;
          return `<li class="${n ? "active" : "inactive"}" data-rid="${escapeHtml(r.rid)}">
            <span>${escapeHtml(r.region)}</span>
            <span class="region-count">${n ? `${n} beer${n === 1 ? "" : "s"}` : "—"}</span>
          </li>`;
        }).join("")}
      </ul>`;
    document.querySelector(".ach-back").addEventListener("click", () => { this.openCountry = null; this.renderOverview(); });
    // A region with beers: show it on the map.
    document.querySelectorAll(".region-list li.active").forEach((li) =>
      li.addEventListener("click", () => { App.showView("map"); BeerMap.showRegion(li.dataset.rid); }));
  },
};
