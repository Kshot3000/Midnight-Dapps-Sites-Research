// Fixed SIMULATED sample requests for the Moonshroud review core.
// Every site, address and amount below is schematic sample data —
// no real wallet, no real site, no real funds. Networks named are
// Preview / Preprod, which are testnets.

// The set is frozen all the way down (CLAUDE-SHROUD-116): the
// samples are the fixed record every surface and suite reads to
// know what each case is, and the array was handed out live —
// any holder of the import could rewrite a sample in place
// (probe on main 3f217d9: setting the replayed-challenge
// sample's challengeFresh to true flipped its review from high
// to low risk, silently softening the very case the set exists
// to exercise).
function freezeDeep(value) {
  if (value === null || typeof value !== "object") return value;
  for (const key of Object.keys(value)) freezeDeep(value[key]);
  return Object.freeze(value);
}

export const SAMPLE_REQUESTS = freezeDeep([
  {
    id: "connect-workshop",
    label: "A workshop site asks to connect",
    request: { method: "connect", origin: "https://workshop.example", network: "preview" },
  },
  {
    id: "present-over21",
    label: "A relying site asks for an over-21 NightPass presentation (fresh challenge, origin matches the tab)",
    request: {
      method: "presentCredential",
      origin: "https://tickets.example",
      network: "preview",
      params: { claim: "holder is over 21", challenge: "sample-challenge-7f3a", challengeFresh: true, originMatchesTab: true },
    },
  },
  {
    id: "present-replayed-challenge",
    label: "A presentation request arrives with a REUSED challenge",
    request: {
      method: "presentCredential",
      origin: "https://tickets.example",
      network: "preview",
      params: { claim: "holder is over 21", challenge: "sample-challenge-7f3a", challengeFresh: false, originMatchesTab: true },
    },
  },
  {
    id: "present-origin-mismatch",
    label: "A presentation request whose origin does NOT match the active tab",
    request: {
      method: "presentCredential",
      origin: "https://other.example",
      network: "preview",
      params: { claim: "holder is over 21", challenge: "sample-challenge-91bc", challengeFresh: true, originMatchesTab: false },
    },
  },
  {
    id: "transfer-testnet",
    label: "A site asks to transfer a sample amount on Preview (testnet)",
    request: {
      method: "makeTransfer",
      origin: "https://workshop.example",
      network: "preview",
      params: { recipient: "sample-recipient-address", amount: "10 (sample units)" },
    },
  },
  {
    id: "submit-mainnet",
    label: "A submission request naming a non-testnet network — must be blocked",
    request: { method: "submitTransaction", origin: "https://workshop.example", network: "mainnet" },
  },
  {
    id: "sign-data",
    label: "A site asks for a data signature",
    request: { method: "signData", origin: "https://forum.example", network: "preprod" },
  },
]);
