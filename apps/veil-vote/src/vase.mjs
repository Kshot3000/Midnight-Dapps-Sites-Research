// The vase painting: four friends around an urn, black on terracotta with
// scratched lines, as on the pot in the opening.
const INK = "#1b1210", CLAY = "#d4622f", CREAM = "#f6e8d4";

// Feet at 0,0 and facing right. `extra` is what each one is known by.
const person = (extra, folds) => `
<path d="M-20 0h20l-3-9h-10zM2 0h26q0-7-16-10H4z" fill="${INK}"/>
<path d="M-9-148L-30-122L-14-98" stroke="${INK}" stroke-width="11" fill="none" stroke-linejoin="round" stroke-linecap="round"/>
<path d="M-25-9L-17-104Q-20-158 2-162Q21-160 18-104L30-9Z" fill="${INK}"/>
<path d="${folds}" stroke="${CLAY}" stroke-width="2.4" fill="none"/><path d="M-17-106H18" stroke="${CREAM}" stroke-width="4"/><path d="M-25-17L30-17" stroke="${CREAM}" stroke-width="2.4" stroke-dasharray="4 4"/>
<path d="M-5-170h13v14h-13z" fill="${INK}"/><path d="M-15-190a19 19 0 0 1 37-7l3 9 6 8-7 3q1 13-12 13-27 0-27-26z" fill="${INK}"/>
<path d="M10-190q5-5 10 0-5 4-10 0z" fill="${CREAM}"/><circle cx="15" cy="-190" r="1.9" fill="${INK}"/><path d="M14-176h9" stroke="${CREAM}" stroke-width="2"/>${extra}
<g class="arm"><path d="M6-146L36-132L56-164" stroke="${INK}" stroke-width="11" fill="none" stroke-linejoin="round" stroke-linecap="round"/><circle class="held" cx="59" cy="-177" r="14" fill="#9c4420"/><ellipse class="held" cx="55" cy="-183" rx="4" ry="3" fill="#fff" opacity=".4"/></g>`;

const PEOPLE = {
  Ada: person(`<circle cx="-22" cy="-198" r="10" fill="${INK}"/><path d="M-15-199Q2-213 20-200" stroke="${CREAM}" stroke-width="3.400" fill="none"/>`, "M-12-98L-18-20M-2-98V-20M9-98L17-20"),
  Ben: person(`<path d="M8-170q10 20 17 1l-2-8h-13z" fill="${INK}"/><path d="M-15-200q-7 9-5 24" stroke="${INK}" stroke-width="8" fill="none"/><path d="M-14-201l34-5" stroke="${CLAY}" stroke-width="3"/>`, "M-14-90L16-60M-16-70L20-34M-18-48L10-20"),
  Cleo: person(`<path d="M-14-202q-16 18-10 52" stroke="${INK}" stroke-width="11" fill="none" stroke-linecap="round"/><path d="M-15-203q17-17 35-2" stroke="${CREAM}" stroke-width="3" fill="none" stroke-dasharray="5 3"/>`, "M-10-98Q-4-58-16-20M2-98Q8-58 2-20M12-98Q20-58 18-20"),
  Dev: person(`<path d="M-26-204Q2-232 30-204Z" fill="${INK}"/><path d="M-32-203h68" stroke="${INK}" stroke-width="6" stroke-linecap="round"/><path d="M-20-206h44" stroke="${CREAM}" stroke-width="2.400"/>`, "M-15-96L18-96M-17-76L20-76M-19-56L23-56M-21-36L26-36"),
};
// Where each stands, wide and narrow. Past the urn they face left.
export const PLACES = { Ada: [105, 264], Ben: [275, 336], Cleo: [725, 664], Dev: [895, 736] };

const keys = Array.from({ length: 11 }, (_, i) => `M${370 + i * 24} 209h18v-14h-11v8h5`).join("");
const rays = Array.from({ length: 22 }, (_, i) => `M${370 + i * 12} 346l5-24 5 24z`).join("");
const BODY = "M460 114C466 150 462 166 440 184C392 216 372 254 378 296C386 358 446 402 470 444H530C554 402 614 358 622 296C628 254 608 216 560 184C538 166 534 150 540 114Z";
const small = (name, x) => `<g transform="translate(${x} 318) scale(.46)">${PEOPLE[name]}<circle cx="58" cy="-176" r="11" fill="${CREAM}"/></g>`;

export const pebble = (fill, more = "") => `<circle r="15" fill="${fill}"/>${more}<ellipse cx="-5" cy="-6" rx="5" ry="3.400" fill="#fff" opacity=".45" transform="rotate(-32 -5 -6)"/>`;
export const LOOK = {
  clay: pebble("#9c4420"),
  0: pebble(CREAM),
  1: pebble(INK),
  2: pebble(CREAM, `<path d="M0-15a15 15 0 0 1 0 30z" fill="${INK}"/>`),
};

