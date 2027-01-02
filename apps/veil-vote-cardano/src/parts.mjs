// Small pieces that both votes on the page use.
import { CHOICES } from "./choices.mjs";

export const LABELS = { yes: "Yes", no: "No", abstain: "Abstain" };
export const number = (value) => Number(value).toLocaleString("en-US");
export const make = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

/** unit: what is being counted. ADA stays ADA, but one vote and two votes differ. */
export function bars(totals, unit) {
  const total = Number(totals.yes + totals.no + totals.abstain) || 1, most = Math.max(...CHOICES.map((choice) => Number(totals[choice]))) || 1;
  return make("div", { className: "bars" }, ...CHOICES.map((choice) => {
    const share = Number(totals[choice]) / total;
    const fill = make("span", { className: `fill ${choice}` });
    fill.style.setProperty("--tall", Number(totals[choice]) / most);
    return make("div", { className: "bar" }, make("b", { textContent: LABELS[choice] }), make("span", { className: "track" }, fill),
      make("span", { className: "amount", textContent: `${number(totals[choice])} ${unit ? totals[choice] === 1n ? unit : `${unit}s` : "ADA"}, ${(share * 100).toFixed(1)}%` }));
  }));
}
