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

    document.getElementById("achievements-body").innerHTML = `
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
