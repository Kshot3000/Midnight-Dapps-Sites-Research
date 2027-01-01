// The marble run from the opening, drawn flat and worked by the contract.
// The marble is the money. It only moves after the contract says it may.

const peg = (x, color, face = "#f8f4ea") => `<path d="M${x - 24} 560c0-44 9-70 24-70s24 26 24 70z" fill="${color}"/><circle cx="${x}" cy="474" r="21" fill="${face}"/><g stroke="#14120f" stroke-width="3.4" stroke-linecap="round" fill="none"><path d="M${x - 7} 470v.1M${x + 7} 470v.1" stroke-width="5.5"/><path class="mouth plain" d="M${x - 6} 481h12"/><path class="mouth glad" d="M${x - 8} 479q8 9 16 0"/><path class="mouth cross" d="M${x - 7} 484q7-7 14 0"/></g>`;
const bucket = (x, color, dark) => ({
  back: `<ellipse cx="${x}" cy="490" rx="46" ry="11" fill="${dark}"/>`,
  front: `<path d="M${x - 46} 490a46 11 0 0 0 92 0l-11 66q-35 11-70 0z" fill="${color}"/><path d="M${x - 46} 490a46 11 0 0 0 92 0" fill="none" stroke="${dark}" stroke-width="4"/>`,
});
const teeth = (x, y, r, n, size) => Array.from({ length: n }, (_, i) => `<rect x="${x - size / 2}" y="${y - r - size * .8}" width="${size}" height="${size * 1.4}" rx="2" transform="rotate(${i * 360 / n} ${x} ${y})"/>`).join("");
const bolts = (x1, y1, x2, y2) => `<circle cx="${x1}" cy="${y1}" r="5" fill="#14120f"/><circle cx="${x2}" cy="${y2}" r="5" fill="#14120f"/>`;
const left = bucket(72, "#1c4fa8", "#123574"), right = bucket(448, "#d8321f", "#94200f");
const gold = (cls) => `<g class="marble ${cls}"><circle r="18" fill="url(#gold)"/><ellipse cx="-6" cy="-8" rx="6" ry="4" fill="#fff" opacity=".8" transform="rotate(-30 -6 -8)"/></g>`;

// Everything hangs on a wall, so each part casts the same shadow: down and to the left.
export const RUN = `<svg viewBox="0 0 520 610" aria-hidden="true">
<defs><radialGradient id="gold" cx=".36" cy=".3" r=".8"><stop stop-color="#fff0a8"/><stop offset=".35" stop-color="#d99a14"/><stop offset="1" stop-color="#6b4104"/></radialGradient>
<filter id="drop" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="-9" dy="13" stdDeviation="0" flood-color="#b98500" flood-opacity=".55"/></filter></defs>
<g filter="url(#drop)"><circle cx="250" cy="268" r="152" fill="#f8f4ea"/></g>
<path d="M98 130a78 78 0 0 1 0 156z" fill="#1c4fa8" opacity=".92"/>
<g filter="url(#drop)"><path d="M52 66L300 112L297 128L49 82z" fill="#1c4fa8"/><path class="stop" d="M132 42h13v40h-13z" fill="#d8321f"/></g>${bolts(80, 80, 268, 114)}
<g filter="url(#drop)"><path d="M352 132L268 166L274 179L358 146z" fill="#14120f"/></g>
<g filter="url(#drop)"><rect x="398" y="26" width="96" height="96" fill="#d8321f"/></g><circle cx="446" cy="74" r="37" fill="#f8f4ea"/><path class="hand" d="M446 78V48" stroke="#14120f" stroke-width="7" stroke-linecap="round"/><circle cx="446" cy="74" r="5" fill="#14120f"/>
<g filter="url(#drop)"><g class="gear" fill="#d8321f">${teeth(378, 262, 30, 12, 11)}<circle cx="378" cy="262" r="32"/></g></g><circle cx="378" cy="262" r="10" fill="#14120f"/>
<g filter="url(#drop)"><path d="M412 300h104v14H412z" fill="#14120f"/></g>
<g class="parcel"><rect x="438" y="246" width="62" height="54" fill="#d39a5b"/><path d="M438 246h62v11h-62z" fill="#bd8243"/><path d="M463 246h12v54h-12z" fill="#f8f4ea"/><circle cx="469" cy="279" r="11" fill="#1c4fa8"/><path d="M464 279l4 4 7-8" stroke="#fff" stroke-width="3" fill="none"/></g>
<g filter="url(#drop)"><path d="M14 380h86v13H14z" fill="#14120f"/></g>
<g class="judge"><path d="M33 380c0-44 9-70 24-70s24 26 24 70z" fill="#14120f"/><circle cx="57" cy="294" r="21" fill="#f8f4ea"/><path d="M35 281h44M42 280v-17h30v17" fill="#14120f" stroke="#14120f" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M50 292v.1M64 292v.1" stroke="#14120f" stroke-width="5.5" stroke-linecap="round"/><path d="M51 302h12" stroke="#14120f" stroke-width="3.4" stroke-linecap="round"/></g>
<g filter="url(#drop)"><path d="M206 388L112 432L118 446L212 402z" fill="#1c4fa8"/><path d="M314 388L408 432L402 446L308 402z" fill="#d8321f"/></g>${bolts(196, 400, 128, 432)}${bolts(324, 400, 392, 432)}
<path class="wedge" d="M260 408l20 34h-40z" fill="#14120f"/>
<g filter="url(#drop)"><g class="ring" fill="none" stroke-width="25"><path d="M230.700 198.700A72 72 0 1 0 269.300 198.700" stroke="#14120f"/><path class="gate" d="M230.700 198.700A72 72 0 0 1 269.300 198.700" stroke="#d8321f"/></g></g>
${left.back}${right.back}
${gold("whole")}${gold("half to-client")}${gold("half to-freelancer")}
${left.front}${right.front}
<g class="client">${peg(174, "#1c4fa8")}</g><g class="freelancer">${peg(346, "#d8321f")}</g>
<path d="M6 558h508v16H6z" fill="#f8f4ea"/><path d="M6 574h508v5H6z" fill="#d9d0ba"/>
<text x="96" y="602" text-anchor="middle">Client</text><text x="424" y="602" text-anchor="middle">Freelancer</text>
</svg>`;

