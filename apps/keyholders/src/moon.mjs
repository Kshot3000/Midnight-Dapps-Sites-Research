// The moon that shows how close a change is. Each arc of the ring is one
// keyholder, lit once they sign. The shade slides off as signatures come in,
// and the moon is full when there are enough.
const SVG = "http://www.w3.org/2000/svg";
const draw = (tag, attributes, ...children) => {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children);
  return node;
};
const RING = 94;
const point = (turn) => `${(RING * Math.sin(turn * 2 * Math.PI)).toFixed(2)} ${(-RING * Math.cos(turn * 2 * Math.PI)).toFixed(2)}`;
let count = 0;

/** Draws into `host` and returns a function that updates it. */
export function drawMoon(host) {
  const id = `moon-${count += 1}`;
  const ring = draw("g", { class: "ring" });
  const shade = draw("circle", { r: 80, class: "shade" });
  host.replaceChildren(draw("svg", { viewBox: "-100 -100 200 200", "aria-hidden": "true" },
    draw("clipPath", { id }, draw("circle", { r: 76 })),
    draw("g", { "clip-path": `url(#${id})` },
      draw("circle", { r: 76, class: "face" }),
      ...[[22, -34, 15], [46, 4, 9], [14, 26, 22], [-30, -12, 11], [-34, 34, 8]].map(([cx, cy, r]) => draw("circle", { cx, cy, r, class: "crater" })),
      shade),
    ring));
  return ({ parts, lit, need, full = false }) => {
    if (ring.childElementCount !== parts) {
      const gap = parts > 1 ? Math.min(0.018, 0.2 / parts) : 0.0001;
      ring.replaceChildren(...Array.from({ length: parts }, (_, index) => draw("path", {
        d: `M ${point(index / parts + gap)} A ${RING} ${RING} 0 ${1 / parts - 2 * gap > 0.5 ? 1 : 0} 1 ${point((index + 1) / parts - gap)}`,
      })));
    }
    [...ring.children].forEach((arc, index) => arc.classList.toggle("lit", Boolean(lit[index])));
    const have = lit.filter(Boolean).length;
    const progress = full ? 1 : need > 0 ? Math.min(1, have / need) : 1;
    host.classList.toggle("full", progress === 1);
    // From a thin crescent to nothing left in front of the face.
    shade.style.transform = `translate(${-16 - 150 * progress}px, ${9 + 50 * progress}px)`;
  };
}
