// The painted table, the pot and three jars with faces. All drawn here, no picture files.
const row = (count, make) => Array.from({ length: count }, (_, index) => make(index)).join("");

export const PEOPLE = {
  ada: { name: "Ada", body: "#1f9a5b", dark: "#0f6a3a", light: "#5fd394", x: 158, y: 318 },
  bo: { name: "Bo", body: "#f4ad1d", dark: "#b87406", light: "#ffdc7c", x: 450, y: 520 },
  cy: { name: "Cy", body: "#ef5da8", dark: "#b32a73", light: "#ffa9d4", x: 742, y: 318 },
};
export const POT = { x: 450, y: 218 };

const coin = (x, y, r = 15) => `<g><ellipse cx="${x}" cy="${y + 3}" rx="${r}" ry="${r * .5}" fill="#a86a00"/><ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * .5}" fill="#ffc933"/><ellipse cx="${x}" cy="${y}" rx="${r * .62}" ry="${r * .29}" fill="none" stroke="#c98a00" stroke-width="1.500"/></g>`;
/** Coins showing above the rim: none, a few or a heap. */
export const heap = (amount, wide) => {
  const places = [[0, 0], [-1, .2], [1, .2], [-.5, -.5], [.5, -.5], [0, -1], [-1.500, .1], [1.500, .1], [0, -1.700]];
  return places.slice(0, Math.min(places.length, Math.ceil(amount / (wide ? 4 : 10)))).sort((a, b) => a[1] - b[1]).reverse().map(([x, y]) => coin(x * (wide ? 25 : 13), y * 13, wide ? 20 : 12)).join("");
};

const SHAPES = {
  ada: "M-27-122h54c0 12-7 16-5 25 6 22 36 34 36 62C58-10 38 0 0 0S-58-10-58-35c0-28 30-40 36-62 2-9-5-13-5-25z",
  bo: "M-46-112h92l-3 14c6 20 8 64 2 84C41-4 24 0 0 0s-41-4-45-14c-6-20-4-64 2-84z",
  cy: "M-44-98h88c0 9-10 12-8 20 16 10 28 22 28 40C64-10 40 0 0 0S-64-10-64-38c0-18 12-30 28-40 2-8-8-11-8-20z",
};
const RIM = { ada: [-122, 27], bo: [-112, 46], cy: [-98, 44] };
export const FACES = {
  glad: `<path d="M-10 9q10 11 20 0" fill="none" stroke="#2b1245" stroke-width="3.500" stroke-linecap="round"/>`,
  won: `<path d="M-13 6h26q-2 19-13 19T-13 6z" fill="#2b1245"/><path d="M-7 19q7-6 14 0-3 6-7 6t-7-6z" fill="#ff7a8a"/>`,
  sad: `<path d="M-9 15q9-9 18 0" fill="none" stroke="#2b1245" stroke-width="3.500" stroke-linecap="round"/>`,
};
const eyes = `<g class="eyes"><circle cx="-16" cy="-4" r="6"/><circle cx="16" cy="-4" r="6"/><circle cx="-14" cy="-6" r="2" fill="#fff"/><circle cx="18" cy="-6" r="2" fill="#fff"/></g>`;

/** One jar with a face, standing at 0, 0. key: for its own clip path. */
function body(id, { body: fill, dark, light }, key, coins = "") {
  const [top, half] = RIM[id];
  return `<ellipse cx="6" cy="0" rx="66" ry="14" fill="#2b1245" opacity=".22"/><g class="wobble"><ellipse cx="0" cy="${top}" rx="${half}" ry="${half * .26}" fill="${dark}"/><g class="heap" transform="translate(0 ${top + 2})">${coins}</g><clipPath id="clip-${key}"><path d="${SHAPES[id]}"/></clipPath><g clip-path="url(#clip-${key})"><path d="${SHAPES[id]}" fill="${fill}"/><path d="M18-140h70V20H10q34-50 8-160z" fill="${dark}" opacity=".45"/><path d="M-36-60q-14 18-6 40" stroke="${light}" stroke-width="9" stroke-linecap="round" fill="none"/></g><path d="M${-half} ${top}a${half} ${half * .26} 0 0 0 ${half * 2} 0v7a${half} ${half * .26} 0 0 1 ${-half * 2} 0z" fill="${light}"/><g transform="translate(0 ${id === "ada" ? -34 : -46})">${eyes}<g class="mouth">${FACES.glad}</g></g></g>`;
}
const jar = (id) => `<g class="jar" data-jar="${id}" transform="translate(${PEOPLE[id].x} ${PEOPLE[id].y})">${body(id, PEOPLE[id], id)}<g class="tag" transform="translate(0 30)"><rect x="-34" y="-17" width="68" height="34" rx="17" fill="#2b1245"/><text y="8" text-anchor="middle" font-size="23" fill="#fff">30</text></g></g>`;

