// storage.js - saving and loading your beers.
//
// Beers are kept in the browser's "localStorage": a small storage space that
// belongs to this page on this PC. Use Export now and then to keep a backup file,
// because clearing the browser's site data would also clear your beers.

const STORAGE_KEY = "beer-atlas.beers.v1";

const Storage = {
  // Returns the list of beers (an empty list the first time).
  load() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
    } catch {
      return [];
    }
  },

  save(beers) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(beers));
  },

  // Downloads all beers as a .json file.
  exportFile(beers) {
    const blob = new Blob([JSON.stringify(beers, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `beer-atlas-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  },

  // Reads a .json file chosen by the user and returns the beers in it.
  async importFile(file) {
    const beers = JSON.parse(await file.text());
    if (!Array.isArray(beers)) throw new Error("This file does not contain a list of beers.");
    return beers;
  },
};
