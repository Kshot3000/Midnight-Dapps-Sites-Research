# Midnight Dapps, Sites & Research

I’m kshot. I build open-source apps for [Midnight](https://midnight.network/), where a contract can check something about you without seeing the data behind it. **[See the showcase](https://midnight.kshot.tech/showcase/)** or [browse everything](https://midnight.kshot.tech/).

[![Six private apps, tested on Midnight](sites/hub/assets/share/showcase.png)](https://midnight.kshot.tech/showcase/)

## Start with these six

Each has a page to try, a test suite, and a run with real proofs on Midnight’s Preview testnet.

| App | What it does | The interesting part | Run |
| --- | --- | --- | --- |
| [VeilVote for Cardano](apps/veil-vote-cardano/) | A secret ballot that counts ADA | Checks a Cardano wallet’s Ed25519 signature and BLAKE2b key hash in Compact, then adds votes while they’re encrypted | [Record](apps/veil-vote-cardano/live/last-run-preview.json), [a ballot anyone can start](apps/veil-vote-cardano/live/ballot-run-preview.json) |
| [Signed, Nobody](apps/signed-nobody/) | Report from inside a company without saying who you are | Checks the company’s own RSA signature on an email, and publishes nothing about that email | [Record](apps/signed-nobody/live/last-run-preview.json) |
| [Underpaid](apps/underpaid/) | Coworkers see their average pay, and nobody sees a salary | Locks that cancel out once everyone has added their pay, so no key opens a single one | [Record](apps/underpaid/live/last-run-preview.json) |
| [Renter’s Pass](apps/renters-pass/) | Show a landlord you qualify, without your payslips or your name | Proofs made in the browser. The released Lace and 1AM wallets have both gone through it | [Record](apps/renters-pass/live/last-run-preview.json) |
| [SamePrice](apps/same-price/) | Find out if you paid more than other people | Checks the shop’s signature on your email receipt, which nobody sees | [Record](apps/same-price/live/last-run-preview.json) |
| [Keyholders](apps/keyholders/) | Several people share control of a contract | Collects the signatures that Midnight.js doesn’t gather for you | [Record](apps/keyholders/live/last-run-preview.json) |

These are test network apps with made-up companies, and nobody independent has audited them. Each app’s README says what it can’t protect you from.

## Tools for Midnight

- [Midnight Prover for Android](sites/hub/index.html#android-prover) makes proofs on a phone, with the official proof server. The hub links to the APK, the setup guide and the verification report.
- [Proof Station](sites/hub/index.html#proof-station) does the same on Windows. [Setup guide](apps/proof-station/README.md)
- [Upgrade Check](apps/upgrade-check/) tells you whether a recompiled contract needs new verifier keys on chain, who can change a contract you’re about to use, and later whether they did.
- [Compact Playground](apps/compact-playground/) has 51 contract patterns to copy, and a planner that shows how many rows each piece of a circuit takes, from a hash to an Ed25519 signature.
- [Field notes](https://midnight.kshot.tech/field-notes/) are what our testnet runs taught us about proofs, deployments, wallets and privacy, with the code behind each one.
- [DUST Planner Pro](apps/dust-planner/) checks whether the NIGHT at an address is registered to make DUST, and estimates how much.

The [hub](sites/hub/) also has simulators for nine more contracts. Each entry shows what reaches the ledger, what stays off it, and any known limit.

## Repository

| Directory | Contents |
| --- | --- |
| [sites/](sites/) | Websites, starting with the [static hub](sites/hub/) |
| [apps/](apps/) | dApp implementations, [Midnight Proof Station](apps/proof-station/), and [DUST Planner Pro](apps/dust-planner/) |
| [projects/](projects/) | Copies of my Midnight work from other repositories, with the status of each |
| [research/](research/) | Sourced research briefs |
| [ideas/](ideas/) | The [build backlog](ideas/backlog.md) |
| [council/](council/) | [Claims](council/board.md), specs, and [submission log](council/submissions.md) |

## Midnight versions

Midnight’s [compatibility matrix](https://docs.midnight.network/relnotes/support-matrix) lists the same client versions for Mainnet, Preview and Preprod, all on ledger 9 (checked on 2027-01-01). The six apps at the top use them. The ten earlier contracts still use the versions before, and every one of them ran on Preview again on 2027-01-01.

| Component | Matrix and newer apps | Earlier contracts |
| --- | --- | --- |
| Compact toolchain | `0.37.0` | `0.36.1` |
| Compact language | `0.29.0` | `0.28.0` |
| Compact runtime | `0.22.0` | `0.21.0` |
| Midnight.js | `6.0.0` | `5.0.1` |
| Wallet SDK | `2.0.1` | `2.0.1` |
| DApp Connector API | `4.1.0` | `4.1.0` |
| Proof server | `midnightntwrk/proof-server:9.0.2` | the same |
| Indexer | `4.4.200` | the same |

### dApp testnet checklist

1. Set Lace and the dApp Connector to the same Preview or Preprod testnet. Use testnet tNIGHT and synthetic data.
2. **Register tNIGHT for DUST generation** in the testnet wallet and confirm spendable DUST before submitting testnet transactions. [Registration and fee guide](https://docs.midnight.network/guides/manage-dust)
3. Run the pinned proof server locally with Docker. Select the local proof server in Lace’s Midnight settings. [Official setup](https://docs.midnight.network/getting-started/installation)

   ```sh
   docker run --rm -p 127.0.0.1:6300:6300 midnightntwrk/proof-server:9.0.2
   ```

4. Read the chain through the public indexer, or run your own. Blockfrost’s indexer for Preprod needs a project token. [Network endpoints](https://docs.midnight.network/relnotes/network)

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
