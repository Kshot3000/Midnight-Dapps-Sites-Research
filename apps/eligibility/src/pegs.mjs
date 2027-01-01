// The fair's drawings: turned wooden people, a duck for every cheat, and the big wheel.
const SKIN = ["#f0c39a", "#8d5a3b", "#d79b6c", "#5f3a27"], COAT = ["#ffc233", "#e23763", "#17324a", "#0b6670", "#fff1d6"];

/** A wooden peg person. look: which coat and skin. */
export const peg = (look, shade = look) => `<svg class="person" viewBox="0 0 80 150" aria-hidden="true">
  <defs><linearGradient id="turned-${look}-${shade}"><stop stop-color="#000" stop-opacity=".22"/><stop offset=".3" stop-color="#fff" stop-opacity=".3"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".34"/></linearGradient></defs>
  <ellipse cx="46" cy="144" rx="33" ry="6" fill="#7a3d1c" opacity=".35"/>
  ${[["M10 140C8 96 22 78 24 66H56C58 78 72 96 70 140 60 148 20 148 10 140Z", COAT[look]], ["M40 8C60 8 65 24 62 42 60 60 50 69 40 69S20 60 18 42C15 24 20 8 40 8Z", SKIN[shade % 4]]].map(([d, fill]) => `<path d="${d}" fill="${fill}"/><path d="${d}" fill="url(#turned-${look}-${shade})"/>`).join("")}
  <path d="M17 38C13 12 24 4 40 4S67 12 63 38C52 30 46 24 40 24S28 30 17 38Z" fill="${shade % 2 ? "#2a1a14" : "#3b2417"}"/><circle cx="33" cy="44" r="2.6" fill="#17202a"/><circle cx="48" cy="44" r="2.6" fill="#17202a"/><path d="M35 54Q40.500 58 46 54" fill="none" stroke="#17202a" stroke-width="2.4" stroke-linecap="round"/></svg>`;

export const duck = (color) => `<svg viewBox="0 0 150 120" aria-hidden="true"><path d="M18 62C8 52 6 44 10 38 24 50 44 50 62 46 58 14 78 4 96 8 114 12 120 28 114 42L138 50C132 60 120 60 112 58 112 88 94 104 64 104 38 104 20 88 18 62Z" fill="${color}"/><path d="M114 42L138 50C132 60 120 60 112 58Z" fill="#ff8a2a"/><path d="M18 72C26 94 42 104 64 104 94 104 112 88 112 58 104 82 62 92 18 72Z" fill="#000" opacity=".14"/><path d="M40 62C58 58 76 62 84 74 66 88 46 82 40 62Z" fill="#fff" opacity=".38"/><circle cx="96" cy="28" r="6" fill="#17324a"/><circle cx="98" cy="26" r="2" fill="#fff"/></svg>`;

/** The wheel turns slowly behind the booth. Its cabins hang straight. */
export function wheel() {
  const spokes = Array.from({ length: 12 }, (_, i) => i * 30), colors = ["#e23763", "#ffc233", "#fff1d6", "#17324a"];
  return `<svg class="wheel" viewBox="-240 -240 480 560" aria-hidden="true"><path d="M-8 0L-130 318H-96L0 50 96 318H130L8 0Z" fill="#17324a"/>
    <g class="turn"><circle r="190" fill="none" stroke="#fff1d6" stroke-width="7"/><circle r="168" fill="none" stroke="#fff1d6" stroke-width="3"/><circle r="60" fill="none" stroke="#fff1d6" stroke-width="4"/>
    ${spokes.map((a) => `<path d="M0 0L0-190" stroke="#fff1d6" stroke-width="4" transform="rotate(${a})"/><circle cy="-190" r="7" fill="#ffc233" transform="rotate(${a + 15})"/>`).join("")}
    ${spokes.filter((a) => a % 60 === 0).map((a, i) => `<g transform="rotate(${a}) translate(0 -190)"><g transform="rotate(${-a})"><g class="cabin"><path d="M-22 14Q0-14 22 14Z" fill="${colors[(i + 1) % 4]}"/><path d="M-20 14V38Q-20 50-8 50H8Q20 50 20 38V14" fill="${colors[i % 4]}"/><path d="M-20 14H20V26H-20Z" fill="#0b6670" opacity=".55"/></g></g></g>`).join("")}</g>
    <circle r="22" fill="#e23763"/><circle r="9" fill="#ffc233"/></svg>`;
}
