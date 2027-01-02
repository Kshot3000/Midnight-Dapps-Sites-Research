# Privacy Score Directory

Backlog idea #8: a catalogue of Midnight dApps rated by what each
app's own README says it shares, proves, keeps private and hands
off-chain — in the same language as the "What Does This dApp See?"
auditor (`apps/dapp-auditor`). A score is an editorial summary of those
declarations. It is not a measurement, and an A is not evidence that an
app is private or safe.

**This slice (CLAUDE-SCORE-1) is the scoring core plus the first
dataset.** The dataset rates **only apps in this repository, 19 of them so far**,
self-assessed from each app's own README — the entry names the file its
claims were read from, and the tests fail if that file disappears.
Rating external dApps is a later slice: their scores need their
evidence, not a reading of their marketing.

Not rated: Compact Playground, Dapp Auditor, NightSage and Upgrade Check
(tools for builders), Keyholders (a tool for people who run contracts)
and Moonshroud (a browser extension).

**Slice 2 (CLAUDE-SCORE-2) is the web page**: `index.html` draws one
window per dataset entry on the front of a house, its blind down as far as the
score. Opening a window shows the network label, what each thing given away
cost, what the app proves and keeps private, and the entry's evidence path,
with links to the app and to that file. Windows are sorted best score first, with a network
filter. Below the house, visitors can score an app of their own with the same
rubric. The page imports the same
`src/directory.mjs` + `src/score.mjs` the node tests exercise, runs
entirely in the browser, and makes no network requests. Serve the
folder with any static file server (ES modules do not load from
`file://` in every browser), for example:

```sh
cd apps/privacy-score
python3 -m http.server 8000   # then open http://127.0.0.1:8000/
```

## The rubric

Anyone can recompute a score by hand:

- Start at **100**.
- **−15** for each thing the dApp hands to a server, an operator or other
  software off-chain, where someone else may be able to read it.
- **−10** for each sensitive thing it makes public.
- **−5** for each non-sensitive thing it makes public (public by
  design — a winning auction price, an opaque commitment hash).
- **0** for facts it proves in zero knowledge and for data that never
  leaves the user's side — those reduce exposure, so they never cost
  points.
- Each line on a card counts once. How finely an entry splits its lines
  affects its score, so treat small differences as noise.
- Floor 0. Grades: **A** ≥ 90, **B** ≥ 75, **C** ≥ 60, **D** ≥ 40,
  **F** < 40.

The rubric is deliberately crude. Its job is to make the trade-offs
visible and comparable, not to pretend a single number is an audit.
Where an app's README states a caveat — Silent Gavel's finalizer
reading every opened bid, NightAttest's issuer checking
eligibility off-chain, BlackBox's administrator knowing who is enrolled,
VeilVote's opened ballots, the two keepers who could open a VeilVote for
Cardano ballot together, Proof Station's database URI retained in Docker's
local container config — the caveat is scored, not hidden. The tests
hold every one of these deductions in place.

## Honesty labels

- Entries carry the network the app actually runs on: local-only and
  local-simulator tools say so; Preview and Preprod are **testnets**
  and are labelled testnet wherever a score depends on a live run.
- A contract that changed after its testnet run counts as a local
  simulator until the current version has run there.
- An app that is only a simulator gets the heading "Designed to prove
  (simulated, no real proofs yet)" instead of "Proves without revealing".
- Nothing here is a third-party audit. "Self-assessed from repo docs"
  is the evidence level, stated on every entry via its `evidence`
  path.

## Run the tests

```sh
cd apps/privacy-score
npm test            # scoring core + page wiring (pure Node ≥ 24, no network)
npm install         # once, for the browser check's Playwright
npm run test:browser
```

The scoring core has no runtime dependencies; Playwright is a
dev-only dependency for the browser check.

## Support

Cardano (ADA): addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v

Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.
