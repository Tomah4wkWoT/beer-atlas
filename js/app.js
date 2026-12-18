// app.js - the buttons, the list and the add/edit form.
//
// A beer is stored like this:
// { id, name, brewery, style, abv, rating, notes, drankAt, lon, lat, place, rid, region, country, added }
// "rid" is the id of the map region the brewery is in; it lifts the fog there.
// "rating" is 1..5 glasses (or nothing). "drankAt" is where you had it (optional):
// { place: "Delirium Café, Brussels, Belgium", lon, lat } - lon/lat are missing if
// the place couldn't be looked up; then only the typed text is kept.
//
// A beer saved while offline has no location yet. Instead it has
// { pendingPlace: "München" }, the town that was typed. As soon as there is
// internet again, resolvePending() looks the town up and fills in the location.
// If the town can't be found, it gets { pendingFailed: true } so you can fix it.

const BEER_STYLES = [
  "Pilsner", "Lager", "Helles", "Dunkel", "Märzen", "Kellerbier", "Bock", "Doppelbock",
  "Kölsch", "Altbier", "Hefeweizen", "Witbier", "Blond", "Dubbel", "Tripel", "Quadrupel",
  "Saison", "Pale Ale", "IPA", "Double IPA", "Bitter", "Amber Ale", "Brown Ale", "Porter",
  "Stout", "Imperial Stout", "Lambic", "Gueuze", "Kriek", "Fruit Beer", "Sour", "Rauchbier",
  "Barleywine", "Non-alcoholic",
];

const $ = (id) => document.getElementById(id);

// Text made comparable: lower case, no accents, single spaces ("Orval " = "orval").
const plainText = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "")
  .toLowerCase().replace(/\s+/g, " ").trim();

// A date like "12 Dec 2026".
const shortDate = (iso) => iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "";

// ABV as shown in the list: "5.0%", or "4.75%" when it has two decimals.
const abvText = (abv) => abv == null ? "" : abv.toFixed(Math.round(abv * 100) % 10 ? 2 : 1) + "%";

// Kinds of search results that are large areas rather than a town or address.
const AREA_TYPES = new Set(["country", "state", "province", "region", "state_district", "county", "district", "municipality"]);

// Rough distance in km between two search results (good enough for "same spot?").
function distanceKm(a, b) {
  const lat1 = Number(a.lat), lat2 = Number(b.lat);
  const x = (Number(b.lon) - Number(a.lon)) * Math.cos(((lat1 + lat2) / 2) * Math.PI / 180);
  return Math.hypot(x, lat2 - lat1) * 111.2;
}

