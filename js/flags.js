// flags.js - small flags for the list view, drawn as tiny SVG pictures.
//
// Windows can't show flag emoji, so each flag is drawn here from simple shapes
// on a 30 x 20 grid. Coats of arms are simplified to a small mark, which is all
// that is visible at this size anyway.
// flagHtml("Netherlands") returns the picture; unknown countries show their name.

// Building blocks
const fl = {
  rect: (x, y, w, h, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`,
  // three horizontal stripes (top to bottom) or vertical stripes (left to right)
  h3: (a, b, c) => fl.rect(0, 0, 30, 7, a) + fl.rect(0, 6.67, 30, 7, b) + fl.rect(0, 13.33, 30, 6.67, c),
  v3: (a, b, c) => fl.rect(0, 0, 10.5, 20, a) + fl.rect(10, 0, 10.5, 20, b) + fl.rect(20, 0, 10, 20, c),
  h2: (a, b) => fl.rect(0, 0, 30, 10.5, a) + fl.rect(0, 10, 30, 10, b),
  // Scandinavian cross, optionally with a border colour around the cross
  nordic: (bg, cross, edge) => fl.rect(0, 0, 30, 20, bg) +
    (edge ? fl.rect(8, 0, 6, 20, edge) + fl.rect(0, 7, 30, 6, edge) : "") +
    fl.rect(9.5, 0, 3, 20, cross) + fl.rect(0, 8.5, 30, 3, cross),
  // a small emblem in the middle (or at x, y)
  dot: (c, x = 15, y = 10, r = 3) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`,
  shield: (c, x = 15, y = 10, s = 1) => `<path d="M${x - 2.5 * s},${y - 3 * s} h${5 * s} v${3 * s} q0,${3 * s} -${2.5 * s},${3.5 * s} q-${2.5 * s},-${0.5 * s} -${2.5 * s},-${3.5 * s} Z" fill="${c}"/>`,
  crescent: (x, y, r, c, bg) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/><circle cx="${x + r * 0.3}" cy="${y}" r="${r * 0.8}" fill="${bg}"/>`,
  star: (x, y, r, c) => {
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.4 : r;
      pts.push(`${(x + rr * Math.cos(a)).toFixed(2)},${(y + rr * Math.sin(a)).toFixed(2)}`);
    }
    return `<polygon points="${pts.join(" ")}" fill="${c}"/>`;
  },
};

const RED = "#c8102e", BLUE = "#0032a0", WHITE = "#ffffff", GOLD = "#f4c300", GREEN = "#009246", BLACK = "#000000";

const UNION_JACK = fl.rect(0, 0, 30, 20, "#012169") +
  `<path d="M0,0 L30,20 M30,0 L0,20" stroke="${WHITE}" stroke-width="4"/>` +
  `<path d="M0,0 L30,20 M30,0 L0,20" stroke="${RED}" stroke-width="1.4"/>` +
  fl.rect(12, 0, 6, 20, WHITE) + fl.rect(0, 7, 30, 6, WHITE) + fl.rect(13.2, 0, 3.6, 20, RED) + fl.rect(0, 8.2, 30, 3.6, RED);

const FLAGS = {
  "Albania": fl.rect(0, 0, 30, 20, "#e41e20") + `<path d="M15,5 l3,2 l-1,3 l3,2 l-5,3 l-5,-3 l3,-2 l-1,-3 Z" fill="${BLACK}"/>`,
  "Andorra": fl.v3("#10069f", "#fedf00", "#d50032") + fl.shield("#c7a84b"),
  "Austria": fl.h3("#c8102e", WHITE, "#c8102e"),
  "Belarus": fl.rect(0, 0, 30, 13.4, "#c8313e") + fl.rect(0, 13.3, 30, 6.7, "#4aa657") + fl.rect(0, 0, 4, 20, WHITE) +
    `<path d="M2,1 l1.2,2 l-1.2,2 l-1.2,-2 Z M2,7 l1.2,2 l-1.2,2 l-1.2,-2 Z M2,13 l1.2,2 l-1.2,2 l-1.2,-2 Z" fill="#c8313e"/>`,
  "Belgium": fl.v3(BLACK, "#fdda24", "#ef3340"),
  "Bosnia and Herzegovina": fl.rect(0, 0, 30, 20, "#002395") + `<path d="M8,0 L22,0 L22,20 Z" fill="#fecb00"/>` +
    [0, 1, 2, 3, 4, 5].map((i) => fl.star(6 + i * 2.6, 1.5 + i * 3.4, 1.2, WHITE)).join(""),
  "Bulgaria": fl.h3(WHITE, "#00966e", "#d62612"),
  "Croatia": fl.h3("#ff0000", WHITE, "#171796") +
    `<rect x="12.5" y="5" width="5" height="6" fill="${WHITE}" stroke="#ff0000" stroke-width="0.5"/>` +
    `<path d="M12.5,5 h1.25 v1.5 h-1.25 Z M15,5 h1.25 v1.5 h-1.25 Z M13.75,6.5 h1.25 v1.5 h-1.25 Z M16.25,6.5 h1.25 v1.5 h-1.25 Z M12.5,8 h1.25 v1.5 h-1.25 Z M15,8 h1.25 v1.5 h-1.25 Z M13.75,9.5 h1.25 v1.5 h-1.25 Z M16.25,9.5 h1.25 v1.5 h-1.25 Z" fill="#ff0000"/>`,
  "Cyprus": fl.rect(0, 0, 30, 20, WHITE) + `<path d="M8,9 q4,-4 10,-3 q4,0 5,-2 q-1,4 -5,5 q-5,2 -10,0 Z" fill="#d57800"/>` +
    `<path d="M11,13 q4,3 8,0" fill="none" stroke="#4e5b31" stroke-width="1"/>`,
  "Czech Republic": fl.h2(WHITE, "#d7141a") + `<path d="M0,0 L15,10 L0,20 Z" fill="#11457e"/>`,
  "Denmark": fl.nordic("#c8102e", WHITE),
  "Estonia": fl.h3("#0072ce", BLACK, WHITE),
  "Faroe Islands": fl.nordic(WHITE, "#ef303e", "#005eb8"),
  "Finland": fl.nordic(WHITE, "#002f6c"),
  "France": fl.v3("#002395", WHITE, "#ed2939"),
  "Germany": fl.h3(BLACK, "#dd0000", "#ffce00"),
  "Gibraltar": fl.rect(0, 0, 30, 13.4, WHITE) + fl.rect(0, 13.3, 30, 6.7, "#da000c") +
    `<path d="M11,13 v-5 h2 v-2 h4 v2 h2 v5 Z" fill="#da000c"/>` + fl.dot("#f8d80e", 15, 16, 1.5),
  "Greece": [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => fl.rect(0, i * 2.22, 30, 2.3, i % 2 ? WHITE : "#0d5eaf")).join("") +
    fl.rect(0, 0, 11.1, 11.1, "#0d5eaf") + fl.rect(4.44, 0, 2.22, 11.1, WHITE) + fl.rect(0, 4.44, 11.1, 2.22, WHITE),
  "Guernsey": fl.rect(0, 0, 30, 20, WHITE) + fl.rect(12, 0, 6, 20, "#e8112d") + fl.rect(0, 7, 30, 6, "#e8112d") +
    fl.rect(14.3, 8, 1.4, 4, "#f9dd16") + fl.rect(13, 9.3, 4, 1.4, "#f9dd16"),
  "Hungary": fl.h3("#ce2939", WHITE, "#477050"),
  "Iceland": fl.nordic("#02529c", "#dc1e35", WHITE),
  "Ireland": fl.v3("#169b62", WHITE, "#ff883e"),
  "Isle of Man": fl.rect(0, 0, 30, 20, "#cf142b") +
    `<path d="M15,10 l-3,-5 l-1.5,0 M15,10 l5,1 l0.5,1.5 M15,10 l-2.5,5 l-1.5,0.5" fill="none" stroke="${WHITE}" stroke-width="1.6" stroke-linecap="round"/>`,
  "Italy": fl.v3("#009246", WHITE, "#ce2b37"),
  "Jersey": fl.rect(0, 0, 30, 20, WHITE) + `<path d="M0,0 L30,20 M30,0 L0,20" stroke="#df112d" stroke-width="3"/>` + fl.shield("#df112d", 15, 4.5, 0.6),
  "Kosovo": fl.rect(0, 0, 30, 20, "#244aa5") + `<path d="M12,8 l4,-1 l3,2 l1,4 l-3,3 l-4,-1 l-2,-3 Z" fill="#d0a650"/>` +
    [0, 1, 2, 3, 4, 5].map((i) => fl.star(9 + i * 2.4, 5 - Math.sin((i / 5) * Math.PI) * 1.5, 0.9, WHITE)).join(""),
  "Latvia": fl.rect(0, 0, 30, 20, "#9e3039") + fl.rect(0, 8, 30, 4, WHITE),
  "Liechtenstein": fl.h2("#002b7f", "#ce1126") + `<path d="M5,7 l1,-3 l1.5,1.5 l1,-2 l1,2 l1.5,-1.5 l1,3 Z" fill="#ffd83d"/>`,
  "Lithuania": fl.h3("#fdb913", "#006a44", "#c1272d"),
  "Luxembourg": fl.h3("#ed2939", WHITE, "#00a1de"),
  "Malta": fl.rect(0, 0, 15, 20, WHITE) + fl.rect(15, 0, 15, 20, "#cf142b") +
    `<path d="M3.5,2 h1.5 v1.5 h1.5 v1.5 h-1.5 v1.5 h-1.5 v-1.5 h-1.5 v-1.5 h1.5 Z" fill="#9ea2a2"/>`,
  "Moldova": fl.v3("#0046ae", "#ffd200", "#cc092f") + fl.shield("#9b5a1a"),
  "Monaco": fl.h2("#ce1126", WHITE),
  "Montenegro": fl.rect(0, 0, 30, 20, "#c6a414") + fl.rect(1, 1, 28, 18, "#d3000f") +
    `<path d="M15,6 l3,2 l-1,3 l2,2 l-4,2 l-4,-2 l2,-2 l-1,-3 Z" fill="#c6a414"/>`,
  "Netherlands": fl.h3("#ae1c28", WHITE, "#21468b"),
  "North Macedonia": fl.rect(0, 0, 30, 20, "#ce2028") +
    `<path d="M15,10 L0,0 L4,0 Z M15,10 L30,0 L26,0 Z M15,10 L0,20 L4,20 Z M15,10 L30,20 L26,20 Z M15,10 L13.5,0 L16.5,0 Z M15,10 L13.5,20 L16.5,20 Z M15,10 L0,8.5 L0,11.5 Z M15,10 L30,8.5 L30,11.5 Z" fill="#f9d616"/>` +
    fl.dot("#f9d616", 15, 10, 3.2) + fl.dot("#ce2028", 15, 10, 2.5) + fl.dot("#f9d616", 15, 10, 2),
  "Norway": fl.nordic("#ba0c2f", "#00205b", WHITE),
  "Poland": fl.h2(WHITE, "#dc143c"),
  "Portugal": fl.rect(0, 0, 12, 20, "#006600") + fl.rect(12, 0, 18, 20, "#ff0000") +
    fl.dot("#ffcc00", 12, 10, 4) + fl.shield(WHITE, 12, 10, 0.6),
  "Romania": fl.v3("#002b7f", "#fcd116", "#ce1126"),
  "San Marino": fl.h2(WHITE, "#5eb6e4") + fl.shield("#c7a84b", 15, 9.5, 0.9),
  "Serbia": fl.h3("#c6363c", "#0c4076", WHITE) + fl.shield("#c6363c", 11, 9.5, 0.9),
  "Slovakia": fl.h3(WHITE, "#0b4ea2", "#ee1c25") +
    `<path d="M7,4.5 h7 v6 q0,4 -3.5,5.5 q-3.5,-1.5 -3.5,-5.5 Z" fill="#ee1c25" stroke="${WHITE}" stroke-width="0.6"/>` +
    fl.rect(10, 6, 1, 7, WHITE) + fl.rect(8.5, 7.5, 4, 1, WHITE) + fl.rect(8.8, 9.5, 3.4, 1, WHITE),
  "Slovenia": fl.h3(WHITE, "#0000ff", "#ff0000") +
    `<path d="M6,3.5 h5 v4 q0,3 -2.5,4 q-2.5,-1 -2.5,-4 Z" fill="#0000ff" stroke="#ff0000" stroke-width="0.5"/>`,
  "Spain": fl.rect(0, 0, 30, 20, "#aa151b") + fl.rect(0, 5, 30, 10, "#f1bf00") + fl.shield("#aa151b", 9, 10, 0.8),
  "Sweden": fl.nordic("#006aa7", "#fecc02"),
  "Switzerland": fl.rect(5, 0, 20, 20, "#da291c") + fl.rect(13, 4, 4, 12, WHITE) + fl.rect(9, 8, 12, 4, WHITE),
  "Ukraine": fl.h2("#0057b7", "#ffd700"),
  "United Kingdom": UNION_JACK,
  "Vatican City": fl.rect(0, 0, 15, 20, "#ffe000") + fl.rect(15, 0, 15, 20, WHITE) +
    `<path d="M20,7 l4,6 M24,7 l-4,6" stroke="#c4a547" stroke-width="1.3"/>`,
  "Åland": fl.nordic("#0064ad", "#da0e15", "#ffd300"),
  "Akrotiri Sovereign Base Area": UNION_JACK,
  "Dhekelia Cantonment": UNION_JACK,
  "Turkish Republic of Northern Cyprus": fl.rect(0, 0, 30, 20, WHITE) + fl.rect(0, 2, 30, 2, RED) + fl.rect(0, 16, 30, 2, RED) +
    fl.crescent(13, 10, 3.5, RED, WHITE) + fl.star(16.5, 10, 1.7, RED),
  "Turkey": fl.rect(0, 0, 30, 20, "#e30a17") + fl.crescent(11, 10, 5, WHITE, "#e30a17") + fl.star(16, 10, 2.2, WHITE),
  "Russia": fl.h3(WHITE, "#0039a6", "#d52b1e"),
};

// The flag for a country as a small picture; its name shows when you hover it.
function flagHtml(country) {
  const body = FLAGS[country];
  const name = escapeHtml(country || "");
  if (!body) return name;
  return `<svg class="flag" viewBox="0 0 30 20" role="img" aria-label="${name}"><title>${name}</title>${body}</svg>`;
}
