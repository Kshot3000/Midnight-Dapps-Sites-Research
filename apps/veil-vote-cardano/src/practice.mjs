// A practice ballot run by the compiled contract in memory. The wallet
// signatures are real. No proof is made and nothing is sent.
import { ed25519 } from "@noble/curves/ed25519.js";
import { bytesToHex, concatBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import { TESTNET, keyHash, readWalletAnswer, signInText, signedBytes, stakeAddress } from "./cardano.mjs";
import { CHOICES, ticketFor } from "./contract.mjs";
import { questionId } from "./question.mjs";
import { openSimulator } from "./simulator.mjs";
import { buildSnapshot } from "./snapshot.mjs";
import { publicKeyOf, randomLocks, randomScalar, readTotals } from "./tally.mjs";

export const QUESTION = "Should Cardano’s big spending votes be secret ballots?";
const OTHERS = [[1_250n, "yes"], [48_000n, "no"], [310n, "yes"], [92_400n, "yes"], [75_500n, "abstain"], [6_800n, "no"]];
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

/** you: { tag, hash, ada }. onChange gets the public record after every step. */
export async function openPractice(you, onChange) {
  const others = OTHERS.map(([ada, choice]) => ({ ...practiceWallet(ada, you.tag), choice, ticket: { secret: random(), ada } }));
  const people = [you, ...others];
  const snapshot = buildSnapshot(people);
  const keepers = [randomScalar(), randomScalar(), randomScalar()];
  const ends = Math.floor(Date.now() / 1000) + 86_400;
  const poll = await openSimulator(questionId(QUESTION), snapshot.root, BigInt(you.tag), BigInt(ends), keepers.map(publicKeyOf));
  const ticket = { secret: random(), ada: you.ada };
  const textFor = (secret) => signInText(poll.address, ticketFor(secret));

  const record = () => {
    const state = poll.ledger();
    return {
      signedIn: [...state.signedIn].map(([hash, ada]) => ({ address: stakeAddress(hash, you.tag), ada })),
      ballots: [...state.ballots].map(([marker, { answers }]) => ({ marker: marker.toString(16).padStart(64, "0"), sealed: answers.map(({ byPair }) => byPair[0].x.toString(16).padStart(64, "0")) })),
      result: state.result.is_some ? state.result.value : undefined,
    };
  };
  const call = async (...args) => { await poll.call(...args); onChange(record()); };
  async function signIn(who, answer, secret) {
    const { key, signature, circuit } = readWalletAnswer(answer, who, textFor(secret));
    if (!poll.ledger().stakeKeys.member(who.hash)) await call("proveKey", {}, key, who.hash);
    await call(circuit, { signature, snapshotPath: snapshot.path(people.indexOf(who)) }, who.hash, who.ada, ticketFor(secret));
  }
  const cast = (choice, ticket) => call("vote", { ticket, choice: CHOICES.indexOf(choice), locks: randomLocks() });

  // The other voters come in while you are busy with your wallet.
  const ready = (async () => {
    for (const [slot, keeperSecret] of keepers.entries()) await poll.call("keeperReady", { keeperSecret }, BigInt(slot));
  })();
  const crowd = ready.then(async () => { for (const who of others) await signIn(who, practiceSign(who, textFor(who.ticket.secret)), who.ticket.secret); });
  crowd.catch(() => {});

  return {
    text: textFor(ticket.secret),
    async signIn(answer) { await ready; await signIn(you, answer, ticket.secret); },
    /** Votes for you somewhere in the middle of the others. */
    async vote(choice) {
      await crowd;
      const queue = others.map((who) => () => cast(who.choice, who.ticket));
      queue.splice(1 + Math.floor(Math.random() * (queue.length - 1)), 0, () => cast(choice, ticket));
      for (const next of queue) await next();
    },
    async voteAgain(choice) { await cast(choice, ticket); },
    async count() {
      poll.clock.now = ends;
      for (const [marker] of poll.ledger().ballots) await call("addBallot", {}, marker);
      for (const slot of [0, 2]) await call("openTotal", { keeperSecret: keepers[slot] }, BigInt(slot));
      const { totals, keepers: used } = readTotals(poll.ledger());
      await call("publish", {}, totals, ...used);
      return totals;
    },
  };
}
