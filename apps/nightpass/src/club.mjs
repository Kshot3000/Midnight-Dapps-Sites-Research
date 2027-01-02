// The pass, the two doors and the crowd behind them. All drawn here, no picture files.
const row = (count, make) => Array.from({ length: count }, (_, index) => make(index)).join("");

export const PASS = `<div class="foil-card"><b>Night<br>Pass</b><svg viewBox="0 0 100 100"><path d="M64 10.500A42 42 0 1 0 64 89.500 47 47 0 0 1 64 10.500z" fill="#0d0d12"/><path d="M76 33l3.200 9.300 9.800.200-7.800 6 2.800 9.400-8-5.600-8 5.600 2.800-9.400-7.800-6 9.800-.200z" fill="#0d0d12"/></svg><div class="who"><svg viewBox="0 0 40 46"><path d="M0 0h40v46H0z" fill="#0d0d12"/><circle cx="20" cy="17" r="8" fill="#dfe3ee"/><path d="M6 42a14 14 0 0 1 28 0z" fill="#dfe3ee"/><path d="M9 14h22v6H9z" fill="#0d0d12"/></svg><i></i></div><p class="until"></p></div>`;

const person = (x, y, size, arms, delay) => `<g class="dancer" style="--d: ${delay}s" transform="translate(${x} ${y}) scale(${size})"><g><circle cx="0" cy="-58" r="11"/><path d="M-15-43h30l4 58h-38z"/><path d="${arms ? "M-13-40L-29-74l7-3 16 32zM13-40l12-38 7 2-10 41z" : "M-13-40L-30-62l16-20 5 5-12 16 14 16zM13-40l20 18-6 5L9-31z"}"/></g></g>`;
export const CROWD = `<svg class="crowd" viewBox="0 0 200 320" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><g class="beams">${row(5, (i) => `<path d="M${100 + (i - 2) * 6} -10L${(i - 2) * 92 + 60} 330h80z" fill="${["#8be9ff", "#ff9fe3", "#ffd88a", "#9ff5c4", "#b9a6ff"][i]}" opacity=".5"/>`)}</g><circle class="ball" cx="100" cy="46" r="21" fill="#fff"/><g stroke="#8b87b8" stroke-width="1.200" fill="none"><path d="M100 0v25M79 46h42M82 36h36M82 56h36M100 25v42M90 27q-8 19 0 38M110 27q8 19 0 38"/></g><g fill="#160f2b" opacity=".75">${row(5, (i) => person(18 + i * 41, 262, .95, i % 2, -i * .17))}</g><g fill="#0a0714">${row(4, (i) => person(28 + i * 50, 322, 1.3, i % 2 === 0, -i * .23))}</g></svg>`;

/** A pattern for a code, so two codes can be compared at a glance. */
export function glyph(hex) {
  const bits = BigInt(`0x${hex.slice(0, 10)}`);
  return `<svg viewBox="0 0 50 50" aria-hidden="true">${row(15, (i) => {
    if (!((bits >> BigInt(i)) & 1n)) return "";
    const column = i % 3, y = Math.floor(i / 3) * 10;
    return [column, 4 - column].map((x) => `<path d="M${x * 10} ${y}h10.300v10.300h-10.300z"/>`).join("");
  })}</svg>`;
}

/** Markup for one door. The fake one is made of cardboard. */
export const door = (sign, fake) => `
  <p class="sign">${sign}</p>
  <div class="frame-in"><div class="inside">${CROWD}</div><div class="leaf left"></div><div class="leaf right"></div><span class="lamp"></span></div>
  <div class="codes" aria-hidden="true"><p class="asks"><span>${fake ? "Its copied question" : "Its question"}</span><i></i></p><p class="gets"><span>Your answer</span><i></i></p></div>
  <button type="button" class="button ${fake ? "" : "primary"}" disabled aria-label="Show your pass at ${sign}">Show my pass</button>`;

// A line of people at the door of a party. Drawn once and repeated, because to the door they're all alike.
const guest = (x, front) => `<g transform="translate(${x} 318)"><g class="guest${front ? " first" : ""}"><path class="leg" d="M-9-84L-15-4h21"/><path class="leg other" d="M9-84L13-4h21"/><path d="M-31-76Q-34-196 0-198 34-196 31-76z" fill="#0d0d12" stroke="none"/><circle cy="-228" r="25" fill="#0d0d12" stroke="none"/><path d="M8-168L40-132 62-150"/><rect x="50" y="-188" width="30" height="45" rx="5" fill="url(#queue-foil)" stroke="#0d0d12" stroke-width="3" transform="rotate(9 65 -166)"/></g></g>`;
export const QUEUE = `<svg viewBox="0 0 1526 330" preserveAspectRatio="xMaxYMax slice" aria-hidden="true"><defs><linearGradient id="queue-foil" x2="1" y2="1"><stop stop-color="#8be9ff"/><stop offset=".24" stop-color="#b9a6ff"/><stop offset=".46" stop-color="#ff9fe3"/><stop offset=".68" stop-color="#ffd88a"/><stop offset=".86" stop-color="#9ff5c4"/><stop offset="1" stop-color="#8be9ff"/></linearGradient></defs>
  <path d="M1330 8h196v322h-196z" fill="#0d0d12"/><path d="M1364 52h124v268h-124z" fill="url(#queue-foil)"/><path d="M1364 320h124l34 10h-226z" fill="url(#queue-foil)"/><text x="1426" y="40" text-anchor="middle">Guest list</text>
  <g class="line" stroke="#0d0d12" stroke-width="17" stroke-linejoin="round" stroke-linecap="round" fill="none">${row(12, (i) => guest(1290 - i * 130, !i))}</g><path d="M0 325h1600" stroke="#0d0d12" stroke-width="10"/></svg>`;
