// Reads a signed email the way RFC 6376 (DKIM) says to, and works out whether
// the contract can check it. Works in browsers and in Node, and sends nothing.
export class EmailError extends Error {}

/** The sizes the contract can hash. See contract/signed-nobody.compact. */
export const SIZES = [567, 631, 695, 759, 823, 887];
export const LONGEST = SIZES.at(-1);
/** The subject can hold this many letters and spaces before the number. */
export const LETTERS_BEFORE = 15;

const encode = (text) => new TextEncoder().encode(text);
const fromBase64 = (text) => Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));

// "Relaxed" header form: lower-case name, folded lines joined, runs of spaces made one.
export const relaxed = (name, value) => `${name.toLowerCase().trim()}:${value.replace(/\r\n(?=[ \t])/g, "").replace(/[ \t]+/g, " ").trim()}`;

function headersOf(raw) {
  const text = raw.replace(/\r?\n/g, "\r\n");
  const end = text.indexOf("\r\n\r\n");
  const headers = [];
  for (const line of (end < 0 ? text : text.slice(0, end)).split(/\r\n(?![ \t])/)) {
    const colon = line.indexOf(":");
    if (colon > 0) headers.push({ name: line.slice(0, colon).trim().toLowerCase(), value: line.slice(colon + 1) });
  }
  if (!headers.length) throw new EmailError("This file is not an email.");
  return headers;
}

const tags = (value) => Object.fromEntries(value.replace(/\r\n/g, "").split(";").map((part) => part.trim()).filter(Boolean)
  .map((part) => [part.slice(0, part.indexOf("=")).trim(), part.slice(part.indexOf("=") + 1).trim()]));

const domainOf = (address) => /@([a-z0-9.-]+)>?\s*$/i.exec(address?.trim() ?? "")?.[1]?.toLowerCase();

/** The exact bytes the headers' signature covers, in the order the sender's server used. */
export function signedPart(headers, stamp) {
  const left = headers.filter((header) => header !== stamp);
  let signed = "";
  for (const wanted of tags(stamp.value).h.split(":").map((name) => name.trim().toLowerCase())) {
    const index = left.findLastIndex(({ name }) => name === wanted);
    if (index < 0) continue;
    const [{ name, value }] = left.splice(index, 1);
    signed += `${relaxed(name, value)}\r\n`;
  }
  return encode(signed + relaxed("dkim-signature", stamp.value.replace(/(^|;)(\s*b\s*=)[^;]*/, "$1$2")));
}

// People at us.company.com often have their email signed as company.com.
const sameOwner = (a, b) => a === b || a.endsWith(`.${b}`) || b.endsWith(`.${a}`);

/**
 * Finds the company's own signature on an email. The text of the email is not
 * looked at, because the proof doesn't need it.
 */
export function readEmail(raw) {
  const headers = headersOf(raw);
  const stamps = headers.filter(({ name }) => name === "dkim-signature");
  if (!stamps.length) throw new EmailError("This email has no company signature. Emails that stay inside a company often don't, so send it to an address outside, such as your private one.");
  const sender = domainOf(headers.findLast(({ name }) => name === "from")?.value);
  // Servers it passed on the way can add signatures of their own, and some companies sign twice in different ways.
  const own = stamps.map((stamp) => ({ stamp, dkim: tags(stamp.value) })).filter(({ dkim }) => sender && dkim.d && sameOwner(sender, dkim.d.toLowerCase()));
  if (!own.length) {
    const signer = tags(stamps[0].value).d?.toLowerCase();
    throw new EmailError(`This email says it is from ${sender ?? "nobody"}, but that isn't who signed it.${signer ? ` The signature is from ${signer}.` : ""}`);
  }
  const usable = own.filter(({ dkim }) => dkim.a === "rsa-sha256" && dkim.c?.startsWith("relaxed"));
  // 256 bytes, which is what a 2048-bit key makes, are 344 letters in base64.
  const { stamp, dkim } = usable.find(({ dkim }) => dkim.b?.replace(/\s+/g, "").length === 344) ?? usable[0] ?? own[0];
  const company = dkim.d.toLowerCase();
  if (dkim.a !== "rsa-sha256") throw new EmailError(`${company} signs its email in a way this can't check. It has to be RSA with SHA-256.`);
  if (!dkim.c?.startsWith("relaxed")) throw new EmailError(`${company} signs its email in the older "simple" form, which this can't check.`);
  if (!dkim.h || !dkim.b) throw new EmailError("The signature on this email is incomplete.");
  if (!dkim.h.toLowerCase().split(":").some((name) => name.trim() === "subject")) throw new EmailError(`${company} doesn't sign the subject line, so the proof can't use it.`);

  let signature;
  try { signature = fromBase64(dkim.b.replace(/\s+/g, "")); } catch (cause) { throw new EmailError("The signature on this email is damaged.", { cause }); }
  if (signature.length !== 256) throw new EmailError(`${company} signs with a ${signature.length * 8}-bit key. This needs a 2048-bit one.`);
  const signed = signedPart(headers, stamp);
  const subject = /(?:^|\r\n)subject:([^\r]*)/.exec(new TextDecoder().decode(signed))?.[1] ?? "";
  return { company, selector: dkim.s, signed, signature, subject };
}

