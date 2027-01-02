// What only this browser knows: the host's key and lowest price, and each bid's
// amount with the secret that gets its money back. Nobody can bring them back if
// they are lost.
const KEY = "silent-gavel:book:v2"; // Version 1 held bids that were only numbers.
const pack = (_, value) => typeof value === "bigint" ? { int: String(value) } : value instanceof Uint8Array ? { hex: Array.from(value, (byte) => byte.toString(16).padStart(2, "0")).join("") } : value;
const unpack = (_, value) => value?.int !== undefined ? BigInt(value.int) : value?.hex !== undefined ? Uint8Array.from(value.hex.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16)) : value;

export function openBook(storage = globalThis.localStorage) {
  const read = () => { try { return JSON.parse(storage.getItem(KEY) ?? "{}", unpack); } catch { return {}; } };
  const change = (address, edit) => {
    const all = read(), entry = all[address] ?? { bids: [] };
    edit(entry);
    // Throws if the browser won't keep it. Better to stop than to send a bid nobody can open.
    storage.setItem(KEY, JSON.stringify({ ...all, [address]: entry }, pack));
  };
  return {
    of: (address) => read()[address] ?? { bids: [] },
    all: () => Object.entries(read()).map(([address, entry]) => ({ address, ...entry })),
    host: (address, { lot, secret, reserve }) => change(address, (entry) => Object.assign(entry, { lot, host: { secret, reserve } })),
    bid: (address, lot, bid) => change(address, (entry) => { entry.lot = lot; entry.bids.push(bid); }),
    forget: (address) => { const all = read(); delete all[address]; storage.setItem(KEY, JSON.stringify(all, pack)); },
  };
}
