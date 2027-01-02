// The ward from the opening, drawn flat: an X-ray on a light box, and a
// door with a lit sign. All of it is code, with no picture files.

const tube = (d, width, more = "") => `<path d="${d}" stroke="#1f7fb0" stroke-width="${width + 7}" opacity=".35"${more}/><path d="${d}" stroke="#8fe6ff" stroke-width="${width}" opacity=".75"${more}/><path d="${d}" stroke="#eafcff" stroke-width="${width * .3}" opacity=".8"${more}/>`;

function ribs() {
  let back = "", front = "";
  for (let i = 0; i < 9; i++) {
    const y = 150 + i * 23, w = [50, 68, 80, 88, 92, 93, 90, 82, 70][i], drop = 26 + i * 2.6;
    for (const side of [-1, 1]) {
      const x = (n) => 200 + side * n;
      back += tube(`M${x(9)} ${y}C${x(w * .5)} ${y - 20} ${x(w)} ${y - 8} ${x(w)} ${y + drop * .6}`, 4.5);
      const end = i < 6 ? 14 : 40 + (i - 6) * 10;
      front += tube(`M${x(w)} ${y + drop * .6}C${x(w * .96)} ${y + drop + 12} ${x(w * .5)} ${y + drop + 16} ${x(end)} ${y + drop + (i < 6 ? 4 : 15)}`, 6);
    }
  }
  return { back, front };
}

function spine() {
  let all = "";
  for (let y = 48, i = 0; y < 440; y += 19 + i * .35, i++) {
    const w = 9 + i * .55;
    all += `<path d="M${200 - w * 2} ${y + 7}L${200 - w} ${y + 4}M${200 + w * 2} ${y + 7}L${200 + w} ${y + 4}" stroke="#8fe6ff" stroke-width="5" opacity=".55"/><rect x="${200 - w}" y="${y}" width="${w * 2}" height="${14 + i * .3}" rx="4" fill="#bff1ff" opacity=".85"/><rect x="${200 - w + 3}" y="${y + 3}" width="${w * 2 - 6}" height="4" rx="2" fill="#fff" opacity=".7"/>`;
  }
  return all;
}

const { back, front } = ribs();
export const XRAY = `<svg viewBox="0 0 400 500" aria-hidden="true">
<defs>
  <radialGradient id="filmlight" cx=".5" cy=".48" r=".75"><stop stop-color="#1a5f80"/><stop offset=".6" stop-color="#0a2b3f"/><stop offset="1" stop-color="#051824"/></radialGradient>
  <linearGradient id="flesh" x2="0" y2="1"><stop stop-color="#5fc7ee" stop-opacity=".42"/><stop offset="1" stop-color="#2b86b5" stop-opacity=".2"/></linearGradient>
  <radialGradient id="beat"><stop stop-color="#ffd1da"/><stop offset=".35" stop-color="#ff5d7d"/><stop offset="1" stop-color="#ff2f5c" stop-opacity=".55"/></radialGradient>
</defs>
<rect x="8" y="8" width="384" height="484" rx="14" fill="#173342"/><rect x="24" y="24" width="352" height="452" rx="5" fill="url(#filmlight)"/>
<clipPath id="sheet"><rect x="24" y="24" width="352" height="452" rx="5"/></clipPath>
<g clip-path="url(#sheet)" fill="none" stroke-linecap="round">
  <path d="M163 0C168 60 168 84 120 104C70 120 52 140 48 190L30 480H100L104 300C108 380 116 430 112 500H288C284 430 292 380 296 300L300 480H370L352 190C348 140 330 120 280 104C232 84 232 60 237 0Z" fill="url(#flesh)" stroke="#8fe6ff" stroke-opacity=".5" stroke-width="2"/>
  ${back}<g opacity=".2"><path d="M182 168C130 166 120 250 122 330C150 322 180 320 186 300Z" fill="#031018"/><path d="M218 168C270 166 280 250 278 330C250 322 226 320 214 300Z" fill="#031018"/></g>
  ${spine()}
  <path class="heart" d="M214 226c-18-16-44 2-36 32c7 26 30 42 46 50c22-12 42-38 36-62c-6-22-30-32-46-20z" fill="url(#beat)"/>
  ${front}
  ${tube("M194 142C160 126 120 132 92 138", 9)}${tube("M206 142C240 126 280 132 308 138", 9)}
  ${tube("M78 156C66 220 62 290 58 350", 14)}${tube("M322 156C334 220 338 290 342 350", 14)}${tube("M54 372C50 420 46 460 42 500", 9)}${tube("M346 372C350 420 354 460 358 500", 9)}
  <circle cx="80" cy="146" r="17" fill="#c9f4ff" opacity=".85"/><circle cx="320" cy="146" r="17" fill="#c9f4ff" opacity=".85"/><ellipse cx="57" cy="360" rx="14" ry="10" fill="#c9f4ff" opacity=".8"/><ellipse cx="343" cy="360" rx="14" ry="10" fill="#c9f4ff" opacity=".8"/>
  <path class="sweep" d="M24 24H376" stroke="#dff6ff" stroke-width="5" opacity="0"/>
</g>
<text x="42" y="66" fill="#dff6ff" font-size="32" font-weight="700">R</text>
<g class="tag"><path d="M78 396l18-20h240a6 6 0 0 1 6 6v68a6 6 0 0 1-6 6H96l-18-20z" fill="#dff6ff"/><circle cx="98" cy="416" r="7" fill="#0a2b3f"/><text x="222" y="406" text-anchor="middle" fill="#04121a" font-size="25" font-weight="700" class="tag-top"></text><text x="222" y="440" text-anchor="middle" fill="#04121a" font-size="31" font-weight="700" class="tag-what"></text></g>
<path d="M150 0h34v26h-34zM216 0h34v26h-34z" fill="#3c6678"/>
</svg>`;

