// RSA-2048 worked out in the pieces the contract checks. See checkProduct in
// contract/signed-nobody.compact.
const LIMBS = 18;
const WIDTH = 120n;
const BASE = 1n << WIDTH;
const SHIFT = 1n << 126n;

export const toLimbs = (value) => Array.from({ length: LIMBS }, (_, index) => (value >> (WIDTH * BigInt(index))) & (BASE - 1n));
export const fromLimbs = (limbs) => limbs.reduceRight((sum, limb) => (sum << WIDTH) + limb, 0n);
export const bytesToNumber = (bytes) => bytes.reduce((sum, byte) => (sum << 8n) + BigInt(byte), 0n);
export const toBig = (bytes) => ({ limbs: toLimbs(bytesToNumber(bytes)) });

function reduce(a, b, modulus) {
  const product = a * b;
  const [x, y, q, n, r] = [a, b, product / modulus, modulus, product % modulus].map(toLimbs);
  const carries = [];
  let carry = 0n;
  for (let column = 0; column < 2 * LIMBS - 2; column += 1) {
    let sum = carry - (r[column] ?? 0n);
    for (let i = Math.max(0, column - LIMBS + 1); i <= Math.min(column, LIMBS - 1); i += 1) sum += x[i] * y[column - i] - q[i] * n[column - i];
    carry = sum / BASE; // Always exact, because the low digits cancel out.
    carries.push(carry + SHIFT);
  }
  return { quotient: q, remainder: r, carries };
}

/** signature ^ 65537 mod modulus, as sixteen squarings and one multiplication. */
export function reductions(signature, modulus) {
  const s = fromLimbs(signature.limbs);
  const n = fromLimbs(modulus.limbs);
  const steps = [];
  let power = s;
  for (let step = 0; step < 17; step += 1) {
    steps.push(reduce(power, step < 16 ? power : s, n));
    power = fromLimbs(steps.at(-1).remainder);
  }
  return steps;
}
