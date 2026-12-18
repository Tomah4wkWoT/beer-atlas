// rating.js - your rating for a beer: 1 to 5 foamy beer glasses.
//
// A beer's rating is stored as beer.rating: a number 1..5, or nothing when not rated.

// One beer glass, drawn on a 20 x 24 grid. full = amber beer with a white
// foam head; empty = just a pale outline.
function glassSvg(full) {
  return `<svg class="glass ${full ? "full" : "empty"}" viewBox="0 0 20 24" aria-hidden="true">
    <path class="glass-beer" d="M4.2,8 H15.8 L14.6,22 H5.4 Z"/>
    <path class="glass-shine" d="M6.6,10 L7.2,19.5"/>
    <path class="glass-foam" d="M3.4,9.2 C1.6,8.9 1.9,6 4.1,6.2 C4.1,3.8 7,3 8.3,4.6
      C9.2,2.6 12.6,2.7 13,5 C15.4,4.4 17.6,6.6 16.4,8.6 C16.2,9.6 15,9.8 14.2,9.3
      C13,10.2 11.4,10 10.5,9.2 C9.4,10.1 7.4,10.2 6.6,9.2 C5.7,9.9 4.3,9.9 3.4,9.2 Z"/>
  </svg>`;
}

// A row of 5 glasses, the first `rating` of them full. Used in the list and on the map.
function ratingHtml(rating) {
  if (!rating) return "";
  let glasses = "";
  for (let i = 1; i <= 5; i++) glasses += glassSvg(i <= rating);
  return `<span class="rating" title="${rating} out of 5" aria-label="Rated ${rating} out of 5">${glasses}</span>`;
}
