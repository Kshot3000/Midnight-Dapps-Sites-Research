// What only this browser knows: the keys of whoever uses it, and each job's
// amount and secret number. Nobody can bring them back if they are lost.
const KEY = "escrow:book:v1";
const pack = (_, value) => typeof value === "bigint" ? { int: String(value) } : value instanceof Uint8Array ? { hex: Array.from(value, (byte) => byte.toString(16).padStart(2, "0")).join("") } : value;
const unpack = (_, value) => value?.int !== undefined ? BigInt(value.int) : value?.hex !== undefined ? Uint8Array.from(value.hex.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16)) : value;

export function openBook(storage = globalThis.localStorage) {
  const read = () => { try { return { jobs: {}, ...JSON.parse(storage.getItem(KEY) ?? "{}", unpack) }; } catch { return { jobs: {} }; } };
  // Throws if the browser won't keep it. Better to stop than to lock money nobody can collect.
  const write = (all) => storage.setItem(KEY, JSON.stringify(all, pack));
  return {
    of: (address) => read().jobs[address] ?? {},
    all: () => Object.entries(read().jobs).map(([address, job]) => ({ address, ...job })),
    note(address, more) { const all = read(); all.jobs[address] = { ...all.jobs[address], ...more }; write(all); },
    forget(address) { const all = read(); delete all.jobs[address]; write(all); },
    /** One arbiter key for every job this browser decides. */
    arbiter: () => read().arbiter,
    becomeArbiter(secret) { const all = read(); all.arbiter ??= secret; write(all); return all.arbiter; },
  };
}
