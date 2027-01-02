const HEX = /^[0-9a-f]{64}$/;
const LETTERS = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";

/** The 32 bytes of a Midnight public key, as wallets write it (Bech32m), in hex. Some wallets give the hex itself. */
export function publicKey(text) {
  if (HEX.test(text)) return text;
  const lower = text.toLowerCase(), split = lower.lastIndexOf("1"), values = [...lower.slice(split + 1)].map((letter) => LETTERS.indexOf(letter));
  const head = [...lower.slice(0, split)].map((letter) => letter.charCodeAt(0));
  let check = 1;
  for (const value of [...head.map((code) => code >> 5), 0, ...head.map((code) => code & 31), ...values]) {
    const top = check >>> 25;
    check = ((check & 0x1ffffff) << 5) ^ value;
    [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3].forEach((word, i) => { if ((top >>> i) & 1) check ^= word; });
  }
  const bytes = [];
  let bits = 0, held = 0;
  for (const value of values.slice(0, -6)) {
    held = (held << 5) | value;
    bits += 5;
    if (bits >= 8) { bits -= 8; bytes.push((held >> bits) & 255); held &= (1 << bits) - 1; }
  }
  if (split < 1 || values.includes(-1) || check >>> 0 !== 0x2bc830a3 || bytes.length !== 32) throw new Error("Your wallet gave an address this page can’t read.");
  return bytes.map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
