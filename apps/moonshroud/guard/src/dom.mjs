// Everything shown comes from sites, so text is only ever set as text.
export const $ = (id) => document.getElementById(id);
export function el(tag, options = {}, ...children) {
  const node = document.createElement(tag);
  const { className, text, on, ...attributes } = options;
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  for (const [name, value] of Object.entries(attributes)) if (value !== false && value != null) node.setAttribute(name, value === true ? "" : value);
  for (const [name, handler] of Object.entries(on ?? {})) node.addEventListener(name, handler);
  node.append(...children.filter((c) => c != null));
  return node;
}
export const ask = (message) => chrome.runtime.sendMessage(message);
export const hostOf = (origin) => { try { return new URL(origin).host || origin; } catch { return "Hidden address"; } };
export function ago(at, now = Date.now()) {
  const minutes = Math.round((now - at) / 60_000);
  const format = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  if (minutes < 1) return "just now";
  if (minutes < 60) return format.format(-minutes, "minute");
  if (minutes < 60 * 24) return format.format(-Math.round(minutes / 60), "hour");
  return format.format(-Math.round(minutes / 1440), "day");
}
