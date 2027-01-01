// The adding machine, the stamps on the envelopes and the stacks of coins. All drawn here, no picture files.

const row = (count, make) => Array.from({ length: count }, (_, index) => make(index)).join("");
const key = (x, y, w, h, face, side, mark = "", ink = "#1d2b23") => `<g class="key"><rect x="${x - w / 2}" y="${y - h / 2 + 5}" width="${w}" height="${h}" rx="${Math.min(w, h) * .42}" fill="${side}"/><rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" rx="${Math.min(w, h) * .42}" fill="${face}"/><ellipse cx="${x}" cy="${y - h * .2}" rx="${w * .3}" ry="${h * .13}" fill="#fff" opacity=".28"/><text x="${x}" y="${y + 7}" text-anchor="middle" font-size="19" font-weight="700" fill="${ink}">${mark}</text></g>`;
const LABELS = [["7", "8", "9", "+"], ["4", "5", "6", "−"], ["1", "2", "3", "÷"], ["0", ".", "%", "="]];

/** Keys get wider toward you, which is all the perspective it needs. */
const keys = row(4, (line) => {
  const spread = 50 + line * 2.6, y = 170 + line * 35, left = 250 - spread * 2.2;
  return row(4, (place) => key(left + place * spread, y, 36 + line * 1.5, 24 + line, place === 3 ? "#3f8f62" : "#fff8e6", place === 3 ? "#1b4a31" : "#c9b98f", LABELS[line][place], place === 3 ? "#fff" : undefined));
});

export const MACHINE = `<svg viewBox="0 0 520 350" role="presentation">
  <defs>
    <linearGradient id="m-body" x2="0" y2="1"><stop stop-color="#fffbea"/><stop offset=".55" stop-color="#f5ecce"/><stop offset="1" stop-color="#dccd9f"/></linearGradient>
    <linearGradient id="m-lip" x2="0" y2="1"><stop stop-color="#e6d8ae"/><stop offset="1" stop-color="#a8966a"/></linearGradient>
    <linearGradient id="m-roll" x2="0" y2="1"><stop stop-color="#8d9a92"/><stop offset=".35" stop-color="#f4f7f5"/><stop offset="1" stop-color="#56645c"/></linearGradient>
    <linearGradient id="m-red" x2="0" y2="1"><stop stop-color="#f0584b"/><stop offset="1" stop-color="#c32a20"/></linearGradient>
    <radialGradient id="m-shade"><stop stop-color="#000" stop-opacity=".55"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
  </defs>
  <ellipse cx="260" cy="326" rx="262" ry="24" fill="url(#m-shade)"/>
  <g class="lever"><path d="M462 190 L486 78" stroke="#9aa69f" stroke-width="9" stroke-linecap="round"/><path d="M464 186 L486 82" stroke="#eef3f0" stroke-width="3" stroke-linecap="round"/><rect x="467" y="48" width="42" height="36" rx="14" fill="url(#m-red)" transform="rotate(12 488 66)"/></g>
  <path d="M84 30h20v34H84zM416 30h20v34h-20z" fill="#1f4835"/><path d="M84 30h20v5H84zM416 30h20v5h-20z" fill="#3f7a5a"/>
  <rect x="70" y="34" width="14" height="20" rx="4" fill="url(#m-roll)"/><rect x="436" y="34" width="14" height="20" rx="4" fill="url(#m-roll)"/>
  <path d="M92 52h336c12 0 19 6 22 17l46 220c3 14-5 23-18 23H42c-13 0-21-9-18-23L70 69c3-11 10-17 22-17z" fill="url(#m-body)"/>
  <path d="M25 284c-4 17 4 46 20 46h430c16 0 24-29 20-46-1 10-7 16-17 16H42c-10 0-16-6-17-16z" fill="url(#m-lip)"/>
  <path d="M92 52h336c12 0 19 6 22 17l1 5c-3-9-10-14-21-14H90c-11 0-18 5-21 14l1-5c3-11 10-17 22-17z" fill="#fff"/>
  <rect x="120" y="62" width="280" height="10" rx="5" fill="#0c1f16"/><rect x="120" y="70" width="280" height="2" rx="1" fill="#3f7a5a"/>
  <g transform="translate(0 2)"><path d="M112 82h296l7 50H105z" fill="#1f4835"/><path d="M118 87h284l6 40H112z" fill="#06100b"/><path d="M118 87h284l1.500 9H117z" fill="#fff" opacity=".07"/>
  <text id="m-label" x="124" y="103" font-size="12.500" fill="#e9bd72" opacity=".75"></text>
  <text id="m-digits" x="394" y="121" text-anchor="end" font-size="26" font-weight="700" fill="#ffcf7d"></text></g>
  <path d="M104 146h312c8 0 12 4 14 11l25 118c2 9-3 15-12 15H77c-9 0-14-6-12-15l25-118c2-7 6-11 14-11z" fill="#1f4835"/><path d="M104 146h312c8 0 12 4 14 11l.6 3c-2-6-7-9-14-9H103c-7 0-12 3-14 9l.6-3c2-7 6-11 14-11z" fill="#3f7a5a"/>
  <g transform="translate(-6 0)">${keys}</g>
  <g class="total-key"><path d="M364 163h40l20 118h-46z" fill="#7d1710"/><path d="M364 156h40l20 118h-46z" fill="url(#m-red)"/><path d="M369 161h30l3 16h-31z" fill="#fff" opacity=".25"/></g>
</svg>`;