// Eight different ones, for a circle of real people.
const KINDS = [
  ["ada", PEOPLE.ada], ["bo", PEOPLE.bo], ["cy", PEOPLE.cy], ["bo", { body: "#8c62ee", dark: "#57339f", light: "#c3a8ff" }],
  ["cy", { body: "#f2602a", dark: "#a83409", light: "#ff9a63" }], ["ada", { body: "#2f8fd8", dark: "#155a93", light: "#86c8f7" }], ["bo", { body: "#d83a55", dark: "#8f1530", light: "#ff8fa3" }], ["cy", { body: "#18a8a0", dark: "#0b6b66", light: "#73ddd6" }],
];
export function portrait(number, { mood = "glad", coins = 0 } = {}) {
  const [id, colours] = KINDS[number % KINDS.length];
  return `<svg viewBox="-78 -176 156 196" aria-hidden="true">${body(id, colours, `real-${number}`, heap(coins)).replace(FACES.glad, FACES[mood])}</svg>`;
}

const leaf = (turn, r, length, width, fill) => `<path d="M0 ${-r}q${width} ${-length / 2} 0 ${-length}q${-width} ${length / 2} 0 ${length}z" fill="${fill}" transform="rotate(${turn})"/>`;
const PETALS = ["#f2602a", "#ef5da8", "#ffb52e", "#1f9a5b", "#8c62ee"];
export const TABLE = `<svg viewBox="0 0 900 640">
  <ellipse cx="450" cy="392" rx="436" ry="218" fill="#9a77df" opacity=".5"/>
  <path d="M378 560h144l44 78H334z" fill="#c8420f"/>
  <ellipse cx="450" cy="372" rx="432" ry="208" fill="#b93e10"/><ellipse cx="450" cy="352" rx="432" ry="208" fill="#fff3e2"/>
  <g transform="translate(450 352) scale(1 .4815)">
    <circle r="410" fill="none" stroke="#1f9a5b" stroke-width="40"/>${row(44, (i) => `<circle cx="${410 * Math.cos(i * Math.PI / 22)}" cy="${410 * Math.sin(i * Math.PI / 22)}" r="8.500" fill="#fff3e2"/>`)}
    ${row(40, (i) => leaf(i * 9, 278, 92, 24, PETALS[i % 3]))}<circle r="258" fill="none" stroke="#2b1245" stroke-width="4"/>
    ${row(24, (i) => leaf(i * 15, 160, 84, 30, PETALS[3 + i % 2]))}${row(24, (i) => `<circle cx="${236 * Math.cos((i + .5) * Math.PI / 12)}" cy="${236 * Math.sin((i + .5) * Math.PI / 12)}" r="5" fill="#2b1245"/>`)}<circle r="140" fill="#f2602a"/><circle r="140" fill="none" stroke="#2b1245" stroke-width="4"/>
  </g>
  ${jar("ada")}${jar("cy")}
  <g class="pot" transform="translate(450 372)"><ellipse cx="8" cy="-2" rx="112" ry="22" fill="#2b1245" opacity=".25"/><g class="wobble"><path d="M-96-104q-38 4-34 36 2 22 34 20M96-104q38 4 34 36-2 22-34 20" fill="none" stroke="#2b1245" stroke-width="13" stroke-linecap="round"/><ellipse cx="0" cy="-150" rx="82" ry="21" fill="#8c2c08"/><g class="heap" transform="translate(0 -146)"></g><path id="pot-shape" d="M-82-150c0 14-12 18-10 28-22 16-30 36-26 62C-110-16-66 2 0 2s110-18 118-62c4-26-4-46-26-62 2-10-10-14-10-28-20 24-144 24-164 0z" fill="#f2602a"/><path d="M40-136q46 4 42-14c0 14 12 18 10 28 22 16 30 36 26 62C110-16 66 2 0 2q92-40 40-138z" fill="#a83409" opacity=".5"/><path d="M-82-150a82 21 0 0 0 164 0v10a82 21 0 0 1-164 0z" fill="#ff9a63"/><path d="M-113-84q113 46 226 0" fill="none" stroke="#fff3e2" stroke-width="8"/><path d="M-118-62q118 48 236 0" fill="none" stroke="#2b1245" stroke-width="5"/><path d="M-82-96q-18 18-12 46" stroke="#ffc09b" stroke-width="12" stroke-linecap="round" fill="none"/></g></g>
  ${jar("bo")}
  <g class="bubbles">${Object.entries(PEOPLE).map(([id, { x, y }]) => `<g class="bubble" data-bubble="${id}" transform="translate(${x} ${y - (id === "bo" ? 172 : 178)})"><g><path d="M-62-24a24 24 0 0 1 24-24h76a24 24 0 0 1 24 24v6a24 24 0 0 1-24 24H10L0 22-10 6h-28a24 24 0 0 1-24-24z" fill="#fff"/><text y="-12" text-anchor="middle" font-size="23" fill="#2b1245"></text></g></g>`).join("")}</g>
</svg>`;

