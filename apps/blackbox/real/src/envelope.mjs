// The sealed envelopes. All of this happens in the browser.
//
// Reports are locked with a lock whose key is cut into parts, one for each person in the
// group (Shamir's secret sharing). A report carries its writer's part. An empty envelope
// carries noise that looks just like one. Every envelope is then sealed for the reader.
//
// So only the reader can unseal the envelopes, and finds parts that are all just numbers.
// Enough true parts give the key and open every report. With one part too few the numbers
// fit any key, so nobody can tell how many reports there are, or if there are any.
const IV = new Uint8Array(12); // Every seal has a key of its own, so this can stay the same.
const POINT = 65, TAG = 16, PART = 64;
export const ENVELOPE = 768;
/** How long a report can be, in bytes. */
export const LONGEST = ENVELOPE - 2 * (POINT + TAG) - PART;

const utf8 = new TextEncoder(), { subtle } = crypto, ECDH = { name: "ECDH", namedCurve: "P-256" };
const random = (length) => crypto.getRandomValues(new Uint8Array(length));
const join = (...parts) => { const all = new Uint8Array(parts.reduce((sum, { length }) => sum + length, 0)); let at = 0; for (const part of parts) { all.set(part, at); at += part.length; } return all; };
const hash = async (domain, ...parts) => new Uint8Array(await subtle.digest("SHA-256", join(utf8.encode(domain), ...parts)));
const same = (a, b) => a.length === b.length && a.every((byte, i) => byte === b[i]);
const base64 = (bytes) => btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
const unbase64 = (text) => Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (letter) => letter.charCodeAt(0));

// ---- Seals ---------------------------------------------------------------------------------

/** { public: 65 bytes, secret: 32 bytes }. */
export async function newPair() {
  const { d, x, y } = await subtle.exportKey("jwk", (await subtle.generateKey(ECDH, true, ["deriveBits"])).privateKey);
  return { public: join([4], unbase64(x), unbase64(y)), secret: unbase64(d) };
}
/** Throws if these bytes can't be a key to seal for. */
export const publicKey = (bytes) => subtle.importKey("raw", bytes, ECDH, false, []);
const secretKey = (pair) => subtle.importKey("jwk", { kty: "EC", crv: "P-256", d: base64(pair.secret), x: base64(pair.public.slice(1, 33)), y: base64(pair.public.slice(33)) }, ECDH, false, ["deriveBits"]);

// A new key for every seal, and the key for the lock comes from both. Nobody keeps the new one,
// so not even whoever sealed it can open it again or prove what is in it.
const keyFor = async (mine, theirs, kind, once, to, use) => subtle.importKey("raw", await hash(`blackbox:${kind}:v1`, new Uint8Array(await subtle.deriveBits({ name: "ECDH", public: theirs }, mine, 256)), once, to), "AES-GCM", false, [use]);
async function seal(bytes, to, kind, about) {
  const once = await newPair(), key = await keyFor(await secretKey(once), await publicKey(to), kind, once.public, to, "encrypt");
  return join(once.public, new Uint8Array(await subtle.encrypt({ name: "AES-GCM", iv: IV, additionalData: about }, key, bytes)));
}
async function unseal(bytes, pair, kind, about) {
  const once = bytes.slice(0, POINT), key = await keyFor(await secretKey(pair), await publicKey(once), kind, once, pair.public, "decrypt");
  return new Uint8Array(await subtle.decrypt({ name: "AES-GCM", iv: IV, additionalData: about }, key, bytes.slice(POINT)));
}

const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
/** Ten letters that stand for the reader's key, so that people can compare them out loud. */
export async function readerCode(key) {
  let number = numberOf(await hash("blackbox:reader:v1", key)), code = "";
  for (let i = 0; i < 10; i++) { code += LETTERS[Number(number % 31n)]; number /= 31n; }
  return `${code.slice(0, 5)} ${code.slice(5)}`;
}

// ---- A key in parts --------------------------------------------------------------------------

