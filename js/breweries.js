// breweries.js - your list of breweries: suggested in the beer form, managed in
// the Breweries tab.
//
// The list is made of two parts:
//  - the starter list in data/breweries.js: the best-known breweries per country,
//    taken from Wikidata (rebuild it with tools/make_breweries.py);
//  - your own changes, kept on this device: breweries you added or changed, and
//    starter breweries you removed. Your changes always win over the starter list.
//
// A brewery looks like this: { id, name, place, lon, lat }.
// Its country and region are worked out from the map, like for beers.

const BREWERY_KEY = "beer-atlas.breweries.v1";

// "Brouwerij  Westmalle " and "brouwerij westmalle" count as the same name.
const sameName = (a, b) => String(a || "").trim().toLowerCase().replace(/\s+/g, " ") ===
                           String(b || "").trim().toLowerCase().replace(/\s+/g, " ");

const Breweries = {
  // added: breweries you added (and changed starter ones); hidden: starter ids you removed or changed
  own: { added: [], hidden: [] },
  editingId: null,     // brewery being edited in the panel, or null when adding
  location: null,      // { lon, lat, place } chosen in the panel
  sort: { key: "country", dir: 1 },

  // ---- The list itself ------------------------------------------------------------
  load() {
    try {
      const saved = JSON.parse(localStorage.getItem(BREWERY_KEY));
      if (saved) this.own = { added: saved.added || [], hidden: saved.hidden || [] };
    } catch { /* nothing saved yet */ }
  },

  save() {
    localStorage.setItem(BREWERY_KEY, JSON.stringify(this.own));
  },

  // Every brewery, with its country and region filled in from the map.
  all() {
    const hidden = new Set(this.own.hidden);
    const starters = (window.STARTER_BREWERIES || [])
      .map((b) => ({ ...b, id: b.wikidata ? `wd:${b.wikidata}` : `hand:${b.name}`, starter: true }))
      .filter((b) => !hidden.has(b.id));
    return [...starters, ...this.own.added].map((b) => ({ ...b, ...this.whereIs(b) }));
  },

  // Country and region of a brewery (remembered, because the map lookup takes a moment).
  whereIs(b) {
    if (b.lon == null) return { country: "", region: "" };
    const key = `${b.lon},${b.lat}`;
    this.whereCache ||= {};
    return (this.whereCache[key] ||= findRegion(b.lon, b.lat) || { country: "", region: "" });
  },

  find(name) {
    return name ? this.all().find((b) => sameName(b.name, name)) : null;
  },

  add(data) {
    const brewery = { id: "own:" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), ...data };
    this.own.added.push(brewery);
    this.save();
    return brewery;
  },

  update(id, data) {
    const mine = this.own.added.find((b) => b.id === id);
    if (mine) Object.assign(mine, data);
    else { this.own.hidden.push(id); this.add(data); } // a starter brewery: hide it, keep your version
    this.save();
  },

  remove(id) {
    if (this.own.added.some((b) => b.id === id)) this.own.added = this.own.added.filter((b) => b.id !== id);
    else this.own.hidden.push(id);
    this.save();
  },

  // A brewery you typed while adding a beer joins the list by itself.
  rememberFromBeer(beer) {
    if (!beer.brewery || beer.lon == null || this.find(beer.brewery)) return;
    const place = beer.place && beer.place !== "Picked on the map" ? beer.place.split(",")[0].trim() : beer.region;
    this.add({ name: beer.brewery, place, lon: beer.lon, lat: beer.lat });
  },

  // ---- Suggestions under the Brewery field of the beer form ------------------------
  // Typing "west" finds Westmalle Brewery; "malle" too, but names starting with
  // what you typed come first. Accents don't matter: "gosser" finds Gösser.
  matches(text) {
    const plain = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    const q = plain(text).trim();
    if (!q) return [];
    return this.all()
      .map((b) => {
        const name = plain(b.name);
        const score = name.startsWith(q) ? 0 : name.split(/[\s'’\-.(]+/).some((w) => w.startsWith(q)) ? 1 : name.includes(q) ? 2 : -1;
        return { b, score };
      })
      .filter((m) => m.score >= 0)
      .sort((x, y) => x.score - y.score || x.b.name.localeCompare(y.b.name))
      .slice(0, 8)
      .map((m) => m.b);
  },

  // Connects the dropdown to an input; onPick(brewery) runs when one is chosen.
  attachSuggest(input, list, onPick) {
    let shown = [], active = -1;
    const close = () => { list.hidden = true; input.setAttribute("aria-expanded", "false"); active = -1; };
    const highlight = () => list.querySelectorAll("li").forEach((li, i) => {
      li.classList.toggle("active", i === active);
      if (i === active) li.scrollIntoView({ block: "nearest" });
    });
    const pick = (b) => { input.value = b.name; close(); onPick(b); };
    const show = () => {
      shown = this.matches(input.value);
      // nothing to suggest, or exactly the one name already typed
      if (!shown.length || (shown.length === 1 && sameName(shown[0].name, input.value))) return close();
      active = -1;
      list.innerHTML = shown.map((b, i) => `
        <li role="option" data-i="${i}">
          <span class="suggest-name">${escapeHtml(b.name)}</span>
          <span class="suggest-where">${b.country ? flagHtml(b.country) : ""} ${escapeHtml(b.place || "")}</span>
        </li>`).join("");
      list.hidden = false;
      input.setAttribute("aria-expanded", "true");
    };
    input.addEventListener("input", show);
    input.addEventListener("focus", show);
    input.addEventListener("blur", () => setTimeout(close, 150));
    input.addEventListener("keydown", (e) => {
      if (list.hidden) return;
      if (e.key === "ArrowDown") { e.preventDefault(); active = Math.min(active + 1, shown.length - 1); highlight(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); active = Math.max(active - 1, 0); highlight(); }
      else if (e.key === "Enter" && active >= 0) { e.preventDefault(); pick(shown[active]); }
      else if (e.key === "Escape") { e.preventDefault(); close(); }
    });
    // mousedown (not click) so the choice is made before the field loses focus
    list.addEventListener("mousedown", (e) => {
      const li = e.target.closest("li");
      if (li) { e.preventDefault(); pick(shown[li.dataset.i]); }
    });
    this.closeSuggest = close;
  },

  // ---- The Breweries tab ----------------------------------------------------------
  render() {
    const all = this.all();
    const beersAt = {};
    for (const beer of App.beers) {
      const b = all.find((x) => sameName(x.name, beer.brewery));
      if (b) beersAt[b.id] = (beersAt[b.id] || 0) + 1;
    }

    // the country filter
    const sel = $("brewery-country"), current = sel.value;
    sel.innerHTML = `<option value="">All countries</option>` +
      [...new Set(all.map((b) => b.country).filter(Boolean))].sort()
        .map((c) => `<option>${escapeHtml(c)}</option>`).join("");
    sel.value = current;

    const text = $("brewery-filter").value.toLowerCase();
    const { key, dir } = this.sort;
    const rows = all
      .map((b) => ({ ...b, beers: beersAt[b.id] || 0 }))
      .filter((b) => !text || `${b.name} ${b.place}`.toLowerCase().includes(text))
      .filter((b) => !sel.value || b.country === sel.value)
      .sort((a, b) => {
        const x = a[key] ?? "", y = b[key] ?? "";
        const first = typeof x === "number" ? x - y : String(x).localeCompare(String(y));
        return (first || a.name.localeCompare(b.name)) * dir;
      });

    document.querySelectorAll("#view-breweries th[data-sort]").forEach((th) => {
      th.classList.toggle("sorted-asc", th.dataset.sort === key && dir === 1);
      th.classList.toggle("sorted-desc", th.dataset.sort === key && dir === -1);
    });
    $("brewery-count").textContent = `${all.length} breweries`;
    $("brewery-rows").innerHTML = rows.map((b) => `
      <tr data-id="${escapeHtml(b.id)}">
        <td>${escapeHtml(b.name)}</td>
        <td>${escapeHtml(b.place || "")}</td>
        <td>${b.country ? flagHtml(b.country) : ""}</td>
        <td class="num">${b.beers || ""}</td>
        <td class="row-actions"><button data-act="edit">Edit</button> <button data-act="delete">Delete</button></td>
      </tr>`).join("");
    $("brewery-empty").hidden = rows.length > 0;

    $("brewery-rows").querySelectorAll("tr").forEach((tr) => tr.addEventListener("click", (e) => {
      const b = rows.find((x) => x.id === tr.dataset.id);
      if (e.target.dataset.act === "edit") return this.openForm(b);
      if (e.target.dataset.act === "delete") return this.deleteBrewery(b);
      if (b.lon != null) { App.showView("map"); BeerMap.showTempMarker(b.lon, b.lat); }
    }));
  },

  bindEvents() {
    ["brewery-filter", "brewery-country"].forEach((id) => $(id).addEventListener("input", () => this.render()));
    document.querySelectorAll("#view-breweries th[data-sort]").forEach((th) =>
      th.addEventListener("click", () => {
        const key = th.dataset.sort;
        this.sort = { key, dir: this.sort.key === key ? -this.sort.dir : (key === "beers" ? -1 : 1) };
        this.render();
      }));
    $("btn-add-brewery").addEventListener("click", () => this.openForm());

    // The brewery panel
    $("brewery-form").addEventListener("submit", (e) => { e.preventDefault(); this.saveForm(); });
    $("brewery-cancel").addEventListener("click", () => this.closeForm());
    $("brewery-search").addEventListener("click", () => this.searchPlace());
    $("brewery-place").addEventListener("input", () => { this.location = null; $("brewery-results").innerHTML = ""; this.showLocation(); });
    $("brewery-place").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); this.searchPlace(); } });
    $("brewery-pick").addEventListener("click", () => {
      App.showView("map");
      document.body.classList.add("picking");
      BeerMap.startPick((lon, lat) => {
        document.body.classList.remove("picking");
        const region = findRegion(lon, lat);
        if (!isInEurope(region)) { alert("Pick a place in Europe."); return; }
        this.setLocation(lon, lat, $("brewery-place").value.trim() || region.region);
      });
    });
  },

  deleteBrewery(b) {
    const used = b.beers ? ` Your ${b.beers} beer${b.beers === 1 ? "" : "s"} from it stay in your atlas.` : "";
    if (!confirm(`Remove "${b.name}" from your brewery list?${used}`)) return;
    this.remove(b.id);
    this.render();
  },

  // ---- Add / edit panel -----------------------------------------------------------
  openForm(b = null) {
    App.closeForm();
    const form = $("brewery-form");
    form.reset();
    this.editingId = b ? b.id : null;
    this.editingName = b ? b.name : null;
    $("brewery-form-title").textContent = b ? "Edit brewery" : "Add a brewery";
    $("brewery-results").innerHTML = "";
    this.location = b && b.lon != null ? { lon: b.lon, lat: b.lat, place: b.place } : null;
    if (b) { form.elements["brewery-name"].value = b.name; $("brewery-place").value = b.place || ""; }
    this.showLocation();
    $("brewery-panel").hidden = false;
    form.elements["brewery-name"].focus();
  },

  closeForm() {
    $("brewery-panel").hidden = true;
    document.body.classList.remove("picking");
    BeerMap.stopPick();
    BeerMap.clearTempMarker();
  },

  async searchPlace() {
    const q = $("brewery-place").value.trim();
    if (!q) return;
    const list = $("brewery-results");
    list.innerHTML = "<li>Searching…</li>";
    try {
      const results = await App.lookupPlace(q);
      if (!results.length) { list.innerHTML = "<li>Nothing found. Try just the town name.</li>"; return; }
      list.innerHTML = results.map((r, i) => `<li data-i="${i}">${escapeHtml(r.display_name)}</li>`).join("");
      list.querySelectorAll("li").forEach((li) => li.addEventListener("click", () => {
        const r = results[li.dataset.i];
        this.setLocation(Number(r.lon), Number(r.lat), App.shortPlace(r).split(",")[0].trim());
        list.innerHTML = "";
      }));
    } catch (err) {
      list.innerHTML = `<li>Search failed (${escapeHtml(err.message)}). You can click the spot on the map instead.</li>`;
    }
  },

  setLocation(lon, lat, place) {
    this.location = { lon, lat, place };
    $("brewery-place").value = place;
    this.showLocation();
    BeerMap.showTempMarker(lon, lat);
  },

  showLocation() {
    const loc = this.location, el = $("brewery-chosen");
    const where = loc && findRegion(loc.lon, loc.lat);
    el.textContent = where ? `📍 ${loc.place ? loc.place + " — " : ""}${where.region}, ${where.country}`
                           : "Type the town and press Save, or Search to choose from the matches.";
    el.classList.toggle("ok", !!where);
  },

  async saveForm() {
    const name = $("brewery-form").elements["brewery-name"].value.trim();
    const q = $("brewery-place").value.trim();
    if (!name) return;
    const twin = this.find(name);
    if (twin && twin.id !== this.editingId) { alert(`"${twin.name}" is already in your list.`); return; }

    // A town was typed but not looked up yet: take the best match.
    if (!this.location && q) {
      $("brewery-chosen").textContent = `Looking up "${q}"…`;
      try {
        const match = (await App.lookupPlace(q))[0];
        if (match) this.location = { lon: Number(match.lon), lat: Number(match.lat), place: q };
      } catch { /* offline: handled below */ }
      if (!this.location) {
        alert(navigator.onLine ? `Could not find "${q}" in Europe. Try another spelling, or click the spot on the map.`
                               : "No internet right now, so the town can't be looked up. Click the spot on the map instead.");
        this.showLocation();
        return;
      }
    }
    if (!this.location) { alert("Please type the brewery's town, or click the spot on the map."); return; }

    const data = { name, place: this.location.place || q, lon: this.location.lon, lat: this.location.lat };
    if (this.editingId) {
      const old = this.all().find((b) => b.id === this.editingId);
      this.update(this.editingId, data);
      this.updateBeers(old, data);
    } else {
      this.add(data);
    }
    this.closeForm();
    App.refresh();
  },

  // After editing a brewery: your beers from it follow the new name, and (if you say so) the new place.
  updateBeers(old, data) {
    const beers = App.beers.filter((b) => sameName(b.brewery, this.editingName));
    if (!beers.length) return;
    for (const beer of beers) beer.brewery = data.name;
    const moved = old && (old.lon !== data.lon || old.lat !== data.lat);
    if (moved && confirm(`Move your ${beers.length} beer${beers.length === 1 ? "" : "s"} from ${data.name} to ${data.place} too?`)) {
      for (const beer of beers) {
        Object.assign(beer, { lon: data.lon, lat: data.lat, place: data.place, ...findRegion(data.lon, data.lat) });
        delete beer.pendingPlace; delete beer.pendingFailed;
      }
    }
  },
};

Breweries.load();
