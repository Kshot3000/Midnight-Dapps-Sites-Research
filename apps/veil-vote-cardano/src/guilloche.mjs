// The fine turning lines printed on banknotes and bonds, drawn as SVG.
// Two rings of waves that run against each other. petals and twist change the figure.
const NS = "http://www.w3.org/2000/svg";

export function rosette({ strands = 18, petals = 12, twist = 5, inner = 46, outer = 96, points = 360 } = {}) {
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "-110 -110 220 220");
  svg.setAttribute("aria-hidden", "true");
  const middle = (inner + outer) / 2, reach = (outer - inner) / 2;
  for (let k = 0; k < strands; k++) {
    const turn = k / strands * Math.PI * 2, line = [];
    for (let i = 0; i <= points; i++) {
      const a = i / points * Math.PI * 2, r = middle + reach * (.68 * Math.cos(petals * a + turn) + .32 * Math.cos(twist * a - 2 * turn));
      line.push(`${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`);
    }
    const path = document.createElementNS(NS, "path");
    path.setAttribute("d", `M${line.join("L")}Z`);
    svg.append(path);
  }
  return svg;
}

// Fills every <span data-rosette="petals twist inner"> on the page.
export function drawRosettes() {
  for (const place of document.querySelectorAll("[data-rosette]")) {
    const [petals, twist, inner = 46] = place.dataset.rosette.split(" ").map(Number);
    place.prepend(rosette({ petals, twist, inner, strands: place.dataset.strands ? Number(place.dataset.strands) : 18 }));
  }
}
