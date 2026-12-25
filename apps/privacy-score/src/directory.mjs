// Privacy Score Directory — dataset (CLAUDE-SCORE-1, backlog idea #8).
//
// Scope of this slice: ONLY the apps in this repository, self-assessed
// from each app's own README (the `evidence` path). No external dApp is
// rated yet — rating someone else's product needs their evidence, not
// our reading of their marketing. Every claim below was read from the
// cited file; where a README states a caveat, the caveat is scored, not
// hidden.

export const DIRECTORY = [
  {
    id: "dust-planner",
    name: "DUST Planner Pro",
    appPath: "apps/dust-planner",
    evidence: "apps/dust-planner/README.md",
    network: "local-only",
    summary:
      "Static local planner for modelled DUST generation and fee capacity. Not a wallet: it connects to no network, requests no keys and submits no transactions, and reads no live balance.",
    shares: [],
    proves: [],
    keepsPrivate: ["NIGHT amount, registration state and planned fee spend — typed into a local page and never sent anywhere"],
    collectsOffChain: [],
  },
  {
    id: "idea-lab",
    name: "Midnight Ideas Lab",
    appPath: "apps/idea-lab",
    evidence: "apps/idea-lab/README.md",
    network: "local-only",
    summary:
      "Local workbench of deterministic starter exercises over visible synthetic fixtures. Scenarios generate no proofs, store no credentials, handle no funds and make no network requests during evaluation.",
    shares: [],
    proves: [],
    keepsPrivate: ["Scenario choices and results — held in the tab and cleared on reload"],
    collectsOffChain: [],
  },
  {
    id: "nightpass",
    name: "NightPass",
    appPath: "apps/nightpass",
    evidence: "apps/nightpass/README.md",
    network: "local simulator",
    summary:
      "Reusable credential passport (the NightAttest protocol): an issuer registers an opaque commitment; the holder answers a verifier's fresh challenge. This slice is the local simulator — no wallet, no network, no proof generation. The protocol's live run is NightAttest's Preview testnet run.",
    shares: [
      { item: "credential commitment (an opaque hash on the simulated ledger)", sensitive: false },
      { item: "credential expiry epoch and the issuer-advanced epoch counter", sensitive: false },
      { item: "accepted challenge after a successful presentation", sensitive: false },
    ],
    proves: ["a valid, unrevoked, unexpired credential answered the verifier's fresh challenge"],
    keepsPrivate: ["credential secret", "credential attribute values", "Merkle path"],
    collectsOffChain: [],
  },
  {
    id: "nightattest",
    name: "NightAttest",
    appPath: "apps/nightattest",
    evidence: "apps/nightattest/README.md",
    network: "Preview testnet",
    summary:
      "Workshop-pass credentials: the browser slice is a simulator (no proof bytes, no wallet, no transactions), and the same contract completed a verified live run on Preview (testnet) on 2026-11-28. The issuer's eligibility check happens off-chain, before registration.",
    shares: [
      { item: "credential commitment, its slot and whether it is active or revoked (the commitment is an opaque hash on-ledger)", sensitive: false },
      { item: "accepted challenge after a successful presentation", sensitive: false },
    ],
    proves: ["the holder controls an active, unrevoked credential — nothing about the holder or the credential's contents"],
    keepsPrivate: ["holder secret", "which commitment is being presented", "Merkle path"],
    collectsOffChain: ["the holder's eligibility evidence — checked by the issuer off-chain before registration"],
  },
  {
    id: "proof-station",
    name: "Midnight Proof Station",
    appPath: "apps/proof-station",
    evidence: "apps/proof-station/README.md",
    network: "Preview testnet",
    summary:
      "Windows console that runs a Preview (testnet) full node, indexer and proof server on the operator's own machine; every published port binds to loopback. The desktop app does not access wallet keys or submit transactions. Caveat from its README: the GUI masks the db-sync database URI and does not write it to disk, but Docker retains it in the local node container configuration.",
    shares: [],
    proves: ["sample proofs over synthetic inputs, checked by the stock CPU verifier"],
    keepsPrivate: ["wallet keys — never accessed", "real circuit witnesses — the README directs operators to keep them on their own machine"],
    collectsOffChain: ["the db-sync database address and login — Docker keeps them in the local container configuration, where anyone with Docker access to that machine can read them"],
  },
  {
    id: "silent-gavel",
    name: "Silent Gavel",
    appPath: "apps/silent-gavel",
    evidence: "apps/silent-gavel/README.md",
    network: "Preview testnet",
    summary:
      "Sealed-bid auction: the browser version is a simulator (no proofs, no wallet, no assets moved), and the contract completed a verified live run on Preview (testnet) on 2026-11-29. The winning price is public by design. Honest caveat from its README: the finalizer is handed each opened bid off-chain to run the winner circuit — designing the private handoff is a prerequisite for funded use.",
    shares: [
      { item: "winning commitment and winning price (public by design at finalization)", sensitive: false },
      { item: "bid count, slot and open/forfeit flags, phase timing", sensitive: false },
    ],
    proves: ["the winner is the highest eligible bid from the complete accepted set — losing amounts are not published, though an equal losing bid can sometimes be inferred"],
    keepsPrivate: ["unopened bids' amounts and nonces"],
    collectsOffChain: ["opened bid amounts and nonces — handed to the finalizer off-chain, losing bids included"],
  },
  {
    id: "android-prover",
    name: "Midnight Prover for Android",
    appPath: "apps/android-prover",
    evidence: "apps/android-prover/README.md",
    network: "Preview testnet",
    summary:
      "Android client for the official proof server 9.0.2: it sends one serialized proving payload to the server and receives the proof. The intended setup runs that server on the phone itself (loopback); pointing it at an off-phone server is an explicit opt-in, and the payload then leaves the device by the user's own choice. The public download is testnet only (Preview and Preprod are testnets). Proving on a real phone was checked on 2026-12-05 with a sample payload.",
    shares: [],
    proves: [],
    keepsPrivate: ["the proving payload, as long as the proof server runs on the same phone"],
    collectsOffChain: ["one serialized proving payload per job — sent to the proof server the user configures (on-phone loopback by default; off-phone only as an explicit opt-in)"],
  },
];
