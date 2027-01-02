// What only this browser knows: the reading key, the boxes somebody started, and the seats they hold.
// Nobody can bring these back if they are lost.
const KEY = "blackbox:boxes:v1";
const pack = (_, value) => typeof value === "bigint" ? { int: String(value) } : value instanceof Uint8Array ? { hex: Array.from(value, (byte) => byte.toString(16).padStart(2, "0")).join("") } : value;
const unpack = (_, value) => value?.int !== undefined ? BigInt(value.int) : value?.hex !== undefined ? Uint8Array.from(value.hex.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16)) : value;

export function openBook(storage = globalThis.localStorage) {
  const read = () => { try { return JSON.parse(storage.getItem(KEY) ?? "{}", unpack); } catch { return {}; } };
  // Throws if the browser won't keep it. Better to stop than to take a seat whose secret is gone.
  const change = (edit) => { const all = read(); edit(all); storage.setItem(KEY, JSON.stringify(all, pack)); };
  return {
    /**
     * Boxes by address: { title, link }, and for whoever started it
     * people: [{ name, code, invitation, part }], and for somebody in the group invitation, part, secret and done.
     */
    boxes: () => { const { reader, ...boxes } = read(); return boxes; },
    note: (address, more) => change((all) => { all[address] = { ...all[address], ...more }; }),
    forget: (address) => change((all) => { delete all[address]; }),
    /** The key of somebody who reads the reports: { name, public, secret }. */
    reader: () => read().reader,
    keepReader: (reader) => change((all) => { all.reader = reader; }),
  };
}
