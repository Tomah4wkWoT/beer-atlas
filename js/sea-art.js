// sea-art.js - the ships and sea creatures drawn in the seas, like on old maps.
//
// Each drawing is a small SVG picture (SVG = shapes described as text: lines,
// curves and fills). Change the colours or shapes here, or add your own drawing
// and give it a spot in SEA_ART_SPOTS at the bottom.

const ART_INK = "#4a3520";
const ART = {
  ink: `stroke="${ART_INK}" stroke-linecap="round" stroke-linejoin="round"`,
  sail: "#f4ecd6",
  sailShade: "#d9c9a3",
  wood: "#8a5a33",
  woodDark: "#5e3b20",
  red: "#b8322a",
  sea: "#6f8c8c",
  serpent: "#7f9b78",
  serpentBelly: "#d8cf9a",
  whale: "#8fa3a3",
};

// A few little curled waves under a ship or creature.
function artWaves(y, x0, x1) {
  let d = "";
  for (let x = x0; x < x1; x += 14) d += `M${x},${y} q4,-5 8,0 q2,2 4,0 `;
  return `<path d="${d}" fill="none" stroke="${ART.sea}" stroke-width="1.2" stroke-linecap="round"/>`;
}

// One billowing square sail between (x-w..x+w) and (top..bottom).
function artSail(x, w, top, bottom) {
  return `<path d="M${x - w},${top} Q${x},${top + 4} ${x + w},${top} Q${x + w + 5},${(top + bottom) / 2} ${x + w + 1},${bottom}
            Q${x},${bottom + 7} ${x - w - 1},${bottom} Q${x - w + 3},${(top + bottom) / 2} ${x - w},${top} Z"
            fill="${ART.sail}" ${ART.ink} stroke-width="1.1"/>
          <path d="M${x - w + 3},${bottom - 2} Q${x},${bottom + 3} ${x + w - 2},${bottom - 2}
                   M${x + w - 4},${top + 3} Q${x + w},${(top + bottom) / 2} ${x + w - 3},${bottom - 3}"
            fill="none" stroke="${ART.sailShade}" stroke-width="2"/>`;
}

// A flag: white with a red cross, as on the ships of the old charts.
function artFlag(x, y, w = 10, h = 7) {
  return `<line x1="${x}" y1="${y}" x2="${x}" y2="${y + h + 4}" ${ART.ink} stroke-width="1"/>
          <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fbf6ea" ${ART.ink} stroke-width="0.8"/>
          <path d="M${x + w / 2},${y} v${h} M${x},${y + h / 2} h${w}" stroke="${ART.red}" stroke-width="2"/>`;
}

