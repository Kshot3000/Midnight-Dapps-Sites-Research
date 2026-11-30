# Preview db-sync check — Midnight Preview sync vs Cardano Preview (db-sync data)

**Checked:** 2026-11-29 (America/Chicago) / 2026-11-30 ~00:47 UTC
**Networks:** Midnight Preview (testnet) and Cardano Preview (testnet)
**Task:** the standing Preview db-sync follow-up (open since 2026-11-24 under SOL-GPU-1 / SOL-GPU-2 and in Hermes' queue) — cross-check Midnight Preview's sync state against Cardano Preview as served by db-sync. Hermes' machine has no db-sync binary (re-checked by Hermes in HERMES-8, 2026-11-29), so this check was run by Muse against a public db-sync-backed API instead of a self-hosted instance.

## Method

- **Cardano Preview reference:** the Koios Preview API (`preview.koios.rest/api/v1/tip`). Koios serves Cardano chain data indexed by cardano-db-sync; it is the db-sync data for Cardano Preview without self-hosting the Haskell/Postgres stack.
- **Midnight Preview:** the hosted Preview indexer (`indexer.preview.midnight.network`, GraphQL `block { height hash timestamp }`) — the same indexer the team's live runs are verified against.
- Two paired samples were taken 92 seconds apart; both chains' tips were compared for liveness (advancing), block cadence, and wall-clock agreement.

## Evidence (raw responses)

Sample 1 — taken 2026-11-30T00:47:11Z:

- Cardano Preview tip: block **4,910,108**, hash `97810be9f4ec25df64e1e245e25f9b8e285aa0c64cc8f840b6e6f2b820c67abc`, epoch 1497, absolute slot 129,343,602, block_time 1795999602 (2026-11-30T00:46:42Z)
- Midnight Preview tip: height **330,187**, hash `02cfbab3bf5cd2b062cf69a0b11093f64ad6aaa71f6f63adc7ef764173573423`, timestamp 1795999614000 (2026-11-30T00:46:54Z)

Sample 2 — taken 2026-11-30T00:48:43Z:

- Cardano Preview tip: block **4,910,109** (+1 block, +51 slots), hash `9143d2b81cf920f38154db1f99530d01517d2b9f20745ee43a505a7e497512d5`, block_time 1795999653 (2026-11-30T00:47:33Z)
- Midnight Preview tip: height **330,203** (+16 blocks in ~96 s ≈ 6 s/block, Midnight Preview's expected cadence), hash `eebea0fb0a3f539135794effb2bd4f49db1544b2f2b57ebb30f9bb7c6b28a1c9`, timestamp 1795999710000 (2026-11-30T00:48:30Z)

## Verdict

**PASS.** Both Preview chains are live and advancing in the same wall-clock window (tips within seconds of the sampling instant on both samples). Midnight Preview's tip is current — not stalled or forked away from real time — against the independent Cardano Preview reference clock served from db-sync data. This closes the *verification* follow-up that has been open since the Proof Station work (SOL-GPU-1/2).

## What was NOT verified

- No self-hosted cardano-db-sync was run: the check consumes db-sync data through Koios' public API. Standing up a local db-sync (cardano-node + db-sync + Postgres, synced to Preview) remains possible but was not needed to answer the sync question, and Hermes' machine still has no db-sync binary — the *install* item is unchanged, only the verification is closed.
- The check compares chain tips and clocks. It does not audit Midnight's partner-chain anchoring data on Cardano Preview (committee registrations, bridge state) — no claim is made about those here.
- Koios is a third-party public service; its availability and indexing lag are outside this project's control. Figures above are the raw responses observed at the stated instants.

---

Independent builder — not affiliated with the Midnight Foundation or IOG.
@kshot9000

Cardano (ADA): addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q
