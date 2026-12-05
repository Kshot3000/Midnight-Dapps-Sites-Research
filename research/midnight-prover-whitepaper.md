# Midnight Prover: Zero-Knowledge Proving on the Phone in Your Pocket

**kshot — Kshot Applications**
**December 5, 2026**

**Abstract.** Midnight Prover is an Android application that runs Midnight's official proof server directly on the phone and generates zero-knowledge proofs in-app. It does not reimplement the prover, hold keys, or sign anything: it sends the same serialized proving payload that Midnight.js and the wallet SDK send to the official `midnight-proof-server` 9.0.2, over that server's standard HTTP API, and hands the resulting proof back to the wallet. On December 5, 2026, I proved a real mainnet DUST spend with it on a Samsung Galaxy Z Fold7 — proof returned in 1.6 seconds, submitted to the network, and confirmed on-chain in block 3,754,184. This paper describes the architecture, the trust model, how the system was verified at each step, and its limits, stated as plainly as its results.

Site: [prover.kshot.tech](https://prover.kshot.tech) · Source: [github.com/Kshot3000/Midnight-Dapps-Sites-Research](https://github.com/Kshot3000/Midnight-Dapps-Sites-Research) (the app lives in `apps/android-prover`)

*Independent builder — not affiliated with the Midnight Foundation or IOG.*

---

## 1. Introduction

Zero-knowledge proving is the expensive step in a private transaction. The proving keys are large, the computation is heavy, and the standard answer has been to hand the work to a machine you don't own — a hosted proof server, run by someone else, that sees your proving payload and does the math for you.

That works, but it cuts against the point of the system. Midnight is built on rational privacy: disclose what a transaction needs to disclose, and nothing more. If the proving step routinely leaves your device, then a piece of your private activity — what you're proving, when, and how often — lives on infrastructure you don't control. The cryptography still holds. The privacy posture doesn't, quite.

The alternative is to prove where you stand. Modern phones are serious computers. Midnight's official proof server already exists as a self-contained program. The question I set out to answer was a practical one: can the official server run on a phone, and can an ordinary app talk to it the way the official tooling does — no shortcuts, no reimplementation, no custom cryptography?

The answer is yes, and on December 5, 2026 it stopped being a testnet answer. This paper documents what I built, how it works, how each claim was verified, and where the edges are.

## 2. Architecture

### 2.1 Route 3: use the official prover, unchanged

Midnight Prover takes the route I call Route 3: **the app does not reimplement the prover at all.** There is no port of the proving circuits, no reimplementation of the proof system, and no custom cryptography in the app. The app is a client. It speaks to Midnight's official `midnight-proof-server` 9.0.2 over the server's standard HTTP API — the same interface the official tooling uses.

That choice is the whole design. A reimplementation would need its own audits and would drift from upstream. A client inherits the correctness of the official server and stays correct by upgrading with it.

### 2.2 The API contract

The app uses four endpoints:

| Endpoint | What the app does with it |
|---|---|
| `GET /version` | Confirms the server is the expected build — the app expects `9.0.2`. |
| `GET /proof-versions` | Confirms supported proof versions — the server returns `["V2", "V3"]`. |
| `GET /ready` | Readiness and job capacity. A `503` "busy" response is shown to the user as **busy**, never as unreachable — a busy server and a dead server are different problems and the app treats them differently. |
| `POST /prove` | Sends the raw serialized proving payload and receives the proof. |

The payload sent to `POST /prove` is the raw serialized tuple — `(proof-preimage-versioned, option(proving-data), option(fr-bls))` — the exact format Midnight.js and the wallet SDK send. The response is raw proof bytes headed `midnight:proof-versioned:`.

This contract was earned, not assumed. An early version of the app called `POST /prove-tx` with a JSON body — a format the server has never accepted. Live verification on November 25, 2026 caught it, and the app was corrected to the real API. I keep that mistake in the record because it's the reason every other claim in this paper was verified against a running server instead of documentation alone.

### 2.3 The server, on the phone

The proof server runs on the phone itself. The repository's server-setup script installs it without Docker: it pulls the official proof-server 9.0.2 image layers from Docker Hub and runs the server under Termux with a proot Debian environment on ARM64. The app then talks to it locally, the same way it would talk to a server on a LAN.

The in-app workflow follows the four steps on its screens:

1. **Receive** — import a proving payload file.
2. **Inspect** — review what is about to be proven.
3. **Prove** — send the payload to the server and wait for the proof.
4. **Hand back** — return the finished proof to the wallet for the steps that are the wallet's job.

## 3. Trust & Security Model

The security claim of this design is a separation: **proving is separated from custody.**

- **The app holds no keys.** There is no seed phrase, no signing key, and no wallet inside Midnight Prover.
- **The app signs nothing.** It cannot authorize a transaction, move funds, or spend anything.
- **The payload does not identify its network.** A proving payload does not say which network it belongs to. Network identity is established by the wallet, not the prover.
- **The wallet keeps its job.** The wallet verifies the transaction, balances it, signs it, and submits it. The prover's only job is the math, and the proof it returns is either valid or it isn't — the network decides that, not the app.

What this buys is a narrow, auditable trust surface. A compromised or buggy prover can waste your time; it cannot take your funds, because it never has them. The worst case for a bad proof is a rejected transaction.

One limitation belongs in this section rather than a footnote. The proof server in 9.0.2 listens on `0.0.0.0` with no authentication — the server offers no bind-address option. The app uses it at `127.0.0.1`, but on a shared network the server port is reachable by other devices on that network. **Run it on trusted networks only.** I state this plainly because a privacy tool that hides its own exposure would be failing at its job. Fixing this properly is upstream work — a bind option or authentication in the server — and I would rather name it than paper over it.

## 4. Verification

Every performance and correctness claim in this paper carries a label: what device, what build, and who checked it. The path went in three stages.

**Stage 1 — Emulator (November 26, 2026).** The shipped v0.7.1 build proved the 1,509-byte DUST-spend fixture end-to-end in an Android emulator, with the proof returned in 1.1 seconds as timed by the app. This result is labelled **emulator-only** wherever it appears: an emulator proves the software path works, not that a real phone performs the same way.

**Stage 2 — Independent code review.** The mainnet candidate was reviewed independently by Sol, a separate reviewer seat, against a seven-item checklist covering the API contract, the readiness handling, and the mainnet build's separation from the testnet app. Result: **7 of 7 items PASS** at candidate head `404e5c10`, including the item-4 fix — status redaction and correct `/ready` classification, so a busy server is reported as busy. Independent review matters here because the person who writes proving code should not be the only person who certifies it.

**Stage 3 — Real device (December 5, 2026).** On my own Samsung Galaxy Z Fold7, the testnet build v0.8.2 proved the same fixture against the on-phone server in **1.9 seconds as timed by the app** — a single app-timed run, not a benchmark. The mainnet candidate proved on the same device the same day, which is the subject of the next section.

## 5. The Mainnet Proof

On December 5, 2026, I ran the full flow against Midnight mainnet with real funds:

- The DUST for the transaction came from designation: **58.643804 NIGHT** held on Cardano was designated to generate DUST for the wallet's DUST address. Designation is the mechanism Midnight provides — it is not a bridge, and direct Cardano-to-Midnight NIGHT sends do not exist yet.
- The mainnet candidate app proved a real mainnet DUST spend on the Galaxy Z Fold7. **Proof time: 1.6 seconds**, as timed by the app. **Proof size: 2,940 bytes.**
- The proven transaction was submitted via Nexus and **confirmed on-chain in block 3,754,184** (December 5, 2026, 16:50:06 UTC) — the first block after submission.
- **Submission transaction:** `0xddba0de34d858fc4ed297ec97629f8596efc4b7151b4baf49a1eca61a26e9476`
- **Ledger transaction:** `72220310b4fbff11c4ed5025a6be3ec235e413cbc03dacad77bcdd90d172fcc3`
- **Fee:** ~0.156 DUST, with ~23.82 DUST returned as change.

Anyone can check these receipts in a Midnight indexer. That is deliberate: the claim "a phone proved a mainnet transaction" should not require trusting me. The transaction is on the chain, the proof was generated on the phone, and the app that did it is open source.

Charles Hoskinson welcomed the original testnet version of this work on X on November 26 — "Hello Android, welcome to Midnight." The mainnet run is the follow-through on that welcome.

## 6. Releases & Distribution

Two builds are published on GitHub Releases:

- **Testnet app — v0.8.3.** The current Preview/Preprod build, with the holographic interface design. It signs with the project's sideload key, so updates install in place over earlier versions.
- **Mainnet release — `v0.8.2-mainnet`.** The mainnet candidate, signed with my private release key (certificate SHA-256 `90:4D:2E:27:41:5A:92:2D:80:31:76:20:90:DF:D6:8C:3E:B2:32:CF:AC:F1:F7:A5:03:C1:66:78:63:76:2A:37`) — never the public testnet sideload key. Published as APK and AAB, with the download wired up at [prover.kshot.tech](https://prover.kshot.tech).

The mainnet candidate's source is merged to the repository's main branch (PR #633), so the code behind the signed release is the code anyone can read.

Google Play distribution is still ahead. Play's rules require a closed test with 12 testers over 14 days before production access, and that clock has not started. Until it has run, sideloading from GitHub Releases is the distribution channel, and the site says so.

## 7. Limitations & Future Work

Stated as plainly as the results:

- **Timings are single app-timed runs on one device.** The 1.1 s (emulator), 1.9 s, and 1.6 s figures are individual runs timed by the app on a Galaxy Z Fold7 — they show the flow works at interactive speed, and they are not benchmarks. No averages, no distributions, no cross-device comparison exists yet.
- **No thermal or battery measurements yet.** Proving is heavy computation. What a long proving session does to phone temperature and battery has not been measured, and I won't guess at it in print.
- **The proof server's network exposure.** As covered in Section 3: server 9.0.2 listens on `0.0.0.0` with no authentication and offers no bind option. Trusted networks only, until upstream gives the server a way to close that down.
- **The app is not a wallet.** It proves single payloads. It does not hold funds, build transactions, or manage accounts — by design, and for the foreseeable future.
- **Distribution is sideload-only for now**, pending the Play closed test (12 testers, 14 days) described above.

Future work follows directly from those limits: run the Play closed test and ship through Play; do the thermal and battery study properly, over sustained proving sessions; and extend the verified flow beyond the DUST-spend circuit to the broader set of circuits Midnight applications use, verifying each one the same way — against the live server, on a real device, with receipts.

## 8. Conclusion

Midnight Prover started as a question — can the official prover run where the user actually is? — and ended with a mainnet transaction, proven on a phone in 1.6 seconds and confirmed in block 3,754,184, that anyone can look up. The design choices that got it there were conservative ones: don't reimplement the prover, don't hold keys, don't sign, verify against the live server instead of the documentation, label every number with how it was measured, and publish the limits next to the results. Rational privacy deserves proving that stays with the user. Now it can.

---

**Support the work**

Cardano (ADA): addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

@kshot9000 · Thanks to @midnightntwrk and the Midnight community.
