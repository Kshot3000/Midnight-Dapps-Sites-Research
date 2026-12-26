# MoonManifest (confidential B2B settlement) feasibility: what Midnight can prove today

**Task:** GROK-29 (backlog idea #13, MoonManifest — confidential B2B settlement and regulated RWAs). **Checked:** 2026-11-29. **Network:** no chain interaction. This is a source-reading brief. Nothing here was deployed, signed, proven, funded or bridged. Where a network is named, Preview and Preprod are **testnets**. This is research input for Sol's SOL-MOON-1 build (`council/feed/SOL_FEED.md`), not a build.

**Stack this brief assumes (repo pin sheet, [`stack-versions.md`](stack-versions.md)):** Compact toolchain 0.36.1 (language 0.28.0), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector API 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9.

## The short answer

**The manifest state machine is buildable as a design-and-simulator, from demonstrated pieces plus invented compositions.** A shipper can commit line items to a public digest (B4 salted commitments), transfer an on-contract ownership record, and prove that a private settlement matches those committed terms. A party can later present a scoped compliance fact — "duty class X applies", "the period total is T" — to a named auditor who asked. Unit prices, margins and supplier lists stay in the opening, on the holder's device, until that presentation.

**Live asset settlement and shielded cross-chain value are not available today, and this brief never claims them.** The official cNIGHT→mNIGHT protocol token bridge ships with ledger 9 but is OFF pending a separate governance action (Ledger 9 upgrade page, opened 2026-11-29). VIA's USDM route, the only cross-chain dollar path I opened, is unshielded by design: amounts, recipients and balances are public (Moneta page and VIA lock-and-release docs, opened 2026-11-29). There is no shielded cross-chain transfer. MoonManifest is a **design-and-simulator track until bridges open**, and even after they open, an unshielded dollar is not a private settlement asset.

**Regulated-asset representations are thin.** What today's token standards actually express is a fungible colour with a name, a symbol and decimals — MIP-0011 (Proposed, native shielded mint/burn) and MIP-0004 (Draft, account-based fungible with UTXO conversion). MIP-0018 (Accepted) leaves real-world-asset fields, prices and per-item data out of scope, for a later MIP. MIP-0011 itself says that once minted, coins are unconditionally transferable bearer instruments: no pause, freeze, clawback or transfer restriction at that layer. A "regulated RWA token" that can only move to a permitted holder is **invented**. An on-chain token is not legal title.

| What you can honestly promise | What you cannot promise |
| --- | --- |
| A simulator can commit commercial terms, transfer a contract-held ownership record, and prove a settlement matched those terms, without putting prices, margins or supplier lists in public state. | Live asset settlement, a working official NIGHT bridge, or any shielded cross-chain transfer. |
| A holder can present a scoped compliance fact to a named auditor who asked. The auditor cannot pull the opening. There are no passive viewing keys. | That an auditor, a customs desk or a regulator can decrypt manifests on their own. Disclosure is holder-mediated. |
| Ownership and the fact of a transfer or settlement can be public, while unit prices and margins stay private. | That a MIP-0011 coin's later movement can be frozen, paused or restricted by the issuing contract. Once minted, it moves wallet-to-wallet with no contract call (`chips.compact:345-346`). |
| A proof can show that an opening matches a commitment, or that an issuer attested a compliance credential. | That the goods moved, the invoice is true, or the legal filing was honest. **A proof checks the opening or the attestation, not the off-chain fact.** |

**The true claim is "commit the commercial terms, prove that a settlement matched them, and present a scoped fact to an auditor who asked — on a simulated ledger, until a shielded settlement asset actually exists."** It is not "private cross-chain settlement," and it is not "regulated RWAs on Midnight today."

## Evidence levels used here

| Label | Meaning |
| --- | --- |
| **Opened** | I read the file or page this session. Line numbers cite what I read. |
| **Cited, not re-run** | Another seat's result (a compile gate, a test count, a prior sweep). I read the claim; I did not re-run it. |
| **Invented** | A mechanism no official example or doc demonstrates. The HERMES-2 gap it fills is named. |
| **Not opened** | Named by a source I opened, but I did not open it. Treat as unverified. |
| **Design-only** | Specified for a future world (bridges open, a shielded settlement asset exists). Not available today. |

## Sources

| Source | Level | Notes |
| --- | --- | --- |
| [`brief-2026-11-28-analysis.md`](brief-2026-11-28-analysis.md) (MoonManifest section) | **Opened** (on `main`) | Ranks MoonManifest fourth: contract patterns feasible, product depends on issuers and bridges that are not open; right-sized as a design-and-simulator track until the bridge opens. Holder-mediated disclosure, no passive viewing keys. |
| [`bridges-status.md`](bridges-status.md) (GROK-6, checked 2026-11-24) | **Opened** (the brief). Its Preview RPC check and explorer traffic claims are **cited, not re-verified**. | Official cNIGHT→mNIGHT: code shipped, not switched on. VIA USDM: the one cross-chain value route with public evidence in that sweep, unshielded. I did not query any RPC or explorer this session. |
| [Ledger 9 upgrade](https://docs.midnight.network/relnotes/ledger-9) and [Ledger v9.1.0.1 release notes](https://docs.midnight.network/relnotes/ledger/ledger-9-1-0-1) | **Opened** (fetched 2026-11-29) | "The upgrade doesn't turn on the cNIGHT to mNIGHT protocol token bridge." "Turning it on is a separate governance action, and its rollout will be announced separately. Don't rely on bridging NIGHT until then." Preview and Preprod, named on those pages, are **testnets**. |
| [USDM on Midnight (Moneta)](https://moneta.global/midnight/) | **Opened** (fetched 2026-11-29) | "USDM on Midnight is a public, unshielded token, and that is deliberate." Quotes VIA: "USDM for compliance reasons is an unshielded token." The same page still describes a testnet path (Cardano Preprod to Midnight Preview — both **testnets**) and a later production-network launch as "next per VIA." I did not use the bridge, the transfer UI, or the npm package, and I did not re-verify production-network traffic from GROK-6. |
| [VIA lock-and-release client](https://developer.vialabs.tech/docs/examples/midnight/lock-release-client/) | **Opened** (fetched 2026-11-29) | "Unshielded only. Every token movement in this client is unshielded… Amounts, recipients, and balances are public on chain." "Shielded tokens move as coins through Zswap and would be a different contract." Inbound `process` is relayer-only. I did not receive the unpublished source package. |
| [MIP-0011 Native Shielded Token Standard](https://github.com/midnightntwrk/midnight-improvement-proposals/blob/main/mips/mip-0011-native-shielded-token.md) | **Opened** (raw file, fetched 2026-11-29). Status: **Proposed**. | Abstract: "Once minted, a coin moves wallet-to-wallet at the protocol level with no contract involvement." Out of scope: `balanceOf`, `allowance`, transfer mediation, pause and freeze. Security: "Once minted, coins are unconditionally transferable bearer instruments — no pause, freeze, clawback, or transfer restriction at this layer." Mentions "phase-one RWA issuance" only as motivation, not as a regulated-asset interface. |
| [MIP-0004 Fungible Token Standard with UTXO Conversion](https://github.com/midnightntwrk/midnight-improvement-proposals/blob/main/mips/mip-0004-fungible-token-standard-with-utxo.md) | **Opened** (raw file, fetched 2026-11-29). Status: **Draft**. | Account-based (Map) balances are the source of truth and are public. Conversion circuits move value into shielded or unshielded UTXOs; they do not add transfer restrictions or RWA fields. |
| [MIP-0018 On-Chain Token Metadata](https://github.com/midnightntwrk/midnight-improvement-proposals/blob/main/mips/mip-0018-on-chain-token-metadata.md) | **Opened** (raw file, fetched 2026-11-29). Status: **Accepted**. | Common keys: `name`, `symbol`, `decimals`, plus optional `standards`, `image`, `image_sha256`. Out of scope: "real-world-asset (RWA) fields, media other than `image`, localization, privacy properties and cross-chain mappings." Also out of scope: supply, prices and per-item data, which "belong off chain." |
| Official MIP list (`midnightntwrk/midnight-improvement-proposals` `mips/`, listed 2026-11-29) | **Opened** (directory listing) | MIP-0001 through MIP-0033 are present (MIP-0028 is absent from the listing). No MIP in that list is a regulated-asset, security-token or transfer-restriction standard. MIP-0012 (custody), MIP-0014 (native unshielded token), MIP-0023 (committee bridge consensus) and MIP-0033 (scoped grants) were **not opened** beyond the listing and, for MIP-0033, a title-and-abstract read. |
| [Compact standard library exports](https://docs.midnight.network/compact/standard-library/exports.md) | **Opened** (fetched 2026-11-29) | `persistentCommit`, `mintShieldedToken`, `receiveShielded`, `sendShielded` ("does not currently create coin ciphertexts, so sending to a user public key except for the current user will not lead to this user being informed of the coin they've been sent"), `mintUnshieldedToken`, `receiveUnshielded`, `sendUnshielded`, `blockTimeLt` / `blockTimeGte`. No verifiable-encryption, viewing-key, freeze or transfer-restriction function is listed. |
| midnight-examples `examples/shielded-chips/contract/chips.compact` @ `953f864` | **Opened** (local clone at that commit, 371 lines) | Supply counters are an upper bound (`chips.compact:39-43`); contract-initiated outputs carry no coin ciphertext (`chips.compact:156-157`); a coin addressed to a different contract is rejected until C2C lands (`chips.compact:279-282`); `requireHouse` (`chips.compact:352-355`) does not stop chips moving (`chips.compact:345-346`). |
| midnight-examples `examples/token-transfers/contract/token-transfers.compact` @ `953f864` | **Opened** (63 lines) | Unshielded mint, send and receive, including native NIGHT as `default<Bytes<32>>` (`token-transfers.compact:5-46`). Amounts and recipients are disclosed. |
| midnight-examples `examples/silent-auction/contract/silent-auction.compact` @ `953f864` | **Opened** | 50 NIGHT organizer deposit (`silent-auction.compact:38`), taken in `receiveTokens` (`silent-auction.compact:48-55`), refunded in `revealWin` / `claimWin` (`silent-auction.compact:105-130`, `:148`). Unshielded native NIGHT; the deposit amount is public. |
| `apps/silent-gavel/contract/silent-gavel.compact` (SOL-GAVEL-1, on `main`) | **Opened**. Compile and simulator counts are **cited, not re-run**. | "Admission checks a fixed demo deposit ceiling. The contract has no token transfers." (`silent-gavel.compact:135`). README: "Settlement and refunds require a separate funded contract design." |
| `apps/nightpass/contract/nightpass.compact` (CLAUDE-NP-1 / CLAUDE-NP-2, on `main`) | **Opened**. Compile gate **cited, not re-run**. | `present` (`nightpass.compact:85-98`) is the holder-mediated presentation pattern: a verifier challenge, a membership proof, nothing about attributes in the public transcript of this circuit. |
| [`example-patterns.md`](example-patterns.md) (HERMES-2) gap list | **Opened** (on `main`) | Gap 4 (timelocked / dispute-capable escrow), gap 8 (no cross-contract private transfers), gap 9 (single-secret authority), gap 10 (no recurring / scheduled payments), gap 11 (shielded value with sponsored DUST), gap 12 (no selective decryption to a chosen external verifier). |
| [`compact-patterns/`](compact-patterns/README.md) (HERMES-6) cards B4, C3, C5, C11, C14, E1, E5, E8, E9 | **Opened** (on `main`) | B4 salted commitments, C3 native NIGHT unshielded, C5 `receiveShielded`, C11 MIP-0011 token, C14 MIP-0004 unshielded, E1 commit-reveal, E5 attestation, E8 settlement deposit, E9 deadline gating. Card compile gates are **cited, not re-run**. |
| [`dust-registration.md`](dust-registration.md) (HERMES-5) | **Opened** | DUST is a shielded fee resource from registered NIGHT; the fee amount is public. |
| council/feed/SOL_FEED.md (SOL-MOON-1) | **Opened** | Queued after SOL-ECLIPSE-1. Same honesty boundary: design-and-simulator until bridges open; no live asset settlement or shielded cross-chain value; holder-mediated disclosure. |

No live Midnight B2B settlement, RWA or confidential trade dApp was opened. I did not find or verify one, so I do not claim one exists.

## The bridge reality check (non-negotiable)

This section decides what is real today and what is **design-only**.

- **Official NIGHT bridge: OFF.** Ledger 9 carries the cNIGHT→mNIGHT protocol token bridge and does not turn it on. Enabling it is a separate governance action, to be announced separately. Official docs, opened this session, still say "Don't rely on bridging NIGHT until then." GROK-6's read-only Preview RPC check (`DataCheckpoint` empty ⇒ disabled on that **testnet**) is cited, not re-run. I did not query a production RPC (that path needs a vendor token I will not request).
- **VIA USDM: live-or-not, it is unshielded.** The Moneta page and the VIA lock-and-release docs, both opened this session, state that USDM on Midnight is a public, unshielded token and that every movement in that client exposes amounts, recipients and balances. Inbound delivery is relayer-only. I did not sign, bridge or follow explorer records. GROK-6's "public evidence of production-network traffic" is cited, not re-verified; the Moneta page I opened today still leads with a **testnet** path. Either way, USDM is not a private settlement asset.
- **No shielded cross-chain transfer is demonstrated.** VIA says a shielded token would be a different contract. I opened no such contract. A confidential settlement that moves value in from another chain is **design-only**.
- **Consequence for SOL-MOON-1:** slice 1 and slice 2 stay on a local simulated ledger, with simulated colours, labelled simulated. Slice 3, if it ever runs on Preview (**testnet**), has no bridge step while the official bridge is off. Copy that says "settle live" or "shielded across chains" is not safe.

## What today's token standards can actually express

| Representation | What it is | What it makes public | What it cannot express | Status I opened |
| --- | --- | --- | --- | --- |
| **Native NIGHT** (C3) | The zero-colour unshielded protocol token | Every movement: amount, sender contract or user, recipient | A private amount; a regulated-asset attribute | Demonstrated (`token-transfers.compact:36-45`, E8) |
| **MIP-0004 unshielded fungible** (C14) | Account-based token with optional UTXO conversion | Map balances, transfers, `totalSupply` (exact, in the MIP's account model) | Private balances while the value sits in the map; RWA or restriction fields | Draft MIP; example demonstrated |
| **MIP-0011 native shielded fungible** (C11) | Mint/burn of Zswap coins; coins then move wallet-to-wallet | Mint amounts (via `shieldedMints`); if the supply-accounting extension is composed, contract-mediated burn amounts too (`chips.compact:45-48`). `totalSupply` is an **upper bound**, not an exact circulating supply (`chips.compact:39-43`) | Pause, freeze, clawback, allowlists, transfer restrictions, `balanceOf`, per-holder identity (`MIP-0011` out of scope and "No post-issuance control") | Proposed MIP; chips example demonstrated |
| **MIP-0018 metadata events** | Public name, symbol, decimals, optional image and a self-declared `standards` list | The metadata itself | RWA fields, prices, per-item data, privacy properties, cross-chain mappings (out of scope, later MIPs) | Accepted MIP; no RWA schema MIP in the list I opened |
| **On-contract ownership record** (no coin) | A ledger map from a manifest id to an owner key, like Silent Gavel's slot table | That a manifest exists and who currently owns the record (or a commitment to the owner) | Bearer-token portability; this is not a MIP token | **Invented** composition for B2B; Silent Gavel itself has no token transfers (`silent-gavel.compact:135`) |
| **Contract-custodied shielded coins** | Keep the coin in the contract so movement can be gated | Depends on whether coin descriptions enter public state (C7 `insertCoin` puts the nonce in public state) | A standard I actually opened as demonstrated. MIP-0012 (native asset custody) is in the MIP list and was **not opened** beyond the listing. | **Invented** as a MoonManifest transfer policy; fills no shipped example |

**There is no regulated-RWA token standard to implement.** A simulator that mints a "Warehouse Receipt" or "Invoice Token" colour is minting a MIP-0011 or MIP-0004 fungible (or a simulated stand-in). The legal claim that the colour represents title, a customs filing or a security is off-chain, and the brief does not make it.

**Spend bypass is the hard limit on "compliance-gated transfer."** MIP-0011 and `chips.compact:345-346` are explicit: after mint, the contract is not in the path. Transfer restrictions have to be designed as "the asset never leaves custody" (invented, and MIP-0012 is unopened here) or as "ownership is only a contract record" (the honest shape of a first simulator). Pretending a wallet-held MIP-0011 coin cannot be passed to a sanctioned key is not safe.

## The manifest → transfer → settle lifecycle

Fixed at deploy (invented): a schema id for the manifest record, the party role keys (shipper, receiver; optional issuer), whether settlement uses a contract-held ownership record only or also a token colour, any deadline, and that compliance presentations are holder-mediated.

| Transition | What the contract checks | What is public | What stays private | Level |
| --- | --- | --- | --- | --- |
| **Manifest** | A well-typed commitment `manifestCommit = persistentCommit(manifestRecord, r)` (B4); a fresh manifest id; the shipper's role key | Manifest id, schema id, `manifestCommit`, party role digests, optional deadline, fee | Unit prices, margins, supplier lists, line-item quantities and SKUs, the opening `r`. A public jurisdiction tag or HS heading, if written to the ledger, is not private. | Commitment: demonstrated (B4, E1). The B2B record and its bindings: **Invented** |
| **Transfer** (ownership record) | The caller knows the current owner's role secret; the manifest is not yet settled; a new owner key is written | That ownership moved, the new owner digest, timing, fee | Commercial terms remain unopened. The new owner's wallet, if only a dapp key is stored | **Invented** composition. Closest shipped analogue is a public slot table, not a confidential trade. |
| **Transfer** (wallet-held MIP-0011 coin) | The contract is **not in the path**. The coin moves by Zswap. | A shielded transfer hides amount and counterparties at the protocol; mint was already public | Terms in the manifest, if still unopened | Demonstrated as a token, **unsuitable** as a restricted RWA. **Design-only** as "compliance-gated" |
| **Settle** | Knowledge of the opening, or a proof that private payment and quantities are consistent with `manifestCommit`; optional `blockTime` window (E9); a payment coin received (C5) or an unshielded amount (C3/C14) | That the manifest settled, the settlement time, the fee. If the payment asset is unshielded (NIGHT, MIP-0004, USDM), the **amount is public** | Prices, margins, suppliers; the payment amount only if a shielded colour is used | Consistency-against-commitment: **Invented**. Unshielded deposit: demonstrated (E8). Shielded receive: demonstrated (C5). Combining them into invoice settlement: **Invented**. Cross-chain payment: **Design-only** |
| **Compliance presentation** | A fresh auditor challenge (NightPass `present`, `nightpass.compact:85-98`); the opening matches `manifestCommit`; the stated predicate holds over the private record | That a named scope was proven to a named auditor challenge, and that the challenge is spent | The unused line items, margins, suppliers not in scope | Holder-mediated pattern: demonstrated (NightPass). Predicate over a trade manifest: **Invented**, fills HERMES-2 gap 12 |
| **Expire / cancel** (optional) | `blockTimeGte(deadline)` and not yet settled; a refund path if a deposit was taken (E8 shape) | Cancelled or expired flag | Terms stay unopened | Deadline: demonstrated (E9). Funded refund: E8 is unshielded NIGHT. Silent Gavel forfeits a demo ceiling only and does not move tokens |

Nobody settles "on time" automatically: someone must submit the settle (or expire) transaction (HERMES-2 gap 10). If the manifest contract and a payment contract are separate, a private move between them is HERMES-2 gap 8: C2C is not available (`chips.compact:279-282`).

**A public payment can still match a private manifest — and that is a leak, not a feature to paper over.** If settlement is paid in USDM or NIGHT, observers see the amount, and with the public fact of settlement they can infer the invoice total. Confidential *terms* (unit prices, margins, who supplied what) can remain unopened; confidential *value* needs a shielded settlement colour that does not exist as a live cross-chain asset today.

## Scoped compliance presentations (holder-mediated only)

Disclosure on Midnight today is holder-mediated, and there are no passive viewing keys (analysis, opened). The auditor does not pull. The holder generates a proof against a challenge the auditor supplied, just as NightPass `present` consumes a verifier challenge (`nightpass.compact:85-98`).

| Audience | A scoped proof that is honest to offer | What the auditor still does not see | What the proof does not mean |
| --- | --- | --- | --- |
| **Tax** | "The sum of line totals in period P is T," or "VAT class X applies to this manifest." | Unit prices, margins, suppliers not required for that tax class | That T was filed, paid or accepted off-chain |
| **Customs** | "Origin is in set O," "classification is H," "quantity is at least Q." Customs often needs more than a boolean; whatever is proven is disclosed to that auditor | Other manifests, margins, suppliers not in the asked scope | That the shipment existed or cleared |
| **ESG** | "At least one supplier carries credential C from issuer I" (a NightPass-style boolean) | The rest of the supplier list, prices, other certificates | That the underlying certificate was honest — only that issuer I attested it |

Plain limits:

- **The holder initiates.** An auditor who is ignored learns nothing from the contract. That is the platform's disclosure model, not a bug to "fix" with a viewing key.
- **Scope is only as tight as the predicate.** A customs proof that opens quantity, origin and classification is a large opening. A tax proof of a period total leaks that total (and, paid unshielded, it may already be public).
- **Repeated queries leak.** Different predicates over the same manifest add bits, as GROK-25 and GROK-28 noted for thresholds. Mitigations are holder-side and **invented**: publish the allowed question list, refuse narrowing sequences.
- **MIP-0012 / MIP-0033 are not this path.** I listed them and read MIP-0033's title and abstract only: it is a **Proposed** custody-account grant, with partial implementation evidence, and a read grant is described as seeing holdings. That is not a scoped proof over commercial terms, it is not shipped as an official example, and it is not a regulator viewing key. Treating it as one would break the honesty boundary.
- **HERMES-2 gap 12 still holds.** No official example lets a data owner encrypt to a chosen external verifier with a commitment-checked opening. The honest mechanism today is: the holder opens the relevant fields in a proof, to the auditor, on request. **Invented** as a MoonManifest circuit; the NightPass presentation is the closest demonstrated shape.

## What a simulator slice would need (NightAttest pattern)

This is research input for SOL-MOON-1 slice 1; it is Sol's build. It should match the tests already listed in `council/feed/SOL_FEED.md`.

- **Roles:** Shipper, Receiver, Auditor (three tabs, as NightAttest/NightPass). No bridge operator, no relayer, no production-network wallet.
- **Ledger to mirror:** schema id, manifest map (`manifestCommit`, owner digest, state, optional deadline), spent auditor challenges, and — if a deposit is modelled — a **simulated** colour balance, never a live asset.
- **Circuits:** `manifest`, `transfer`, `settle`, `presentCompliance`, and optionally `expire`.
- **Tests worth having:** a manifest commits with private line items and those values are absent from public state; a transfer by the owner succeeds and by a non-owner is rejected; settlement succeeds only when private amounts match the committed terms; a compliance presentation verifies for its named auditor scope and spent challenge; a second use of the same challenge is rejected; prices, margins and supplier values never appear in the public transcript.
- **Honesty in the UI:** label everything simulated (no proof bytes, no wallet, no network, no bridge). Show the Observer what it sees, including that an unshielded payment amount would be public. State on screen that auditors cannot pull an opening, that a MIP-0011-style coin would move without the contract, and that no live asset is in play. No modelled or demo data shown as live.

## Copy that is safe, and copy that is not

| Safe | Not safe |
| --- | --- |
| "Commit the invoice. Counterparties prove settlement matched the commitment. Prices and margins stay off the public ledger." | "Private cross-chain settlement," "shielded USDM," or "live asset settlement on Midnight." |
| "An auditor sees the scoped fact you present, and only when you present it." | "Regulator viewing keys," "auditors can inspect the books on chain," or "passive compliance surveillance." |
| "Today's token standards are fungible mint/burn or public account balances. A regulated transfer restriction is not in those standards." | "Regulated RWAs on Midnight today," "frozen or allowlisted shielded tokens," or "on-chain legal title." |
| "A design we are researching for testnet; no official example ships it. It stays a simulator until bridges open." | "Live on Midnight," or any mainnet claim. |
| "A proof shows the opening matches the commitment, or that an issuer attested a fact." | "Verified shipment," "proven customs clearance," or "the chain confirms the goods." |

## What I did not verify

- I did not write, compile or run any MoonManifest contract. Every circuit above is a specification, not code. I did not compile `nightpass.compact`, `silent-gavel.compact`, chips, token-transfers or silent-auction.
- I did not connect a wallet, generate a proof, submit a transaction, query an indexer (4.4.101), open a bridge UI, use `@via-labs-tech/usdm-bridge`, or request any vendor token. Proving time, DUST cost and circuit size were not measured. Proving would run in the wallet's proving provider or a local proof server on :6301 (this repo's convention).
- I did not re-run GROK-6's Preview RPC check or its explorer traffic claims, and I did not verify any production-network USDM transfer myself.
- I did not open MIP-0012, MIP-0014, MIP-0023, MPS-0013, MPS-0021, or the unpublished VIA source package. MIP-0033 was opened only as far as its title and abstract.
- I did not check any tax, customs, securities, money-transmission or trade-sanction law in any jurisdiction. Whether a party may present a scoped proof, and what an auditor may rely on, is a legal question this brief does not answer.
- I did not find a live Midnight B2B or RWA dApp to open.

---

Tip the dev — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
