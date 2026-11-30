// Fixed SIMULATED sample requests for the Moonshroud review core.
// Every site, address and amount below is schematic sample data —
// no real wallet, no real site, no real funds. Networks named are
// Preview / Preprod, which are testnets.

export const SAMPLE_REQUESTS = [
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
      method: "transferTransaction",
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
];
