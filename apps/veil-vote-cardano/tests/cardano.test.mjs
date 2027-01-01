import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import verifyDataSignature from "@cardano-foundation/cardano-verify-datasignature";
import { ed25519 } from "@noble/curves/ed25519.js";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";
import { MAINNET, TESTNET, keyHash, readStakeAddress, readWalletAnswer, signInText, stakeAddress } from "../src/cardano.mjs";
import { buildSnapshot } from "../src/snapshot.mjs";
import { questionId } from "../src/question.mjs";
import { connect, findWallets } from "../src/wallet.mjs";
import { person, walletSign } from "./helpers.mjs";

const alice = person(1, 10n);
const text = signInText("ab".repeat(32), new Uint8Array(32).fill(5));
const answer = walletSign(alice.secretKey, Uint8Array.of(TESTNET, ...alice.hash), text);

test("stake addresses read and write", () => {
  // The example in CIP-19.
  const example = "stake1uyehkck0lajq8gr28t9uxnuvgcqrc6070x3k9r8048z8y5gh6ffgw";
  const { tag, hash } = readStakeAddress(example);
  assert.equal(tag, MAINNET);
  assert.equal(stakeAddress(hash, tag), example);
  assert.throws(() => readStakeAddress(example.replace("5gh6ffgw", "5gh6ffgq")), /not a Cardano stake address/);
  assert.throws(() => readStakeAddress("stake178phkx6acpnf78fuvxn0mkew3l0fd058hzquvz7w36x4gtcccycj5"), /belongs to a script/);
  assert.throws(() => readStakeAddress("addr1xyz"), /not a Cardano stake address/);
});

test("the Cardano Foundation's own checker accepts the same signature", () => {
  assert.equal(verifyDataSignature(answer.signature, answer.key, text, stakeAddress(alice.hash, TESTNET)), true);
  const { publicKey, key } = readWalletAnswer(answer, alice, text);
  assert.deepEqual(keyHash(publicKey), alice.hash);
  assert.equal(typeof key.x, "bigint");
  const lace = walletSign(alice.secretKey, Uint8Array.of(TESTNET, ...alice.hash), text, { lace: true });
  assert.equal(verifyDataSignature(lace.signature, lace.key, text, stakeAddress(alice.hash, TESTNET)), true);
  assert.equal(readWalletAnswer(lace, alice, text).circuit, "signInLace");
});

test("a signature from the released Lace wallet is read", () => {
  const lace = JSON.parse(readFileSync(new URL("lace-answer.json", import.meta.url), "utf8"));
  assert.equal(verifyDataSignature(lace.signature, lace.key, lace.text, lace.address), true);
  assert.equal(readWalletAnswer(lace, readStakeAddress(lace.address), lace.text).circuit, "signInLace");
});

test("wallets that are loading, switching accounts or refusing are handled", async () => {
  const reward = bytesToHex(Uint8Array.of(TESTNET, ...alice.hash));
  const wallet = (answers, signData) => ({ calls: 0, async enable() { this.calls += 1; const next = answers.shift(); return { getRewardAddresses: async () => { if (next.code) throw next; return next; }, signData }; } });
  assert.deepEqual(findWallets({ a: { name: "lace", enable() {} }, b: { name: "lace", enable() {} } }).map(({ name }) => name), ["Lace"]);

  const switched = wallet([{ code: -4, info: "account changed" }, [reward]], async () => { throw { code: 3, info: "User declined" }; });
  const account = await connect("w", { w: switched });
  assert.equal(switched.calls, 2);
  assert.deepEqual(account.hash, alice.hash);
  await assert.rejects(account.sign(text), /You said no/);

  for (const answers of [[[]], [{ code: -2, info: "no account set" }], [{ code: -4 }, { code: -4 }]]) await assert.rejects(connect("w", { w: wallet(answers) }), /finished loading/);
  await assert.rejects(connect("w", { w: { enable: async () => { throw { code: -2, info: "no account set" }; } } }), /finished loading/);
  await assert.rejects(connect("w", { w: { enable: async () => { throw { code: -3, info: "refused" }; } } }), /You said no/);
  const unable = await connect("w", { w: wallet([[reward]], async () => { throw { code: 2, info: "AddressNotPK" }; }) });
  await assert.rejects(unable.sign(text), /can’t sign with its stake address/);
});

test("a wrong answer from the wallet is explained", () => {
  assert.throws(() => readWalletAnswer(answer, person(2, 1n), text), /different address/);
  assert.throws(() => readWalletAnswer(answer, alice, text.replace("ab", "cd")), /different text/);
  const broken = hexToBytes(answer.signature); broken[broken.length - 40] ^= 1;
  assert.throws(() => readWalletAnswer({ ...answer, signature: bytesToHex(broken) }, alice, text));
  assert.throws(() => readWalletAnswer({ ...answer, signature: "84" }, alice, text), /could not be read/);
});

test("the published snapshot matches its root", () => {
  const file = JSON.parse(readFileSync(new URL("../data/preprod-333.json", import.meta.url), "utf8"));
  const accounts = file.accounts.map(([hash, ada]) => ({ hash: hexToBytes(hash), ada: BigInt(ada) }));
  assert.equal(String(buildSnapshot(accounts).root), file.root);
  assert.equal(accounts.reduce((sum, { ada }) => sum + ada, 0n), BigInt(file.ada));
  assert.deepEqual(file.accounts.map(([hash]) => hash), file.accounts.map(([hash]) => hash).toSorted());
});

test("a question's fingerprint is plain SHA-256", () => {
  assert.equal(bytesToHex(questionId("abc")), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  assert.equal(ed25519.getPublicKey(alice.secretKey).length, 32);
});
