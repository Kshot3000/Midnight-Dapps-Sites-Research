// The picture: one paper slip per person, stacked by price.
import { barRange, money } from "./compare.mjs";

const BARS = 20;
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

/** counts: people per range. mine: the range that holds your slip, or -1. */
export function slips(node, counts, mine = -1) {
  const tallest = Math.max(...counts, 1);
  node.style.setProperty("--tallest", tallest);
  node.replaceChildren(...counts.map((count, bar) => {
    const column = el("div", { className: "column" });
    for (let index = 0; index < count; index += 1) column.append(el("i", { className: bar === mine && index === count - 1 ? "slip you" : "slip" }));
    return column;
  }));
}

export function chart(node, comparison, mine = -1) {
  const plot = el("div", { className: "plot" });
  slips(plot, comparison.counts, mine);
  if (mine >= 0) plot.children[mine].append(el("b", { textContent: "You" }));
  const middle = Math.floor(BARS / 2);
  const axis = el("div", { className: "axis", ariaHidden: "true" },
    el("span", { textContent: money(comparison.lowCents) }), el("span", { textContent: money(comparison.lowCents + middle * comparison.stepCents) }),
    el("span", { textContent: `${money(comparison.lowCents + (BARS - 1) * comparison.stepCents)}+` }));
  const summary = comparison.counts.flatMap((count, bar) => count ? [`${barRange(comparison, bar)}: ${count}`] : []).join(". ");
  plot.setAttribute("role", "img");
  plot.setAttribute("aria-label", `People by price paid. ${summary}.`);
  node.replaceChildren(plot, axis);
}
