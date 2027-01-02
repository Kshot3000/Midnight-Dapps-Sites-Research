// A started ballot on a pretend ledger: the contract's own rules, without proofs.
import { createCircuitContext, createConstructorContext, sampleContractAddress } from "@midnight-ntwrk/compact-runtime";
import { ed25519 } from "@noble/curves/ed25519.js";
import { TESTNET, keyHash, readWalletAnswer, signInText } from "../src/cardano.mjs";
import { CHOICES } from "../src/choices.mjs";
import { sizeOf } from "../src/lists.mjs";
import { addVotes, placeOf, readBallot, termsId } from "../src/open-ballot.mjs";
import { invitationHash, openContract, readOpenLedger, ticketFor } from "../src/open-contract.mjs";
import { publicKeyOf, randomLocks, randomScalar } from "../src/tally.mjs";
import { walletSign } from "./helpers.mjs";

const NOBODY = "00".repeat(32);
export const START = 1_800_000_000, SIGNING = START + 3600, VOTING = START + 7200;
export const random = () => crypto.getRandomValues(new Uint8Array(32));
export const newTicket = () => BigInt(`0x${Buffer.from(random().slice(1)).toString("hex")}`);

/** A made-up Cardano wallet. ada: what the list says it has. */
export function cardanoWallet(ada, { tag = TESTNET, lace = false } = {}) {
  const secretKey = random();
  return { secretKey, lace, tag, ada, hash: keyHash(ed25519.getPublicKey(secretKey)), ticket: newTicket() };
}
/** What a wallet posts to sign in, signed with Emurgo's library. */
export function signInFor(who, address, ticket = ticketFor(who.ticket)) {
  const text = signInText(address, ticket), answer = walletSign(who.secretKey, Uint8Array.of(who.tag, ...who.hash), text, { lace: who.lace });
  return readWalletAnswer(answer, who, text).post;
}

export async function startBallot({ terms, people = [] }) {
  const keepers = [randomScalar(), randomScalar(), randomScalar()], invitations = [random(), random()], address = sampleContractAddress();
  const made = await openContract.initialState(createConstructorContext({}, NOBODY), termsId(terms), BigInt(SIGNING), BigInt(VOTING), invitations.map((each) => invitationHash(each)), publicKeyOf(keepers[0]));
  let state = made.currentContractState.data, time = START;
  async function call(circuit, privateState, ...args) {
    const context = createCircuitContext({ circuitId: circuit, contractAddress: address, coinPublicKeyOrZswapState: NOBODY, contractState: state, privateState, time });
    const { callContext, callProofDataTrace: [{ publicTranscript }] } = (await openContract.impureCircuits[circuit](context, ...args)).context;
    state = callContext.currentQueryContext.state;
    return publicTranscript;
  }
  const find = async (hash) => { const who = people.find((each) => Buffer.compare(Buffer.from(each.hash), Buffer.from(hash)) === 0); return who?.ada ? sizeOf(who.ada) : undefined; };
  const look = () => readBallot(readOpenLedger(state), { address, terms, find, now: time });
  const self = {
    address, keepers, invitations, call, look,
    record: () => readOpenLedger(state),
    wait: (until) => { time = until; },
    signIn: (who, post = signInFor(who, address)) => call("signIn", {}, post),
    keeper: (slot, over = {}) => call("beKeeper", { invitation: invitations[slot - 1], keeperSecret: keepers[slot], ...over }, BigInt(slot)),
    /** over: what a cheat would change. */
    async vote(who, choice, over = {}) {
      const { voters, roll } = await look(), place = placeOf(voters, who.ticket);
      return call("vote", { ticketSecret: who.ticket, ticketWeight: place?.weight ?? 1n, rollPath: roll?.path(place?.index ?? 0) ?? { siblings: Array(12).fill(0n), right: Array(12).fill(false) }, choice: CHOICES.indexOf(choice), locks: randomLocks(), ...over });
    },
    async open(slot, { key = keepers[slot], hints } = {}) {
      const { ballots } = await look();
      return call("openTotal", { keeperSecret: key }, BigInt(slot), hints ?? addVotes(ballots).map(({ hint }) => hint));
    },
  };
  return self;
}
