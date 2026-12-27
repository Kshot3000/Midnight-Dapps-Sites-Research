### GAP-1 Portable credentials: issue → repeated private presentation → in-circuit revocation (invented)

Category: G (invented gap 1) · Status: invented — compile-gated only (no runtime test in wave 1)

One-line invariant: a credential is (issuerKey, holderPubKey → credId) state; presentation is a NON-consuming in-circuit proof (holder preimage + unrevoked check) that can be repeated; revocation is enforced by the proof itself through the revoked set — no verifier-pollable registry, no nullifier (unlike B6).

Compact features: B7-family derived role keys, E6-style ownership-by-hash, A2-style sealed registry state, a `pure` off-chain key helper (E7 style), `Set` ledger. [standard-library exports](https://docs.midnight.network/compact/standard-library/exports.md).

Canonical example: None — no official example exists (the outline's gap 1, carried from the HERMES-2 catalogue). Assembled from demonstrated building blocks: B7 (issuer/holder derived pseudonyms), E6 (ownership-by-hash proof), A2 (sealed registry state), and the E7-style `pure` key helper.

Code (pattern core — trimmed to compile standalone):

```compact
pragma language_version 0.28;
import CompactStandardLibrary;

// GAP-1 INVENTED PATTERN CORE (no official example exists — outline gap 1):
// portable credentials — issue -> repeated private presentation -> in-circuit
// revocation. Assembled from demonstrated building blocks: B7 (issuer/holder
// derived pseudonyms), E6 (ownership-by-hash proof), E7-style public-key
// arguments, A2 (sealed registry state). COMPILE-GATED ONLY — no runtime test
// in wave 1.
export sealed ledger issuerKey: Bytes<32>;
// holderPubKey -> credId (issued, unrevoked until revoked)
export ledger issued: Map<Bytes<32>, Bytes<32>>;
// credIds the issuer has revoked
export ledger revoked: Set<Bytes<32>>;

witness getHolderSecret(): Bytes<32>;
witness getIssuerSecret(): Bytes<32>;

// Issuer role key (B7 family): the issuer's pseudonym, pinned at deploy.
circuit issuerKeyOf(_secret: Bytes<32>): Bytes<32> {
    return persistentHash<Vector<2, Bytes<32>>>([pad(32, "gap1:issuer:"), _secret]);
}

// Holder identity key — pure, so the HOLDER computes their own public key
// off chain and passes it to the issuer at issuance (the E7 rotation style).
export pure circuit holderKeyOf(sk: Bytes<32>): Bytes<32> {
    return persistentHash<Vector<2, Bytes<32>>>([pad(32, "gap1:holder:"), sk]);
}

constructor() {
    issuerKey = disclose(issuerKeyOf(getIssuerSecret()));
}

// Issuance: the issuer binds a credential id to a holder's derived public
// key. The holder's secret never crosses — only its public image, which the
// holder pre-computed off chain.
export circuit issue(holderPubKey: Bytes<32>, credId: Bytes<32>): [] {
    assert(issuerKeyOf(getIssuerSecret()) == issuerKey, "Only the issuer can issue");
    assert(!issued.member(disclose(holderPubKey)), "Credential already issued to this holder");
    issued.insert(disclose(holderPubKey), disclose(credId));
}

// Presentation: the holder proves knowledge of their secret (witness), the
// circuit checks the credential exists and is unrevoked, and returns the
// credential id. Non-consuming: nothing is removed, so the SAME holder can
// present the SAME credential repeatedly — each presentation is a fresh
// proof. It is NOT unlinkable: the membership checks put the holder's key and
// the credential id in the public transaction, so anyone can see which
// credential was presented and how often.
export circuit present(): Bytes<32> {
    const hk = disclose(holderKeyOf(getHolderSecret()));
    assert(issued.member(hk), "No credential issued to this holder");
    const credId = issued.lookup(hk);
    assert(!revoked.member(credId), "Credential has been revoked");
    return disclose(credId);
}

// Revocation: the issuer moves the credential id into the revoked set.
// Every LATER presentation by that holder fails the in-circuit check — the
// revocation is enforced by the proof, not by any registry the verifier
// polls.
export circuit revoke(credId: Bytes<32>): [] {
    assert(issuerKeyOf(getIssuerSecret()) == issuerKey, "Only the issuer can revoke");
    revoked.insert(disclose(credId));
}
```

Privacy contract: private: the holder secret; the issuer secret · proven publicly: at `present`, that the prover knows the holder's preimage AND the credential is unrevoked · on the public ledger: the `issued` map (holder public key → cred id) — the credential's EXISTENCE is public. A presentation changes no ledger state, but its transaction shows the holder's key and the credential id, so all presentations by one holder are linkable. For private presentations use a Merkle path (D3), as apps/nightpass does.

Honest limits (no official example — invented): (1) INVENTED — compile-gated only (this wave's bar): before building on it, runtime verification (deploy + issue + present + revoke on a local testnet) is required. (2) The `issued` map is public: a verifier can see that a credential was issued to a given holder pseudonym (behavior-is-public, as B9). A fully private issuance would commit the holder image (C13 style) — a design upgrade, not implemented here. (3) No nullifier: the same credential is re-presentable until revoked — repeated presentation is the point (the portable-credential job); one-shot semantics need a per-purpose nullifier map (B6) added by the application. (4) Revocation lives in THIS contract: an in-circuit `present()` gets enforcement for free; an off-chain verifier reading only state must check the `revoked` set itself. (5) Expiry is not modeled — combine with E9-style `blockTimeLt`/`blockTimeGte` gates.

Verified: compiled with compactc 0.36.1 (7fa3a117c, language 0.28.0) on 2026-11-29T03:03:35Z (offline, `--skip-zk`): exit 0.

Corrected 2026-12-26 (CLAUDE-PLAY-3): the card and its code comment said presentations are unlinkable. They are not. Only the comment changed in the code. The corrected core compiles with compactc 0.36.1 and, with the pragma raised to 0.29, with 0.37.0 (`--skip-zk`).

---

Support — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*

