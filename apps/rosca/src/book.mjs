// What only this browser knows: the circles somebody saves in here, and the
// questions they asked. Nobody can bring the secrets back if they are lost.
const KEY = "circle:book:v1";
const pack = (_, value) => typeof value === "bigint" ? { int: String(value) } : value instanceof Uint8Array ? { hex: Array.from(value, (byte) => byte.toString(16).padStart(2, "0")).join("") } : value;
const unpack = (_, value) => value?.int !== undefined ? BigInt(value.int) : value?.hex !== undefined ? Uint8Array.from(value.hex.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16)) : value;
const EMPTY = { circles: {}, questions: [] };

export function openBook(storage = globalThis.localStorage) {
  const read = () => { try { return { ...EMPTY, ...JSON.parse(storage.getItem(KEY) ?? "{}", unpack) }; } catch { return structuredClone(EMPTY); } };
  // Throws if the browser won't keep it. Better to stop than to take a seat whose secret is gone.
  const change = (edit) => { const all = structuredClone(read()); edit(all); storage.setItem(KEY, JSON.stringify(all, pack)); };
  return {
    /** Circles by address: { title, key: { link, amount }, name, secret, number }. */
    circles: () => read().circles,
    note: (address, more) => change(({ circles }) => { circles[address] = { ...circles[address], ...more }; }),
    forget: (address) => change(({ circles }) => { delete circles[address]; }),
    /** What a lender asked from this browser. */
    questions: () => read().questions,
    noteQuestion: (question) => change((all) => { all.questions.push(question); }),
  };
}