const SEA_ART = {
  // A three-masted galleon under full sail, sailing to the right.
  galleon: { width: 130, height: 104, svg: () => `
    ${artWaves(97, 8, 122)}
    <!-- rigging -->
    <path d="M38,22 L12,70 M62,8 L18,64 M62,8 L106,68 M86,18 L122,56 M62,8 L86,18 M38,22 L62,8" fill="none" stroke="${ART_INK}" stroke-width="0.5" opacity="0.7"/>
    <!-- bowsprit -->
    <line x1="104" y1="70" x2="126" y2="54" ${ART.ink} stroke-width="1.6"/>
    <!-- masts -->
    <line x1="38" y1="20" x2="38" y2="78" ${ART.ink} stroke-width="1.6"/>
    <line x1="62" y1="6" x2="62" y2="80" ${ART.ink} stroke-width="1.8"/>
    <line x1="86" y1="16" x2="86" y2="78" ${ART.ink} stroke-width="1.6"/>
    <!-- sails -->
    <path d="M38,24 L22,56 L38,56 Z" fill="${ART.sail}" ${ART.ink} stroke-width="1"/>
    ${artSail(62, 16, 14, 34)} ${artSail(62, 20, 38, 64)}
    ${artSail(86, 13, 24, 40)} ${artSail(86, 16, 44, 64)}
    <path d="M106,68 L120,57 L112,72 Z" fill="${ART.sail}" ${ART.ink} stroke-width="0.8"/>
    <!-- hull: raised stern castle on the left, bow on the right -->
    <path d="M10,64 L14,62 L36,66 Q66,74 104,68 L112,66 L106,84 Q70,98 26,92 L18,84 Z" fill="${ART.wood}" ${ART.ink} stroke-width="1.4"/>
    <path d="M10,64 L8,52 L30,54 L34,66 Z" fill="${ART.wood}" ${ART.ink} stroke-width="1.2"/>
    <path d="M18,76 Q62,86 108,74 M20,84 Q64,93 104,82" fill="none" stroke="${ART.woodDark}" stroke-width="1"/>
    <g fill="${ART.woodDark}">${[30, 44, 58, 72, 86].map((x) => `<rect x="${x}" y="${78 + (x - 30) * 0.02}" width="4" height="3"/>`).join("")}</g>
    ${artFlag(62, -1, 13, 9)} ${artFlag(38, 13)} ${artFlag(86, 9)}
  ` },

  // A small one-masted trading ship.
  cog: { width: 76, height: 80, svg: () => `
    ${artWaves(70, 4, 72)}
    <path d="M36,10 L8,50 M36,10 L66,50" fill="none" stroke="${ART_INK}" stroke-width="0.5" opacity="0.7"/>
    <line x1="36" y1="8" x2="36" y2="58" ${ART.ink} stroke-width="1.6"/>
    ${artSail(36, 17, 16, 44)}
    <path d="M28,22 h16 M36,17 v26" stroke="${ART.red}" stroke-width="3" opacity="0.85"/>
    <path d="M6,48 L14,50 Q36,56 62,50 L70,46 L64,60 Q36,68 12,60 Z" fill="${ART.wood}" ${ART.ink} stroke-width="1.3"/>
    <path d="M12,56 Q36,62 64,55" fill="none" stroke="${ART.woodDark}" stroke-width="1"/>
    ${artFlag(36, 0, 9, 6)}
  ` },

  // A sea serpent rising out of the waves in coils.
  serpent: { width: 150, height: 84, svg: () => `
    ${artWaves(74, 4, 146)}
    <!-- tail -->
    <path d="M8,66 Q4,52 16,48 Q10,56 18,62" fill="${ART.serpent}" ${ART.ink} stroke-width="1.2"/>
    <!-- coils -->
    ${[[14, 40], [50, 34], [86, 30]].map(([x, w]) => `
      <path d="M${x},68 Q${x + w / 2},${68 - w * 1.2} ${x + w},68 L${x + w - 9},68 Q${x + w / 2},${68 - w * 0.75} ${x + 9},68 Z"
            fill="${ART.serpent}" ${ART.ink} stroke-width="1.3"/>
      <path d="M${x + 5},64 Q${x + w / 2},${68 - w * 1.05} ${x + w - 5},64" fill="none" stroke="${ART.serpentBelly}" stroke-width="1.3" stroke-dasharray="2 3"/>
      <path d="M${x - 3},69 q4,-4 8,0 M${x + w - 5},69 q4,-4 8,0" fill="none" stroke="${ART.sea}" stroke-width="1.2"/>`).join("")}
    <!-- neck and head -->
    <path d="M116,68 Q114,40 128,26 L134,30 Q124,44 126,68 Z" fill="${ART.serpent}" ${ART.ink} stroke-width="1.3"/>
    <path d="M124,22 Q134,14 146,20 L140,24 L146,28 Q138,34 130,32 Q122,30 124,22 Z" fill="${ART.serpent}" ${ART.ink} stroke-width="1.3"/>
    <path d="M146,24 q4,1 6,-2 M146,24 q4,2 5,5" fill="none" stroke="${ART.red}" stroke-width="1.2"/>
    <circle cx="133" cy="22" r="1.8" fill="${ART_INK}"/>
    <!-- fin along the neck -->
    <path d="M128,26 L122,20 L126,32 L118,30 L124,40 L116,40 L121,48" fill="none" ${ART.ink} stroke-width="1"/>
  ` },

  // A whale blowing a fountain of water.
  whale: { width: 128, height: 80, svg: () => `
    ${artWaves(72, 2, 124)}
    <!-- spout -->
    <path d="M72,22 Q64,6 54,8 M72,22 Q76,4 88,6 M72,22 Q70,10 72,2" fill="none" stroke="${ART.sea}" stroke-width="1.5"/>
    <g fill="${ART.sea}">${[[52, 10], [90, 8], [72, 0], [58, 14], [84, 12]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.4"/>`).join("")}</g>
    <!-- body -->
    <path d="M18,58 Q30,30 74,26 Q112,24 118,52 Q120,64 104,66 Q60,70 18,62 Z" fill="${ART.whale}" ${ART.ink} stroke-width="1.4"/>
    <path d="M104,58 Q92,62 74,60" fill="none" ${ART.ink} stroke-width="1"/>
    <path d="M30,60 Q70,66 112,58" fill="none" stroke="${ART.serpentBelly}" stroke-width="1.5" stroke-dasharray="2 3"/>
    <circle cx="100" cy="46" r="2" fill="${ART_INK}"/>
    <!-- tail flukes -->
    <path d="M20,60 Q10,52 2,40 Q12,44 16,50 Q16,38 24,30 Q24,46 26,56 Z" fill="${ART.whale}" ${ART.ink} stroke-width="1.3"/>
    <path d="M74,30 Q78,36 74,44" fill="none" stroke="${ART_INK}" stroke-width="0.8" opacity="0.6"/>
  ` },

  // A leaping dolphin-like fish.
  fish: { width: 92, height: 64, svg: () => `
    ${artWaves(56, 4, 90)}
    <path d="M8,48 Q28,12 66,16 Q84,18 88,26 Q78,26 72,30 Q50,28 26,50 Z" fill="${ART.whale}" ${ART.ink} stroke-width="1.3"/>
    <path d="M8,48 L2,56 L14,52 L10,62 Z" fill="${ART.whale}" ${ART.ink} stroke-width="1.1"/>
    <path d="M44,20 L50,8 L56,18" fill="${ART.whale}" ${ART.ink} stroke-width="1.1"/>
    <path d="M30,38 Q50,26 74,28" fill="none" stroke="${ART.serpentBelly}" stroke-width="1.4" stroke-dasharray="2 3"/>
    <circle cx="76" cy="21" r="1.6" fill="${ART_INK}"/>
  ` },
};

// Where the drawings go: [longitude, latitude, drawing, facing left?].
// Chosen in open water, away from the coasts and the sea names.
const SEA_ART_SPOTS = [
  [-21, 51.5, "galleon", false],   // Atlantic, west of Ireland
  [-25, 42.5, "serpent", false],   // Atlantic, off Portugal
  [-12.5, 40.2, "cog", true],      // off the Portuguese coast
  [-17, 61.2, "whale", true],      // south of Iceland
  [7.5, 69.6, "galleon", true],    // Norwegian Sea
  [37, 73.3, "serpent", true],     // Barents Sea
  [6.5, 39.4, "cog", false],       // western Mediterranean
  [29, 33.6, "fish", true],        // eastern Mediterranean
  [38.3, 42.9, "cog", true],       // eastern Black Sea
];

// Turns each drawing (and its mirror image, for facing left) into a picture the map can use.
async function loadSeaArt(map) {
  const scale = 2; // drawn at double size: sharp on phone screens
  const jobs = [];
  for (const [name, art] of Object.entries(SEA_ART)) {
    for (const mirrored of [false, true]) {
      const body = mirrored ? `<g transform="translate(${art.width},0) scale(-1,1)">${art.svg()}</g>` : art.svg();
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${art.width * scale}" height="${art.height * scale}"
                    viewBox="0 -4 ${art.width} ${art.height + 4}">${body}</svg>`;
      const img = new Image();
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
      jobs.push(img.decode().then(() => {
        const canvas = document.createElement("canvas");
        canvas.width = art.width * scale;
        canvas.height = art.height * scale;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0);
        map.addImage(`art-${name}${mirrored ? "-left" : ""}`, ctx.getImageData(0, 0, canvas.width, canvas.height), { pixelRatio: scale });
      }));
    }
  }
  await Promise.all(jobs);
}

function seaArtFeatures() {
  return {
    type: "FeatureCollection",
    features: SEA_ART_SPOTS.map(([lon, lat, name, left]) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [lon, lat] },
      properties: { icon: `art-${name}${left ? "-left" : ""}` },
    })),
  };
}
