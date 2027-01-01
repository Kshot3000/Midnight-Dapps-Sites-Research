// The lock on the bench. It has one pin for every circuit in the answer on show:
// a pin that reaches the line exactly is a key that still matches, and a red one
// is a key that has to be replaced. The words under it say the same.
const NS = "http://www.w3.org/2000/svg";
const LINE = 262, LEFT = 70, RIGHT = 690, REST = 418, DRIVER = 74;
const FITS = { same: true, "likely-same": true, drop: true };
const still = matchMedia("(prefers-reduced-motion: reduce)"), narrow = matchMedia("(max-width: 46rem)");

// A made-up key shape that is always the same for the same circuit name.
const depth = (name, i) => {
  let sum = i * 37 + 11;
  for (const letter of name) sum = (sum * 31 + letter.charCodeAt(0)) % 997;
  return 300 + (sum % 5) * 18;
};

export function createBench(svg) {
  const add = (parent, tag, attributes = {}, text) => {
    const node = document.createElementNS(NS, tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    if (text !== undefined) node.textContent = text;
    parent.append(node);
    return node;
  };
  const frame = () => svg.setAttribute("viewBox", narrow.matches ? "14 0 752 520" : "0 0 1040 520");
  narrow.addEventListener("change", frame);
  frame();

  let parts = [], key, settled = Promise.resolve();

  function place(pin, y, delay = 0, time = 260) {
    const move = (node, value) => {
      node.style.transition = still.matches ? "none" : `transform ${time}ms ${delay}ms cubic-bezier(.3, 1.5, .5, 1)`;
      node.style.transform = value;
    };
    move(pin.stack, `translateY(${y}px)`);
    move(pin.spring, `scaleY(${(y - pin.length - DRIVER - 64) / 100})`);
  }

  function draw(names, holders) {
    svg.replaceChildren();
    const step = (RIGHT - LEFT) / names.length, slot = Math.min(66, step * .5);
    add(svg, "rect", { class: "shade", x: 62, y: 46, width: 690, height: 470, rx: 20 });
    add(svg, "rect", { class: "case", x: 30, y: 10, width: 700, height: 490, rx: 20 });
    add(svg, "rect", { class: "plug", x: 44, y: LINE, width: 672, height: 200 });
    add(svg, "rect", { class: "way", x: 44, y: 300, width: 686, height: 128 });

    const shape = names.map((name, i) => [LEFT + step * (i + .5), depth(name, i)]);
    key = add(svg, "g", { class: "key" });
    const half = slot * .34;
    const cuts = shape.map(([x, y], i) => `L${x - half} ${y}L${x + half} ${y}L${x + step / 2} ${Math.max(286, Math.min(y, shape[i + 1]?.[1] ?? 300) - 26)}`).join("");
    add(key, "path", { class: "blade", d: `M52 408L${shape[0][0] - step * .42} ${shape[0][1] + 22}${cuts}L770 296V420H70z` });
    add(key, "path", { class: "bow", d: "M762 284a104 104 0 1 1 0 148z" });
    add(key, "circle", { class: "hole", cx: 962, cy: 358, r: 15 });
    add(key, "text", { class: "bow-small", x: 852, y: 338 }, "New");
    add(key, "text", { class: "bow-big", x: 852, y: 390 }, "build");

    parts = shape.map(([x, y], i) => {
      add(svg, "rect", { class: "slot", x: x - slot / 2, y: 60, width: slot, height: LINE - 60 });
      add(svg, "rect", { class: "slot low", x: x - slot / 2, y: LINE, width: slot, height: 40 });
      const spring = add(svg, "path", { class: "spring", d: `M${x} 0${Array.from({ length: 9 }, (_, n) => `L${x + (n % 2 ? -1 : 1) * slot * .32} ${6 + n * 11}`).join("")}L${x} 100` });
      const at = add(svg, "g", { transform: `translate(${x} 64)` });
      spring.removeAttribute("transform");
      add(at, "g").append(spring);
      spring.setAttribute("d", spring.getAttribute("d").replace(/([ML])(-?[\d.]+) /g, (_, c, n) => `${c}${Number(n) - x} `));
      const stack = add(add(svg, "g", { transform: `translate(${x} 0)` }), "g", { class: "pin" });
      const driver = add(stack, "rect", { class: "driver", x: -slot * .4, width: slot * .8, height: DRIVER, rx: 5 });
      const tip = add(stack, "path", { class: "tip" });
      const label = names[i].length > 16 ? `${names[i].slice(0, 15)}…` : names[i];
      if (names[i]) add(svg, "text", { class: "name", transform: `translate(${x - slot / 2 - Math.min(13, step * .12)} ${LINE - 14}) rotate(-90)` }, label);
      const pin = { x, rest: y, spring, stack, driver, tip, slot };
      size(pin, y - LINE);
      return pin;
    });
    add(svg, "path", { class: "line", d: `M44 ${LINE}H716` });

    const plate = add(svg, "g", { class: "holders" });
    if (holders) add(plate, "text", { x: 52, y: 42 }, holders);
    for (const pin of parts) place(pin, REST, 0, 0);
    key.style.transform = "translateX(1080px)";
  }

  /** The key pin reaches from the key up to where the driver starts. */
  function size(pin, length) {
    const w = pin.slot * .4;
    pin.length = length;
    pin.tip.setAttribute("d", `M${-w} ${-length}H${w}V-14L${w * .45} 0H${-w * .45}L${-w} -14z`);
    pin.driver.setAttribute("y", -length - DRIVER);
  }

  const tell = (state) => { svg.dataset.state = state; };

  return {
    rest() {
      draw(["", "", "", "", ""], "");
      tell("rest");
    },
    /** Slides the new build's key in. Each circuit's status decides its pin. */
    turn(circuits, holders) {
      draw(circuits.map(({ name }) => name), holders);
      tell("turning");
      parts.forEach((pin, i) => {
        pin.fits = Boolean(FITS[circuits[i].status]);
        pin.missing = ["add", "blank"].includes(circuits[i].status);
        pin.stack.classList.toggle("missing", pin.missing);
        if (!pin.fits) size(pin, pin.length + (i % 2 ? 30 : -26));
      });
      svg.getBoundingClientRect();
      key.style.transition = still.matches ? "none" : "transform 1.1s cubic-bezier(.3, .1, .3, 1)";
      key.style.transform = "none";
      for (const pin of parts) place(pin, pin.rest, 380 + (1 - pin.x / RIGHT) * 520);
      const mine = parts;
      settled = wait(1250).then(() => {
        if (mine !== parts) return; // another key went in meanwhile
        for (const pin of parts) pin.stack.classList.add(pin.fits ? "fits" : "stuck");
        tell(parts.every((pin) => pin.fits) ? "open" : "stuck");
      });
      return settled;
    },
    /** Every stuck pin comes out and one that fits goes in. */
    async fit() {
      await settled; // the key may still be on its way in
      const mine = parts;
      tell("turning");
      for (const pin of parts.filter((pin) => !pin.fits)) {
        place(pin, -40, 0, 320);
        await wait(340);
        if (mine !== parts) return;
        size(pin, pin.rest - LINE);
        pin.stack.classList.remove("stuck", "missing");
        place(pin, pin.rest, 0, 380);
        await wait(400);
        pin.stack.classList.add("fits");
        pin.fits = true;
      }
      if (mine === parts) tell("open");
    },
    refuse() {
      if (!still.matches) svg.animate([0, -10, 9, -7, 5, 0].map((x) => ({ transform: `translateX(${x}px)` })), 420);
    },
    /** No new build, only the contract: its pins, and who holds the keys to them. */
    hold(names, holders) {
      draw(names.length ? names : [""], holders);
      tell("held");
    },
  };
}

const wait = (ms) => new Promise((done) => setTimeout(done, still.matches ? 0 : ms));
