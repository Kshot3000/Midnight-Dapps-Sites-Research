### C10 Burn: the zero address is the burn address

Category: C · Status: demonstrated

One-line invariant: a shielded coin is burned by sending it to `shieldedBurnAddress()` (the zero key) — and because a zeroed destination is also a silent burn, circuits that refund change must reject a zeroed refund target up front.

Compact features: `shieldedBurnAddress()`, `sendImmediateShielded` + `ShieldedSendResult.change`, `Either` zero-check. [standard-library exports](https://docs.midnight.network/compact/standard-library/exports.md).

Canonical example: `midnightntwrk/midnight-examples` @ `953f864` (CI-verified), `examples/shielded-chips/contract/chips.compact` lines 147–191 (`_burn`: the zero-is-burn note 170–172, the refund-change path 173–177) and 359–367 (`isZeroTarget`).

Code (pattern core — trimmed to compile standalone):

```compact
pragma language_version 0.28;
import CompactStandardLibrary;

// C10 pattern core: burn — the zero address IS the burn address (trimmed from
// chips.compact:147-191, 358-367 @ 953f864). A same-tx coin spends transiently
// to shieldedBurnAddress(); a zeroed refund destination would silently burn
// the change too, so it is rejected up front (chips.compact:170-172).
circuit isZeroTarget(target: Either<ZswapCoinPublicKey, ContractAddress>): Boolean {
    if (target.is_left) {
        return target.left.bytes == default<Bytes<32>>;
    } else {
        return target.right.bytes == default<Bytes<32>>;
    }
}

export circuit burn(coin: ShieldedCoinInfo, amount: Uint<128>, refundTo: Either<ZswapCoinPublicKey, ContractAddress>): Maybe<ShieldedCoinInfo> {
    assert(disclose(amount) <= disclose(coin.value), "burn amount exceeds coin value");
    // The zero key IS the burn address, so a zeroed refundTo would silently
    // burn the change too.
    assert(!isZeroTarget(refundTo), "refund to the zero address");
    receiveShielded(disclose(coin));
    const burned = sendImmediateShielded(
        disclose(coin),
        shieldedBurnAddress(),
        disclose(amount)
    );
    if (burned.change.is_some) {
        // Contract-initiated outputs carry no coin ciphertext, so the returned
        // coin info is the recipient's only copy — deliver it out of band
        // (chips.compact:156-157).
        const refunded = sendImmediateShielded(
            burned.change.value,
            disclose(refundTo),
            burned.change.value.value as Uint<128>
        );
        return some<ShieldedCoinInfo>(refunded.sent);
    } else {
        return none<ShieldedCoinInfo>();
    }
}
```

Privacy contract: private: the coin's owner (transient path) · proven publicly: nothing additional · on the public ledger: the burn output + (if partial) the refunded coin info returned to the caller.

Documented leaks/traps: (1) Contract-initiated outputs carry no coin ciphertext — the returned `ShieldedCoinInfo` is the recipient's ONLY copy (chips:156–157); lose it and the change is stranded. (2) A zeroed `refundTo` = a silent burn of the change (chips:170–172) — `isZeroTarget` exists for exactly this. (3) Full-value burn: no change, no return value — irreversible by design (that is what a burn is). (4) C11's `_burn` adds the color assert on top: the protocol receive does not validate the token color.

Verified: compiled with compactc 0.36.1 (7fa3a117c, language 0.28.0) on 2026-11-29T03:03:30Z (offline, `--skip-zk`): exit 0.

---

Support — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*

