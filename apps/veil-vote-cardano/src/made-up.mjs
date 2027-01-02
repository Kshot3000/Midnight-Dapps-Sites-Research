// A made-up Cardano wallet, for people who don't have one here. Its signatures are real.
import { ed25519 } from "@noble/curves/ed25519.js";
import { bytesToHex, concatBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import { TESTNET, keyHash, signedBytes } from "./cardano.mjs";

const random = () => crypto.getRandomValues(new Uint8Array(32));

export function practiceWallet(ada, tag = TESTNET) {
  const secretKey = random();
  return { secretKey, tag, hash: keyHash(ed25519.getPublicKey(secretKey)), ada };
}

/** Answers like a wallet's signData does: a COSE_Sign1 envelope and a COSE key, in hex. */
export function practiceSign({ secretKey, ...account }, text) {
  const { headers, bytes } = signedBytes(account, text);
  const envelope = concatBytes(
    Uint8Array.of(0x84, 0x58, 0x2a), headers, Uint8Array.of(0xa1, 0x66), utf8ToBytes("hashed"), Uint8Array.of(0xf4, 0x58, 0xa0),
    utf8ToBytes(text), Uint8Array.of(0x58, 0x40), ed25519.sign(bytes, secretKey),
  );
  const key = concatBytes(Uint8Array.of(0xa4, 0x01, 0x01, 0x03, 0x27, 0x20, 0x06, 0x21, 0x58, 0x20), ed25519.getPublicKey(secretKey));
  return { signature: bytesToHex(envelope), key: bytesToHex(key) };
}
