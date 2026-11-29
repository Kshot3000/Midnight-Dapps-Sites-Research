### D5 External ECDSA verification: secp256k1, Secp256r1, Ed25519

Category: D (crypto primitives) · Status: reference-only (language-repo examples; not CI-verified, no compile gate)

One-line invariant: Compact can verify signatures from *other* ecosystems in-circuit — `secp256k1EcdsaVerify` (+ `secp256k1EthereumAddress` for Ethereum key interop), Secp256r1, and Ed25519 — so a Midnight contract can accept attestations signed by EVM wallets or standard x25519-family keypairs without bridging.

Compact features (as documented): the stdlib's external-signature family — `secp256k1EcdsaVerify`, `secp256k1EthereumAddress`, Secp256r1 types/verify, Ed25519 types/verify — alongside the in-curve Jubjub machinery of D1 (the two coexist; Jubjub is Midnight-native, the others import external key material).

Canonical example: `LFDT-Minokawa/compact` (language repo, older style, not CI-verified for ledger-9 apps), `examples/ecdsa/` and `examples/secp256k1/` (per the outline's verified source map; reference cards per Muse-answered outline Q4). Stdlib listing: midnight-docs `docs/compact/standard-library/exports.md` (ECDSA/Ed25519 sections) — all listed.

No pattern-core code (reference-only card per wave convention).

Privacy contract: external signature verification is public mechanics — public key, message, signature are all in the proof. The privacy value is *interoperability without disclosure*: a user can prove to Midnight that they control an external key (e.g. an Ethereum address) without moving funds or revealing the key itself.

Documented leaks/traps: verify the *message encoding* on both sides — an EVM `eth_sign` personal-message prefix or a raw digest changes the hash input; a mismatched encoding means honest signatures fail and (worse) a mismatch you can choose can be a malleability hole. `secp256k1EthereumAddress` recovers the *Ethereum address* from the key material — that address is a public identifier: if the user's Ethereum address must stay private, don't derive/publish it. Low-S normalization and the like are ecosystem conventions the caller must enforce if the verifier tolerates both. As with D4: language-repo example style is not ledger-9 CI-verified — treat as design reference, re-verify signatures against the current stdlib before production.

Verified: none — reference-only card. Not compiled against 0.36.1 by design; stdlib citations from the docs source (local midnight-docs clone, exports.md).

---

Support — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
