// What only this browser knows: the payrolls somebody runs here, the keys they
// get paid with, and the questions they asked. Nobody can bring them back if they are lost.
const KEY = "payday:book:v1";
const pack = (_, value) => typeof value === "bigint" ? { int: String(value) } : value instanceof Uint8Array ? { hex: Array.from(value, (byte) => byte.toString(16).padStart(2, "0")).join("") } : value;
const unpack = (_, value) => value?.int !== undefined ? BigInt(value.int) : value?.hex !== undefined ? Uint8Array.from(value.hex.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16)) : value;
const EMPTY = { payrolls: {}, jobs: {}, questions: [] };

export function openBook(storage = globalThis.localStorage) {
  const read = () => { try { return { ...EMPTY, ...JSON.parse(storage.getItem(KEY) ?? "{}", unpack) }; } catch { return structuredClone(EMPTY); } };
  // Throws if the browser won't keep it. Better to stop than to pay out of a payroll whose key is gone.
  const change = (edit) => { const all = structuredClone(read()); edit(all); storage.setItem(KEY, JSON.stringify(all, pack)); };
  return {
    /** Payrolls this browser pays from: { title, secret, team: [{ code, pay, due }] } by address. */
    payrolls: () => read().payrolls,
    notePayroll: (address, more) => change(({ payrolls }) => { payrolls[address] = { team: [], ...payrolls[address], ...more }; }),
    forgetPayroll: (address) => change(({ payrolls }) => { delete payrolls[address]; }),
    /** Payrolls that pay whoever uses this browser: { name, secret, box } by address. */
    jobs: () => read().jobs,
    noteJob: (address, job) => change(({ jobs }) => { jobs[address] = { ...jobs[address], ...job }; }),
    /** What a landlord asked from this browser. */
    questions: () => read().questions,
    noteQuestion: (question) => change((all) => { all.questions.push(question); }),
  };
}
