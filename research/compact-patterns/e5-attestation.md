### E5 Attestation: registry + in-circuit signature verify + tier rules

Category: E · Status: demonstrated

One-line invariant: a private profile (credit score, income, tenure) is attested off-chain by a registered provider and verified INSIDE the proof — the witness data is trusted only after the in-circuit signature check, and only the tier outcome (status + amount) reaches the public ledger.

Compact features: provider registry `Map<Uint<16>, JubjubPoint>`, witness profile+signature tuple, `jubjubSchnorrVerify<n>`, `transientHash` identity binding (B5), a private sub-`circuit` that returns a value the caller discloses. [standard-library exports](https://docs.midnight.network/compact/standard-library/exports.md).

Canonical example: `midnightntwrk/midnight-examples` @ `953f864` (CI-verified), `examples/zk-loan/contract/zk-loan.compact` lines 89–95 (registry + witness declaration), 126–143 (`requestLoan` entry point), 168–208 (`evaluateApplicant` private sub-circuit), 192–207 (tier rules). The canonical verifies with the co-located `schnorr.compact` module (zk-loan:38, 190).

Code (pattern core — trimmed to compile standalone):

```compact
pragma language_version 0.28;
import CompactStandardLibrary;

// E5 pattern core: attestation — registry + in-circuit signature verify +
// tier rules (trimmed from zk-loan.compact @ 953f864: providers 89-90,
// witness 92-95, requestLoan 126-143, evaluateApplicant 168-208). The
// canonical example verifies with the co-located schnorr.compact module
// (zk-loan.compact:38, route B); this core uses the stdlib builtin
// (D1 route A) to stay single-file.
export enum LoanStatus {
    Approved,
    Rejected
}

// The private credit profile. Not exported: it only ever flows from the
// witness into the circuit and is never written to the ledger (zk-loan:59-65).
struct Applicant {
    creditScore: Uint<16>;
    monthlyIncome: Uint<16>;
    monthsAsCustomer: Uint<16>;
}

// Registered attestation providers: providerId -> Jubjub public key
// (zk-loan:89-90).
export ledger providers: Map<Uint<16>, JubjubPoint>;
export ledger topTierAmount: Uint<16>;
export ledger status: LoanStatus;

witness getAttestedScoringWitness(): [Applicant, JubjubSchnorrSignature, Uint<16>];
witness getUserSecretKey(): Bytes<32>;

export pure circuit userPkOf(sk: Bytes<32>): Bytes<32> {
    return persistentHash<Vector<2, Bytes<32>>>([pad(32, "e5:user:pk:"), sk]);
}

// Entry point: derives identity, runs the private evaluation, and discloses
// ONLY the outcome (zk-loan:126-143).
// Registers the first provider at deploy; without one no attestation can
// verify. Adding more later needs an admin-gated circuit (B7).
constructor(providerId: Uint<16>, providerPk: JubjubPoint) {
    providers.insert(disclose(providerId), disclose(providerPk));
}

export circuit requestLoan(): [] {
    const pubKey = userPkOf(getUserSecretKey());
    const disclosedPubKey = disclose(pubKey);
    const userPubKeyHash = transientHash<Bytes<32>>(disclosedPubKey);

    // The tier logic runs in the private sub-circuit below; only this
    // explicit disclose lets the outcome reach the ledger (zk-loan:138-141).
    const [tierAmount, tierStatus] = evaluateApplicant(userPubKeyHash);
    topTierAmount = disclose(tierAmount);
    status = disclose(tierStatus);
}

// Private credit evaluation. Runs only as part of requestLoan's proof. The
// witness profile is trusted ONLY after the provider's signature over it has
// been verified in-circuit (zk-loan:168-208).
circuit evaluateApplicant(userPubKeyHash: Field): [Uint<16>, LoanStatus] {
    const [profile, signature, providerId] = getAttestedScoringWitness();

    // The provider must be registered on-chain. Disclosing the id reveals
    // WHICH provider attested, but nothing about the profile
    // (zk-loan:174-176).
    assert(providers.member(disclose(providerId)), "Attestation provider not registered");
    const providerPk = providers.lookup(disclose(providerId));

    // Signed message: must match, element for element, what the provider
    // signed off-chain (zk-loan:179-190).
    const msg: Vector<4, Field> = [
        profile.creditScore as Field,
        profile.monthlyIncome as Field,
        profile.monthsAsCustomer as Field,
        userPubKeyHash
    ];
    assert(jubjubSchnorrVerify<4>(msg, signature, providerPk), "Invalid attestation signature");

    // Tier rules (zk-loan:192-207). The branching on witness values is legal
    // here because this circuit RETURNS a value; the caller discloses it
    // explicitly. (A branch on a witness comparison that writes the ledger
    // directly is rejected by the enforcer — tested 2026-11-28 in the
    // earlier gate run: e5's first attempt failed on exactly that.)
    if (profile.creditScore >= 700 && profile.monthlyIncome >= 2000 && profile.monthsAsCustomer >= 24) {
        return [10000 as Uint<16>, LoanStatus.Approved];
    } else if (profile.creditScore >= 600 && profile.monthlyIncome >= 1500) {
        return [7000 as Uint<16>, LoanStatus.Approved];
    } else if (profile.creditScore >= 580) {
        return [3000 as Uint<16>, LoanStatus.Approved];
    } else {
        return [0 as Uint<16>, LoanStatus.Rejected];
    }
}
```

Privacy contract: private: the whole profile (score, income, tenure) and the user's secret key · proven publicly: that a *registered* provider signed this exact profile bound to this exact identity hash, and the tier outcome the rules produce from it · on the public ledger: the provider id, the tier amount, the status — and nothing about the profile.

Documented leaks/traps: (1) **Two verify routes** (see D1): the canonical uses the co-located `schnorr.compact` module (`Schnorr_schnorrVerify<4>`, zk-loan:190 — route B); this core uses the stdlib builtin (route A) to stay single-file. Neither route is labelled endorsed — upstream has not documented a preference (HERMES-4 Q3, Muse-answered). (2) Branching on witness values is legal here ONLY because the sub-circuit returns a value the caller discloses explicitly — a branch on a witness comparison that writes the ledger directly is rejected by the enforcer (tested this session: e5 gate attempt 1 failed on exactly that). (3) Disclosing the `providerId` reveals WHICH provider attested, but nothing about the profile (zk-loan:174–175) — intended metadata, the only thing that leaves. (4) The tier thresholds are compile-time constants inside the circuit — a policy change is a contract upgrade, not a parameter update.

Verified: compiled with compactc 0.36.1 (7fa3a117c, language 0.28.0) on 2026-11-28T23:17:52Z (offline, `--skip-zk`): exit 0. Same-day record from the earlier gate run: a variant whose witness-branch wrote the ledger directly was rejected by the enforcer (see trap 2) — the recorded form is the one that passes.

Corrected 2026-12-26 (CLAUDE-PLAY-3): the core never registered a provider, so every request failed; the first one is now registered at deploy. The corrected core compiles with compactc 0.36.1 and, with the pragma raised to 0.29, with 0.37.0 (`--skip-zk`).

---

Support — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
