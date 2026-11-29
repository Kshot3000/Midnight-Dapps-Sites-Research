### C5 receiveShielded: the entry point to contract-held coins

Category: C · Status: demonstrated

One-line invariant: `receiveShielded(coin)` is the only way a contract takes a shielded coin into its own custody — and the coin (or anything derived from it) must be disclosed before the call and before any ledger write.

Compact features: `receiveShielded`, `ShieldedCoinInfo` argument, `QualifiedShieldedCoinInfo` + `Map.insertCoin`, `disclose`. [standard-library exports](https://docs.midnight.network/compact/standard-library/exports.md).

Canonical example: `midnightntwrk/midnight-examples` @ `953f864` (CI-verified), `examples/token-transfers/contract/token-transfers.compact` lines 48–50 (`receiveShielded(disclose(coin))`); `examples/private-tip-jar/contract/private-tip-jar.compact` lines 102–104 (`receiveShielded` + a ledger write of the same coin).

Code (pattern core — trimmed to compile standalone):

```compact
pragma language_version 0.28;
import CompactStandardLibrary;

// C5 pattern core: receiveShielded + a disclosed coin-metadata view (trimmed
// from token-transfers.compact:48-50 and private-tip-jar.compact:91-115 @
// 953f864). The contract keeps a public view of every coin it touches — the
// full coin (nonce, color, value) is what a later sendShielded needs.
export ledger received: Map<Bytes<32>, QualifiedShieldedCoinInfo>;

export circuit deposit(coin: ShieldedCoinInfo): [] {
    assert(coin.value > 0, "Zero-value deposit");
    // The coin flows into a public effect (the Zswap output to this contract)
    // and into the ledger — both require the disclose (tip-jar:102-104).
    receiveShielded(disclose(coin));
    received.insertCoin(
        disclose(coin.nonce),
        disclose(coin),
        right<ZswapCoinPublicKey, ContractAddress>(kernel.self())
    );
}
```

Privacy contract: private: the sender's wallet (the coin is a fresh contract coin — C6) · proven publicly: nothing about the sender · on the public ledger: the full coin metadata (nonce, color, value) — `receiveShielded` publishes it, and this core's `received` map is a deliberate public view of every coin the contract touches.

Documented leaks/traps: (1) The coin argument is built by the caller; a coin from someone else's wallet cannot be received without that person's proof (the coin is spent in this same transaction). (2) The full coin info lands on the ledger — that is what makes the later `sendShielded` (C7) possible, and it is what makes a recipient identifiable when the coin came from a personal wallet (C6's fresh-nonce pattern is the mitigation). (3) B1 rule: the disclose happens before BOTH the protocol call and the ledger write (tip-jar:102–104).

Verified: compiled with compactc 0.36.1 (7fa3a117c, language 0.28.0) on 2026-11-29T03:03:26Z (offline, `--skip-zk`): exit 0.

---

Support — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*

