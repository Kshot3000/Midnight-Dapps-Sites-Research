### B7 DApp-key roles: pseudonyms bound to secrets, not wallets

Category: B · Status: demonstrated

One-line invariant: roles (house, organizer, admin, player) are identified by domain-separated hashes of per-prover secrets — no wallet address ever appears on the ledger, so identities are per-dApp pseudonyms that cannot be tracked across dApps.

Compact features: `witness localSecretKey(): Bytes<32>`, `persistentHash` with a domain-separator prefix, `export sealed ledger` role slot, constructor initialization. [standard-library exports](https://docs.midnight.network/compact/standard-library/exports.md).

Canonical example: `midnightntwrk/midnight-examples` @ `953f864` (CI-verified), `examples/shielded-chips/contract/roulette.compact` lines 74–75 (`theHouse`), 96 (witness), 106–114 (constructor pins the derived house key), 335–339 (`getDappPublicKey`). The same `getDappPubKey` / `getDappPublicKey` function appears in 5 of the 13 example contracts — `battleship.compact`, `private-party.compact`, `silent-auction.compact`, and both `shielded-chips` contracts (`chips.compact`, `roulette.compact`) — i.e. 4 of the 12 examples; `zk-loan` applies the same witness-derived-identity family under different names (`deriveUserPublicKey` / `deriveAdminPublicKey`, zk-loan:105–122).

Code (pattern core — trimmed to compile standalone):

```compact
pragma language_version 0.28;
import CompactStandardLibrary;

// B7 pattern core: dApp-key role pseudonyms (the pattern shared by 8 of the
// 12 midnight-examples @ 953f864). Roles are identified by domain-separated
// hashes of a secret, never wallet addresses. Trimmed from
// roulette.compact:74-75, 106-114, 335-339 (theHouse + getDappPublicKey).
export sealed ledger theHouse: Bytes<32>;
export ledger lastAction: Bytes<32>;

witness localSecretKey(): Bytes<32>;

// hash a publicKey specific to this DApp so that users cannot be tracked
// across DApps. The _secret should be a high-entropy 32-byte value
// (roulette.compact:335-339, verbatim intent).
circuit getDappPublicKey(_secret: Bytes<32>): Bytes<32> {
    return persistentHash<Vector<2, Bytes<32>>>([pad(32, "b7:pk:"), _secret]);
}

constructor() {
    // The deployer becomes the house: their derived key (NOT their secret)
    // is pinned on-chain (roulette:106-114).
    theHouse = disclose(getDappPublicKey(localSecretKey()));
}

export circuit houseAct(): [] {
    // Only the holder of the secret can satisfy the equality — the check is
    // bound to the proof, not to a wallet address.
    assert(getDappPublicKey(localSecretKey()) == theHouse, "Only the house can act");
    lastAction = theHouse;
}
```

Privacy contract: private: the per-prover secret (witness-only, never written) · proven publicly: that the prover knows the preimage of the role's derived key (the equality assert) · on the public ledger: derived role keys only (e.g. `theHouse`) — pseudonyms, never addresses.

Documented leaks/traps: (1) Security is in the secret's entropy — "The _secret should be a high-entropy 32-byte value" (roulette:335–336); a weak or reused secret makes the role key guessable or linkable. (2) The equality check binds the role to the *proof*, not to the transaction signer: the contract can never see which wallet signed, only that the prover knows the secret — zk-loan:29–31 states the same rule about `ownPublicKey()` ("it returns a prover-claimed value with no cryptographic binding to the transaction signer, so any assertion that depends on it is bypassable"). (3) The domain-separator prefix ("roulette:pk:") is what keeps one secret reused in two dApps from minting the same pseudonym in both — drop it and the unlinkability promise is gone. (4) `sealed` on the role slot (roulette:74) makes the house key immutable after construction; rotation requires the E7 pattern instead.

Verified: compiled with compactc 0.36.1 (7fa3a117c, language 0.28.0) on 2026-11-28T23:17:51Z (offline, `--skip-zk`): exit 0.

---

Support — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
