# Fold7 real-device evidence — 2026-12-05

The Android prover's first run on a real phone, performed by the
owner on his own device. This supersedes the earlier "no phone run"
status recorded in `research/in-app-prove-verification.md` (that
brief's own run was emulator-only and remains labelled as such).

## Device and setup

- **Device:** Samsung Galaxy Z Fold7 (Snapdragon, ARM64) — a real
  phone, not an emulator.
- **Proof server:** Midnight's official proof server **9.0.2**,
  installed on the phone via `apps/android-prover/server-setup/`
  (Termux + proot Debian, arm64 image pulled from Docker Hub),
  listening on the phone at `http://127.0.0.1:6300`.
- **Payload:** the repo's checked-in devnet DUST-spend fixture,
  1,509 bytes (`apps/android-prover/app/src/test/resources/fixtures/dust-spend-payload.hex`,
  sha256 of the decoded binary `c1d6f8055d6f933e17ecbf8185e19ee2d2ddaf58efba8f46077dadb4146f9f71`),
  imported in the app via **Import file**.

## Results

- **Shipped app (v0.8.2, testnet build):** proof returned in
  **1.9 s as timed by the app** (network included; the app itself
  labels this "Not a benchmark"), circuit `dust/spend`, proof size
  2.9 KB, format check "Midnight proof header" passed, server card
  reading "Proof server online — On-phone server".
  Screenshot: `proof-result-v0.8.2-fold7.jpg` (the app's result
  screen on the device).
- **Mainnet candidate (PR #633, head `9b8f5f89`, debug-signed
  sideload build, package `tech.kshot.midnightprover.mainnet`):**
  installed alongside the shipped app and proven against the same
  on-phone server the same day. The returned proof was pasted to
  the maintainer and verified: 2,944 bytes, opening with the
  `midnight:proof-versioned:` header.

## Labels

- The 1.9 s figure is a single app-timed run on one device — a
  real phone measurement, quoted with its label, not a benchmark.
- The payload is a **devnet fixture**; no transaction was submitted
  anywhere and no wallet was involved.
- The candidate remains an unreleased, Kyle-gated build; this
  evidence covers device function only, not distribution.

---

Support — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
