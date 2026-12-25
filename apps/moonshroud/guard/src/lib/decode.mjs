// Opens a serialized transaction with Midnight's own ledger library and
// reports what it does in plain data. The library is passed in so the same
// code runs in the extension and in Node tests.
import { fromBase64, fromHex } from "./codec.mjs";
import { encodeAddress } from "./address.mjs";

const HEADER = /^midnight:transaction\[v(\d+)\]\(([^)]*)\)/;

export function readHeader(bytes) {
  const text = Array.from(bytes.subarray(0, 160), (b) => String.fromCharCode(b)).join("");
  const match = HEADER.exec(text);
  if (!match) return null;
  const parts = match[2].split(",").map((p) => p.replace(/\[v\d+\]$/, ""));
  return { version: Number(match[1]), proof: parts[1], binding: parts[2] };
}

const PROOFS = { proof: "proof", "proof-preimage": "pre-proof" };
const BINDINGS = { "embedded-fr": "pre-binding", "pedersen-schnorr": "binding" };

export function decodeTransaction(ledger, text, network) {
  const bytes = typeof text === "string" ? fromHex(text) ?? fromBase64(text) : null;
  if (!bytes || !bytes.length) return { ok: false, reason: "The transaction is not in a format Moonshroud can open." };
  const header = readHeader(bytes);
  if (!header) return { ok: false, reason: "This data is not a Midnight transaction." };
  if (!PROOFS[header.proof] || !BINDINGS[header.binding]) return { ok: false, reason: "This is a kind of Midnight transaction Moonshroud does not know." };
  let tx;
  try {
    tx = ledger.Transaction.deserialize("signature", PROOFS[header.proof], BINDINGS[header.binding], bytes);
  } catch {
    return { ok: false, reason: "The transaction could not be opened. It may be damaged or made for another ledger version." };
  }
  try {
    return { ok: true, ...summarize(ledger, tx, network) };
  } catch {
    return { ok: false, reason: "The transaction opened, but part of it could not be read." };
  }
}

function summarize(ledger, tx, network) {
  const named = /^\w+ \{ network_id: "([^"]*)"/.exec(tx.toString(true))?.[1] ?? null;
  const shownNetwork = named ?? network;
  const calls = [];
  const deploys = [];
  const updates = [];
  const outputs = [];
  const dustChanges = [];
  const segments = [0];
  const ownCoins = new Map();

  for (const [segment, intent] of tx.intents ?? []) {
    segments.push(segment);
    for (const action of intent.actions) {
      if (action instanceof ledger.ContractCall) {
        const name = action.entryPoint;
        calls.push({ address: action.address, entryPoint: typeof name === "string" ? name : new TextDecoder().decode(name) });
      } else if (action instanceof ledger.ContractDeploy) deploys.push({ address: action.address });
      else if (action instanceof ledger.MaintenanceUpdate) updates.push({ address: action.address, count: action.updates.length });
      else throw new Error("unknown contract action");
    }
    for (const offer of [intent.guaranteedUnshieldedOffer, intent.fallibleUnshieldedOffer]) {
      // Coins listed here without a signature are for the wallet to sign. They
      // balance out inside the transaction, so nothing below would show them,
      // yet signing hands them over. Only what returns to the same owner stays.
      const unsigned = (offer?.inputs ?? []).filter((_, i) => !offer.signatures[i]);
      const back = new Map();
      for (const coin of unsigned) {
        const key = `${ledger.addressFromKey(coin.owner)}:${coin.type}`;
        back.set(key, (back.get(key) ?? 0n) + coin.value);
      }
      for (const out of offer?.outputs ?? []) {
        const key = `${out.owner}:${out.type}`;
        if (back.has(key)) back.set(key, back.get(key) - out.value);
      }
      for (const [key, value] of back) {
        const type = key.split(":")[1];
        if (value > 0n) ownCoins.set(type, (ownCoins.get(type) ?? 0n) + value);
      }
      for (const out of offer?.outputs ?? []) {
        outputs.push({ value: out.value, type: out.type, recipient: encodeAddress("unshielded", shownNetwork, fromHex(out.owner)) });
      }
    }
    for (const change of intent.dustActions?.registrations ?? []) dustChanges.push({ stops: change.dustAddress === undefined });
  }

  // A shortfall is what the transaction spends without paying for. Balancing
  // it means the wallet pays, so this is the real price of approving.
  // A private payment can sit in a segment that has no intent, so those
  // segments count as well. Missing one would hide what it takes.
  segments.push(...(tx.fallibleOffer?.keys() ?? []));
  const cost = new Map();
  const surplus = new Map();
  const paidIn = new Set();
  const gainedIn = new Set();
  for (const segment of new Set(segments)) {
    for (const [token, amount] of tx.imbalances(segment)) {
      if (token.tag === "dust" || amount === 0n) continue;
      const side = amount < 0n ? cost : surplus;
      (amount < 0n ? paidIn : gainedIn).add(segment);
      const key = `${token.tag}:${token.raw}`;
      side.set(key, (side.get(key) ?? 0n) + (amount < 0n ? -amount : amount));
    }
  }
  for (const [type, value] of ownCoins) cost.set(`unshielded:${type}`, (cost.get(`unshielded:${type}`) ?? 0n) + value);
  // Every segment but the first can fail by itself. A gain there is only safe
  // when what pays for it is in the same one.
  const gainCanFail = [...gainedIn].some((g) => g !== 0 && [...paidIn].some((p) => p !== g));
  const list = (side) => [...side].map(([key, value]) => ({ kind: key.split(":")[0], type: key.split(":")[1], value }));
  const offers = [tx.guaranteedOffer, ...(tx.fallibleOffer?.values() ?? [])].filter(Boolean);
  return {
    network: named,
    calls, deploys, updates, outputs, dustChanges,
    walletPays: list(cost),
    walletGets: list(surplus),
    ownCoins: list(new Map([...ownCoins].map(([type, value]) => [`unshielded:${type}`, value]))),
    gainCanFail,
    shieldedOutputs: offers.reduce((n, offer) => n + offer.outputs.length, 0),
    claimsRewards: tx.rewards ? { value: tx.rewards.value } : null,
  };
}
