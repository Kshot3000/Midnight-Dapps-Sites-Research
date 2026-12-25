// Reads the tagged JSON that inpage.js writes for call arguments.
export function decodeArgs(text) {
  return revive(JSON.parse(text));
}

export class Callback {}

function revive(node) {
  if (node === null || typeof node !== "object") return node;
  if (Array.isArray(node)) return node.map(revive);
  switch (node.$) {
    case "n": return BigInt(node.v);
    case "x": return Number(node.v);
    case "u": return undefined;
    case "f": return new Callback();
    case "b": return Uint8Array.from(node.v.match(/../g) ?? [], (h) => parseInt(h, 16));
    default: return Object.fromEntries(Object.entries(node.v ?? {}).map(([k, v]) => [k, revive(v)]));
  }
}

export function showArgs(args) {
  return JSON.stringify(args, (_, v) => {
    if (typeof v === "bigint") return `${v}`;
    if (v instanceof Uint8Array) return `0x${toHex(v)}`;
    if (v instanceof Callback) return "(function)";
    return v;
  }, 2);
}

export const toHex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

export function fromHex(text) {
  const clean = text.startsWith("0x") ? text.slice(2) : text;
  if (clean.length % 2 || !/^[0-9a-f]*$/i.test(clean)) return null;
  return Uint8Array.from(clean.match(/../g) ?? [], (h) => parseInt(h, 16));
}

export function fromBase64(text) {
  try { return Uint8Array.from(atob(text), (c) => c.charCodeAt(0)); } catch { return null; }
}
