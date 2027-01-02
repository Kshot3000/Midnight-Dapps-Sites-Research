// The share cards: what each one says, its colors and its drawing.
// A | in a headline starts a new line.
// `art` is SVG drawn on the full 1200 × 630 card, behind the words on the left.
const people = (x, y, size, fill) => `<g fill="${fill}"><circle cx="${x}" cy="${y - size * .62}" r="${size * .36}"/><path d="M${x - size * .62} ${y + size * .6}a${size * .62} ${size * .72} 0 0 1 ${size * 1.24} 0z"/></g>`;
const tick = (x, y, size, color, width = size * .24) => `<path d="M${x - size * .5} ${y}l${size * .35} ${size * .36}l${size * .65} ${-size * .75}" fill="none" stroke="${color}" stroke-width="${width}"/>`;
const ring = (count, each) => Array.from({ length: count }, (_, i) => each((i / count) * Math.PI * 2 - Math.PI / 2, i)).join("");
const rows = (list, each) => list.map(each).join("");

// Small repeatable jitter, so a card redraws the same way every time.
const noise = (seed) => { const v = Math.sin(seed * 127.1) * 43758.5453; return v - Math.floor(v); };

const phase = (x, y, r, i, light, dark) => {
  const sweep = [-1, -.5, 0, .5, 1, .5, 0, -.5][i % 8];
  const side = i % 8 < 5 ? 1 : 0;
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="${dark}"/><path d="M${x} ${y - r}A${r} ${r} 0 0 ${side} ${x} ${y + r}A${Math.max(.01, Math.abs(sweep) * r)} ${r} 0 0 ${(sweep > 0) === Boolean(side) ? side : 1 - side} ${x} ${y - r}" fill="${light}"/>`;
};

const key = (x, y, color, teeth) => `<g transform="translate(${x} ${y})" fill="${color}"><path fill-rule="evenodd" d="M0 0a78 78 0 1 1 0 .1zM44 0a34 34 0 1 0 0-.1z"/><path d="M150 -20H470V20${teeth}H150z"/></g>`;

export const cards = {
  hub: {
    name: "Midnight Dapps", bg: "#1a1d47", ink: "#f3f4ff", size: 104,
    headline: "Prove the fact.|Keep the|details.",
    line: "Open-source apps and tools for Midnight, by kshot.",
    alt: "Prove the fact. Keep the details. A record with its answers showing and its private lines blacked out.",
    art: `<g transform="translate(700 92)"><rect width="440" height="230" fill="#e4e8fb"/><rect y="230" width="440" height="216" fill="#0d0f29"/>
      <g font-size="30" fill="#1a1d47"><text x="34" y="62" font-weight="800">Who won the auction?</text><text x="34" y="128">Winning price</text><text x="406" y="128" text-anchor="end" font-weight="800">92</text><text x="34" y="190">Bids received</text><text x="406" y="190" text-anchor="end" font-weight="800">2</text></g>
      <g font-size="30" fill="#b9c0ec"><text x="34" y="302">Losing bid</text><text x="34" y="386">Reserve</text></g><rect x="246" y="272" width="160" height="42" fill="#ffc24d"/><rect x="246" y="356" width="160" height="42" fill="#ffc24d"/></g>`,
  },
  showcase: {
    name: "Midnight Dapps showcase", bg: "#050916", ink: "#eef0fb", size: 88,
    headline: "Six private|apps, tested|on Midnight.",
    line: "Testnet runs you can look up.",
    photo: { file: "scripts/share-cards/showcase.webp", left: 590, width: 630, fade: 591 },
    alt: "Six private apps, tested on Midnight. Pictures of a ballot box, a masked crowd, an adding machine, stacked cans, an apartment house and a moon with keys in it.",
  },
  "android-prover": {
    name: "Midnight Prover for Android", bg: "#d9f25a", ink: "#1c0a3d", size: 104,
    headline: "Your phone|can prove it.",
    line: "A Midnight mainnet proof, made on a phone.",
    photo: { file: "scripts/share-cards/android-prover.webp", left: 620, width: 580, fade: 621 },
    alt: "Your phone can prove it. A phone in clear purple plastic shows 1.6 seconds, confirmed in mainnet block 3,754,184.",
  },
  "field-notes": {
    name: "Midnight Dapps field notes", bg: "#e6ebf7", ink: "#0d1330", size: 96,
    headline: "What|testnet|taught us.",
    line: "Notes for people building on Midnight.",
    alt: "What testnet taught us. Eight bars, from a BLAKE2b hash down to transientHash, for how much work each kind of check adds to a proof.",
    art: `<g fill="#0d1330" font-size="28">${rows([[500, "BLAKE2b hash"], [174, "Ed25519 signature"], [87, "ECDSA signature"], [9, "keccak256"], [5, "Merkle path"], [4, "SHA-256"], [3, "Schnorr signature"], [2, "transientHash"]], ([w, name], i) => `<rect x="700" y="${84 + i * 60}" width="${w}" height="36"${i ? "" : ' fill="#ff6b2c"'}/><text x="${i ? 714 + w : 714}" y="${112 + i * 60}">${name}</text>`)}</g>`,
  },
  ideas: {
    name: "Midnight Ideas", bg: "#f2efe6", ink: "#1a1d47", size: 92,
    headline: "What should we build on Midnight?",
    line: "Try early ideas in your browser.",
    alt: "What should we build on Midnight? A grid of moons in every phase.",
    art: Array.from({ length: 16 }, (_, i) => phase(736 + (i % 4) * 126, 126 + Math.floor(i / 4) * 126, 50, i, ["#ffc24d", "#ff6b4a", "#4b5bff", "#12b886"][(i + Math.floor(i / 4)) % 4], "#1a1d47")).join(""),
  },
  nightpass: {
    name: "NightPass", bg: "#6d1630", ink: "#fff3e0", size: 104,
    headline: "Show|the pass.|Not yourself.",
    line: "Run a guest list that never learns who came.",
    alt: "Show the pass. Not yourself. An open passport with the photo and name blacked out and a stamp that says valid.",
    art: `<g transform="rotate(7 930 320)"><rect x="716" y="62" width="420" height="250" rx="16" fill="#f6dfb4"/><rect x="716" y="312" width="420" height="270" rx="16" fill="#fff3e0"/><path d="M716 312h420" stroke="#c9a667" stroke-width="4"/>
      <g fill="none" stroke="#dcb870" stroke-width="3">${[30, 54, 78, 102].map((r) => `<circle cx="926" cy="187" r="${r}"/>`).join("")}</g>
      <rect x="748" y="346" width="130" height="164" fill="#17080d"/><rect x="906" y="354" width="196" height="28" fill="#17080d"/><rect x="906" y="404" width="140" height="28" fill="#17080d"/><rect x="906" y="454" width="170" height="28" fill="#17080d"/><text x="748" y="556" font-size="26" letter-spacing="3" fill="#6d1630">P&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;</text></g>
      <g transform="rotate(-14 1040 212)"><rect x="912" y="156" width="256" height="106" rx="12" fill="#fff3e0" stroke="#0a7d5a" stroke-width="9"/><text x="1040" y="230" text-anchor="middle" font-size="58" font-weight="900" fill="#0a7d5a">VALID</text></g>`,
  },
  veilvote: {
    name: "VeilVote", bg: "#ff6a3d", ink: "#26100a", size: 104,
    headline: "Secret votes.|Public|count.",
    line: "Ask your friends. Only the total ever comes out.",
    alt: "Secret votes. Public count. A sealed ballot dropping into a ballot box.",
    art: `<g transform="rotate(-6 930 180)"><rect x="806" y="44" width="250" height="300" fill="#fff6ec"/><rect x="838" y="84" width="46" height="46" fill="none" stroke="#26100a" stroke-width="7"/><rect x="906" y="90" width="116" height="34" fill="#26100a"/><rect x="838" y="158" width="46" height="46" fill="none" stroke="#26100a" stroke-width="7"/><rect x="906" y="164" width="116" height="34" fill="#26100a"/></g>
      <path d="M700 292h464l36 60v278H664V352z" fill="#26100a"/><path d="M700 292h464l36 60H664z" fill="#4a2417"/><path d="M780 314h304l8 16H772z" fill="#120603"/><path d="M793 200l278-28 12 142H789z" fill="none"/>
      <g fill="#fff6ec" font-size="44" font-weight="800"><text x="716" y="452">Yes</text><text x="716" y="542">No</text></g><rect x="820" y="418" width="296" height="40" fill="#ffc24d"/><rect x="820" y="508" width="170" height="40" fill="#fff6ec"/>`,
  },
  "silent-gavel": {
    name: "Silent Gavel", bg: "#05070f", ink: "#eef2ff", size: 108,
    headline: "Sealed bids.|One open|result.",
    line: "A private auction on Midnight’s testnet.",
    photo: { file: "sites/hub/ideas/assets/obsidian-study.webp", left: 470, width: 860 },
    alt: "Sealed bids. One open result. A polished piece of black obsidian under blue light.",
  },
  escrow: {
    name: "Confidential Freelance Escrow", bg: "#00606b", ink: "#eafffb", size: 100,
    headline: "Finish|the work.|Free the pay.",
    line: "A private escrow on Midnight. Try it with free test money.",
    alt: "Finish the work. Free the pay. A coin held in a locked case between two people.",
    art: `${people(740, 496, 118, "#ffb39c")}${people(1124, 496, 118, "#ffd76a")}
      <rect x="812" y="108" width="240" height="250" rx="18" fill="#eafffb" fill-opacity=".16" stroke="#eafffb" stroke-width="10"/><circle cx="932" cy="226" r="72" fill="#ffc24d"/><circle cx="932" cy="226" r="52" fill="none" stroke="#b97a00" stroke-width="7"/><path d="M932 190a36 36 0 0 1 0 72z" fill="#b97a00"/>
      <rect x="892" y="330" width="80" height="66" rx="8" fill="#06282d"/><path d="M908 334v-20a24 24 0 0 1 48 0v20" fill="none" stroke="#06282d" stroke-width="12"/><circle cx="932" cy="360" r="9" fill="#eafffb"/><path d="M660 567h540v63H660z" fill="#06282d"/>`,
  },
  eligibility: {
    name: "Eligibility Without KYC", bg: "#ffc3dc", ink: "#33091d", size: 104,
    headline: "Old enough.|That’s all|they learn.",
    line: "Try an age check on Midnight’s testnet.",
    alt: "Old enough. That’s all they learn. An ID card with every detail blacked out except a badge that says 21 plus.",
    art: `<g transform="rotate(-8 940 330)"><rect x="700" y="170" width="470" height="310" rx="26" fill="#fff"/><path d="M700 196a26 26 0 0 1 26-26h418a26 26 0 0 1 26 26v40H700z" fill="#d6246e"/><rect x="732" y="270" width="140" height="176" fill="#33091d"/><rect x="902" y="274" width="226" height="32" fill="#33091d"/><rect x="902" y="330" width="160" height="32" fill="#33091d"/><rect x="902" y="386" width="194" height="32" fill="#33091d"/></g>
      <circle cx="1056" cy="462" r="112" fill="#0a8f5b" stroke="#ffc3dc" stroke-width="14"/><text x="1056" y="494" text-anchor="middle" font-size="92" font-weight="900" fill="#fff">21+</text>`,
  },
  payroll: {
    name: "Private Payroll Proof", bg: "#cfc6ff", ink: "#1b1145", size: 104,
    headline: "Earns enough.|The rest|is private.",
    line: "Pay a team in private on Midnight. Try it with free test money.",
    alt: "Earns enough. The rest is private. A bar that clears the line marked needed, with its top hidden.",
    art: `<rect x="846" y="330" width="180" height="300" fill="#5a3df0"/><rect x="820" y="62" width="232" height="226" fill="#1b1145"/><text x="936" y="206" text-anchor="middle" font-size="96" font-weight="900" fill="#cfc6ff">?</text>
      <rect x="846" y="288" width="180" height="44" fill="#5a3df0"/><path d="M690 400h510" stroke="#1b1145" stroke-width="8" stroke-dasharray="22 14"/><text x="690" y="446" font-size="32" font-weight="700" fill="#1b1145">Needed</text><circle cx="1122" cy="490" r="52" fill="#0a8f5b"/>${tick(1122, 490, 54, "#fff")}`,
  },
  "dapp-auditor": {
    name: "dApp Auditor", bg: "#c8f542", ink: "#12180a", size: 108,
    headline: "What does this dApp see?",
    line: "Paste a Midnight contract. Read it in plain English.",
    alt: "What does this dApp see? A large open eye.",
    art: `<path d="M672 315Q925 40 1160 315Q925 590 672 315z" fill="#fff" stroke="#12180a" stroke-width="16"/><circle cx="918" cy="315" r="122" fill="#12180a"/><g stroke="#c8f542" stroke-width="7">${ring(28, (a) => `<path d="M${918 + Math.cos(a) * 68} ${315 + Math.sin(a) * 68}L${918 + Math.cos(a) * 106} ${315 + Math.sin(a) * 106}"/>`)}</g><circle cx="958" cy="274" r="23" fill="#fff"/>`,
  },
  "privacy-score": {
    name: "Privacy Score", bg: "#a9dcff", ink: "#071f3d", size: 108,
    headline: "How private is it, really?",
    line: "Our own Midnight apps, scored by what they share.",
    alt: "How private is it, really? A dial pointing toward the private end.",
    art: `${rows(["#ff5a47", "#ff9f43", "#ffd84d", "#7ed67a", "#0c9d61"], (color, i) => { const a = Math.PI + (i * Math.PI) / 5 + .025, b = a + Math.PI / 5 - .05, R = 262, r = 160, p = (q, t) => `${920 + Math.cos(t) * q} ${430 + Math.sin(t) * q}`; return `<path d="M${p(R, a)}A${R} ${R} 0 0 1 ${p(R, b)}L${p(r, b)}A${r} ${r} 0 0 0 ${p(r, a)}z" fill="${color}"/>`; })}
      <path d="M905 412L1092 300L935 448z" fill="#071f3d"/><circle cx="920" cy="430" r="34" fill="#071f3d"/><g font-size="32" font-weight="700" fill="#071f3d"><text x="658" y="484">Shares</text><text x="1182" y="484" text-anchor="end">Keeps</text></g>`,
  },
  "compact-playground": {
    name: "Compact Playground", bg: "#7b2ff2", ink: "#fff", size: 104,
    headline: "Contract code you can copy.",
    line: "Small, working patterns for Midnight, with what can go wrong.",
    alt: "Contract code you can copy. Lines of code drawn as colored blocks.",
    art: `<g transform="translate(690 78)">${rows([[[0, 120, "#ffc24d"], [136, 210, "#fff"]], [[56, 90, "#5ef2c2"], [162, 250, "#fff"]], [[56, 180, "#ff8fb8"], [252, 110, "#fff"]], [[112, 140, "#5ef2c2"], [268, 190, "#1d0747"]], [[112, 240, "#fff"]], [[56, 130, "#ffc24d"], [202, 150, "#1d0747"]], [[0, 70, "#ffc24d"]]], (line, y) => rows(line, ([x, w, fill]) => `<rect x="${x}" y="${y * 69}" width="${w}" height="48" rx="8" fill="${fill}"/>`))}</g>`,
  },
  "dust-planner": {
    name: "DUST Planner Pro", bg: "#0a0f2c", ink: "#f4f1ff", size: 92,
    headline: "How much DUST will your NIGHT make?",
    line: "Check your NIGHT and plan for Midnight fees.",
    alt: "How much DUST will your NIGHT make? A moon shedding gold dust into a growing pile.",
    art: `<circle cx="944" cy="196" r="140" fill="#f4f1ff"/><circle cx="996" cy="160" r="118" fill="#0a0f2c"/><g fill="#ffc24d">${Array.from({ length: 150 }, (_, i) => { const t = noise(i + 1); return `<circle cx="${(930 + (noise(i + 400) - .5) * (110 + t * 250)).toFixed(1)}" cy="${(345 + t * 190).toFixed(1)}" r="${(2 + noise(i + 900) * 5).toFixed(1)}"/>`; }).join("")}<path d="M660 630Q820 610 930 500Q1040 610 1200 630z"/></g>`,
  },
  rosca: {
    name: "Savings Circle", bg: "#b8401f", ink: "#fff1dc", size: 100,
    headline: "All chip in.|One takes|the pot.",
    line: "Save with friends on Midnight. Try it with free test money.",
    alt: "All chip in. One takes the pot. Eight people around a pot of coins, one of them highlighted.",
    art: `<g transform="translate(-10 0)"><circle cx="920" cy="315" r="206" fill="none" stroke="#fff1dc" stroke-opacity=".35" stroke-width="6"/>${ring(8, (a, i) => { const x = 920 + Math.cos(a) * 206, y = 315 + Math.sin(a) * 206; return `<circle cx="${x}" cy="${y}" r="58" fill="${i === 1 ? "#ffc24d" : "#5c1a0a"}"/>${people(x, y + 6, 46, i === 1 ? "#5c1a0a" : "#fff1dc")}`; })}
      <g fill="#ffc24d" stroke="#b8401f" stroke-width="5">${rows([[864, 372], [920, 372], [976, 372], [892, 332], [948, 332], [920, 292]], ([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="42" ry="25"/><ellipse cx="${x}" cy="${y - 12}" rx="42" ry="25"/>`)}</g></g>`,
  },
  eclipse: {
    name: "Eclipse", bg: "#000", ink: "#fff3d6", size: 108,
    headline: "Good credit.|No credit|report.",
    line: "An early idea for Midnight.",
    alt: "Good credit. No credit report. A total solar eclipse.",
    art: `<defs><radialGradient id="corona"><stop offset=".56" stop-color="#ffb02e"/><stop offset=".66" stop-color="#d4570c" stop-opacity=".6"/><stop offset="1" stop-color="#d4570c" stop-opacity="0"/></radialGradient></defs><circle cx="920" cy="315" r="330" fill="url(#corona)"/><circle cx="920" cy="315" r="194" fill="#fff3d6"/><circle cx="915" cy="319" r="190" fill="#000"/>`,
  },
  moonmanifest: {
    name: "MoonManifest", bg: "#ffd23f", ink: "#0e2238", size: 104,
    headline: "Ship goods.|Hide|the deal.",
    line: "An early idea for trade papers on Midnight.",
    alt: "Ship goods. Hide the deal. A cargo ship carrying containers, some of them blacked out.",
    art: `<circle cx="1036" cy="150" r="84" fill="#fff6d1"/>${rows([["#e8432e", 0, 0], ["#0e2238", 1, 0], ["#1f8a8a", 2, 0], ["#0e2238", 3, 0], ["#0e2238", 0, 1], ["#e8432e", 1, 1], ["#0e2238", 2, 1], ["#1f8a8a", 1, 2]], ([fill, x, y]) => `<rect x="${700 + x * 92}" y="${372 - y * 62}" width="86" height="56" fill="${fill}"/>`)}
      <path d="M1080 268h72v160h-72z" fill="#fff"/><path d="M1094 288h44v24h-44z" fill="#0e2238"/><path d="M660 428h520l-50 124H712z" fill="#b92c1a"/><path d="M600 540q37-28 75 0t75 0t75 0t75 0t75 0t75 0t75 0t75 0V630H600z" fill="#1767b0"/>`,
  },
  nightward: {
    name: "NightWard", bg: "#9ff0cb", ink: "#05301f", size: 108,
    headline: "Your data.|Your say.",
    line: "Choose what you share, on Midnight’s testnet.",
    alt: "Your data. Your say. Three switches: steps on, sleep off and location off.",
    art: rows([["Steps", true], ["Sleep", false], ["Location", false]], ([label, on], i) => `<g transform="translate(690 ${92 + i * 156})"><rect width="450" height="134" rx="24" fill="#fff"/><text x="34" y="84" font-size="48" font-weight="800" fill="#05301f">${label}</text><rect x="278" y="31" width="138" height="72" rx="36" fill="${on ? "#0a9a5e" : "#05301f"}"/><circle cx="${on ? 380 : 314}" cy="67" r="27" fill="#fff"/></g>`),
  },
  moonshroud: {
    name: "Moonshroud", bg: "#fff", ink: "#000", size: 104,
    headline: "Know what|you’re|signing.",
    line: "Wallet protection for Midnight.",
    alt: "Know what you’re signing. A wallet request showing what it shares, with a reject button.",
    art: `<path d="M600 630L760 0H1200V630z" fill="#000"/><rect x="756" y="96" width="384" height="438" fill="#fff"/><g fill="#000"><text x="790" y="162" font-size="36" font-weight="900">A site is asking</text><g font-size="30"><text x="790" y="234">Shares</text><text x="790" y="294">Pays</text><text x="790" y="354">Proves</text></g><path d="M916 210h190v28H916zM916 270h110v28H916zM916 330h150v28H916z"/><path d="M790 430h146v68H790z"/><path d="M963 433h140v62H963z" fill="none" stroke="#000" stroke-width="6"/></g><g font-size="30" font-weight="800" text-anchor="middle"><text x="863" y="475" fill="#fff">Reject</text><text x="1033" y="475">Allow</text></g>`,
  },
  nightsage: {
    name: "NightSage", bg: "#0b2416", ink: "#e9ffe4", size: 108,
    headline: "A private space to think.",
    line: "A concept for private AI sessions on Midnight.",
    alt: "A private space to think. A chat where the question is blacked out and the answer is a crescent moon.",
    art: `<path d="M790 92h340a30 30 0 0 1 30 30v132a30 30 0 0 1-30 30h-20v46l-52-46H790a30 30 0 0 1-30-30V122a30 30 0 0 1 30-30z" fill="#e9ffe4"/><path d="M798 134h320v32H798zM798 196h220v32H798z" fill="#0b2416"/>
      <path d="M714 338h320a30 30 0 0 1 30 30v140a30 30 0 0 1-30 30H786l-52 46v-46h-20a30 30 0 0 1-30-30V368a30 30 0 0 1 30-30z" fill="#a5f09a"/><circle cx="874" cy="438" r="66" fill="#0b2416"/><circle cx="902" cy="420" r="54" fill="#a5f09a"/>`,
  },
  blackbox: {
    name: "BlackBox", bg: "#070908", ink: "#f2f5f2", size: 108,
    headline: "No one opens it alone.",
    line: "Evidence that stays sealed until enough insiders speak up.",
    photo: { file: "apps/blackbox/ui/assets/vault.webp", left: 380, width: 960, light: 1.7 },
    alt: "No one opens it alone. A black steel vault in the dark.",
  },
  "real-box": {
    name: "BlackBox", bg: "#060607", ink: "#ffffff", size: 104,
    headline: "Say it|together, or|not at all.",
    line: "Reports that only open if enough people wrote one.",
    alt: "Say it together, or not at all. Five identical white envelopes above a grey box with a slot.",
    art: `<ellipse cx="930" cy="560" rx="330" ry="70" fill="#4b5080"/><path d="M890 0h90l250 560H640z" fill="#23253a"/><g transform="translate(800 120) rotate(-17)"><rect x="-75.0" y="-50.0" width="150" height="100.0" rx="6" fill="#fff" stroke="#23253a" stroke-width="5"/><path d="M-75.0 -50.0L0 15.0L75.0 -50.0" fill="none" stroke="#a3a7bd" stroke-width="3"/></g><g transform="translate(925 78) rotate(7)"><rect x="-75.0" y="-50.0" width="150" height="100.0" rx="6" fill="#fff" stroke="#23253a" stroke-width="5"/><path d="M-75.0 -50.0L0 15.0L75.0 -50.0" fill="none" stroke="#a3a7bd" stroke-width="3"/></g><g transform="translate(1066 128) rotate(18)"><rect x="-75.0" y="-50.0" width="150" height="100.0" rx="6" fill="#fff" stroke="#23253a" stroke-width="5"/><path d="M-75.0 -50.0L0 15.0L75.0 -50.0" fill="none" stroke="#a3a7bd" stroke-width="3"/></g><g transform="translate(870 206) rotate(10)"><rect x="-75.0" y="-50.0" width="150" height="100.0" rx="6" fill="#fff" stroke="#23253a" stroke-width="5"/><path d="M-75.0 -50.0L0 15.0L75.0 -50.0" fill="none" stroke="#a3a7bd" stroke-width="3"/></g><g transform="translate(1005 214) rotate(-8)"><rect x="-75.0" y="-50.0" width="150" height="100.0" rx="6" fill="#fff" stroke="#23253a" stroke-width="5"/><path d="M-75.0 -50.0L0 15.0L75.0 -50.0" fill="none" stroke="#a3a7bd" stroke-width="3"/></g><path d="M744 338 1000 356V614L744 590z" fill="#b9bcc6"/><path d="M1000 356 1092 306V552L1000 614z" fill="#777b88"/><path d="M738 326 836 284 1098 298 1003 346z" fill="#d9dce4"/><path d="M738 326 1003 346V361L738 341z" fill="#9498a5"/><path d="M1003 346 1098 298V313L1003 361z" fill="#686c79"/><path d="M842 309 996 319" stroke="#16171d" stroke-width="10" stroke-linecap="round"/>`,
  },
  "upgrade-check": {
    name: "Upgrade Check", bg: "#ffb000", ink: "#231600", size: 104,
    headline: "Will the upgrade still fit?",
    line: "Compare two builds of a Midnight contract.",
    alt: "Will the upgrade still fit? Two keys with the same handle and different teeth.",
    art: `${key(690, 196, "#231600", "H440V76H404V20H376V58H340V20")}${key(690, 430, "#fff", "H446V50H420V20H390V88H352V20H318V64H290V20")}`,
  },
  keyholders: {
    name: "Keyholders", bg: "#00f", ink: "#fff", size: 108,
    headline: "Nobody changes it alone.",
    line: "Shared control for Midnight contracts, on testnet.",
    alt: "Nobody changes it alone. A moon inside a ring of three parts, two of them signed.",
    art: `<circle cx="920" cy="315" r="174" fill="#fff"/><g fill="#cfd2ff"><circle cx="980" cy="230" r="36"/><circle cx="1024" cy="350" r="24"/><circle cx="944" cy="404" r="30"/></g><path d="M785 205A174 174 0 0 0 860 478A240 240 0 0 0 785 205z" fill="#000"/>
      <g fill="none" stroke-width="22">${[0, 1, 2].map((i) => { const a = -Math.PI / 2 + i * Math.PI * 2 / 3 + .1, b = a + Math.PI * 2 / 3 - .2, p = (t) => `${920 + Math.cos(t) * 232} ${315 + Math.sin(t) * 232}`; return `<path d="M${p(a)}A232 232 0 0 1 ${p(b)}" stroke="${i < 2 ? "#fff" : "#6d6dff"}"/>`; }).join("")}</g>`,
  },
};