export const GRUMP = `<svg viewBox="0 0 150 130"><path d="M31 46Q4 48 8 72q2 15 24 13M119 46q27 2 23 26-2 15-24 13" fill="none" stroke="#2b1245" stroke-width="9"/><path d="M18 14h114c0 10-8 13-7 20 15 11 21 25 18 43-5 31-36 43-68 43S12 108 7 77c-3-18 3-32 18-43 1-7-7-10-7-20z" fill="#f2602a"/><ellipse cx="75" cy="14" rx="57" ry="12" fill="#8c2c08"/><path d="M18 14a57 12 0 0 0 114 0v6a57 12 0 0 1-114 0z" fill="#ff9a63"/><path d="M42 50l22 8M108 50l-22 8" stroke="#2b1245" stroke-width="6" stroke-linecap="round"/><circle cx="55" cy="68" r="7" fill="#2b1245"/><circle cx="95" cy="68" r="7" fill="#2b1245"/><path d="M60 95q15-13 30 0" stroke="#2b1245" stroke-width="5.500" fill="none" stroke-linecap="round"/></svg>`;

// One round of a real circle: everybody's coin goes straight to the jar whose turn it is.
const AT = [[3, 320, 352], [5, 104, 408], [4, 536, 412], [0, 222, 508], [2, 424, 512]];
const PATHS = ["M104 268C130 130 250 110 306 226", "M536 306C520 140 390 110 336 226", "M222 376C210 210 270 150 312 226", "M424 404C440 220 380 150 328 226"];
export const ROUND = `<svg viewBox="0 70 640 500" aria-hidden="true">
  <ellipse cx="320" cy="424" rx="312" ry="140" fill="#c8420f"/><ellipse cx="320" cy="408" rx="312" ry="140" fill="#fff3e2"/>
  <g transform="translate(320 408) scale(1 .449)"><circle r="290" fill="none" stroke="#1f9a5b" stroke-width="32"/>${row(36, (i) => `<circle cx="${290 * Math.cos(i * Math.PI / 18)}" cy="${290 * Math.sin(i * Math.PI / 18)}" r="7" fill="#fff3e2"/>`)}${row(30, (i) => leaf(i * 12, 176, 78, 24, PETALS[i % 3]))}<circle r="160" fill="none" stroke="#2b1245" stroke-width="4"/></g>
  ${AT.map(([kind, x, y]) => { const [id, colours] = KINDS[kind], first = kind === 3; return `<g transform="translate(${x} ${y}) scale(${first ? 1.16 : 1.02})">${body(id, colours, `round-${kind}`, heap(first ? 90 : 0)).replace(FACES.glad, FACES[first ? "won" : "glad"])}</g>`; }).join("")}
  <g fill="none" stroke="#2b1245" stroke-width="3.500" stroke-linecap="round" stroke-dasharray="1 11">${PATHS.map((d) => `<path d="${d}"/>`).join("")}</g>
  ${PATHS.map((d, i) => `<g class="toss" data-toss="${i}">${coin(0, 0, 21)}</g>`).join("")}
</svg>`;
export const TOSSES = PATHS;