/** How many letters to add to the subject to reach a size that works. 0 when it fits already. */
export function missing(length) {
  const next = SIZES.find((size) => size >= length);
  if (next === undefined) throw new EmailError(`The signed part of this email is ${length} bytes long and the most that fits is ${LONGEST}. Send it to one short address, without extra recipients.`);
  return next - length;
}

const lowestFirst = (number, length) => Array.from({ length }, (_, index) => Boolean(number >> index & 1));

/** The email in the form the contract asks for. Checks nothing about the signature. */
export function placeNumber({ signed, signature }, number) {
  const size = SIZES.indexOf(signed.length);
  if (size < 0) throw new EmailError(`The subject has to be ${missing(signed.length)} letters longer.`);
  // The contract reads an extra line break at the start, so these places fit both cases.
  const text = `\r\n${Array.from(signed, (byte) => String.fromCharCode(byte)).join("")}`;
  const at = text.indexOf("\r\nsubject:");
  const before = text.slice(at + 10).indexOf(number);
  if (at < 0 || before < 0 || text.slice(at + 10, at + 10 + before).includes("\r")) throw new EmailError(`The number ${number} is not in the subject.`);
  if (before > LETTERS_BEFORE || /[^A-Za-z ]/.test(text.slice(at + 10, at + 10 + before))) {
    throw new EmailError(`Only a short word or two, of letters and spaces, can come before the number in the subject.`);
  }
  return {
    signed: [...Array.from(signed, BigInt), ...Array(LONGEST - signed.length).fill(0n)],
    size: BigInt(size), signature, subjectAt: lowestFirst(at, 10), numberAt: lowestFirst(before, 4),
  };
}

// ---- A subject that looks like nothing ----------------------------------------

const STARTS = ["Parcel", "Order", "Tracking", "Booking", "Delivery", "Package"];
const ENDS = [", arriving today", ", arriving tomorrow", ", left with the neighbor", ", needs a signature", ", from the shoe shop", ", for Saturday",
  ", small box", ", please keep this", ", thanks", ", to pick up", ", by noon", ", ok", ", 2 kg", ", front door", ", gift"];
const pick = (list) => list[crypto.getRandomValues(new Uint32Array(1))[0] % list.length];

/** A subject of exactly this many letters with the number in it. */
export function subjectOf(number, length) {
  const start = pick(STARTS.filter((word) => word.length + 1 + number.length <= length));
  if (!start) throw new EmailError(`The subject needs at least ${number.length + 6} letters.`);
  let subject = `${start} ${number}`;
  let left = ENDS.toSorted(() => pick([-1, 1]));
  while (subject.length < length) {
    left = left.filter((words) => words.length <= length - subject.length);
    const words = left.shift() ?? ".";
    subject += words;
  }
  return subject;
}

/**
 * How long the subject has to be, going by an email already sent from the same
 * address to the same address. Good to a letter or two, because servers add ids
 * whose length can vary.
 */
export function subjectLength(earlier, atLeast = 28) {
  const rest = earlier.signed.length - new TextEncoder().encode(earlier.subject).length;
  return atLeast + missing(rest + atLeast);
}
