### D8 Signature-message binding: attestation to the recipient only

Category: D (crypto primitives) · Status: demonstrated

One-line invariant: the signed message includes `transientHash` of the recipient's public key, so an attestation signed for one identity fails verification for any other — the signature is bound to exactly one recipient (anti-replay across identities).

Compact features: `transientHash<T>` (B5 — the hash exists only for this proof), witness-supplied signature, `jubjubSchnorrVerify` (D1 route A) or the module route, and a derived public key (A4/A7-style) standing in for the wallet address.

Canonical example: `midnightntwrk/midnight-examples` @ `953f864` (CI-verified), `examples/zk-loan/contract/zk-loan.compact`:135–141 — source comment verbatim: "The attestation is signed over this hash, binding it to ONE identity: a signature issued to someone else fails verification (anti-replay)." with `const userPubKeyHash = transientHash<Bytes<32>>(disclosedRequesterPubKey as Bytes<32>);`.

Code (pattern core — trimmed to compile standalone):

```compact
pragma language_version 0.28;
import CompactStandardLibrary;

// D8 pattern core: signature-message binding — the attestation is signed
// over a message that embeds the recipient identity (transientHash of the
// user public key), so a signature issued to someone else fails
// verification. Trimmed from zk-loan.compact:135-141 @ 953f864 (the
// signed-hash comment: "binding it to ONE identity: a signature issued to
// someone else fails verification (anti-replay)").
export ledger adminKey: JubjubPoint;
export ledger approvedTier: Uint<64>;

witness adminSignature(): JubjubSchnorrSignature;

circuit userHash(userPubKey: Bytes<32>): Field {
  return transientHash<Bytes<32>>(userPubKey);
}

export circuit requestLoan(userPubKey: Bytes<32>, tier: Uint<64>): [] {
  const h = userHash(userPubKey);
  const msg: Vector<1, Field> = [h];
  assert(jubjubSchnorrVerify<1>(msg, adminSignature(), adminKey), "Invalid attestation signature");
  approvedTier = disclose(tier);
}
```

Privacy contract: the recipient's derived public key (not a wallet address) is in the proof; the attested data (tier) is what you choose to disclose — zk-loan discloses only the tier outcome, "never the score/income/tenure" (zk-loan.compact:139–140).

Documented leaks/traps: `transientHash` binds the hash to *this proof only* — the same identity hashed in two different circuits produces two different values, so the off-chain signer must compute the exact same hash input (the message construction must be shared, e.g. via a pure circuit re-export, as zk-loan's `schnorrChallenge` does — schnorr.compact:109–125). If the signed message omits the identity hash, one attestation can be replayed by any recipient — that is the whole vulnerability this pattern closes. The admin public key on the ledger is public: anyone can verify (and forge offline attempts at) the binding; only the signature check stops them.

Verified: compiled with compactc 0.36.1 (7fa3a117c, language 0.28.0) on 2026-11-28T08:02:24Z (offline, `--skip-zk`): exit 0 (first attempt failed on `jubjubSchnorrVerify` generic inference — fixed with explicit `<1>`, same as D1).

---

Support — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
