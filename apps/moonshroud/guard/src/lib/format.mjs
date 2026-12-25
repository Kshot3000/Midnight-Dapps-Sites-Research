export const NIGHT = "0".repeat(64);
const NIGHT_DECIMALS = 6;

const group = (digits) => digits.replace(/\B(?=(\d{3})+$)/g, ",");

export function toAmount(value) {
  if (typeof value === "bigint") return value;
  if (typeof value === "number" && Number.isSafeInteger(value)) return BigInt(value);
  return null;
}

export function units(value, decimals) {
  const sign = value < 0n ? "-" : "";
  const digits = (value < 0n ? -value : value).toString().padStart(decimals + 1, "0");
  const whole = group(digits.slice(0, digits.length - decimals));
  const part = decimals ? digits.slice(-decimals).replace(/0+$/, "") : "";
  return `${sign}${whole}${part ? `.${part}` : ""}`;
}

export const isNight = (type, kind) => type === NIGHT && kind !== "shielded";

export function tokenAmount(value, type, kind) {
  const amount = toAmount(value);
  if (amount === null) return "an unreadable amount";
  if (isNight(type, kind)) return `${units(amount, NIGHT_DECIMALS)} NIGHT`;
  return `${units(amount, 0)} units of ${typeof type === "string" && type ? `token ${shorten(type)}` : "an unnamed token"}`;
}

export function shorten(text, head = 8, tail = 6) {
  return text.length <= head + tail + 1 ? text : `${text.slice(0, head)}…${text.slice(-tail)}`;
}

export function shortAddress(address) {
  const split = address.lastIndexOf("1");
  return split > 0 && split < 40 ? `${address.slice(0, split + 1)}${shorten(address.slice(split + 1), 6, 6)}` : shorten(address, 12, 6);
}

const NETWORKS = {
  mainnet: { label: "Mainnet", real: true },
  preprod: { label: "Preprod testnet", real: false },
  preview: { label: "Preview testnet", real: false },
  undeployed: { label: "Local network", real: false },
};
export function networkInfo(id) {
  return NETWORKS[id] ?? { label: id ? `Unknown network “${id}”` : "No network named", real: null };
}