// ---- A stamp for every envelope ------------------------------------------------------------

const INKS = [["#c8402f", "#f6c9a8"], ["#1f5f8b", "#f2d48f"], ["#2f6b47", "#f0b8a0"], ["#7a3b69", "#f3d9b0"], ["#b9711a", "#cfe3da"], ["#2b3a67", "#f08a6c"], ["#0f6b6b", "#f7e3a1"], ["#8c2f39", "#b9d3c2"]];
const MOTIFS = [
  (a) => row(5, (i) => `<circle cx="20" cy="25" r="${18 - i * 4}" fill="${i % 2 ? a : "none"}" stroke="${a}" stroke-width="1.500"/>`),
  (a) => row(12, (i) => `<path d="M20 25L17 5h6z" fill="${a}" transform="rotate(${i * 30} 20 25)"/>`),
  (a) => row(5, (i) => `<path d="M4 ${14 + i * 7}q4-6 8 0t8 0 8 0 8 0" fill="none" stroke="${a}" stroke-width="3"/>`),
  (a) => `<path d="M4 44L16 16l7 15 5-9 8 22z" fill="${a}"/><circle cx="29" cy="12" r="5" fill="${a}"/>`,
  (a) => row(9, (i) => `<path d="M${8 + (i % 3) * 12} ${7 + Math.floor(i / 3) * 12}l6 6-6 6-6-6z" fill="${a}" opacity="${i % 2 ? .55 : 1}"/>`),
  (a) => `<path d="M20 44V18" stroke="${a}" stroke-width="2.500"/>${row(4, (i) => `<path d="M20 ${41 - i * 7}q-12-1-13-11 11 0 13 11zM20 ${41 - i * 7}q12-1 13-11-11 0-13 11z" fill="${a}"/>`)}`,
  (a) => `<path d="M20 5l4.600 13.600L39 19 27.500 27.500 31.500 42 20 33.500 8.500 42l4-14.500L1 19l14.400-.400z" fill="${a}" transform="translate(2 3) scale(.9)"/>`,
  (a) => row(6, (i) => `<path d="M${2 + i * 7} 46V${36 - ((i * 5) % 4) * 8}h5v30z" fill="${a}"/>`),
];
const EDGE = row(7, (i) => `<circle cx="${i * 8}" cy="0" r="2"/><circle cx="${i * 8}" cy="58" r="2"/>`) + row(8, (i) => `<circle cx="0" cy="${1 + i * 8}" r="2"/><circle cx="48" cy="${1 + i * 8}" r="2"/>`);

/** The same seal gives the same stamp on every screen, like the envelope's name. */
export function postage(sealedPay) {
  const pick = (shift, from) => from[Number((sealedPay >> shift) % BigInt(from.length))];
  const [ground, art] = pick(12n, INKS);
  return `<svg class="postage" viewBox="0 0 48 58" aria-hidden="true"><path d="M0 0h48v58H0z" fill="#fffdf4"/><g transform="translate(4 4)"><path d="M0 0h40v50H0z" fill="${ground}"/>${pick(18n, MOTIFS)(art)}</g><g class="holes">${EDGE}</g></svg>`;
}

// ---- Two stacks of coins -----------------------------------------------------------------------

/** How many coins each amount gets, with at most 30 in the taller stack. */
export function stacks(pay, average) {
  const each = Math.max(average / 16, pay / 30, 1);
  return { each, coins: [pay, average].map((amount) => Math.max(1, Math.round(amount / each))) };
}
export function coinStack(count, mine) {
  const rise = 13, height = count * rise + 44;
  const [edge, dark, face, ink] = mine ? ["#e2574b", "#8f1d16", "#f58a7d", "#a3251c"] : ["#e0a63f", "#8a5c12", "#f9d98c", "#b37a1e"];
  const lean = (index) => Math.round(Math.sin(index * 2.300) * 30) / 10;
  return `<svg viewBox="0 0 180 ${height}" aria-hidden="true" style="--coins: ${count}">${row(count, (i) => {
    const y = height - 26 - i * rise, x = 90 + lean(i);
    return `<g class="coin" style="--i: ${i}"><path d="M${x - 78} ${y - rise}v${rise}a78 18 0 0 0 156 0v-${rise}z" fill="${edge}"/><path d="M${x - 78} ${y - rise}v${rise}a78 18 0 0 0 156 0v-${rise}" fill="none" stroke="${dark}" stroke-width="1.500"/>${row(13, (n) => { const turn = Math.PI * (n + 1) / 14, at = x - Math.cos(turn) * 78, drop = Math.sin(turn) * 18; return `<path d="M${at.toFixed(1)} ${(y - rise + drop + 2).toFixed(1)}v${rise - 3}" stroke="${dark}" stroke-width="1.500" opacity=".45"/>`; })}<ellipse cx="${x}" cy="${y - rise}" rx="78" ry="18" fill="${face}" stroke="${dark}" stroke-width="1.500"/>${i === count - 1 ? `<ellipse cx="${x}" cy="${y - rise}" rx="60" ry="12.500" fill="none" stroke="${ink}" stroke-width="2"/><path d="M${x - 24} ${y - rise}h48M${x} ${y - rise - 6}v12" stroke="${ink}" stroke-width="4"/>` : ""}</g>`;
  })}</svg>`;
}
