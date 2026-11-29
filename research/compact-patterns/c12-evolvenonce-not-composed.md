### C12 Caller-supplied nonce: the derived-nonce extension is deliberately NOT composed

Category: C · Status: demonstrated

One-line invariant: the mint nonce is secret and caller-supplied so the commitment is unlinkable to the recipient; the MIP-0011 derived-nonce extension (a nonce derived from public ledger state) is rejected by chips' own comment, because the MIP states it makes mints recipient-PUBLIC — anyone can recompute the commitment by enumerating candidate recipient keys.

Compact features: `mintShieldedToken` under a witness-derived house gate; caller-supplied `Bytes<32>` nonce. [standard-library exports](https://docs.midnight.network/compact/standard-library/exports.md).

Canonical example: `midnightntwrk/midnight-examples` @ `953f864` (CI-verified), `examples/shielded-chips/contract/chips.compact` lines 124–145 (`_mint`: the recipient-privacy note 130–132, the abandoned public nonce chain 135–137); the MIP-0011 derived-nonce extension section (`midnightntwrk/midnight-improvement-proposals` `mips/mip-0011-native-shielded-token.md`).

Code (pattern core — trimmed to compile standalone):

```compact
pragma language_version 0.28;
import CompactStandardLibrary;

// C12 pattern core: caller-supplied (secret) nonce mint — the path chips
// ADOPTS. The MIP-0011 derived-nonce extension is deliberately NOT composed:
// it derives the nonce from public ledger state, which the MIP is explicit
// makes mints recipient-PUBLIC — anyone can recompute the commitment by
// enumerating candidate recipient keys (chips.compact:126-137 @ 953f864).
export sealed ledger _domain: Bytes<32>;
export sealed ledger theHouse: Bytes<32>;

witness localSecretKey(): Bytes<32>;

constructor(domain_: Bytes<32>) {
    _domain = disclose(domain_);
    theHouse = disclose(getDappPublicKey(localSecretKey()));
}

circuit getDappPublicKey(_secret: Bytes<32>): Bytes<32> {
    return persistentHash<Vector<2, Bytes<32>>>([pad(32, "c12:pk:"), _secret]);
}

export circuit mintToWallet(recipient: ZswapCoinPublicKey, amount: Uint<64>, nonce: Bytes<32>): [] {
    const _sk = localSecretKey();
    assert(getDappPublicKey(_sk) == theHouse, "Only the house can mint");
    // The nonce is secret and caller-supplied: with a uniformly random nonce
    // the commitment is unlinkable to the recipient (chips.compact:130-132).
    // An earlier version of chips kept a public nonce chain, and every mint
    // recipient could be identified from chain data alone (chips.compact:135-137).
    mintShieldedToken(
        _domain,
        disclose(amount),
        disclose(nonce),
        left<ZswapCoinPublicKey, ContractAddress>(disclose(recipient))
    );
}
```

Privacy contract: private: the house secret; the nonce (caller-chosen, never stored) · proven publicly: the house preimage · on the public ledger: the mint transaction + the new coin's commitment — unlinkable to the recipient by construction.

Documented leaks/traps: (1) The nonce IS the privacy: a deterministic, weak, or public nonce re-links every mint to its recipient — chips kept a public nonce chain for a while, and "every mint recipient was identifiable from chain data alone" (chips:135–137). (2) The MIP-0011 derived-nonce extension is NOT composed here: the MIP is explicit that deriving the nonce from public state makes the mint recipient-public (enumeration). (3) Nonce uniqueness is the caller's: reusing (domain, value, recipient, nonce) produces a duplicate commitment the ledger rejects (chips:126–128). (4) The recipient `Either` arm: a `ZswapCoinPublicKey` = a wallet; a `ContractAddress` = mint-to-self (the treasury arm — C11/E10).

Verified: compiled with compactc 0.36.1 (7fa3a117c, language 0.28.0) on 2026-11-29T03:03:31Z (offline, `--skip-zk`): exit 0.

---

Support — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*

