const example = (label, input) => ({ label, input });
const pass = (message) => ({ accepted: true, message });
const fail = (message) => ({ accepted: false, message });

export const projects = [
  {
    id: 1,
    slug: "nightpass",
    name: "NightPass",
    summary: "Practise at two club doors, or open the page to run a real guest list on testnet, where the door never learns who came in.",
    link: { href: "https://github.com/Kshot3000/Midnight-Dapps-Sites-Research/blob/main/apps/nightpass/README.md", label: "Run the NightPass simulator locally" },
    next: "Use it at a real event, and have someone outside the project audit the contracts.",
    evidence: { href: "https://github.com/Kshot3000/Midnight-Dapps-Sites-Research/pull/117", label: "NightAttest testnet evidence" },
  },
  {
    id: 2,
    slug: "veilvote",
    name: "VeilVote",
    summary: "Try a sample ballot check, or open the page to practise a whole vote, or to hold a real one on testnet with your friends.",
    simulatorGuide: { href: "https://github.com/Kshot3000/Midnight-Dapps-Sites-Research/blob/main/apps/veil-vote/README.md", label: "Run the compiled simulator locally" },
    publicOutput: "Voter list, ballot markers, each opened vote and the tally.",
    privatePlan: "The voter's secret, and which voter cast which ballot.",
    next: "Find a club or a team to make a real decision with it, and have someone outside the project audit the contract. A voter can still prove how they voted, so it doesn't stop vote buying.",
    examples: [
      example("First eligible ballot", { eligible: true, ballotMarker: "e1-v3", usedMarkers: ["e1-v2"], votingOpen: true }),
      example("Duplicate ballot", { eligible: true, ballotMarker: "e1-v3", usedMarkers: ["e1-v3"], votingOpen: true }),
      example("Election closed", { eligible: true, ballotMarker: "e1-v3", usedMarkers: [], votingOpen: false }),
    ],
    evaluate({ eligible, ballotMarker, usedMarkers, votingOpen }) {
      if (!votingOpen) return fail("Election closed.");
      if (!eligible) return fail("Eligibility check failed.");
      if (usedMarkers.includes(ballotMarker)) return fail("This ballot marker was already used in this election.");
      return pass("Ballot may enter the simulated tally.");
    },
  },
  {
    id: 3,
    slug: "silent-gavel",
    name: "Silent Gavel",
    summary: "Try a sample winner calculation, practice with the compiled simulator, or hold a real auction on the test network.",
    simulatorGuide: { href: "https://github.com/Kshot3000/Midnight-Dapps-Sites-Research/blob/main/apps/silent-gavel/README.md", label: "Run the compiled simulator locally" },
    publicOutput: "Auction identifier, deadlines, deposit ceiling, bid commitments, opening and forfeiture flags, each opened bid encrypted for the auctioneer, and the winning commitment and clearing price.",
    privatePlan: "The reserve, losing amounts and bid nonces are not readable on the simulated ledger. The auctioneer decrypts the opened bids with their own key.",
    next: "Have the auction move real test tokens. Today it records bids and the winning price only.",
    examples: [
      example("Highest bid meets the reserve", { closed: true, reserve: 70, bids: [{ ref: "SG-01", amount: 76 }, { ref: "SG-02", amount: 92 }] }),
      example("Equal bids, first accepted bid wins", { closed: true, reserve: 70, bids: [{ ref: "SG-01", amount: 92 }, { ref: "SG-02", amount: 92 }] }),
      example("Bidding is still open", { closed: false, reserve: 70, bids: [{ ref: "SG-01", amount: 92 }] }),
      example("No bid meets the reserve", { closed: true, reserve: 70, bids: [{ ref: "SG-01", amount: 69 }] }),
    ],
    evaluate({ closed, reserve, bids }) {
      if (!closed) return fail("The auction must close before a winner can be selected.");
      // The list is in acceptance order, so equal bids keep the earlier entry.
      const winner = bids.reduce((best, bid) => !best || bid.amount > best.amount ? bid : best, null);
      if (!winner || winner.amount < reserve) return fail("No bid meets the reserve.");
      return pass("Winning bid reference: " + winner.ref + ".");
    },
  },
  {
    id: 4,
    slug: "freelance-escrow",
    name: "Confidential Freelance Escrow",
    summary: "Check whether a funded milestone is ready for release.",
    publicOutput: "Opaque milestone reference and settlement state.",
    privatePlan: "Rate, work product and off-chain communication.",
    next: "Let the arbiter order a split, and have someone outside the project audit the contract.",
    examples: [
      example("Funded milestone approved", { funded: true, deliveryAccepted: true, disputed: false, alreadyReleased: false }),
      example("Delivery disputed", { funded: true, deliveryAccepted: true, disputed: true, alreadyReleased: false }),
      example("Release retried", { funded: true, deliveryAccepted: true, disputed: false, alreadyReleased: true }),
    ],
    evaluate({ funded, deliveryAccepted, disputed, alreadyReleased }) {
      if (alreadyReleased) return fail("Milestone was already released.");
      if (disputed) return fail("Hold release pending dispute resolution.");
      if (!funded || !deliveryAccepted) return fail("Funding and accepted delivery are both required.");
      return pass("Simulated milestone is eligible for release.");
    },
  },
  {
    id: 5,
    slug: "eligibility-widget",
    name: "Eligibility-Without-KYC Widget",
    summary: "Evaluate one eligibility threshold for a requesting app.",
    publicOutput: "Requested policy, fresh challenge and eligibility result.",
    privatePlan: "Underlying credential value and holder witness.",
    next: "Find someone who can vouch for real ages. The records here are made up.",
    examples: [
      example("Adult threshold met", { age: 21, minimum: 21, validCredential: true, freshChallenge: true }),
      example("Below the threshold", { age: 20, minimum: 21, validCredential: true, freshChallenge: true }),
      example("Challenge replay", { age: 29, minimum: 21, validCredential: true, freshChallenge: false }),
    ],
    evaluate({ age, minimum, validCredential, freshChallenge }) {
      if (!freshChallenge) return fail("A fresh challenge is required.");
      if (!validCredential) return fail("The credential is inactive.");
      return age >= minimum ? pass("Eligible for the requested policy.") : fail("Eligibility threshold was not met.");
    },
  },
  {
    id: 6,
    slug: "private-payroll",
    name: "Private Payroll Proof",
    summary: "Demonstrate a salary-threshold result using a fictional payroll attestation.",
    publicOutput: "Requested salary band and threshold result.",
    privatePlan: "Exact pay, employer identity and raw payroll document.",
    next: "Find a real employer or payroll company to run a payroll with test money, and have someone outside the project audit the contract.",
    examples: [
      example("Current attestation meets threshold", { annualPay: 72000, minimum: 70000, currency: "USD", policyCurrency: "USD", current: true }),
      example("Expired attestation", { annualPay: 72000, minimum: 70000, currency: "USD", policyCurrency: "USD", current: false }),
      example("Currency mismatch", { annualPay: 72000, minimum: 70000, currency: "CAD", policyCurrency: "USD", current: true }),
    ],
    evaluate({ annualPay, minimum, currency, policyCurrency, current }) {
      if (!current) return fail("A current payroll attestation is required.");
      if (currency !== policyCurrency) return fail("The attestation and policy use different currencies.");
      return annualPay >= minimum ? pass("Salary threshold met.") : fail("Salary threshold was not met.");
    },
  },
  {
    id: 7,
    slug: "dapp-privacy-auditor",
    name: "What Does This dApp See?",
    summary: "Compare a declared disclosure list with a sample observed transcript.",
    publicOutput: "Unexpected disclosed field names and a coverage statement.",
    privatePlan: "The tool receives fixture field names only. Raw values and credentials stay outside the exercise.",
    next: "Look beyond the contract. What an app's website and servers collect is still up to you to check.",
    examples: [
      example("All observed fields declared", { declared: ["challenge", "eligible"], observed: ["challenge", "eligible"] }),
      example("Extra field in transcript", { declared: ["challenge", "eligible"], observed: ["challenge", "eligible", "birthDate"] }),
      example("Transcript unavailable", { declared: ["challenge"], observed: null }),
    ],
    evaluate({ declared, observed }) {
      if (observed === null) return fail("Insufficient evidence: the transcript is missing.");
      const unexpected = observed.filter((field) => !declared.includes(field));
      return unexpected.length
        ? fail("Unexpected disclosed fields: " + unexpected.join(", ") + ".")
        : pass("All fields in this fixture transcript were declared.");
    },
  },
  {
    id: 8,
    slug: "privacy-directory",
    name: "Privacy Score Directory",
    summary: "Show an evidence grade for a fictional project listing.",
    publicOutput: "Evidence grade for one stated claim, source coverage and review status.",
    privatePlan: "Review records contain no user data or credential material.",
    next: "Get someone outside the project to check the scores. We rated our own apps.",
    examples: [
      example("Observed and documented disclosure", { docsAvailable: true, recordedTranscript: true, consistent: true }),
      example("Documentation only", { docsAvailable: true, recordedTranscript: false, consistent: false }),
      example("Conflicting evidence", { docsAvailable: true, recordedTranscript: true, consistent: false }),
    ],
    evaluate({ docsAvailable, recordedTranscript, consistent }) {
      if (!docsAvailable || !recordedTranscript) return fail("Evidence incomplete for this claim.");
      return consistent ? pass("The fixture claim is supported by both sources.") : fail("The transcript contradicts the fixture claim.");
    },
  },
  {
    id: 9,
    slug: "compact-playground",
    name: "Compact Playground + Snippet Library",
    summary: "Turn compiled Compact patterns into runnable examples.",
    link: { href: "https://github.com/Kshot3000/Midnight-Dapps-Sites-Research/tree/main/apps/compact-playground", label: "Open Hermes’s pattern outline" },
    next: "Keep every pattern compiling as Midnight's compiler changes, and add what people ask for.",
  },
  {
    id: 10,
    slug: "dust-planner",
    name: "DUST Planner Pro",
    summary: "Model DUST generation, decay and fee capacity from registered NIGHT.",
    link: { href: "../dust-planner/index.html", label: "Open the existing DUST Planner" },
    next: "Test the address check on mainnet. It needs a Blockfrost project ID there, and only Preview has been tried.",
  },
  {
    id: 11,
    slug: "rotating-savings",
    name: "ROSCA / Rotating Savings Circle",
    summary: "Check whether distinct members have completed a contribution round.",
    publicOutput: "Round reference and readiness status.",
    privatePlan: "Contributor links and individual contribution amounts.",
    next: "Find a savings group and a lender to try a real circle with test money, and have someone outside the project audit the contract.",
    examples: [
      example("All expected members contributed", { members: ["m1", "m2", "m3"], receipts: ["m1", "m2", "m3"] }),
      example("Duplicate receipt masks a missing member", { members: ["m1", "m2", "m3"], receipts: ["m1", "m1", "m3"] }),
      example("Contribution still missing", { members: ["m1", "m2", "m3"], receipts: ["m1", "m3"] }),
    ],
    evaluate({ members, receipts }) {
      const distinct = new Set(receipts);
      if (distinct.size !== receipts.length) return fail("Duplicate contribution receipt.");
      return members.length === distinct.size && members.every((member) => distinct.has(member))
        ? pass("All expected members contributed. The simulated round can advance.")
        : fail("Contribution receipts do not match the round membership.");
    },
  },
  {
    id: 12,
    slug: "eclipse",
    name: "Eclipse",
    summary: "Check a fictional credit credential for a first eligibility gate.",
    publicOutput: "Credit policy reference and eligibility result.",
    privatePlan: "Identity, exact score and underlying financial records.",
    next: "Settle who could vouch for someone's credit, and how a borrower would contest a mistake. There is no contract yet.",
    examples: [
      example("Recognized attester, valid credential", { trustedAttester: true, current: true, score: 730, minimum: 700 }),
      example("Unknown attester", { trustedAttester: false, current: true, score: 730, minimum: 700 }),
      example("Score below threshold", { trustedAttester: true, current: true, score: 699, minimum: 700 }),
    ],
    evaluate({ trustedAttester, current, score, minimum }) {
      if (!trustedAttester || !current) return fail("A current credential from a recognized attester is required.");
      return score >= minimum ? pass("Credit credential meets the simulated policy.") : fail("Credit policy threshold was not met.");
    },
  },
  {
    id: 13,
    slug: "moonmanifest",
    name: "MoonManifest",
    summary: "Model a confidential settlement checklist with fictional trade data.",
    publicOutput: "Opaque settlement reference and policy-check result.",
    privatePlan: "Unit prices, supplier lists, margins and supporting documents.",
    next: "Model settlement and reversal with made-up trade papers. There is no contract yet.",
    examples: [
      example("Fictional invoice and delivery match", { purchaserApproved: true, sellerApproved: true, deliveryConfirmed: true, policyMet: true }),
      example("Seller approval missing", { purchaserApproved: true, sellerApproved: false, deliveryConfirmed: true, policyMet: true }),
      example("Jurisdiction policy rejected", { purchaserApproved: true, sellerApproved: true, deliveryConfirmed: true, policyMet: false }),
    ],
    evaluate({ purchaserApproved, sellerApproved, deliveryConfirmed, policyMet }) {
      if (!purchaserApproved || !sellerApproved) return fail("Both counterparties must approve.");
      if (!deliveryConfirmed || !policyMet) return fail("Delivery and policy checks are required.");
      return pass("Fictional settlement passes the simulated checklist.");
    },
  },
  {
    id: 14,
    slug: "nightward",
    name: "NightWard",
    summary: "Check whether a synthetic data request matches the donor’s consent scope.",
    publicOutput: "Proposed consent policy reference and request scope result.",
    privatePlan: "Raw records, donor identity and the dataset contents.",
    next: "Learn what the law asks for before any real health record is used. Every record here is made up.",
    examples: [
      example("Permitted research purpose", { requestedPurpose: "research", allowedPurposes: ["research"], current: true, revoked: false }),
      example("Secondary commercial use", { requestedPurpose: "advertising", allowedPurposes: ["research"], current: true, revoked: false }),
      example("Consent revoked", { requestedPurpose: "research", allowedPurposes: ["research"], current: true, revoked: true }),
    ],
    evaluate({ requestedPurpose, allowedPurposes, current, revoked }) {
      if (revoked || !current) return fail("Consent is inactive.");
      return allowedPurposes.includes(requestedPurpose) ? pass("Purpose is within the synthetic consent scope.") : fail("Requested purpose is outside the consent scope.");
    },
  },
  {
    id: 15,
    slug: "moonshroud",
    name: "Moonshroud Browser",
    summary: "Exercise a site proof request and approval decision before native browser integration.",
    publicOutput: "Requested claim, exact requester origin, challenge and simulated decision.",
    privatePlan: "Browsing history, sign-ins, wallet material and the credential witness stay in the planned local profile boundary.",
    next: "Get an outside security review, and try it with more wallets.",
    examples: [
      example("Matching site, fresh approved request", { activeOrigin: "https://workshop.example", requestOrigin: "https://workshop.example", freshChallenge: true, approved: true }),
      example("Request came from a different site", { activeOrigin: "https://workshop.example", requestOrigin: "https://other.example", freshChallenge: true, approved: true }),
      example("Challenge reused", { activeOrigin: "https://workshop.example", requestOrigin: "https://workshop.example", freshChallenge: false, approved: true }),
      example("User declined", { activeOrigin: "https://workshop.example", requestOrigin: "https://workshop.example", freshChallenge: true, approved: false }),
    ],
    evaluate({ activeOrigin, requestOrigin, freshChallenge, approved }) {
      if (activeOrigin !== requestOrigin) return fail("The request origin differs from the active tab.");
      if (!freshChallenge) return fail("The request challenge has already been used.");
      if (!approved) return fail("The user declined the proof request.");
      return pass("This request can advance in the simulated approval flow.");
    },
  },
  {
    id: 16,
    slug: "nightsage",
    name: "NightSage",
    summary: "Review the proposed access, processing and receipt checks for a private AI session. Inference stays off-chain.",
    publicOutput: "A proposed session-terms commitment and its ledger timing. The access service separately sees the eligibility result.",
    privatePlan: "Credential witnesses stay with the holder. Prompt visibility depends on the inference mode. Shielded payments limit public data, while service and timing metadata can still link activity.",
    next: "Try it with a real AI provider, and check the access pass on the network.",
    examples: [
      example("Valid credential, local tier, receipt anchored", { credentialValid: true, tier: "local", backendRetention: "zero", attestationAnchored: true }),
      example("Credential presentation failed", { credentialValid: false, tier: "local", backendRetention: "zero", attestationAnchored: true }),
      example("Private tier but the backend logs", { credentialValid: true, tier: "private", backendRetention: "logs", attestationAnchored: true }),
      example("No session receipt anchored", { credentialValid: true, tier: "sealed", backendRetention: "zero", attestationAnchored: false }),
    ],
    evaluate({ credentialValid, tier, backendRetention, attestationAnchored }) {
      if (!credentialValid) return fail("The access credential presentation did not verify.");
      if (tier !== "local" && backendRetention !== "zero") return fail("This tier promises zero retention, but the selected backend logs.");
      if (!attestationAnchored) return fail("The session terms were not anchored, so there is no verifiable receipt.");
      return pass("The simulated session passes the credential, processing and receipt checks.");
    },
  },
];

export function runExample(project, index) {
  const scenario = project.examples?.[index];
  if (!Number.isInteger(index) || !scenario) {
    throw new RangeError("Select a scenario from this starter.");
  }
  return project.evaluate(scenario.input);
}
