### D4 `HistoricMerkleTree`: growing commitment tree with historical roots

Category: D (crypto primitives) · Status: reference-only (language-repo example; not CI-verified against ledger-9 apps, no compile gate)

One-line invariant: a `HistoricMerkleTree` grows a commitment tree whose *past roots remain valid proofs* — a leaf inserted in round 1 can still be membership-proven at round 1's root, even after the tree has grown. That is what lets a sealed commitment (e.g. a sealed bid or a registered identity) be re-proven against an old state snapshot.

Compact features (as documented): the `HistoricMerkleTree` ledger ADT with historical root tracking, membership proofs against any past root, alongside the plain `MerkleTree<H,_>` + `MerkleTreePath` witness + `checkRoot`/`merkleTreePathRoot` of D3.

Canonical example: `LFDT-Minokawa/compact` (the Compact language repo — older style, not CI-verified for ledger-9 apps), `examples/zerocash.compact` and `examples/proposal.compact` (per the outline's verified source map; language-repo examples count as "reference" cards per Muse-answered outline Q4). ADT reference: the ledger-adt page (midnight-docs `docs/compact/reference/ledger-adt.md`, language 0.28.0).

No pattern-core code (reference-only card per wave convention — the language-repo examples are not expected to compile against toolchain 0.36.1 as-is).

Privacy contract: the tree leaves (e.g. bid commitments, identity hashes) stay off the public ledger; only roots and membership proofs exist on-chain. Historical roots extend the guarantee in time: a proof against round N's root remains valid forever, which is what commit-reveal flows (E1) and allowlist membership (E2) quietly depend on.

Documented leaks/traps: do not import the language-repo example style into a ledger-9 app without re-verifying — the examples predate the current toolchain and the `pragma language_version` they carry may be rejected (the same 0.27-vs-0.28 drift class as writing.md). The plain `MerkleTree` (D3) only proves against the *current* root; switching to `HistoricMerkleTree` costs gate depth per proof (more nodes verified). Which root a proof was made against is public metadata — it says nothing about the leaf, but it does say a membership existed at that time.

Verified: none — reference-only card. Not compiled against 0.36.1 by design (wave convention for language-repo examples); citations from the outline's live-verified source map (HERMES-4) and the ledger-adt docs page.

---

Support — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
