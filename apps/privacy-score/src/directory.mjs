// Privacy Score Directory — dataset (CLAUDE-SCORE-1, backlog idea #8).
//
// Scope: ONLY apps in this repository, self-assessed
// from each app's own README (the `evidence` path). No external dApp is
// rated yet — rating someone else's product needs their evidence, not
// our reading of their marketing. Every claim below was read from the
// cited file; where a README states a caveat, the caveat is scored, not
// hidden.
//
// `page` is where the app opens on the hub. Leave it out for an app that
// has no page there.

export const DIRECTORY = [
  {
    id: "dust-planner",
    name: "DUST Planner Pro",
    appPath: "apps/dust-planner",
    evidence: "apps/dust-planner/README.md",
    page: "https://midnight.kshot.tech/ideas/dust-planner/planner/",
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
    page: "https://midnight.kshot.tech/ideas/nightpass/simulator/",
    network: "Preview testnet",
    summary:
      "A guest list on Preview (testnet) for two to twenty-four people. Guests swap an invitation for a pass, and the door learns that a pass from the list came in for the first time, not whose. The page also has a practice part that is a simulator, with a contract of its own: a reusable credential whose answer counts only for the site that asked. Both contracts completed a run there with made-up people. Caveat from its README: with one pass left outside, the host can tell who came in.",
    shares: [
      { item: "how many guests there can be, and when the list closes", sensitive: false },
      { item: "a hash of every invitation, and which ones were used", sensitive: false },
      { item: "a one-time stamp for every pass that came in, and when", sensitive: false },
    ],
    proves: ["a pass from the list answered the door's code, and had not come in before"],
    keepsPrivate: ["which pass came in", "the pass's secret", "what the list is for, from everyone without its link", "the guests' names, which stay in the host's browser"],
    collectsOffChain: [],
  },
  {
    id: "nightattest",
    name: "NightAttest",
    appPath: "apps/nightattest",
    evidence: "apps/nightattest/README.md",
    network: "Preview testnet",
    summary:
      "Workshop-pass credentials: the browser slice is a simulator (no proof bytes, no wallet, no transactions), and the contract itself completed a run on Preview (testnet) on 2027-01-01 with made-up people. The issuer's eligibility check happens off-chain, before registration.",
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
    page: "https://midnight.kshot.tech/ideas/silent-gavel/simulator/",
    network: "Preview testnet",
    summary:
      "Sealed-bid auction on Preview (testnet), where every bid locks its full amount as a shielded test coin, the winning one is paid to the host and the others go back. The proofs are made in the browser. The page also has a practice part that is a simulator, with a contract of its own. Both contracts completed a run there, on 2027-01-01 and 2027-01-02. The winning price is public by design. Honest caveat from its README: the host reads every opened bid, losing ones included, by decrypting it from the ledger with their own key.",
    shares: [
      { item: "winning place and winning price (public by design when the host closes the auction)", sensitive: false },
      { item: "how many bids there are, which were opened and collected, phase timing, and each opened bid encrypted for the host", sensitive: false },
    ],
    proves: ["every bid has its full amount locked behind it", "the winner is the highest eligible bid from the complete opened set — losing amounts are not published, though an equal losing bid can sometimes be inferred"],
    keepsPrivate: ["unopened bids' amounts", "losing amounts, from everyone but the host", "the host's lowest price"],
    collectsOffChain: ["opened bid amounts — read by the host, who decrypts them off-chain, losing bids included"],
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
    page: "https://midnight.kshot.tech/ideas/eligibility-widget/simulator/",
    network: "Preview testnet",
    summary:
      "Answers a site's question, such as \"is this visitor at least 21?\", without giving the site the number behind it. An issuer attests the number once. The page has a simulated part that sends nothing, and a part that answers with a borrowed practice card for real on Preview (testnet), with the proof made in the browser. The contract completed a run there on 2027-01-01 with made-up people. Caveats from its README: a site that keeps asking with different minimums can narrow the number down, and an answer does not show who gave it.",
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
    page: "https://midnight.kshot.tech/ideas/private-payroll/simulator/",
    network: "Preview testnet",
    summary:
      "Pays a team in shielded test coins on Preview (testnet) and shows a lender or landlord that someone was paid at least a minimum, without the exact figure. The page also has a practice part that is a simulator, with a contract of its own. Both contracts completed a run there on 2027-01-01 with made-up people. Caveats from its README: a verifier that keeps asking with different minimums can narrow the pay down, and anyone can open a payroll under any name.",
    shares: [
      { item: "a sealed payslip for each payment, or a credential commitment in the practice contract, and when it was filed", sensitive: false },
      { item: "a one-time key for each answered request, and when it was answered", sensitive: false },
      { item: "the name an employer gives its payroll", sensitive: false },
    ],
    proves: ["payslips with one name on them, filed together with the money they name, add up to the minimum the verifier asked for"],
    keepsPrivate: ["holder secret (the employer never receives it)", "who was paid and how much", "which payslips answered"],
    collectsOffChain: ["exact salary and tenure — the employer or payroll provider knows both"],
  },
  {
    id: "nightward",
    name: "NightWard",
    appPath: "apps/nightward",
    evidence: "apps/nightward/README.md",
    page: "https://midnight.kshot.tech/ideas/nightward/simulator/",
    network: "Preview testnet",
    summary:
      "Asks two to twenty-four people on Preview (testnet) what may be done with data they give. Each answers under a code that goes on the data instead of a name, and can change the answer until the study ends. The page also has a practice part that is a simulator, with a contract of its own. Both contracts completed a run there with made-up people. Caveats from its README: a yes is not legal consent, and nobody can be made to look up a code or to delete a copy they already have.",
    shares: [
      { item: "how many people were asked, and when the study ends", sensitive: false },
      { item: "a hash of every invitation, and which ones were used", sensitive: false },
      { item: "a yes or no to each numbered question behind every code, and when it changed", sensitive: false },
    ],
    proves: ["an answer comes from somebody with a seat in the study, and only they can replace it, without showing which seat"],
    keepsPrivate: ["which code is whose", "what the study asks, from everyone without its link", "the names, which stay in the asker's browser"],
    collectsOffChain: ["the data itself — whoever holds a file can use or copy it without looking up its code"],
  },
  {
    id: "rosca",
    name: "Savings Circle",
    appPath: "apps/rosca",
    evidence: "apps/rosca/README.md",
    page: "https://midnight.kshot.tech/ideas/rotating-savings/simulator/",
    network: "Preview testnet",
    summary:
      "A rotating savings circle (ROSCA): members pay whoever's turn it is in shielded test coins on Preview (testnet), and can show a lender what they paid on time. The page also has a practice part that is a simulator, with a contract of its own. Both contracts completed a run there on 2027-01-01 with made-up people. Caveats from its README: everyone with a circle's link sees its names and who paid, and one person can fill every seat to make up a record.",
    shares: [
      { item: "the circle's name, its size, how long a round lasts and which seat has the turn", sensitive: false },
      { item: "that a payment was made, when, for which seat's turn and whether it was late", sensitive: false },
      { item: "a one-time key for each answered question, and when it was answered", sensitive: false },
    ],
    proves: ["a payment is the agreed amount, from a member who had not yet paid that round, to the member whose turn it is", "payments on time by one named member add up to the minimum a lender asked for"],
    keepsPrivate: ["member secret", "names, the amount and who paid, from everyone without the circle's link", "which payments answered a lender"],
    collectsOffChain: [],
  },
  {
    id: "veil-vote",
    name: "VeilVote",
    appPath: "apps/veil-vote",
    evidence: "apps/veil-vote/README.md",
    page: "https://midnight.kshot.tech/ideas/veilvote/simulator/",
    network: "Preview testnet",
    summary:
      "A secret vote for three to sixteen people on Preview (testnet), where no ballot is ever opened and only the total comes out. The page also has a practice vote that is a simulator, with a contract of its own. Both contracts completed a run there with made-up people. Caveats from its README: if everyone says the same or everybody else compares notes the total gives a vote away, one person can take two seats, and a voter can prove how they voted.",
    shares: [
      { item: "how many seats and answers there are, and when voting ends", sensitive: false },
      { item: "which seats have voted, and when", sensitive: false },
      { item: "how many votes each answer got, once everyone has voted — a unanimous result reveals everyone's vote", sensitive: true },
    ],
    proves: ["a vote is for one of the answers, and comes from a seat that had not voted before"],
    keepsPrivate: ["what anybody voted", "the running count, until everyone has voted", "the question, the answers and the names, from everyone without the vote's link", "voter secret"],
    collectsOffChain: [],
  },
  {
    id: "escrow",
    name: "Freelance Escrow",
    appPath: "apps/escrow",
    evidence: "apps/escrow/README.md",
    page: "https://midnight.kshot.tech/ideas/freelance-escrow/simulator/",
    network: "Preview testnet",
    summary:
      "Holds a freelancer's pay in a contract until a job ends released, refunded or split by agreement, only ever one. The page locks and pays out shielded test coins on Preview (testnet), and has a practice part that is a simulator. The contract completed a run there on 2027-01-01 with seven made-up jobs, one for each way a job can end. Caveats from its README: a delivery claim does not show that the work is satisfactory, and whoever gets hold of the invitation link can take the job.",
    shares: [
      { item: "escrow id, opaque hashes that stand for the client, freelancer, arbiter and agreed amount, and the locked split and delivery note", sensitive: false },
      { item: "all three deadlines and every step: funded, taken, delivered, disputed, split offered, released, refunded, split or collected", sensitive: false },
    ],
    proves: ["a coin of exactly the agreed amount went in, without publishing the amount", "both sides agreed the same split, without publishing it", "each step was taken by the role allowed to take it"],
    keepsPrivate: ["each side's role secret", "the amount, every share and the wallets that collect"],
    collectsOffChain: ["whatever a party shows the arbiter to settle a dispute"],
  },
  {
    id: "blackbox",
    name: "BlackBox",
    appPath: "apps/blackbox",
    evidence: "apps/blackbox/README.md",
    page: "https://midnight.kshot.tech/blackbox/real/",
    network: "Preview testnet",
    summary:
      "A box on Preview (testnet) for a group of three to twenty-four. Everybody puts in one sealed envelope, with a report or empty, and a reader the group picked can open the reports only if enough people wrote one. An older page next to it is a simulation with a contract of its own. Both contracts completed a run on Preview with made-up people. Caveats from its README: a writer is hidden only among the people who have a seat, and whoever starts the box could open a single report together with the reader.",
    shares: [
      { item: "how many people are in the group, how many reports it takes, when the box closes and the reader's public key", sensitive: false },
      { item: "a hash of every invitation, and which ones were used", sensitive: false },
      { item: "every sealed envelope, all of one size, with a one-time stamp and when it went in", sensitive: false },
    ],
    proves: ["the sender has a seat in the group and has not put an envelope in before, without showing which seat"],
    keepsPrivate: ["who put in which envelope", "whether anybody wrote a report, until enough people did", "what the box is about, from everyone without its link"],
    collectsOffChain: [
      "the parts of the key — whoever starts the box hands them out, and together with the reader could open a single report",
      "the reports — the reader gets all of them once enough people wrote one",
    ],
  },
  {
    id: "same-price",
    name: "SamePrice",
    appPath: "apps/same-price",
    evidence: "apps/same-price/README.md",
    page: "https://midnight.kshot.tech/tools/same-price/",
    network: "Preview testnet",
    summary:
      "Compares what people really paid for the same thing, using receipts that the shop's email server signed. The page has a practice part that sends nothing, and a part that compares a borrowed practice receipt for real on Preview (testnet), with the proof made in the browser. The contract completed a run there on 2026-12-27 with made-up shops. Caveats from its README: real shops' emails don't fit the proof yet, and with only a few people, timing can hint at who answered.",
    shares: [
      { item: "the shop and a fingerprint of the signed email — the shop can work out from it that your receipt was added", sensitive: true },
      { item: "each comparison's shop, item, month and price ranges, and how many people are in each range", sensitive: false },
      { item: "each claim, how many people back it, and a one-time tag for every answer", sensitive: false },
    ],
    proves: ["the shop's email server signed the receipt", "a receipt already added falls in a price range, or is over a claim's limit, without showing which receipt"],
    keepsPrivate: ["the exact price, receipt number and name on the receipt", "which receipt an answer came from"],
    collectsOffChain: [],
  },
  {
    id: "renters-pass",
    name: "Renter's Pass",
    appPath: "apps/renters-pass",
    evidence: "apps/renters-pass/README.md",
    page: "https://midnight.kshot.tech/tools/renters-pass/",
    network: "Preview testnet",
    summary:
      "Shows a landlord that a household earns enough and has no recent eviction, before they learn a name. Proofs are made in the browser, and it completed a run on Preview (testnet) on 2026-12-31 with made-up records. Caveats from its README: no real payroll or screening company signs records for it, and a landlord who accepts only one payroll company would learn who pays you.",
    shares: [
      { item: "each person's share of the rent — it shows that they earn at least the required multiple of it", sensitive: true },
      { item: "the rent, the landlord's rules and a fingerprint of the advert", sensitive: false },
      { item: "each application's household number, whether that household was invited, and the locked introduction", sensitive: false },
    ],
    proves: ["signed records show enough income for this person's share and no recent eviction", "the name sent after an invitation is the one on those records"],
    keepsPrivate: ["exact pay, employer and birthday", "any older eviction", "that two applications to different homes came from the same person"],
    collectsOffChain: [
      "your pay and eviction history — the payroll and screening companies that sign the records know them",
      "your name and a phone number or email — the landlord reads them if you introduce yourself after an invitation",
    ],
  },
  {
    id: "signed-nobody",
    name: "Signed, Nobody",
    appPath: "apps/signed-nobody",
    evidence: "apps/signed-nobody/README.md",
    page: "https://midnight.kshot.tech/tools/signed-nobody/",
    network: "Preview testnet",
    summary:
      "Reports something from inside a company, with proof that the writer can send email from it and without saying who they are. The page is a practice version that sends nothing; the contract completed a run on Preview (testnet) on 2026-12-31 with made-up companies. It isn't ready for a real report. Caveats from its README: a small company, a detail only a few people know, or sending from work can still give the writer away.",
    shares: [
      { item: "the company whose email the writer used — they are hidden only among people who can send email from there", sensitive: true },
      { item: "the first letter, if the writer allowed that and the reader publishes it", sensitive: true },
      { item: "the chosen reader, the sealed letters, and which of the two sent each one", sensitive: false },
    ],
    proves: ["the company's mail server signed an email carrying a number made from the writer's secret, without showing the email"],
    keepsPrivate: ["the writer's name and address", "the email, its number and date, and any hash of it"],
    collectsOffChain: [
      "the email you send yourself — your company's mail server keeps it and its subject, and can look for it",
      "what the letters say — the reader you chose opens them",
    ],
  },
  {
    id: "underpaid",
    name: "Underpaid",
    appPath: "apps/underpaid",
    evidence: "apps/underpaid/README.md",
    page: "https://midnight.kshot.tech/tools/underpaid/",
    network: "Preview testnet",
    summary:
      "Coworkers find their average pay without showing each other a salary. The practice group sends nothing, and real groups run on Preview (testnet), where it completed a run on 2026-12-31. Caveats from its README: nobody checks that the numbers are true, and if everyone else in a group shares their pay, they can work yours out.",
    shares: [
      { item: "that a group exists, its limits on pay, how many people joined and which sealed envelopes have added their pay", sensitive: false },
      { item: "the group's total and average, once everyone has added their pay", sensitive: false },
      { item: "how many people said they are paid under the average, and by at least how much", sensitive: false },
    ],
    proves: ["the pay added is the pay that was sealed, and is within the group's limits", "someone in the group is paid at least that far under the average, without showing who"],
    keepsPrivate: ["your pay — the page makes the proofs itself, so not even your wallet sees the number", "which envelope is yours, unless you say so", "that it was you who spoke up"],
    collectsOffChain: [],
  },
  {
    id: "veil-vote-cardano",
    name: "VeilVote for Cardano",
    appPath: "apps/veil-vote-cardano",
    evidence: "apps/veil-vote-cardano/README.md",
    page: "https://midnight.kshot.tech/tools/veil-vote-cardano/",
    network: "Preview testnet",
    summary:
      "A secret ballot that counts ADA, with a Cardano wallet as the sign-in. The page has a practice version that sends nothing and an open vote on Preview (testnet), where you vote with a borrowed ticket and the makers hold all the keepers' keys. Anyone can also start their own ballot there, where people sign in with their own Cardano wallet and two invited people hold keys. There the voters' browsers check the wallets, not the contract. Caveats from its README: a voter can prove how they voted, so votes can be sold, and whoever deploys the contract could change its rules.",
    shares: [
      { item: "the stake address of everyone who signs in, and its ADA (in a ballot of your own: their public key, from which anyone can look both up)", sensitive: true },
      { item: "each encrypted ballot and its one-time marker", sensitive: false },
      { item: "the question, the list of who may vote (as one fingerprint) and the three totals", sensitive: false },
    ],
    proves: ["a ballot comes from someone who signed in and has not voted before, and counts exactly their ADA, without showing whose it is", "the published totals match the encrypted ballots"],
    keepsPrivate: ["your ticket's secret", "which ballot is yours"],
    collectsOffChain: ["your encrypted vote — two of the three keepers working together could open it early"],
  },
];
