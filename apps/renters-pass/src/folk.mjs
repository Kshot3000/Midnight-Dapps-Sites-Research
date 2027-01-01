// The small clay people, rooms and houses on the page, drawn as SVG.
const svg = (box, inside, className) => {
  const holder = document.createElement("template");
  holder.innerHTML = `<svg viewBox="${box}" class="${className}" aria-hidden="true">${inside}</svg>`;
  return holder.content.firstElementChild;
};

const HAIR = [
  `<circle cx="30" cy="7" r="6"/><path d="M16 26C14 6 46 6 44 26 38 17 24 17 16 26Z"/>`,
  `<path d="M16 24C13 5 47 5 44 24 40 15 22 21 16 24Z"/>`,
  `<path d="M15 46C10 2 50 2 45 46L40 42C44 18 24 16 20 42Z"/>`,
  `<g><circle cx="19" cy="17" r="6"/><circle cx="26" cy="11" r="7"/><circle cx="35" cy="11" r="7"/><circle cx="42" cy="18" r="6"/></g>`,
];
const SKIN = ["#a9714b", "#e0a985", "#7a4a30", "#c98d63"], SHIRT = ["#0f6b5c", "#3c6fb0", "#c9473a", "#7a559e"];

/** One person. Behind a blind only the outline shows; the stylesheet decides which. */
const person = (look, wave) => svg("0 0 60 84", `
  ${wave ? `<path class="arm" d="M42 52Q54 44 52 26" fill="none" stroke="${SHIRT[look]}" stroke-width="8" stroke-linecap="round"/><circle class="arm" cx="52" cy="22" r="5.5" fill="${SKIN[look]}"/>` : ""}
  <path d="M13 90V58C13 36 47 36 47 58V90Z" fill="${SHIRT[look]}"/>
  <circle cx="30" cy="25" r="13.5" fill="${SKIN[look]}"/>
  <g fill="#2b1c17">${HAIR[look]}</g>
  <g class="face" fill="#2b1c17"><circle cx="25" cy="26" r="1.7"/><circle cx="35" cy="26" r="1.7"/><path d="M25 31Q30 36 35 31" fill="none" stroke="#2b1c17" stroke-width="1.8" stroke-linecap="round"/></g>`, `person look-${look}`);

/** Everybody in one household. The same household always looks the same. */
export function people(count, id, met) {
  const first = Number(id % 4n);
  return Array.from({ length: Math.min(count, 4) }, (_, i) => person((first + i) % 4, met));
}

/** What you see once the blind is up. */
export const room = () => svg("0 0 160 160", `
  <rect x="96" y="22" width="34" height="28" rx="3" fill="#fff6e2"/><path d="M99 47L109 33 116 41 121 36 127 47Z" fill="#3f9b78"/>
  <rect y="138" width="160" height="22" fill="#d79a62"/>
  <rect x="6" y="108" width="40" height="34" rx="3" fill="#d3a36c"/><path d="M22 108h8v34h-8z" fill="#b98449"/><rect x="11" y="82" width="30" height="26" rx="3" fill="#dfb27d"/><path d="M23 82h6v26h-6z" fill="#b98449"/>
  <g fill="#1d1a22"><path d="M120 146C118 124 124 116 132 116S146 124 144 146Z"/><circle cx="132" cy="111" r="9"/><path d="M124 108L124 97 131 103ZM140 108L140 97 133 103Z"/></g><circle cx="129" cy="110" r="1.5" fill="#ffd166"/><circle cx="135" cy="110" r="1.5" fill="#ffd166"/>`, "room");

const panes = (spots, size) => spots.map(([x, y]) => `<rect class="pane" x="${x}" y="${y}" width="${size}" height="${size + 3}" rx="1.5"/>`).join("");
/** The three homes to choose from: a narrow house, a block of flats and a wide house with a pitched roof. */
export const house = (which) => svg("0 0 100 92", [
  `<path d="M33 30L50 14 67 30Z" class="roof"/><rect x="33" y="29" width="34" height="59" rx="3" class="wall"/>${panes([[40, 38], [52, 38], [40, 54]], 8)}<rect x="52" y="70" width="10" height="18" rx="1.5" class="front"/>`,
  `<rect x="58" y="6" width="14" height="14" rx="2" class="wall"/><rect x="24" y="18" width="52" height="70" rx="3" class="wall"/><rect x="20" y="15" width="60" height="7" rx="3" class="trim"/>${panes([[30, 29], [45, 29], [60, 29], [30, 46], [45, 46], [60, 46]], 9)}<rect x="44" y="68" width="12" height="20" rx="1.5" class="front"/>`,
  `<rect x="68" y="14" width="9" height="18" rx="2" class="wall"/><path d="M6 44L50 12 94 44Z" class="roof"/><rect x="12" y="43" width="76" height="45" rx="3" class="wall"/>${panes([[20, 52], [34, 52], [70, 52], [20, 69], [34, 69], [70, 69]], 9)}<rect x="50" y="64" width="13" height="24" rx="1.5" class="front"/>`,
][which], "house-small");
