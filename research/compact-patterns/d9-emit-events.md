### D9 `emit` events: indexer/UI observability hooks

Category: D (crypto primitives) · Status: reference-only (stdlib-listed; no example uses them — gap note)

One-line invariant: contracts can `emit` structured events — `ShieldedSpend`, `ShieldedReceive`, `ShieldedMint`, `ShieldedBurn`, `UnshieldedSpend`, `UnshieldedReceive`, `UnshieldedMint`, `UnshieldedBurn`, `Paused`, `Unpaused`, `Misc` — which the indexer (and any UI built on it) can consume as observability hooks, separate from ledger state.

Compact features (as documented): "Events are struct types that can be emitted using an `emit` operation" (midnight-docs `docs/compact/standard-library/exports.md:234–236`), the full list at `docs/compact/standard-library/README.md:94–104`.

Canonical example: **none of the 12 CI-verified examples in `midnightntwrk/midnight-examples` @ 953f864 uses `emit`** (gap verified by the outline's feature audit) — this card documents the gap rather than a working example.

No pattern-core code (reference-only card per wave convention — there is no CI-verified canonical to trim from, and authoring an `emit`-only contract would be inventing beyond the four domains' demonstrated patterns).

Privacy contract: events are *public* emissions — anything you put in an event struct is visible to indexers and UIs. The shielded event names (`ShieldedSpend` etc.) describe the *kind* of shielded action, not the hidden amounts or parties: the privacy boundary is the same as the underlying transfer, and the event must not be used to leak what the shielded path is hiding (e.g. a counter, a counterparty label, or a token amount that is supposed to stay private).

Documented leaks/traps: the gap itself is the finding — if you need observability today, the only demonstrated path is public ledger state (a counter, a phase, a nullifier-set size), because no CI-verified example exercises `emit` on 0.36.1/ledger-9; treat indexer support for these event structs as unverified against the current indexer (4.4.101 in the verified matrix) until the runtime wave tests it. If you adopt `emit`, emit the *minimum* identifying struct: `Misc` exists for ad-hoc payloads, but every field you emit is permanent public data.

Verified: none — reference-only card. Stdlib citations from the docs source (local midnight-docs clone); the "no example uses emit" gap from the outline's 12-example audit of `midnight-examples` @ 953f864.

---

Support — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
