### C11 MIP-0011 native shielded token: house-gated mint/burn + supply accounting

Category: C · Status: demonstrated

One-line invariant: mint and burn are gated by a single `requireHouse()` on a witness-derived house key — never `ownPublicKey` (MIP-0011: implementations MUST NOT authenticate with it) — the color is computed at call time via `tokenType` (`kernel.self()` resolves differently in the constructor), and the supply counters are a ledger-visible view in which `totalSupply` is an UPPER BOUND on circulating supply.

Compact features: `mintShieldedToken`, `receiveShielded`, `sendImmediateShielded` / `sendShielded` to `shieldedBurnAddress()`, `tokenType`, `Map.insertCoin`, `Opaque` metadata, `sealed ledger`. [standard-library exports](https://docs.midnight.network/compact/standard-library/exports.md).

Canonical example: `midnightntwrk/midnight-examples` @ `953f864` (CI-verified), `examples/shielded-chips/contract/chips.compact` — the full token section: state 36–73, constructor 77–88, getters 104–122, `_mint` 124–145, `_burn` 147–191, `_burnFromContract` 193–216, accounting 218–228, `mintToTreasury` 283–301, `burnFromTreasury` 303–323, `requireHouse` 350–357, `isZeroTarget` 359–367, `getDappPublicKey` 369–371. MIP-0011: `midnightntwrk/midnight-improvement-proposals` `mips/mip-0011-native-shielded-token.md`.

Code (pattern core — trimmed to compile standalone):

```compact
pragma language_version 0.28;
import CompactStandardLibrary;

// C11 pattern core: MIP-0011 native shielded token — Fungible profile +
// supply accounting (trimmed from chips.compact @ 953f864: state 36-73,
// constructor 77-88, getters 104-122, _mint 124-145, _burn 147-191,
// _burnFromContract 193-216, accounting 218-228, mintToTreasury 283-301,
// burnFromTreasury 303-323, requireHouse 350-357, isZeroTarget 359-367,
// getDappPublicKey 369-371). House-only mint/burn via requireHouse(); the
// caller supplies a secret random nonce (C12). MIP-0011:
// github.com/midnightntwrk/midnight-improvement-proposals mips/mip-0011-native-shielded-token.md
export sealed ledger _name: Opaque<"string">;
export sealed ledger _symbol: Opaque<"string">;
export sealed ledger _decimals: Uint<8>;
export sealed ledger _domain: Bytes<32>;
export ledger _totalMinted: Uint<128>;
export ledger _totalBurned: Uint<128>;
export ledger _treasury: Map<Bytes<32>, QualifiedShieldedCoinInfo>;
export sealed ledger theHouse: Bytes<32>;

witness localSecretKey(): Bytes<32>;

constructor(
    name_: Opaque<"string">,
    symbol_: Opaque<"string">,
    decimals_: Uint<8>,
    domain_: Bytes<32>
) {
    _name = disclose(name_);
    _symbol = disclose(symbol_);
    _decimals = disclose(decimals_);
    _domain = disclose(domain_);
    const _sk = localSecretKey();
    theHouse = disclose(getDappPublicKey(_sk));
}

export circuit name(): Opaque<"string"> {
    return _name;
}

export circuit symbol(): Opaque<"string"> {
    return _symbol;
}

export circuit decimals(): Uint<8> {
    return _decimals;
}

// MUST be computed at call time, never precomputed in the constructor:
// kernel.self() resolves differently during construction (chips.compact:105-108).
export circuit tokenColor(): Bytes<32> {
    return tokenType(_domain, kernel.self());
}

export circuit totalMinted(): Uint<128> {
    return _totalMinted;
}

export circuit totalBurned(): Uint<128> {
    return _totalBurned;
}

// totalMinted is exact; totalBurned is a lower bound (contract-mediated burns
// only) — so totalSupply is an upper bound on circulating supply
// (chips.compact:44-49).
export circuit totalSupply(): Uint<128> {
    return _totalMinted - _totalBurned;
}

circuit _mint(
    recipient: Either<ZswapCoinPublicKey, ContractAddress>,
    amount: Uint<64>,
    nonce: Bytes<32>
): ShieldedCoinInfo {
    assert(!isZeroTarget(recipient), "NativeShieldedToken: mint to the zero address");
    return mintShieldedToken(_domain, disclose(amount), disclose(nonce), disclose(recipient));
}

circuit _burn(
    coin: ShieldedCoinInfo,
    amount: Uint<128>,
    refundTo: Either<ZswapCoinPublicKey, ContractAddress>
): Maybe<ShieldedCoinInfo> {
    // The only barrier stopping a contract from burning one token while
    // accounting it against another: the protocol-level receive does not
    // validate color (chips.compact:163-165).
    assert(coin.color == tokenType(_domain, kernel.self()), "NativeShieldedToken: wrong token color");
    assert(disclose(amount) <= disclose(coin.value), "NativeShieldedToken: burn amount exceeds coin value");
    assert(!isZeroTarget(refundTo), "NativeShieldedToken: refund to the zero address");
    receiveShielded(disclose(coin));
    const burned = sendImmediateShielded(
        disclose(coin),
        shieldedBurnAddress(),
        disclose(amount)
    );
    if (burned.change.is_some) {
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

circuit _burnFromContract(coin: QualifiedShieldedCoinInfo, amount: Uint<128>): Maybe<ShieldedCoinInfo> {
    assert(coin.color == tokenType(_domain, kernel.self()), "NativeShieldedToken: wrong token color");
    assert(disclose(amount) <= disclose(coin.value), "NativeShieldedToken: burn amount exceeds coin value");
    const burned = sendShielded(
        disclose(coin),
        shieldedBurnAddress(),
        disclose(amount)
    );
    return burned.change;
}

circuit _addMinted(amount: Uint<128>): [] {
    // The cast reverts on Uint<128> overflow, as MIP-0011 requires.
    _totalMinted = (_totalMinted + amount) as Uint<128>;
}

circuit _addBurned(amount: Uint<128>): [] {
    _totalBurned = (_totalBurned + amount) as Uint<128>;
}

// The single authorization gate: every supply-changing circuit calls it.
// Deliberately NOT ownPublicKey() — MIP-0011 states implementations MUST NOT
// authenticate with it (chips.compact:336-339; see B8).
circuit requireHouse(): [] {
    const _sk = localSecretKey();
    assert(getDappPublicKey(_sk) == theHouse, "Only the house can do that");
}

circuit isZeroTarget(target: Either<ZswapCoinPublicKey, ContractAddress>): Boolean {
    if (target.is_left) {
        return target.left.bytes == default<Bytes<32>>;
    } else {
        return target.right.bytes == default<Bytes<32>>;
    }
}

circuit getDappPublicKey(_secret: Bytes<32>): Bytes<32> {
    // Same derivation + prefix as roulette.compact:335-339 — the cross-contract
    // operator identity (see E10).
    return persistentHash<Vector<2, Bytes<32>>>([pad(32, "roulette:pk:"), _secret]);
}

// Mint chips into this contract's own treasury. Mint-to-self needs no
// receiveShielded (the issuing-contract arm of recipient); a coin addressed to
// a DIFFERENT contract is rejected by the node until C2C calls land
// (chips.compact:280-282 — the documented protocol gap, see E10).
export circuit mintToTreasury(amount: Uint<64>, nonce: Bytes<32>): [] {
    requireHouse();
    assert(disclose(amount) > 0, "Mint amount must be positive");
    const coin = _mint(
        right<ZswapCoinPublicKey, ContractAddress>(kernel.self()),
        amount,
        nonce
    );
    _treasury.insertCoin(
        disclose(coin.nonce),
        disclose(coin),
        right<ZswapCoinPublicKey, ContractAddress>(kernel.self())
    );
    _addMinted(disclose(amount) as Uint<128>);
}

// The house destroys treasury-held chips — the Merkle-spend burn variant.
export circuit burnFromTreasury(key: Bytes<32>, amount: Uint<128>): [] {
    requireHouse();
    assert(_treasury.member(disclose(key)), "No treasury coin under that key");
    const coin = _treasury.lookup(disclose(key));
    const change = _burnFromContract(coin, amount);
    _addBurned(disclose(amount));
    // MIP-0011: the consumer SHOULD persist the returned change — it replaces
    // `coin` as the holding and is not otherwise recoverable (chips.compact:311-314).
    _treasury.remove(disclose(key));
    if (change.is_some) {
        _treasury.insertCoin(
            disclose(change.value.nonce),
            disclose(change.value),
            right<ZswapCoinPublicKey, ContractAddress>(kernel.self())
        );
    }
}
```

Privacy contract: private: the house secret; the mint nonce (caller-supplied — C12) · proven publicly: that the prover knows the house preimage on mint/burn · on the public ledger: the token metadata, the supply counters, the treasury map (every treasury coin), and the mint/burn transactions.

Documented leaks/traps: (1) `kernel.self()` in the constructor ≠ at call time (chips:105–108) — a color precomputed in the constructor is wrong; `tokenColor()` must be called per invocation. (2) The protocol receive does NOT validate the token color — the `_burn` color assert is the only barrier (chips:163–165). (3) `totalBurned` counts contract-mediated burns only (wallet burns are invisible to the contract), so `totalSupply` is an upper bound, not an exact figure (chips:44–49). (4) MIP-0011: no authentication via `ownPublicKey()` (chips:336–339; B8). (5) The returned change of a partial burn MUST be persisted — it replaces the coin as the holding and is not otherwise recoverable (MIP-0011 SHOULD; chips:311–314). (6) A coin addressed to a DIFFERENT contract is rejected by the node until C2C calls land (chips:280–282; E10) — mint-to-self is the only contract-recipient arm today.

Verified: compiled with compactc 0.36.1 (7fa3a117c, language 0.28.0) on 2026-11-29T03:03:31Z (offline, `--skip-zk`): exit 0.

---

Support — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*

