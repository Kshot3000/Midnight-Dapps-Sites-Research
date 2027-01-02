// What only this browser knows: the lists somebody made and the passes they hold. Nobody can bring
// a pass back if it is lost, and the names of the guests are nowhere else.
const KEY = "nightpass:lists:v1";
const pack = (_, value) => typeof value === "bigint" ? { int: String(value) } : value instanceof Uint8Array ? { hex: Array.from(value, (byte) => byte.toString(16).padStart(2, "0")).join("") } : value;
const unpack = (_, value) => value?.int !== undefined ? BigInt(value.int) : value?.hex !== undefined ? Uint8Array.from(value.hex.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16)) : value;

export function openBook(storage = globalThis.localStorage) {
  const read = () => { try { return JSON.parse(storage.getItem(KEY) ?? "{}", unpack); } catch { return {}; } };
  // Throws if the browser won't keep it. Better to stop than to take a pass whose secret is gone.
  const change = (edit) => { const all = read(); edit(all); storage.setItem(KEY, JSON.stringify(all, pack)); };
  return {
    /** Lists by address: { title, link, guests: [{ name, invitation }], invitation, secret, entering }. */
    lists: read,
    note: (address, more) => change((all) => { all[address] = { ...all[address], ...more }; }),
    forget: (address) => change((all) => { delete all[address]; }),
  };
}