// Who is behind the glass. Each is a head, shoulders and one thing to know them by.
const head = `<path d="M128 330c4-34 30-44 52-46v-14h40v14c22 2 48 12 52 46z" fill="#05202d"/><ellipse cx="200" cy="244" rx="27" ry="33" fill="#05202d"/>`;
export const VISITORS = {
  lab: head + `<path d="M171 236h58" stroke="#8fe6ff" stroke-width="5"/><circle cx="187" cy="240" r="11" fill="#8fe6ff"/><circle cx="213" cy="240" r="11" fill="#8fe6ff"/>`,
  study: head + `<path d="M148 212l52-20l52 20l-52 20z" fill="#031018"/><path d="M244 214v30" stroke="#8fe6ff" stroke-width="4"/><circle cx="244" cy="248" r="5" fill="#8fe6ff"/>`,
  company: head + `<path d="M160 222h80" stroke="#031018" stroke-width="9" stroke-linecap="round"/><path d="M174 220v-34h52v34z" fill="#031018"/><path d="M174 212h52" stroke="#8fe6ff" stroke-width="5"/><circle cx="213" cy="242" r="10" fill="none" stroke="#8fe6ff" stroke-width="4"/>`,
  inspector: head + `<path d="M166 222c0-30 68-30 68 0z" fill="#031018"/><path d="M166 222h74" stroke="#8fe6ff" stroke-width="5" stroke-linecap="round"/><path d="M200 300l5 9 10 1-7 7 2 10-10-5-10 5 2-10-7-7 10-1z" fill="#8fe6ff"/>`,
};

export const DOOR = `<svg viewBox="0 0 400 500" aria-hidden="true">
<defs><clipPath id="glass"><circle cx="200" cy="250" r="56"/></clipPath><radialGradient id="glow"><stop stop-color="var(--lamp)" stop-opacity=".75"/><stop offset="1" stop-color="var(--lamp)" stop-opacity="0"/></radialGradient></defs>
<ellipse class="glow" cx="200" cy="90" rx="250" ry="190" fill="url(#glow)"/>
<path d="M78 500V160H322V500" fill="#04121a"/><path d="M78 500V160H322V500" fill="var(--lamp)" opacity=".22"/>
<path d="M94 500V176H306V500Z" fill="#1d4150"/><path d="M94 500V176H306V500Z" fill="var(--lamp)" opacity=".3"/>
<path d="M110 440H290V494H110Z" fill="var(--lamp)" opacity=".5"/>
<circle cx="200" cy="250" r="66" fill="#bfe3ee"/><circle cx="200" cy="250" r="66" fill="var(--lamp)" opacity=".35"/><circle cx="200" cy="250" r="56" fill="#1f86a8"/>
<g clip-path="url(#glass)"><g class="visitor"></g><path d="M150 300L232 190L250 196L166 312z" fill="#fff" opacity=".13"/></g>
<rect x="276" y="326" width="11" height="74" rx="5.5" fill="#dff6ff"/>
<rect x="46" y="28" width="308" height="112" rx="10" fill="#0a1c26"/><rect x="58" y="40" width="284" height="88" rx="4" class="lamp"/>
<text x="200" y="110" text-anchor="middle" font-size="72" font-weight="700" class="sign"></text>
</svg>`;

// Three films on a rail: a code where the name would be, and what each person said. One changes their mind.
const film = ([code, lamp], i) => `<g transform="translate(${18 + i * 196} ${[44, 62, 40][i]}) rotate(${[-2.2, 1.6, -1][i]} 94 0)">${XRAY
  .replace("<svg ", '<svg width="188" height="235" ').replace('class="tag-top"></text>', 'class="tag-top">Code</text>').replace('class="tag-what"></text>', `class="tag-what">${code}</text>`)
  .replaceAll(/(id="|url\(#)(filmlight|flesh|beat|sheet)/g, `$1film-${i}-$2`).replace("M150 0h34v26h-34zM216 0h34v26h-34z", "M146-26h42v56h-42zM212-26h42v56h-42z")}
  <g class="said ${lamp}" transform="translate(94 282)"><rect x="-62" y="-26" width="124" height="52" rx="8" fill="#04121a"/><g class="yes"><rect x="-55" y="-19" width="110" height="38" rx="4" fill="#6bf5ae"/><text y="10" text-anchor="middle">YES</text></g><g class="no"><rect x="-55" y="-19" width="110" height="38" rx="4" fill="#ff7a6b"/><text y="10" text-anchor="middle">NO</text></g></g></g>`;
export const FILMS = `<svg viewBox="0 0 616 382" aria-hidden="true"><path d="M0 22h616v20H0z" fill="#04121a"/>${[["K7F 2QX", "says-yes"], ["9TB 4MH", "changes"], ["W3D 8PC", "says-yes"]].map(film).join("")}</svg>`;
