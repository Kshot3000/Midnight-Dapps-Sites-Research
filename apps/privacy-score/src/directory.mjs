// Privacy Score Directory — dataset (CLAUDE-SCORE-1, backlog idea #8).
//
// Scope: ONLY apps in this repository, self-assessed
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
    network: "Preview testnet",
    summary:
      "Planner for modelled DUST generation and fee capacity, with a check of whether the NIGHT at a public address is registered. Not a wallet: it requests no keys and submits no transactions.",
    shares: [],
    proves: [],
    keepsPrivate: ["NIGHT amount, registration state and planned fee spend — typed into the planner and never sent anywhere"],
    collectsOffChain: ["The address you check goes to a network indexer, whose operator can see it and your internet address"],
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
      "Reusable credential passport (the NightAttest protocol): an issuer registers an opaque commitment; the holder answers a site's fresh challenge, and the answer counts only for that site. The browser version is a simulator: no wallet, no network, no proof generation. An earlier version of the contract completed a run on Preview (testnet) on 2026-11-29; the current one has not been deployed.",
    shares: [
      { item: "credential commitment (an opaque hash on the simulated ledger)", sensitive: false },
      { item: "credential expiry epoch and the issuer-advanced epoch counter", sensitive: false },
      { item: "a hash of the site and its challenge after a successful presentation", sensitive: false },
    ],
    proves: ["a valid, unrevoked, unexpired credential answered this site's fresh challenge"],
    keepsPrivate: ["credential secret", "Merkle path", "which site asked, and its challenge"],
    collectsOffChain: [],
  },
  {
    id: "nightattest",
    name: "NightAttest",
    appPath: "apps/nightattest",
    evidence: "apps/nightattest/README.md",
    network: "local simulator",
    summary:
      "Workshop-pass credentials: the browser slice is a simulator (no proof bytes, no wallet, no transactions), and an earlier version of the contract completed a verified live run on Preview (testnet) on 2026-11-28; the current one, whose answers count only for the site that asked, has not been deployed. The issuer's eligibility check happens off-chain, before registration.",
    shares: [
      { item: "credential commitment, its slot and whether it is active or revoked (the commitment is an opaque hash on-ledger)", sensitive: false },
      { item: "a hash of the site and its challenge after a successful presentation", sensitive: false },
    ],
    proves: ["the holder controls an active, unrevoked credential — nothing about the holder or the credential's contents"],
    keepsPrivate: ["holder secret", "which commitment is being presented", "Merkle path", "which site asked, and its challenge"],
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
    network: "local simulator",
    summary:
      "Sealed-bid auction: the browser version is a simulator (no proofs, no wallet, no assets moved), and an earlier version of the contract completed a verified live run on Preview (testnet) on 2026-11-29. The winning price is public by design. Honest caveat from its README: the finalizer (the auctioneer) reads every opened bid, losing ones included, by decrypting it from the ledger with their own key.",
    shares: [
      { item: "winning commitment and winning price (public by design at finalization)", sensitive: false },
      { item: "bid count, slot and open/forfeit flags, phase timing, and each opened bid encrypted for the auctioneer", sensitive: false },
    ],
    proves: ["the winner is the highest eligible bid from the complete accepted set — losing amounts are not published, though an equal losing bid can sometimes be inferred"],
    keepsPrivate: ["unopened bids' amounts and nonces"],
    collectsOffChain: ["opened bid amounts — read by the auctioneer, who decrypts them off-chain, losing bids included"],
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
  {
    id: "eligibility",
    name: "Eligibility Check",
    appPath: "apps/eligibility",
    evidence: "apps/eligibility/README.md",
    network: "local simulator",
    summary:
      "Answers a site's question, such as \"is this visitor at least 21?\", without giving the site the number behind it. An issuer attests the number once. The current contract runs only in a simulator; an earlier version ran on Preview (testnet) on 2026-11-29. Caveats from its README: a site that keeps asking with different minimums can narrow the number down, and an answer does not show who gave it.",
    shares: [
      { item: "credential commitment (an opaque hash), its slot, expiry and whether it is active or revoked", sensitive: false },
      { item: "a one-time key for each answered request, and when it was answered — the key hides the site and the minimum", sensitive: false },
    ],
    proves: ["the number an issuer attested meets the minimum the site asked for"],
    keepsPrivate: ["holder secret (the issuer never receives it)", "which credential answered", "Merkle path"],
    collectsOffChain: ["the attested number, such as an age — the issuer checks and knows it off-chain"],
  },
  {
    id: "payroll",
    name: "Private Payroll Proof",
    appPath: "apps/payroll",
    evidence: "apps/payroll/README.md",
    network: "local simulator",
    summary:
      "Shows a lender or landlord that pay or time in a job meets a minimum, without the exact figure. The current contract runs only in a simulator; an earlier version ran on Preview (testnet) on 2026-11-30. Caveats from its README: a verifier that keeps asking with different minimums can narrow the salary down, and an answer does not show who gave it.",
    shares: [
      { item: "credential commitment (an opaque hash), its slot, expiry and whether it is active or revoked", sensitive: false },
      { item: "a one-time key for each answered request, when it was answered, and whether it was about salary or tenure", sensitive: false },
      { item: "whose contract it is — one run by a single employer points to that employer", sensitive: false },
    ],
    proves: ["the salary or tenure an issuer attested meets the minimum the verifier asked for"],
    keepsPrivate: ["holder secret (the issuer never receives it)", "which credential answered", "Merkle path"],
    collectsOffChain: ["exact salary and tenure — the employer or payroll provider that attests them knows both"],
  },
  {
    id: "nightward",
    name: "NightWard",
    appPath: "apps/nightward",
    evidence: "apps/nightward/README.md",
    network: "local simulator",
    summary:
      "Shows a data buyer or auditor that a donor's consent covers the use they asked about. The current contract runs only in a simulator with invented donors; an earlier version ran on Preview (testnet) on 2026-11-29. Caveats from its README: a consent proof is not legal compliance, and revoking consent cannot take back a copy that was already delivered.",
    shares: [
      { item: "consent commitment (an opaque hash), its slot, end date, whether it is active, and whether the donor or the controller ended it", sensitive: false },
      { item: "a one-time key for each answered request, when it was answered and whether it was a check, an audit or a licence", sensitive: false },
      { item: "each licence's purpose, data class and payment (public by design)", sensitive: false },
    ],
    proves: ["a live consent covers exactly the purpose and data class the asker named"],
    keepsPrivate: ["donor secret (the data controller never receives it)", "which consent answered", "Merkle path"],
    collectsOffChain: ["the donor's records — a data controller holds them, and a licensed copy would go to the buyer off-chain (delivery is not built)"],
  },
  {
    id: "rosca",
    name: "Savings Circle",
    appPath: "apps/rosca",
    evidence: "apps/rosca/README.md",
    network: "local simulator",
    summary:
      "A rotating savings circle (ROSCA): members pay in every round and one of them takes the pot. The current contract runs only in a simulator and moves no money; an earlier version, which showed who paid, ran on Preview (testnet) on 2026-11-30. Caveat from its README: with at most eight members the crowd to hide in is small, and a late payment followed by a draw entry makes the payer easy to guess.",
    shares: [
      { item: "each member's slot and commitment (an opaque hash)", sensitive: false },
      { item: "the fixed contribution, how many paid each round, pot sizes, refunds, and which round a late payment is for", sensitive: false },
      { item: "which slot entered each draw, the number it revealed, who won and who collected — entering shows that slot is paid up", sensitive: false },
    ],
    proves: ["a payment came from a member who had not yet paid that round, without showing which member", "a member entering the draw has paid for every round so far"],
    keepsPrivate: ["member secret", "which slot made a payment, gave notice or took a refund"],
    collectsOffChain: [],
  },
  {
    id: "veil-vote",
    name: "VeilVote",
    appPath: "apps/veil-vote",
    evidence: "apps/veil-vote/README.md",
    network: "local simulator",
    summary:
      "Yes / no / abstain vote for a fixed list of voters. Ballots stay sealed until voting closes, then voters open their own or give a helper a code that opens it, which also shows the helper their vote. It runs only in a simulator and has never been deployed. Caveat from its README: a voter can prove how they voted, so vote buying and pressure are not prevented.",
    shares: [
      { item: "the list of voter keys", sensitive: false },
      { item: "each sealed ballot, its one-time marker and when it arrived", sensitive: false },
      { item: "the vote in every opened ballot, and the count — a unanimous result reveals everyone's vote", sensitive: true },
    ],
    proves: ["the voter is on the list and has not voted before, without showing which name is theirs"],
    keepsPrivate: ["voter secret", "which listed voter cast a ballot", "the vote in any ballot that is never opened"],
    collectsOffChain: [],
  },
  {
    id: "escrow",
    name: "Freelance Escrow",
    appPath: "apps/escrow",
    evidence: "apps/escrow/README.md",
    network: "local simulator",
    summary:
      "Freelance job agreement that ends released, refunded or split by agreement, only ever one. It moves no tokens. The current contract, where a dispute can no longer freeze the job and either side can end one by giving in or agreeing a split, has run only in the simulator; an earlier version completed a verified run on Preview (testnet) on 2026-11-29 covering funding, delivery and release. Caveat from its README: a delivery claim does not show that the work is satisfactory.",
    shares: [
      { item: "escrow id and opaque hashes that stand for the client, freelancer, arbiter, agreed amount, split and work", sensitive: false },
      { item: "all three deadlines and every step: funded, delivered, disputed, split offered, released, refunded or split", sensitive: false },
    ],
    proves: ["the client locked exactly the agreed amount, without publishing it", "both sides agreed the same split, without publishing it", "each step was taken by the role allowed to take it"],
    keepsPrivate: ["each side's role secret"],
    collectsOffChain: ["whatever a party shows the arbiter to settle a dispute"],
  },
  {
    id: "blackbox",
    name: "BlackBox",
    appPath: "apps/blackbox",
    evidence: "apps/blackbox/README.md",
    network: "Preview testnet",
    summary:
      "Lets verified insiders report misconduct, and unlocks an incident once enough of them back it up. The page is a simulation, and the contract completed a verified run on Preview (testnet) on 2026-11-29 in which one program held every secret. Caveats from its README: a reporter is hidden only among the enrolled insiders, and timing, writing style and network traces can still give them away.",
    shares: [
      { item: "each incident's tag — the organization, category and target behind it can be guessed", sensitive: true },
      { item: "each organization's insider-list hash, investigator-key hash and report threshold", sensitive: false },
      { item: "one-time report markers, evidence pointers, how many reports an incident has and whether it is unlocked", sensitive: false },
    ],
    proves: ["the reporter is an enrolled insider who has not already reported this incident, without showing which one"],
    keepsPrivate: ["reporter secret", "which enrolled insider reported"],
    collectsOffChain: [
      "who is enrolled — the organization's administrator knows which entry belongs to which person",
      "the encrypted evidence — an investigator who gets its key early can open it before enough insiders report",
    ],
  },
];