export const VASE = `<svg viewBox="0 10 1000 590" aria-hidden="true">
<defs><clipPath id="body"><path d="${BODY}"/></clipPath><linearGradient id="shine"><stop offset=".08" stop-color="#000" stop-opacity=".35"/><stop offset=".3" stop-color="#fff" stop-opacity=".26"/><stop offset=".42" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".38"/></linearGradient></defs>
<ellipse cx="530" cy="474" rx="130" ry="13" fill="#a8461c" opacity=".55"/>
${Object.entries(PEOPLE).map(([name, art]) => `<g class="friend" data-name="${name}"><g class="body">${art}</g><text y="26" text-anchor="middle">${name}</text></g>`).join("")}
<ellipse cx="500" cy="106" rx="58" ry="9" fill="#3a2219"/>
<g class="pebbles"></g>
<g class="urn"><path d="M458 134C400 120 372 166 398 232M542 134C600 120 628 166 602 232" stroke="${INK}" stroke-width="14" fill="none" stroke-linecap="round"/>
<path d="${BODY}" fill="${INK}"/><g clip-path="url(#body)"><path d="M360 188h280v158H360z" fill="${CLAY}"/><path d="M360 188h280M360 215h280M360 322h280M360 346h280" stroke="${INK}" stroke-width="3.400"/><path d="${keys}" stroke="${INK}" stroke-width="3.400" fill="none"/><path d="${rays}" fill="${INK}"/>${small("Ada", 408)}${small("Ben", 466)}${small("Cleo", 524)}${small("Dev", 582)}<path d="M360 100h280v350H360z" fill="url(#shine)"/></g>
<path d="M442 106a58 9 0 0 0 116 0q4 14-10 17h-96q-14-3-10-17z" fill="${INK}"/><path d="M446 110a54 8 0 0 0 108 0" stroke="#fff" stroke-opacity=".3" stroke-width="2.400" fill="none"/>
<path d="M472 444h56l22 20q0 10-6 10h-88q-6 0-6-10z" fill="${INK}"/></g>
<path d="M-1500 508h4000v120H-1500z" fill="#a8461c"/><path d="M-1500 508h4000" stroke="${INK}" stroke-width="5"/>
<g class="tally"><text x="256" y="588">Yes <tspan class="yes"></tspan></text><text x="500" y="588" text-anchor="middle" class="neither"></text><text x="744" y="588" text-anchor="end"><tspan class="no"></tspan> No</text></g>
</svg>`;

// The inside of a drinking cup, where painters put one scene in a circle.
const around = Array.from({ length: 32 }, (_, i) => `<g transform="rotate(${i * 11.25}) translate(-20.9 -232) scale(1.307 1.15)"><path d="M0 28.500h26.500V6h-17v13h8v-5M26 28.500h6"/></g>`).join("");
const voter = (name, x, flip) => `<g transform="translate(${x} 112) scale(${flip ? -.84 : .84} .84)">${PEOPLE[name]}</g>`;
export const CUP = `<svg viewBox="-322 -250 644 500" aria-hidden="true">
<defs><clipPath id="cup-in"><circle r="184"/></clipPath></defs>
<path d="M-222-74C-338-132-338 22-226 30M222-74C338-132 338 22 226 30" stroke="${CLAY}" stroke-width="19" fill="none" stroke-linecap="round"/>
<circle r="238" fill="${CLAY}"/><g stroke="${INK}" stroke-width="3.600" fill="none">${around}</g><circle r="191" fill="${INK}"/><circle r="184" fill="${CLAY}"/>
<g clip-path="url(#cup-in)"><path d="M-200 112h400v100h-400z" fill="${INK}"/><path d="M-200 122h400" stroke="${CREAM}" stroke-width="2.400"/>${Array.from({ length: 13 }, (_, i) => `<path d="M${-138 + i * 23} 190l-9-54a9 9 0 0 1 18 0z" fill="${i % 2 ? CREAM : CLAY}"/>`).join("")}
${voter("Ben", -104)}${voter("Cleo", 104, true)}
<g class="drop"><circle cy="-62" r="12" fill="#7d3214"/><ellipse cx="-3" cy="-67" rx="4" ry="2.600" fill="#fff" opacity=".45"/></g>
<g transform="translate(0 112) scale(.4) translate(-500 -474)"><path d="M458 134C400 120 372 166 398 232M542 134C600 120 628 166 602 232" stroke="${INK}" stroke-width="16" fill="none" stroke-linecap="round"/><path d="${BODY}" fill="${INK}"/><path d="M442 106h116q4 14-10 17h-96q-14-3-10-17zM472 444h56l22 20v10h-100v-10z" fill="${INK}"/><path d="M381 250h238M379 300h242" stroke="${CREAM}" stroke-width="7"/><path d="M392 290l18-30 18 30 18-30 18 30 18-30 18 30 18-30 18 30 18-30 18 30 18-30 18 30" stroke="${CLAY}" stroke-width="7" fill="none"/></g></g>
</svg>`;
