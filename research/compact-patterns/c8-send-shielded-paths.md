### C8 sendShielded vs sendImmediateShielded: two spend paths

Category: C · Status: demonstrated

One-line invariant: a coin minted in the SAME transaction must be spent transiently (`sendImmediateShielded` — it is not yet in the global commitment tree); a contract-held coin is spent with a Merkle proof (`sendShielded`) against the `insertCoin`-recorded `QualifiedShieldedCoinInfo`.

Compact features: `sendImmediateShielded` (returns a `ShieldedSendResult` with `.change`), `sendShielded`, `receiveShielded`, `shieldedBurnAddress()`. [standard-library exports](https://docs.midnight.network/compact/standard-library/exports.md).

Canonical example: `midnightntwrk/midnight-examples` @ `953f864` (CI-verified), `examples/shielded-chips/contract/chips.compact` lines 147–191 (`_burn`, transient path: the unqualified-argument note 149–153, change handling 156–177) and 193–216 (`_burnFromContract`, Merkle path: the no-`receiveShielded` note 193–196, auto-received change 197–200).

Code (pattern core — trimmed to compile standalone):

```compact
pragma language_version 0.28;
import CompactStandardLibrary;

// C8 pattern core: the two shielded spend paths (trimmed from
// chips.compact:147-216 @ 953f864): a same-tx coin must be spent transiently
// (sendImmediateShielded — it is not yet in the global commitment tree), a
// contract-held coin is spent with a Merkle proof (sendShielded).
export ledger held: Map<Bytes<32>, QualifiedShieldedCoinInfo>;

export circuit store(coin: ShieldedCoinInfo): [] {
    receiveShielded(disclose(coin));
    held.insertCoin(
        disclose(coin.nonce),
        disclose(coin),
        right<ZswapCoinPublicKey, ContractAddress>(kernel.self())
    );
}

// Same-tx burn: the coin is fresh in this transaction, so it is taken
// unqualified — it has no meaningful mt_index yet, and accepting a qualified
// form would let the caller supply an arbitrary index (chips.compact:149-153).
export circuit burnSameTx(coin: ShieldedCoinInfo): [] {
    receiveShielded(disclose(coin));
    sendImmediateShielded(disclose(coin), shieldedBurnAddress(), disclose(coin.value));
}

// Held burn: the coin's commitment is already in the tree, so it spends via
// the Merkle path. No receiveShielded — claiming a receive would need a fresh
// output that does not exist (chips.compact:193-196). Change is auto-received
// by the contract (chips.compact:197-200).
export circuit burnHeld(key: Bytes<32>): [] {
    const coin = held.lookup(disclose(key));
    sendShielded(coin, shieldedBurnAddress(), coin.value);
    held.remove(disclose(key));
}
```

Privacy contract: private: (transient path) the coin's owner — the coin exists only within this transaction · proven publicly: nothing additional · on the public ledger: the burn outputs; in the held path the coin's metadata was already public at `insertCoin` time.

Documented leaks/traps: (1) Accepting a `QualifiedShieldedCoinInfo` in the same-tx path would let the caller supply an arbitrary `mt_index` (chips:149–153) — the unqualified `ShieldedCoinInfo` argument is a design guard. (2) Held coin: NO `receiveShielded` in the spend circuit — claiming a receive would need a fresh output that does not exist (chips:193–196). (3) Change from a partial spend of a held coin is auto-received by the contract (chips:197–200) — the contract must persist it (MIP-0011; C11 `burnFromTreasury`). (4) Same-tx full burn: no change, nothing returned; a PARTIAL burn's change is the recipient's only copy — contract-initiated outputs carry no coin ciphertext (C10). (5) WARNING: this core has no access check, so anyone can call its `burnHeld` and destroy coins the contract holds. Before holding real value, require a secret-derived key first (B7) or fix the destination at deploy (C4).

Verified: compiled with compactc 0.36.1 (7fa3a117c, language 0.28.0) on 2026-11-29T03:03:29Z (offline, `--skip-zk`): exit 0.

Corrected 2026-12-26 (CLAUDE-PLAY-3): added the missing-access-check warning. The code is unchanged.

---

Support — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*

