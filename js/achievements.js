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

  render(beers) {
    this.beers = beers;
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

    document.getElementById("achievements-body").innerHTML = `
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
      </div>`;
    document.querySelectorAll(".crown-badge").forEach((el) =>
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