// The order of P-256, so that the whole key is one that opens a seal.
const N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;
const mod = (n) => ((n % N) + N) % N;
const numberOf = (bytes) => bytes.reduce((all, byte) => all * 256n + BigInt(byte), 0n);
const bytesOf = (number) => Uint8Array.from(number.toString(16).padStart(64, "0").match(/../g), (pair) => Number.parseInt(pair, 16));
function randomNumber() { for (;;) { const n = numberOf(random(32)); if (n && n < N) return n; } }
function inverse(n) { let [a, b, x, y] = [mod(n), N, 1n, 0n]; while (a > 1n) { const q = a / b; [a, b] = [b, a % b]; [x, y] = [y, x - q * y]; } return mod(x); }
const checkOf = (secret) => hash("blackbox:check:v1", secret);

/** Makes a lock and cuts its key into parts. `needed` of them are enough. Only the parts are left afterwards. */
export async function newLock(people, needed) {
  const pair = await newPair(), curve = [numberOf(pair.secret), ...Array.from({ length: needed - 1 }, randomNumber)];
  // The place on the curve is random too, so a part doesn't say whose it is.
  const parts = Array.from({ length: people }, () => { const x = randomNumber(); return join(bytesOf(x), bytesOf(curve.reduceRight((sum, each) => mod(sum * x + each), 0n))); });
  return { lock: pair.public, check: await checkOf(pair.secret), parts };
}
const pointOf = (part) => ({ x: numberOf(part.slice(0, 32)), y: numberOf(part.slice(32)) });
/** How high the curve through these points is at x. */
function curveAt(points, x) {
  let sum = 0n;
  for (const a of points) {
    let above = a.y, below = 1n;
    for (const b of points) if (b !== a) { above = mod(above * (x - b.x)); below = mod(below * (a.x - b.x)); }
    sum += above * inverse(below);
  }
  return mod(sum);
}
function* choose(from, count, start = 0) {
  if (!count) { yield []; return; }
  for (let i = start; i <= from.length - count; i++) for (const rest of choose(from, count - 1, i + 1)) yield [from[i], ...rest];
}

// ---- Envelopes -------------------------------------------------------------------------------

export const sizeOf = (text) => utf8.encode(text.trim()).length;

/**
 * One sealed envelope, always the same size. box: { address, reader, lock }.
 * With a report it takes the writer's part. Without one (report undefined) it's empty, and the part stays out of it.
 */
export async function fill({ address, reader, lock }, { report, part }) {
  const text = utf8.encode(report?.trim() ?? ""), page = new Uint8Array(LONGEST), about = utf8.encode(address);
  if (report !== undefined && !text.length) throw new Error("Write something first, or send an empty envelope.");
  if (text.length > LONGEST) throw new Error("That’s too long for the envelope. Make it a little shorter.");
  page.set(text);
  const inside = join(report === undefined ? join(bytesOf(randomNumber()), bytesOf(randomNumber())) : part, await seal(page, lock, "report", about));
  return seal(inside, reader, "envelope", about);
}

/**
 * What the reader does. Gives the reports, or undefined if there aren't enough to open them. That is
 * all it can find out. box: { address, lock, check, needed, envelopes }, reader: { public, secret }.
 */
export async function open({ address, lock, check, needed, envelopes }, reader) {
  const about = utf8.encode(address), found = new Map();
  for (const envelope of envelopes) {
    try {
      const inside = await unseal(envelope, reader, "envelope", about), point = pointOf(inside.slice(0, PART));
      // Somebody who copies an envelope out of the box still adds only the one part that was in it.
      if (point.x < N && point.y < N && !found.has(point.x)) found.set(point.x, { ...point, report: inside.slice(PART) });
    } catch { /* Not an envelope for this reader and this box. */ }
  }
  const points = [...found.values()];
  // Up to 42,504 ways to choose five out of twenty-four, so the slow part is done once for each pair.
  for (const a of points) a.past = new Map(points.filter((b) => b !== a).map((b) => [b, mod(-b.x * inverse(a.x - b.x))]));
  for (const some of choose(points, needed)) {
    const secret = bytesOf(mod(some.reduce((sum, a) => sum + some.reduce((weight, b) => b === a ? weight : weight * a.past.get(b) % N, a.y), 0n)));
    if (!same(await checkOf(secret), check)) continue;
    const reports = [], unreadable = [];
    for (const { x, y, report } of points) if (curveAt(some, x) === y) {
      try { reports.push(new TextDecoder().decode(await unseal(report, { public: lock, secret }, "report", about)).replace(/\0+$/, "")); } catch { unreadable.push(x); }
    }
    return { reports, unreadable: unreadable.length };
  }
  return undefined;
}
