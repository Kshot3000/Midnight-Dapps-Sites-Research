### C14 MIP-0004 fungible token (unshielded, UTXO style)

Category: C · Status: demonstrated

One-line invariant: MIP-0004 tokens are unshielded — the color derives from a domain string (`mintUnshieldedToken`/`tokenType`), NIGHT is the default zero color, and every transfer is a public UTXO movement; the shielded counterpart is the C11 / MIP-0011 family.

Compact features: `mintUnshieldedToken`, `tokenType`, `sendUnshielded`, `receiveUnshielded`, `Either<ContractAddress, UserAddress>`, `default<Bytes<32>>` (NIGHT). [standard-library exports](https://docs.midnight.network/compact/standard-library/exports.md).

Canonical example: `midnightntwrk/midnight-examples` @ `953f864` (CI-verified), `examples/token-transfers/contract/token-transfers.compact` lines 5–46 (the full unshielded surface, CI-verified practice). Note: the docs tutorial page for this standard is stale — the example is the current reference (flagged for the upstream docs-issue batch). MIP-0004: `midnightntwrk/midnight-improvement-proposals` `mips/mip-0004-fungible-token-standard-with-utxo.md`.

Code (pattern core — trimmed to compile standalone):

```compact
pragma language_version 0.28;
import CompactStandardLibrary;

// C14 pattern core: MIP-0004 fungible token (unshielded, UTXO style) — the
// canonical practice from token-transfers.compact:5-46 @ 953f864. The docs
// tutorial page for this standard is stale; the CI-verified example is the
// reference (see the card). MIP-0004:
// github.com/midnightntwrk/midnight-improvement-proposals mips/mip-0004-fungible-token-standard-with-utxo.md

// Mint using mintUnshieldedToken() — the color is derived from the domain.
export circuit mintAndReceive(amount: Uint<64>): Bytes<32> {
    const domain = pad(32, "c14:token");
    const color = mintUnshieldedToken(
        disclose(domain),
        disclose(amount),
        left<ContractAddress, UserAddress>(kernel.self())
    );
    return color;
}

// Send to a user address.
export circuit sendToUser(amount: Uint<64>, user_addr: UserAddress): [] {
    const domain = pad(32, "c14:token");
    const color = tokenType(disclose(domain), kernel.self());
    sendUnshielded(
        color,
        disclose(amount) as Uint<128>,
        right<ContractAddress, UserAddress>(disclose(user_addr))
    );
}

export circuit receiveTokens(amount: Uint<128>): [] {
    const domain = pad(32, "c14:token");
    const color = tokenType(domain, kernel.self());
    receiveUnshielded(color, disclose(amount));
}

// Native NIGHT: the default (zero) color is NIGHT.
export circuit receiveNightTokens(amount: Uint<128>): [] {
    receiveUnshielded(default<Bytes<32>>, disclose(amount));
}

export circuit sendNightTokensToUser(amount: Uint<64>, user_addr: UserAddress): [] {
    sendUnshielded(
        default<Bytes<32>>,
        disclose(amount) as Uint<128>,
        right<ContractAddress, UserAddress>(disclose(user_addr))
    );
}
```

Privacy contract: private: nothing (unshielded by definition) · proven publicly: nothing · on the public ledger: the color, and the full transfer graph (contract, recipient, amounts).

Documented leaks/traps: (1) The docs tutorial page for MIP-0004 is stale (pre-0.28 snippets) — `token-transfers` in midnight-examples is the current, CI-verified reference; the finding rides in the upstream docs-issue batch. (2) The color derives from the domain string — a domain collision = a token-color collision; keep domains unique (`pad(32, ...)` here). (3) Unshielded amounts + recipients are public: a private transfer means the shielded arm (C5/C8) or a C11 token. (4) NIGHT = `default<Bytes<32>>`: the zero color is the native token — `sendUnshielded(default<Bytes<32>>, ...)` moves NIGHT (C3). (5) WARNING: this core has no access check, so anyone can call its mint and send circuits and create tokens or pay the contract's tokens and NIGHT to themselves. Before holding real value, require a secret-derived key first (B7) or fix the destination at deploy (C4).

Verified: compiled with compactc 0.36.1 (7fa3a117c, language 0.28.0) on 2026-11-29T03:03:33Z (offline, `--skip-zk`): exit 0.

Corrected 2026-12-26 (CLAUDE-PLAY-3): added the missing-access-check warning. The code is unchanged.

---

Support — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*