const App = {
  beers: Storage.load(),
  editingId: null,        // id of the beer being edited, or null when adding
  location: null,         // { lon, lat, place, rid, region, country } chosen in the form
  rating: null,           // 1..5 glasses chosen in the form, or null
  drankAt: null,          // { place, lon, lat } chosen in "Where you drank it", or null
  sort: { key: "added", dir: -1 },

  async start() {
    $("style-list").innerHTML = BEER_STYLES.map((s) => `<option value="${s}">`).join("");
    // The 5 rating glasses in the form
    $("rating-input").innerHTML = [1, 2, 3, 4, 5].map((n) =>
      `<button type="button" role="radio" data-v="${n}" aria-label="${n} out of 5">${glassSvg(true)}</button>`).join("");
    this.bindEvents();
    Breweries.bindEvents();
    // Look up each beer's region again, so the map data can be updated later
    // (e.g. a more detailed map) without breaking saved beers.
    for (const b of this.placed()) {
      const r = findRegion(b.lon, b.lat);
      if (r) Object.assign(b, r);
    }
    await BeerMap.init();
    this.refresh();
    this.welcome();
    // Beers saved while offline: look their towns up now, and whenever internet comes back.
    this.resolvePending();
    window.addEventListener("online", () => this.resolvePending());
  },

  // Beers that have a spot on the map (not the ones still waiting for a lookup).
  placed() {
    return this.beers.filter((b) => b.lon != null && b.lat != null);
  },

  // Call after every change: saves, and redraws map, list and stats.
  // quiet: don't announce achievements (used after importing a backup).
  refresh(quiet = false) {
    Storage.save(this.beers);
    const placed = this.placed();
    BeerMap.update(placed);
    this.renderFilters();
    this.renderList();
    Achievements.render(placed, this.beers);
    Achievements.checkNew(placed, this.beers, quiet);
    Breweries.render();
    const countries = new Set(placed.map((b) => b.country)).size;
    const regions = new Set(placed.map((b) => b.rid)).size;
    const pending = this.beers.length - placed.length;
    $("stats").textContent = this.beers.length
      ? `${this.beers.length} beer${this.beers.length === 1 ? "" : "s"} · ${countries} countr${countries === 1 ? "y" : "ies"} · ${regions} region${regions === 1 ? "" : "s"} discovered` +
        (pending ? ` · ${pending} waiting for a location` : "")
      : "Your atlas is still covered in fog. Add a beer to start exploring.";
  },

  // Looks up the towns of beers saved while offline, one at a time
  // (OpenStreetMap asks apps to send at most one search per second).
  async resolvePending() {
    if (this.resolving || !navigator.onLine) return;
    this.resolving = true;
    let changed = false;
    try {
      for (const beer of this.beers.filter((b) => b.pendingPlace && !b.pendingFailed)) {
        let results;
        try {
          results = await this.lookupPlace(beer.pendingPlace);
        } catch (err) {
          break; // still no (good) connection: try again later
        }
        const match = results[0];
        if (match) {
          const lon = Number(match.lon), lat = Number(match.lat);
          Object.assign(beer, { lon, lat, place: this.shortPlace(match), ...findRegion(lon, lat) });
          delete beer.pendingPlace;
        } else {
          beer.pendingFailed = true; // town not found: you can fix it with Edit
        }
        changed = true;
        await new Promise((r) => setTimeout(r, 1100));
      }
    } finally {
      this.resolving = false;
      if (changed) this.refresh();
    }
  },

  bindEvents() {
    // Tabs
    document.querySelectorAll(".tab").forEach((tab) =>
      tab.addEventListener("click", () => this.showView(tab.dataset.view)));

    // Top-bar buttons
    $("btn-add").addEventListener("click", () => this.openForm());
    $("btn-export").addEventListener("click", () => { this.toggleMenu(false); Storage.exportFile(this.beers, Breweries.own); });
    $("btn-import").addEventListener("click", () => { this.toggleMenu(false); $("import-file").click(); });
    // The ☰ menu on phones
    $("btn-more").addEventListener("click", (e) => { e.stopPropagation(); this.toggleMenu(); });
    document.addEventListener("click", (e) => { if (!$("more-menu").contains(e.target)) this.toggleMenu(false); });
    $("import-file").addEventListener("change", (e) => this.importFrom(e.target.files[0]));

    // The welcome / "How it works" introduction
    $("btn-help").addEventListener("click", () => { this.toggleMenu(false); this.welcome(true); });
    $("welcome").querySelector(".welcome-start").addEventListener("click", () => this.closeWelcome());
    $("welcome").addEventListener("click", (e) => { if (e.target === $("welcome")) this.closeWelcome(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("welcome").hidden) this.closeWelcome(); });

    // The "achievement earned" popup
    const pop = $("achievement-popup");
    pop.querySelector(".pop-ok").addEventListener("click", () => Achievements.closePopup());
    pop.querySelector(".pop-see").addEventListener("click", () => {
      Achievements.closePopup();
      Achievements.openCountry = null;
      Achievements.render(this.placed(), this.beers);
      this.showView("achievements");
    });
    pop.addEventListener("click", (e) => { if (e.target === pop) Achievements.closePopup(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !pop.hidden) Achievements.closePopup(); });
    pop.querySelector(".pop-share").addEventListener("click", () => Share.achievements(Achievements.shown, pop));
    // The "Show a popup…" tick on the Achievements tab
    $("achievements-body").addEventListener("change", (e) => {
      if (e.target.id === "popups-toggle") Achievements.setPopups(e.target.checked);
    });
    // The "Share map" button on the map
    $("btn-share-map").addEventListener("click", () => Share.map());

    // List filters and sorting
    ["filter-text", "filter-country", "filter-style"].forEach((id) =>
      $(id).addEventListener("input", () => this.renderList()));
    document.querySelectorAll("th[data-sort]").forEach((th) =>
      th.addEventListener("click", () => {
        const key = th.dataset.sort;
        this.sort = { key, dir: this.sort.key === key ? -this.sort.dir : 1 };
        this.renderList();
      }));

    // Form
    $("beer-form").addEventListener("submit", (e) => { e.preventDefault(); this.saveForm(); });
    $("btn-cancel").addEventListener("click", () => this.closeForm());
    $("btn-search").addEventListener("click", () => this.searchPlace());
    // Picking a brewery from your list (or typing its full name) fills in its town and location.
    const useBrewery = (b) => {
      if (!b || b.lon == null) return;
      $("place-query").value = b.place || "";
      $("place-results").innerHTML = "";
      this.setLocation(b.lon, b.lat, b.place);
    };
    Breweries.attachSuggest($("beer-form").brewery, $("brewery-suggest"), useBrewery);
    $("beer-form").brewery.addEventListener("input", (e) => useBrewery(Breweries.find(e.target.value)));
    // Typing a new town forgets the old location, so Save looks up the new one.
    $("place-query").addEventListener("input", () => {
      this.location = null;
      $("place-results").innerHTML = "";
      this.showLocation();
    });
    $("place-query").addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); this.searchPlace(); }
    });
    // Rating: click a glass to rate; click the same glass again to clear the rating.
    $("rating-input").addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-v]");
      if (!btn) return;
      const v = Number(btn.dataset.v);
      this.setRating(this.rating === v ? null : v);
    });
    // The (i) next to ABV opens and closes a short explanation.
    $("abv-info").addEventListener("click", (e) => {
      e.preventDefault(); // it sits inside the ABV label: don't jump into the field
      const help = $("abv-help");
      help.hidden = !help.hidden;
      $("abv-info").setAttribute("aria-expanded", String(!help.hidden));
    });
    // Already in your atlas? Checked while you type the name and brewery.
    $("beer-form").name.addEventListener("input", () => this.showDuplicate());
    $("beer-form").brewery.addEventListener("input", () => this.showDuplicate());
    // "Where you drank it": Search shows matches anywhere in the world.
    $("drank-search").addEventListener("click", () => this.searchDrank());
    $("drank-query").addEventListener("input", () => {
      this.drankAt = null;
      $("drank-results").innerHTML = "";
      this.showDrank();
    });
    $("drank-query").addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); this.searchDrank(); }
    });
    $("btn-pick").addEventListener("click", () => {
      this.showView("map");
      document.body.classList.add("picking"); // on phones the form steps aside meanwhile
      BeerMap.startPick((lon, lat) => {
        document.body.classList.remove("picking");
        this.setLocation(lon, lat, "Picked on the map");
      });
    });
  },

  // The introduction: shown by itself only the very first time (and not to people
  // who already have beers), or any time from the "How it works" button.
  welcome(always = false) {
    const KEY = "beer-atlas.welcomed.v1";
    if (!always && (localStorage.getItem(KEY) || this.beers.length)) return;
    localStorage.setItem(KEY, "yes");
    $("welcome").hidden = false;
    $("welcome").querySelector(".welcome-start").focus();
  },

  closeWelcome() {
    $("welcome").hidden = true;
  },

  toggleMenu(open) {
    const menu = $("more-menu");
    const show = open ?? !menu.classList.contains("open");
    menu.classList.toggle("open", show);
    $("btn-more").setAttribute("aria-expanded", String(show));
  },

  showView(name) {
    document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t.dataset.view === name));
    document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === `view-${name}`));
    if (name === "map") BeerMap.map.resize();
  },

  // ---- List view ----------------------------------------------------------------
  renderFilters() {
    const fill = (id, label, values) => {
      const sel = $(id), current = sel.value;
      sel.innerHTML = `<option value="">${label}</option>` +
        [...new Set(values.filter(Boolean))].sort().map((v) => `<option>${escapeHtml(v)}</option>`).join("");
      sel.value = current;
    };
    fill("filter-country", "All countries", this.beers.map((b) => b.country));
    fill("filter-style", "All styles", this.beers.map((b) => b.style));
  },

  renderList() {
    const text = $("filter-text").value.toLowerCase();
    const country = $("filter-country").value;
    const style = $("filter-style").value;
    const { key, dir } = this.sort;

    const rows = this.beers
      .filter((b) => !text || `${b.name} ${b.brewery}`.toLowerCase().includes(text))
      .filter((b) => !country || b.country === country)
      .filter((b) => !style || b.style === style)
      .sort((a, b) => {
        const x = a[key] ?? "", y = b[key] ?? "";
        return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y))) * dir;
      });

    document.querySelectorAll("th[data-sort]").forEach((th) => {
      th.classList.toggle("sorted-asc", th.dataset.sort === key && dir === 1);
      th.classList.toggle("sorted-desc", th.dataset.sort === key && dir === -1);
    });

    $("beer-rows").innerHTML = rows.map((b) => {
      const c = styleColors(b.style);
      // Beers saved offline show the town they're waiting for instead of a country.
      // The country shows as its flag (sorting still goes by the country's name).
      const where = !b.pendingPlace ? flagHtml(b.country)
        : b.pendingFailed
          ? `<span class="pending failed" title="Tap Edit to fix the town or pick the spot on the map">⚠ “${escapeHtml(b.pendingPlace)}” not found</span>`
          : `<span class="pending" title="Will be looked up when you're online">⏳ ${escapeHtml(b.pendingPlace)}</span>`;
      const drank = b.drankAt?.place;
      return `<tr data-id="${b.id}">
        <td><span class="badge" style="background:${c.bg};color:${c.ink}">${escapeHtml(breweryInitials(b.brewery))}</span>${escapeHtml(b.name)}
          ${drank ? `<div class="note-preview drank" title="${escapeHtml(drank)}">Drank at ${escapeHtml(drank)}</div>` : ""}
          ${b.notes ? `<div class="note-preview" title="${escapeHtml(b.notes)}">${escapeHtml(b.notes)}</div>` : ""}</td>
        <td>${escapeHtml(b.brewery)}</td>
        <td>${escapeHtml(b.style)}</td>
        <td class="num">${abvText(b.abv)}</td>
        <td>${where}</td>
        <td>${escapeHtml(b.region)}</td>
        <td class="rating-cell">${ratingHtml(b.rating)}</td>
        <td class="row-actions"><button data-act="edit">Edit</button> <button data-act="delete">Delete</button></td>
      </tr>`;
    }).join("");
    $("list-empty").hidden = this.beers.length > 0;

    $("beer-rows").querySelectorAll("tr").forEach((tr) => tr.addEventListener("click", (e) => {
      const beer = this.beers.find((b) => b.id === tr.dataset.id);
      const act = e.target.dataset.act;
      if (act === "edit") return this.openForm(beer);
      if (act === "delete") return this.deleteBeer(beer);
      if (beer.lon == null) return this.openForm(beer); // not on the map yet
      this.showView("map");
      BeerMap.flyTo(beer);
    }));
  },

  deleteBeer(beer) {
    if (!confirm(`Delete "${beer.name}" from your atlas?`)) return;
    this.beers = this.beers.filter((b) => b.id !== beer.id);
    this.refresh();
  },

  async importFrom(file) {
    if (!file) return;
    try {
      const { beers, breweries } = await Storage.importFile(file);
      if (confirm(`Replace your ${this.beers.length} beers with the ${beers.length} beers from "${file.name}"?`)) {
        this.beers = beers;
        if (breweries) { Breweries.own = breweries; Breweries.save(); } // older backups have no brewery list
        this.refresh(true); // a restored backup doesn't announce every achievement again
      }
    } catch (err) {
      alert(`Could not read that file: ${err.message}`);
    }
    $("import-file").value = "";
  },

  // ---- Add / edit form ------------------------------------------------------------
  openForm(beer = null) {
    $("brewery-panel").hidden = true;
    const form = $("beer-form");
    form.reset();
    this.editingId = beer ? beer.id : null;
    $("form-title").textContent = beer ? "Edit beer" : "Add a beer";
    $("place-results").innerHTML = "";
    $("drank-results").innerHTML = "";
    $("abv-help").hidden = true;
    $("abv-info").setAttribute("aria-expanded", "false");
    this.location = null;
    this.drankAt = null;
    this.setRating(null);
    this.showLocation();
    this.showDrank();
    if (beer) {
      form.name.value = beer.name;
      form.brewery.value = beer.brewery;
      form.elements["style"].value = beer.style || "";
      form.abv.value = beer.abv ?? "";
      form.notes.value = beer.notes || "";
      this.setRating(beer.rating || null);
      if (beer.drankAt) {
        this.drankAt = { ...beer.drankAt };
        $("drank-query").value = beer.drankAt.place;
        this.showDrank();
      }
      if (beer.pendingPlace) {
        $("place-query").value = beer.pendingPlace; // not found yet: fix the town or pick on the map
      } else {
        this.location = { lon: beer.lon, lat: beer.lat, place: beer.place, rid: beer.rid, region: beer.region, country: beer.country };
      }
      this.showLocation();
    }
    this.showDuplicate();
    $("panel").hidden = false;
    form.name.focus();
  },

  setRating(n) {
    this.rating = n;
    $("rating-input").querySelectorAll("button").forEach((btn) => {
      const v = Number(btn.dataset.v);
      btn.classList.toggle("on", n != null && v <= n);
      btn.setAttribute("aria-checked", String(v === n));
    });
  },

  // Another beer in your atlas with the same name from the same brewery
  // (ignoring capitals, accents and extra spaces), or null.
  findDuplicate(name, brewery) {
    if (!plainText(name) || !plainText(brewery)) return null;
    return this.beers.find((b) => b.id !== this.editingId &&
      plainText(b.name) === plainText(name) && plainText(b.brewery) === plainText(brewery)) || null;
  },

  showDuplicate() {
    const form = $("beer-form");
    const dup = this.findDuplicate(form.name.value, form.brewery.value);
    const el = $("dup-warning");
    el.hidden = !dup;
    if (dup) el.textContent = `Already in your atlas` + (dup.added ? `: added on ${shortDate(dup.added)}` : "") +
      (dup.rating ? `, rated ${dup.rating} of 5` : "") + ".";
  },

  // ---- "Where you drank it" ----------------------------------------------------
  // The Search button: matches anywhere in the world (you may drink a Belgian beer in New York).
  async searchDrank() {
    const q = $("drank-query").value.trim();
    if (!q) return;
    const list = $("drank-results");
    list.innerHTML = "<li>Searching…</li>";
    try {
      const results = await this.lookupPlace(q, true);
      if (!results.length) { list.innerHTML = "<li>Nothing found. You can keep the text as you typed it.</li>"; return; }
      list.innerHTML = results.map((r, i) => `<li data-i="${i}">${escapeHtml(r.display_name)}</li>`).join("");
      list.querySelectorAll("li").forEach((li) => li.addEventListener("click", () => {
        const r = results[li.dataset.i];
        this.drankAt = { place: this.drankPlace(r), lon: Number(r.lon), lat: Number(r.lat) };
        $("drank-query").value = this.drankAt.place;
        list.innerHTML = "";
        this.showDrank();
      }));
    } catch (err) {
      list.innerHTML = `<li>Search failed (${escapeHtml(err.message)}). The text you typed will be kept as it is.</li>`;
    }
  },

  // A readable name for where you drank it: "Delirium Café, Brussels, Belgium".
  drankPlace(r) {
    const a = r.address || {};
    const parts = [r.name || r.display_name.split(",")[0],
      a.city || a.town || a.village || a.municipality || a.county || a.state, a.country];
    return parts.filter((p, i) => p && parts.indexOf(p) === i).join(", ");
  },

  showDrank() {
    const el = $("drank-chosen");
    const d = this.drankAt;
    el.textContent = d ? `🍺 ${d.place}` : "A bar, town or festival. Search to pick it, or just type it.";
    el.classList.toggle("ok", !!d);
  },

  closeForm() {
    $("panel").hidden = true;
    document.body.classList.remove("picking");
    BeerMap.stopPick();
    BeerMap.clearTempMarker();
  },

  // Asks OpenStreetMap where a place is (only the typed text is sent).
  // Returns a list of matches on our map, best match first.
  // anywhere = true: search the whole world (for "Where you drank it").
  async lookupPlace(q, anywhere = false) {
    // viewbox + bounded=1 asks OpenStreetMap to only search inside the map area
    // (west, north, east, south), so "Hamburg" no longer finds Hamburg in the USA.
    const url = "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=8&accept-language=en" +
      (anywhere ? "&addressdetails=1" : "&viewbox=-30,72,60,27&bounded=1") + `&q=${encodeURIComponent(q)}`;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`the place search answered with error ${response.status}`);
    const results = await response.json();
    // Keep only places in a European region on the map (breweries must be on the map).
    let places = anywhere ? results : results.filter((r) => isInEurope(findRegion(Number(r.lon), Number(r.lat))));

    // OpenStreetMap often returns a town together with the province or municipality
    // around it ("Sevilla" the city and "Sevilla" the province). A brewery sits in a
    // town, so drop the large areas whenever a real place was found too.
    const towns = places.filter((r) => !AREA_TYPES.has(r.addresstype));
    if (towns.length) places = towns;

    // Then skip results that are practically the same spot as a better one above them,
    // or that would show up as exactly the same line.
    const kept = [];
    for (const r of places) {
      if (!kept.some((k) => distanceKm(k, r) < 3 || k.display_name === r.display_name)) kept.push(r);
    }
    return kept;
  },

  // Short name for a search result, e.g. "Munich, Bavaria".
  shortPlace(result) {
    return result.display_name.split(",").slice(0, 2).join(",");
  },

  // The Search button: shows the matches so you can pick the right one.
  async searchPlace() {
    const q = $("place-query").value.trim();
    if (!q) return;
    const list = $("place-results");
    list.innerHTML = "<li>Searching…</li>";
    try {
      const results = await this.lookupPlace(q);
      if (!results.length) { list.innerHTML = "<li>Nothing found. Try just the town name.</li>"; return; }
      list.innerHTML = results.map((r, i) => `<li data-i="${i}">${escapeHtml(r.display_name)}</li>`).join("");
      list.querySelectorAll("li").forEach((li) => li.addEventListener("click", () => {
        const r = results[li.dataset.i];
        this.setLocation(Number(r.lon), Number(r.lat), this.shortPlace(r));
        list.innerHTML = "";
      }));
    } catch (err) {
      list.innerHTML = `<li>Search failed (${escapeHtml(err.message)}). You can click the spot on the map instead.</li>`;
    }
  },

  setLocation(lon, lat, place) {
    const region = findRegion(lon, lat);
    if (!region) {
      alert("That spot is too far from land on the map. Pick a place in Europe.");
      return;
    }
    if (!isInEurope(region)) {
      alert(`${region.region}, ${region.country} is outside Europe. Pick a place in Europe.`);
      return;
    }
    this.location = { lon, lat, place, ...region };
    this.showLocation();
    BeerMap.showTempMarker(lon, lat);
  },

  showLocation() {
    const el = $("place-chosen");
    const loc = this.location;
    el.textContent = loc ? `📍 ${loc.place ? loc.place + " — " : ""}${loc.region}, ${loc.country}` : "Type the town and press Save, or Search to choose from the matches.";
    el.classList.toggle("ok", !!loc);
  },

  async saveForm() {
    const form = $("beer-form");
    // The same beer from the same brewery is already in your atlas: ask first.
    const dup = this.findDuplicate(form.name.value, form.brewery.value);
    if (dup && !confirm(`"${dup.name}" from ${dup.brewery} is already in your atlas` +
        (dup.added ? ` (added on ${shortDate(dup.added)})` : "") + `.\n\nAdd it again anyway?`)) return;
    await this.lookupDrank();
    // A town was typed but not looked up yet: look it up now and take the best match.
    const q = $("place-query").value.trim();
    if (!this.location && q) {
      $("place-chosen").textContent = `Looking up "${q}"…`;
      let offline = !navigator.onLine;
      if (!offline) {
        try {
          const results = await this.lookupPlace(q);
          const match = results.find((r) => findRegion(Number(r.lon), Number(r.lat)));
          if (match) this.setLocation(Number(match.lon), Number(match.lat), this.shortPlace(match));
        } catch (err) {
          offline = true; // no connection (or the search is down): treat it like offline
        }
      }
      if (offline) {
        // Save now, look the town up later (see resolvePending).
        this.storeBeer({ lon: null, lat: null, place: "", rid: null, region: "", country: "", pendingPlace: q, pendingFailed: false });
        alert(`No internet right now. "${q}" will be looked up and put on the map as soon as you're online again.`);
        return;
      }
      if (!this.location) {
        alert(`Could not find "${q}" in Europe. Try another spelling, or click the spot on the map.`);
        this.showLocation();
        return;
      }
    }
    if (!this.location) { alert("Please type the brewery's town, or click the spot on the map."); return; }
    // A real location replaces any "waiting for a lookup" marks.
    this.storeBeer({ ...this.location, pendingPlace: null, pendingFailed: false });
  },

  // "Where you drank it" was typed but not picked from Search: try the best match,
  // and if that fails (offline, nothing found) keep the text just as it was typed.
  async lookupDrank() {
    const q = $("drank-query").value.trim();
    if (!q) { this.drankAt = null; return; }
    if (this.drankAt) return;
    this.drankAt = { place: q };
    if (!navigator.onLine) return;
    try {
      const [best] = await this.lookupPlace(q, true);
      if (best) this.drankAt = { place: this.drankPlace(best), lon: Number(best.lon), lat: Number(best.lat) };
    } catch { /* keep the typed text */ }
  },

  // Adds the beer from the form (or updates the one being edited) with the given location.
  storeBeer(location) {
    const form = $("beer-form");
    const abv = parseFloat(form.abv.value);
    const data = {
      name: form.name.value.trim(),
      brewery: form.brewery.value.trim(),
      style: form.elements["style"].value.trim(),
      abv: Number.isFinite(abv) ? abv : null,
      rating: this.rating,             // 1..5 glasses, or null
      notes: form.notes.value.trim(), // optional: your own thoughts, place, time, taste…
      drankAt: this.drankAt,           // optional: where you had it
      ...location,
    };
    if (!data.pendingPlace) { delete data.pendingPlace; delete data.pendingFailed; }
    if (!data.rating) delete data.rating;
    if (!data.drankAt) delete data.drankAt;
    let beer;
    if (this.editingId) {
      beer = this.beers.find((b) => b.id === this.editingId);
      delete beer.pendingPlace; delete beer.pendingFailed; delete beer.rating; delete beer.drankAt;
      Object.assign(beer, data);
    } else {
      beer = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), added: new Date().toISOString(), ...data };
      this.beers.push(beer);
    }
    Breweries.rememberFromBeer(beer); // a new brewery joins your brewery list
    this.closeForm();
    this.refresh();
  },
};

App.start();
