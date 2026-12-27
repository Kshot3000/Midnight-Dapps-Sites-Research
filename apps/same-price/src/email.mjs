// Reads a signed email the way RFC 6376 (DKIM) says to, and picks out the
// receipt inside it. Works in browsers and in Node.
export class EmailError extends Error {}

export const SIGNED_BYTES = 375;
const LAYOUT = /^subject:Receipt (\S{8}) for (.{12}) at \$(\d{4}\.\d{2}) on (\d{4}-\d{2}-\d{2})\r\n/;

const encode = (text) => new TextEncoder().encode(text);
const fromBase64 = (text) => Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));
const sameBytes = (a, b) => a.length === b.length && a.every((byte, index) => byte === b[index]);

// "Relaxed" header form: lower-case name, folded lines joined, runs of spaces made one.
const relaxed = (name, value) => `${name.toLowerCase().trim()}:${value.replace(/\r\n(?=[ \t])/g, "").replace(/[ \t]+/g, " ").trim()}`;

function relaxedBody(body) {
  const lines = body.split("\r\n").map((line) => line.replace(/[ \t]+/g, " ").replace(/ $/, ""));
  while (lines.length && lines.at(-1) === "") lines.pop();
  return lines.length ? `${lines.join("\r\n")}\r\n` : "";
}

function split(raw) {
  const text = raw.replace(/\r?\n/g, "\r\n");
  const end = text.indexOf("\r\n\r\n");
  if (end < 0) throw new EmailError("This file is not an email.");
  const headers = [];
  for (const line of text.slice(0, end).split(/\r\n(?![ \t])/)) {
    const colon = line.indexOf(":");
    if (colon > 0) headers.push({ name: line.slice(0, colon).trim().toLowerCase(), value: line.slice(colon + 1) });
  }
  return { headers, body: text.slice(end + 4) };
}

const tags = (value) => Object.fromEntries(value.replace(/\r\n/g, "").split(";").map((part) => part.trim()).filter(Boolean)
  .map((part) => [part.slice(0, part.indexOf("=")).trim(), part.slice(part.indexOf("=") + 1).trim()]));

/** The exact bytes the shop's server signed, its signature, and who it says it is. */
export async function readEmail(raw) {
  const { headers, body } = split(raw);
  const stamp = headers.find(({ name }) => name === "dkim-signature");
  if (!stamp) throw new EmailError("This email has no signature from its sender, so its price can't be proven.");
  const dkim = tags(stamp.value);
  if (dkim.a !== "rsa-sha256" || dkim.c !== "relaxed/relaxed") throw new EmailError("This email is signed in a way SamePrice can't check yet.");
  if (!dkim.d || !dkim.h || !dkim.b || !dkim.bh) throw new EmailError("The sender's signature is incomplete.");
  if (dkim.l !== undefined) throw new EmailError("The sender signed only part of this email.");

  const left = [...headers];
  let signed = "";
  for (const wanted of dkim.h.split(":").map((name) => name.trim().toLowerCase())) {
    const index = left.findLastIndex(({ name }) => name === wanted);
    if (index < 0) continue;
    const [{ name, value }] = left.splice(index, 1);
    signed += `${relaxed(name, value)}\r\n`;
  }
  signed += relaxed("dkim-signature", stamp.value.replace(/(^|;)(\s*b\s*=)[^;]*/, "$1$2"));

  const bodyHash = new Uint8Array(await crypto.subtle.digest("SHA-256", encode(relaxedBody(body))));
  let expected, signature;
  try { expected = fromBase64(dkim.bh); signature = fromBase64(dkim.b.replace(/\s+/g, "")); }
  catch (cause) { throw new EmailError("The sender's signature is damaged.", { cause }); }
  return { shop: dkim.d.toLowerCase(), selector: dkim.s, signedHeaders: encode(signed), signature, bodyMatches: sameBytes(bodyHash, expected) };
}

/** What the receipt says, from the signed bytes only. */
export function readReceipt({ shop, signedHeaders }) {
  const text = new TextDecoder().decode(signedHeaders);
  const found = LAYOUT.exec(text);
  if (!found || signedHeaders.length !== SIGNED_BYTES) {
    throw new EmailError("This email isn't in the receipt layout SamePrice can prove. For now that is only the made-up shops in this demo.");
  }
  const [, number, item, price, date] = found;
  return { shop, number, item, date, month: date.slice(0, 7), cents: Number(price.replace(".", "")) };
}
