// The comic's drawings: the cans, the masked red one that stands for you, and a picture for each panel.
const INK = `stroke="#111" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"`;
const DOTS = `<defs><pattern id="ink" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><circle cx="3" cy="3" r="1.7" fill="#111"/></pattern></defs>`;

/** A can, 100 wide and 130 tall. you: red, with a mask, so nobody can tell who it is. */
const can = (x, y, { you = false, size = 1, turn = 0, mouth = "" } = {}) => `<g transform="translate(${x} ${y}) rotate(${turn} ${50 * size} ${65 * size}) scale(${size})">
  <path d="M4 18V112C4 128 96 128 96 112V18Z" fill="${you ? "#e4002b" : "#fff"}" ${INK}/>
  <path d="M70 31V122C84 120 96 117 96 112V18C96 24 84 29 70 31Z" fill="url(#ink)" opacity=".5"/>
  ${you ? "" : `<path d="M4 50V86C4 100 96 100 96 86V50C96 64 4 64 4 50Z" fill="#111"/><rect x="26" y="69" width="48" height="14" rx="3" fill="#ffd800"/><rect x="33" y="74" width="34" height="5" fill="#111"/>`}
  <ellipse cx="50" cy="18" rx="46" ry="14" fill="${you ? "#ff8795" : "#e9e6dc"}" ${INK}/><ellipse cx="50" cy="18" rx="33" ry="8" fill="none" stroke="#111" stroke-width="3"/>
  ${you ? `<path d="M4 46C20 60 80 60 96 46V72C88 82 64 84 50 70 36 84 12 82 4 72Z" fill="#111"/><path d="M19 61C27 57 37 61 40 68 32 73 21 71 19 61ZM81 61C73 57 63 61 60 68 68 73 79 71 81 61Z" fill="#fff"/>` : ""}${mouth}</g>`;
const SMILE = `<path d="M38 92Q50 104 62 92" fill="none" ${INK}/>`, SHOUT = `<ellipse cx="50" cy="97" rx="12" ry="10" fill="#111"/><path d="M42 101Q50 95 58 101 50 109 42 101Z" fill="#ff8795"/>`;
const rays = (x, y, color) => Array.from({ length: 14 }, (_, i) => { const a = i / 14 * 6.2832, b = a + .22; return `<path d="M${x} ${y}L${(x + 600 * Math.cos(a)).toFixed(0)} ${(y + 600 * Math.sin(a)).toFixed(0)} ${(x + 600 * Math.cos(b)).toFixed(0)} ${(y + 600 * Math.sin(b)).toFixed(0)}Z" fill="${color}"/>`; }).join("");
const star = (x, y, out, inside, points, fill) => `<path d="M${Array.from({ length: points * 2 }, (_, i) => { const a = i / points * Math.PI, r = i % 2 ? inside : out * (i % 4 ? .86 : 1); return `${(x + r * Math.cos(a)).toFixed(1)} ${(y + r * Math.sin(a)).toFixed(1)}`; }).join("L")}Z" fill="${fill}" ${INK}/>`;
const paint = (box, inside) => `<svg viewBox="${box}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${DOTS}${inside}</svg>`;

export const ART = {
  // You hold up a receipt with a seal on it, and a magnifying glass is looking.
  add: paint("0 0 380 300", `${rays(150, 170, "#ffe76b")}
    <path d="M96 150C40 190 40 270 20 320H240C226 270 226 200 190 150Z" fill="#19a7e0" ${INK}/>
    ${can(80, 104, { you: true, size: 1.3, turn: -4, mouth: SMILE })}
    <path d="M206 200Q246 196 258 160" fill="none" stroke="#111" stroke-width="19" stroke-linecap="round"/><path d="M206 200Q246 196 258 160" fill="none" stroke="#e4002b" stroke-width="9" stroke-linecap="round"/>
    <g transform="rotate(9 290 110)"><path d="M232 34H346V182L332 172 318 182 304 172 290 182 276 172 262 182 248 172 232 182Z" fill="#fff" ${INK}/><path d="M250 60H326M250 80H300" stroke="#111" stroke-width="6" stroke-linecap="round"/><rect x="250" y="98" width="78" height="17" fill="#111"/>${star(312, 148, 31, 23, 10, "#e4002b")}<path d="M300 148L309 157 325 139" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></g>
    <circle cx="257" cy="163" r="15" fill="#fff" ${INK}/>`),
  // A shelf of the same can with blacked-out price tags. One of them is you.
  count: paint("0 0 380 230", `<path d="M0 0H380V230H0Z" fill="url(#ink)" opacity=".13"/>
    ${can(18, 50, { size: .95, turn: -3 })}${can(108, 42, { size: .95 })}${can(198, 38, { you: true, size: .95, turn: 5, mouth: SMILE })}${can(292, 46, { size: .95, turn: 2 })}
    <path d="M-6 170H386V214H-6Z" fill="#e4002b" ${INK}/>${[30, 120, 210, 302].map((x) => `<rect x="${x}" y="180" width="72" height="24" fill="#fff" stroke="#111" stroke-width="4"/><rect x="${x + 12}" y="189" width="48" height="7" fill="#111"/>`).join("")}`),
  // Everybody in a mask, shouting the same thing.
  claim: paint("0 0 380 230", `${rays(190, 240, "#5cc6f0")}
    <path d="M52 16H328V82H216L196 106 190 82H52Z" fill="#fff" ${INK}/><path d="M88 38H196M214 38H292M88 60H150M168 60H270" stroke="#111" stroke-width="9" stroke-linecap="round"/>
    ${can(-10, 128, { you: true, size: .9, turn: -8, mouth: SHOUT })}${can(296, 128, { you: true, size: .9, turn: 8, mouth: SHOUT })}${can(64, 118, { you: true, size: .95, turn: -4, mouth: SHOUT })}${can(220, 118, { you: true, size: .95, turn: 4, mouth: SHOUT })}${can(138, 108, { you: true, size: 1.05, mouth: SHOUT })}`),
  // You, when the answer comes.
  you: paint("-40 -30 200 200", `<path d="M4 60C-30 90-26 140-40 180H150C134 140 134 90 98 60Z" fill="#19a7e0" ${INK}/>${can(0, 12, { you: true, turn: -5, mouth: SHOUT })}`),
};

/** The four things to compare, as small pictures for the tabs. */
export const THINGS = [
  paint("0 0 100 100", can(20, 10, { size: .62 })),
  paint("0 0 100 100", `<rect x="16" y="34" width="68" height="54" rx="5" fill="#fff" ${INK}/><path d="M36 34V20H64V34" fill="none" ${INK}/><path d="M44 46H56V56H66V68H56V78H44V68H34V56H44Z" fill="#e4002b" ${INK}/>`),
  paint("0 0 100 100", `<path d="M22 46V88H78V46" fill="#fff" ${INK}/><path d="M10 52L50 16 90 52" fill="#e4002b" ${INK}/><rect x="42" y="62" width="17" height="26" fill="#111"/>`),
  paint("0 0 100 100", `<path d="M50 48V80Q50 92 61 92 71 92 71 82" fill="none" ${INK}/><path d="M8 54C10 2 90 2 92 54Q82 44 71 54 60 44 50 54 40 44 29 54 18 44 8 54Z" fill="#e4002b" ${INK}/><path d="M50 13V8" ${INK}/>`),
];
