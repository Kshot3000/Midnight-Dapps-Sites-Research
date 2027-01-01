# Midnight Dapps, Sites & Research

I’m kshot. I build and publish open-source Midnight dApps, sites, and privacy research. The hub is my build queue and a record of what I can verify on the Preview and Preprod testnets.

## What I’m building

- **Selective disclosure.** Prove one claim, such as meeting an age threshold, while keeping the underlying credential private.
- **Private state with public verification.** Compact circuits use private inputs off-chain and the ledger verifies proofs against public inputs. Each design identifies its public outputs and ledger writes. [Compact privacy guide](https://docs.midnight.network/guides/build-a-private-smart-contract)
- **Shielded fees.** Registered NIGHT generates DUST. The shielded fee spend hides the DUST input. Fee amounts, public transaction data, and timing can still be visible. [DUST guide](https://docs.midnight.network/guides/manage-dust)

New here? The [showcase](https://midnight.kshot.tech/showcase/) has the six strongest apps, each with its testnet run.

The [hub](sites/hub/) hosts nine contract simulators and a set of browser tools, and lists nine contracts with verified runs on the Preview testnet. Each entry shows what reaches the ledger, what stays off it, and any known limit. The testnet run notes are in each app’s `RUNBOOK-LIVE-PREVIEW.md`.

[Midnight Prover for Android](sites/hub/index.html#android-prover) is a client for the official proof server. The hub links to the sideload APK, setup guide, and emulator verification report.

The hub’s [Proof Station section](sites/hub/index.html#proof-station) links to the Windows build and its hardware results. [Proof Station setup guide](apps/proof-station/README.md)

[DUST Planner Pro](apps/dust-planner/) checks whether the NIGHT at an address is registered to make DUST, and estimates DUST generation and decay. It does not connect to a wallet.

[Upgrade Check](apps/upgrade-check/) tells you whether a recompiled contract needs new verifier keys on chain, and whether anyone can still install them. It also shows who can change a contract you are about to use, and later whether they did. It reads builds and public contract state. It does not sign or submit anything.

[Renter's Pass](apps/renters-pass/) lets you show a landlord that you earn enough and have no recent evictions, without showing your pay, your employer or your name. You introduce yourself only after they invite you. Made-up payslips and test networks only.

[VeilVote for Cardano](apps/veil-vote-cardano/) is a secret ballot that counts ADA. The contract checks a Cardano wallet's signature and stake, adds up votes while they are still encrypted, and only the totals are ever opened. Test networks only.

[Signed, Nobody](apps/signed-nobody/) lets somebody report from inside a company without saying who they are. The contract checks the company's own signature on an email they sent, and nothing about that email is published. Made-up companies and test networks only.

[Underpaid](apps/underpaid/) lets coworkers compare pay. Everyone sees the average, nobody sees a salary, and people paid less can prove it without giving their name. Test networks only.

[SamePrice](apps/same-price/) tells you whether you paid more than other people for the same thing. The contract checks the shop's own signature on your email receipt, and nobody sees the receipt. Made-up shops and test networks only.

[Keyholders](apps/keyholders/) lets several people share control of a contract, so a change goes through only when enough of them have signed it. Test networks only.

## Repository

| Directory | Contents |
| --- | --- |
| [sites/](sites/) | Websites, starting with the [static hub](sites/hub/) |
| [apps/](apps/) | dApp implementations, [Midnight Proof Station](apps/proof-station/), and [DUST Planner Pro](apps/dust-planner/) |
| [projects/](projects/) | Copies of my Midnight work from other repositories, with the status of each |
| [research/](research/) | Sourced research briefs |
| [ideas/](ideas/) | The [build backlog](ideas/backlog.md) |
| [council/](council/) | [Claims](council/board.md), specs, and [submission log](council/submissions.md) |

## Verified Midnight stack

Exact pins for **Preview and Preprod testnets**. I checked these on 2026-11-23 against Midnight’s [compatibility matrix](https://docs.midnight.network/relnotes/support-matrix) and [ledger 9 upgrade notes](https://docs.midnight.network/relnotes/ledger-9). These pins apply to dApps. The hub is static HTML, CSS, and browser JavaScript.

| Component | Version |
| --- | --- |
| Compact devtools | `0.5.1` |
| Compact toolchain | `0.36.1` |
| Compact language | `0.28.0` |
| Compact runtime | `0.21.0` |
| Compact.js | `3.0.2` |
| Midnight.js | `5.0.1` |
| Wallet SDK | `2.0.1` |
| DApp Connector API | `4.1.0` |
| Proof server | `midnightntwrk/proof-server:9.0.2` |
| Indexer | `4.4.101` |
| Network ledger | `9.1.0.1` |

### dApp testnet checklist

1. Set Lace and the dApp Connector to the same Preview or Preprod testnet. Use testnet tNIGHT and synthetic data.
2. **Register tNIGHT for DUST generation** in the testnet wallet and confirm spendable DUST before submitting testnet transactions. [Registration and fee guide](https://docs.midnight.network/guides/manage-dust)
3. Run the pinned proof server locally with Docker. Select the local proof server in Lace’s Midnight settings. [Official setup](https://docs.midnight.network/getting-started/installation)

   ```sh
   docker run --rm -p 127.0.0.1:6300:6300 midnightntwrk/proof-server:9.0.2
   ```

4. The planned indexer setup is self-hosted for Preview and Blockfrost Midnight for Preprod. Blockfrost Preprod requires a project token. I’ll supply that separately if a Preprod build needs it. [Network endpoints](https://docs.midnight.network/relnotes/network)

## Preview and validate the hub

From the repo root, use Node.js 24 to run the tests and generate the static idea pages. Serve the site locally with Python 3, then open the preview URL.

```sh
npm test
npm run build:pages
python3 -m http.server 4173 --bind 127.0.0.1 --directory sites/hub
```

[Open the local hub](http://127.0.0.1:4173/)

To preview the compiled simulators on the local hub, put the pinned `compactc` on your `PATH`, then run both commands from the repository root. Without them, simulator links open a page explaining how to build.

```sh
bash scripts/build-simulators.sh
npm run build:pages -- --with-compiled-simulators
```

The build also publishes four app folders at `/tools/`. The idea directory is at `/ideas/`. Its individual pages share the Ideas Lab’s synthetic scenarios. Silent Gavel also includes an interactive demo auction, and DUST Planner opens the existing modelled-estimate calculator. The Silent Gavel lot illustration was generated for the demo.

The tests check the repo layout, the hub’s entries and testnet table against the recorded runs, link targets, asset cache keys, and complete donation addresses on every authored page. Bump the `?v=` key in the HTML whenever the referenced CSS or JavaScript changes.

## Publish to GitHub Pages

I review and merge site changes through pull requests. To publish a reviewed version, set **Settings → Pages → Source** to **GitHub Actions**, then run **Hub checks and Pages → Run workflow** on `main`. The workflow tests and serves `sites/hub/` directly. Open the Pages URL from the deploy job and check the filters, all four copy buttons, links, and layouts on desktop and mobile. [GitHub Pages setup](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## License

Original code, documentation, and project assets are licensed under Apache-2.0 — see [LICENSE](LICENSE). [NOTICE](NOTICE) lists the exclusions: the public sideload signing key as key material, third-party bundle and dependency portions, CDN resources, and third-party names and marks. Outside pull requests are welcome; see [CONTRIBUTING.md](CONTRIBUTING.md).

## Support

If you’d like to support my builds and research, these are my donation addresses.

- **Cardano (ADA)** · `addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v`
- **Midnight (shielded)** · `mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q`

Follow my work at [@kshot9000](https://x.com/kshot9000) or [github.com/Kshot3000](https://github.com/Kshot3000). Thanks to the Midnight team for the underlying protocol and tools — [@midnightntwrk](https://github.com/midnightntwrk) on GitHub, [@MidnightNtwrk](https://x.com/MidnightNtwrk) and [@IOHK_Charles](https://x.com/IOHK_Charles) on X.

Independent builder — not affiliated with the Midnight Foundation or IOG.