/** Runs one machine. Every move ends in the same place with or without motion. */
export function machine(root, still) {
  root.innerHTML = RUN;
  const $ = (selector) => root.querySelector(selector);
  const ring = $(".ring"), whole = $(".whole"), halves = [$(".to-client"), $(".to-freelancer")];
  let angle = 0, hour = 0;
  const at = ([x, y], size = 1) => `translate(${x}px, ${y}px) scale(${size})`;

  async function roll(ball, points, size = 1) { // points: [x, y, ms to get there]
    const last = at(points.at(-1), size);
    if (!still.matches) {
      const total = points.reduce((sum, [, , ms = 0]) => sum + ms, 0);
      let time = 0;
      const frames = points.map((point) => ({ transform: at(point, size), offset: Math.min(1, (time += point[2] ?? 0) / total), easing: point[3] ?? "linear" }));
      await ball.animate(frames, { duration: total }).finished;
    }
    ball.style.transform = last;
  }
  async function turn(to, ms = 700) {
    if (!still.matches) await ring.animate([{ transform: `rotate(${angle}deg)` }, { transform: `rotate(${to}deg)` }], { duration: ms, easing: "cubic-bezier(.4, 0, .2, 1)" }).finished;
    angle = to;
    ring.style.transform = `rotate(${to}deg)`;
  }
  const show = (name, on) => root.classList.toggle(name, on);
  function mood(client, freelancer) {
    $(".client").dataset.mood = client;
    $(".freelancer").dataset.mood = freelancer;
  }
  const REST = [250, 309], INTO = { client: [[196, 378, 260, "ease-in"], [112, 417, 340, "ease-in"], [72, 498, 240]], freelancer: [[304, 378, 260, "ease-in"], [408, 417, 340, "ease-in"], [448, 498, 240]] };

  return {
    mood,
    reset() {
      angle = hour = 0;
      ring.style.transform = "";
      $(".hand").style.transform = "";
      whole.style.transform = at([112, 58]);
      for (const half of halves) half.style.opacity = 0;
      whole.style.opacity = 1;
      for (const name of ["let-go", "shut", "arrived", "arguing"]) show(name, false);
      mood("plain", "plain");
    },
    async drop() {
      show("let-go", true);
      await roll(whole, [[112, 58, 0], [300, 93, 620, "ease-in"], [330, 118, 130, "ease-in"], [334, 122, 40], [272, 148, 300, "ease-in"], [250, 176, 140, "ease-in"], [...REST, 260], [250, 297, 90, "ease-out"], [...REST, 90]]);
      await turn(-90, 500);
      show("shut", true);
      mood("plain", "glad");
    },
    arrive() { show("arrived", true); mood("plain", "glad"); },
    argue() { show("arguing", true); mood("cross", "cross"); },
    async later() {
      hour += 300;
      const hand = $(".hand");
      if (!still.matches) await hand.animate([{ transform: `rotate(${hour - 300}deg)` }, { transform: `rotate(${hour}deg)` }], { duration: 700, easing: "ease-in-out" }).finished;
      hand.style.transform = `rotate(${hour}deg)`;
    },
    async pay(side) {
      show("shut", false);
      await turn(side === "client" ? -145 : 145, side === "client" ? 450 : 1000);
      await roll(whole, [[...REST, 0, "ease-in"], ...INTO[side]]);
      mood(...(side === "client" ? ["glad", "plain"] : ["plain", "glad"]));
    },
    async split(share) { // the freelancer's part, 0 to 1
      show("shut", false);
      await turn(-180, 550);
      await roll(whole, [[...REST, 0, "ease-in"], [250, 392, 260]]);
      whole.style.opacity = 0;
      await Promise.all(halves.map((half, i) => {
        half.style.opacity = 1;
        return roll(half, [[250, 392, 0], ...INTO[["client", "freelancer"][i]]], .45 + .55 * Math.sqrt(i ? share : 1 - share));
      }));
      mood("glad", "glad");
    },
  };
}
