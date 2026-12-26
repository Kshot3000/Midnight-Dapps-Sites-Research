# Midnight Ideas Lab

This local workbench covers the [Midnight ideas backlog](../../ideas/backlog.md) with runnable starter exercises and links to current implementations. Each project explains its disclosure boundary and next implementation milestone.

## Run the lab

Serve the repository root with Python 3.

```sh
python3 -m http.server 4175 --bind 127.0.0.1
```

[Open Midnight Ideas Lab](http://127.0.0.1:4175/apps/idea-lab/). Select a project and a scenario, then choose **Run scenario**. Open **Synthetic inputs** to see the fixture before comparing outcomes. Project links use URL fragments so teammates can reopen the same starter.

## Build order

| Work | First evidence to collect |
| --- | --- |
| NightPass | Follow the NightAttest [Preview testnet run](https://github.com/Kshot3000/Midnight-Dapps-Sites-Research/pull/117) and the NightPass credential lifecycle. |
| Silent Gavel | The [compiled simulator](../silent-gavel/README.md) checks the complete opened set, tie order, reserve, forfeiture, the encrypted handoff to the auctioneer and cancellation. The next evidence is a Preview (testnet) proof run of the current version. |
| NightSage | Define the NightPass access claim and session receipt commitment. Inference stays off-chain. |
| VeilVote, Freelance Escrow and ROSCA | Write the voting, release and contribution rules as state transitions. Start with duplicate, disputed and missing-participant cases. |
| Eligibility Widget, Private Payroll and Eclipse | Define the attester, scope, expiration, revocation and requester binding for each credential. Reuse NightPass where the credential model fits. |
| Privacy Auditor, Privacy Directory and Compact Playground | Define how to report missing evidence. Use review-approved Hermes cards for the runnable Compact examples. |
| DUST Planner Pro | Reuse the existing local estimator and its documented model. |
| MoonManifest, NightWard and Moonshroud | Use synthetic settlements, consent records and site requests. Require separate design decisions before bridge integration, real records, or native browser vault and wallet features. |

The scenarios run deterministic application rules in the browser. The fixtures are visible in the tab. Reloading resets the scenario selection and clears the result. They generate no proofs, store no credentials, handle no actual funds and make no network requests during evaluation. The proposed public outputs and private data are design targets for each project.

## Verify

Run `npm test` from the repository root. To run the same desktop and mobile browser check as the hub workflow:

```sh
npm install --no-save --package-lock=false --ignore-scripts playwright@1.62.1
npx --no-install playwright install --with-deps --only-shell chromium
node tests/idea-lab.browser.cjs /tmp/midnight-idea-lab-previews
```

Cardano (ADA): addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v

Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.
