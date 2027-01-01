// What only this browser knows: the votes somebody has a seat in. Nobody can bring
// a seat's secret back if it is lost. What they voted is never written down.
const KEY = "veil-vote:groups:v1";
const pack = (_, value) => typeof value === "bigint" ? { int: String(value) } : value instanceof Uint8Array ? { hex: Array.from(value, (byte) => byte.toString(16).padStart(2, "0")).join("") } : value;
const unpack = (_, value) => value?.int !== undefined ? BigInt(value.int) : value?.hex !== undefined ? Uint8Array.from(value.hex.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16)) : value;

export function openBook(storage = globalThis.localStorage) {
  const read = () => { try { return JSON.parse(storage.getItem(KEY) ?? "{}", unpack); } catch { return {}; } };
  // Throws if the browser won't keep it. Better to stop than to take a seat whose secret is gone.
  const change = (edit) => { const all = read(); edit(all); storage.setItem(KEY, JSON.stringify(all, pack)); };
  return {
    /** Votes by address: { question, link, secret }. */
    votes: read,
    note: (address, more) => change((all) => { all[address] = { ...all[address], ...more }; }),
    forget: (address) => change((all) => { delete all[address]; }),
  };
}
