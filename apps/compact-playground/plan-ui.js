// The planner: add up what each piece of a circuit costs to prove.
// The numbers come from the compiler, through tools/measure-costs.mjs. Nothing is compiled here.
import { pieces, plan } from "./src/plan.mjs?v=4";

const $ = (id) => document.getElementById(id);
const number = (value) => value.toLocaleString("en-US");
const megabytes = (bytes) => (bytes < 950_000 ? (bytes / 1e6).toFixed(1) : number(Math.round(bytes / 1e6)));
// The same brick colours as the library's groups.
const BRICKS = { Hashes: "A", Signatures: "D", Membership: "B", "Curve math": "E", "Small things": "C" };
const counts = { schnorr: 1, merkle20NoLeaf: 1, transientHash: 4 };

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function row(piece) {
  const amount = el("output", { textContent: counts[piece.id] ?? 0 });
  const change = (by) => {
    counts[piece.id] = Math.min(999, Math.max(0, (counts[piece.id] ?? 0) + by));
    amount.textContent = counts[piece.id];
    less.disabled = !counts[piece.id];
    draw();
  };
  const less = el("button", { type: "button", textContent: "−", ariaLabel: `One less: ${piece.name}`, disabled: !counts[piece.id] });
  const more = el("button", { type: "button", textContent: "+", ariaLabel: `One more: ${piece.name}` });
  less.addEventListener("click", () => change(-1));
  more.addEventListener("click", () => change(1));
  const words = el("div", {}, el("p", { className: "piece-name", textContent: piece.name }), ...(piece.note ? [el("p", { className: "piece-note", textContent: piece.note })] : []));
  return el("li", {}, words, el("p", { className: "piece-rows", textContent: number(piece.rows) }), el("div", { className: "stepper" }, less, amount, more));
}

function draw() {
  const { used, rows, size, table, full, file } = plan(counts);
  $("plan-box").replaceChildren(...used.map(({ name, kind, count, first, rows: each }) => {
    const brick = el("i", { title: `${name}, ${count}` });
    brick.dataset.kind = BRICKS[kind];
    brick.style.height = `${(100 * (first + each * (count - 1))) / table}%`;
    return brick;
  }));
  $("plan-rows").textContent = `${number(rows)} rows`;
  $("plan-size").textContent = `They go in a table of ${number(table)}, which builders write as 2^${size} or k=${size}. It’s ${Math.max(1, Math.round(full * 100))}% full.`;
  const [low, high] = file.map(megabytes);
  $("plan-file").textContent = `The proving file is roughly ${low === high ? low : `${low} to ${high}`} MB.`;
}

const kinds = [...new Set(pieces.map(({ kind }) => kind))];
$("plan-pieces").replaceChildren(...kinds.map((kind) => {
  const group = el("section", {}, el("h3", { textContent: kind }), el("ul", {}, ...pieces.filter((piece) => piece.kind === kind).map(row)));
  group.dataset.kind = BRICKS[kind];
  return group;
}));
draw();
