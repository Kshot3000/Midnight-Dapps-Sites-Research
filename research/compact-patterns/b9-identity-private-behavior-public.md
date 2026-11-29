### B9 Identity is private, behavior is public

Category: B · Status: demonstrated

One-line invariant: a pseudonym may be disclosed and the behavior keyed by it observed in full; the secret that generates the pseudonym stays witness-only — the privacy is in the preimage, not in hiding the behavior.

Compact features: `witness`, domain-separated `persistentHash`, `export ledger Map`. [standard-library exports](https://docs.midnight.network/compact/standard-library/exports.md).

Canonical example: `midnightntwrk/midnight-examples` @ `953f864` (CI-verified), `examples/shielded-chips/contract/roulette.compact` — `theHouse` 74, the player secret witness 96, the bet circuit discloses the player pseudonym (156–158) and writes per-player ledgers (159–175); `chips.compact` round state 92–93 (public round salt; bet secrets never public).

Code (pattern core — trimmed to compile standalone):

```compact
pragma language_version 0.28;
import CompactStandardLibrary;

// B9 pattern core: identity-private, behavior-public — the roulette tradeoff
// (roulette.compact @ 953f864: theHouse 74, player pseudonym 156-158, bet
// ledgers 78-79 + 159-175). The pseudonym goes on chain; the behavior keyed
// by it is fully observable; the secret behind the pseudonym never is.
export ledger acts: Map<Bytes<32>, Uint<64>>;

witness localSecretKey(): Bytes<32>;

circuit getDappPublicKey(_secret: Bytes<32>): Bytes<32> {
    return persistentHash<Vector<2, Bytes<32>>>([pad(32, "b9:pk:"), _secret]);
}

export circuit act(): [] {
    // The pseudonym is disclosed — an observer sees WHO (pseudonym) acted and
    // how many times; never the secret, never a wallet address.
    const p = disclose(getDappPublicKey(localSecretKey()));
    const prev: Uint<64> = acts.member(p) ? acts.lookup(p) : (0 as Uint<64>);
    acts.insert(p, prev + 1 as Uint<64>);
}
```

Privacy contract: private: the player's secret · proven publicly: that the prover knows the preimage of the disclosed pseudonym · on the public ledger: the pseudonym plus the behavior keyed by it (count, amounts, timing) — fully observable.

Documented leaks/traps: (1) An observer can build a behavior profile per pseudonym — frequency, amounts, timing — BY DESIGN; the only protection is that the preimage is never disclosed. (2) A weak or low-entropy secret makes the preimage enumerable, linking the pseudonym to a wallet — the same entropy rule as B7 (roulette:335–336). (3) A fixed domain-separator prefix per dApp is required, or one secret minted in two dApps produces the same pseudonym in both — chips and roulette DELIBERATELY share `"roulette:pk:"` for the house (E10); player-facing pseudonyms must not. (4) The pseudonym is per-secret, not per-wallet: rotating the secret rotates the identity (E7).

Verified: compiled with compactc 0.36.1 (7fa3a117c, language 0.28.0) on 2026-11-29T03:03:26Z (offline, `--skip-zk`): exit 0.

---

Support — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*

