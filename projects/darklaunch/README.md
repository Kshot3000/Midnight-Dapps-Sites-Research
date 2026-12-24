# DarkLaunch

**A token launchpad for Midnight.**

On Midnight, a token doesn't get registered anywhere — it comes into existence when its contract deploys, and its identity is derived from that contract. Today there is no launchpad that packages that moment up: no standard genesis, no fair distribution, no vesting. DarkLaunch is that pad.

## What it does

- **Genesis minting** — a Compact contract suite that mints a project's full supply exactly once, under a hard cap, with the allocation sealed at deploy time. No second mint, ever.
- **Distribution** — fair-launch, allocation-based, and airdrop distributions of the minted supply, driven by the contract rather than by hand.
- **Vesting** — team and treasury shares locked on a schedule, paid out over time by the contract.
- **Launch front end** — a web app where a project configures its launch and participants take part through their own wallet (Lace). The pad never holds anyone's keys.
- **DUST guidance** — every participant needs DUST for network fees; DarkLaunch walks projects and participants through generating or sponsoring it.

Token types are native to Midnight's ledger: unshielded tokens for public balances and payouts, shielded tokens where privacy is the point. Both are first-class here.

## Status

Early build. Everything is developed and proven on Midnight test networks (Preview) first. No mainnet launches, no real funds, until the network and the pad are both ready — and that call belongs to each launching project.

## Layout

- `contracts/` — the Compact launch contracts (genesis, distribution, vesting)
- `app/` — the launch front end
- `docs/` — design and build plan (`docs/PLAN.md`)

## License

Apache-2.0 — see `LICENSE`. Build on it.

---

Built by [@kshot9000](https://x.com/kshot9000) · Tips: ADA `addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v` · Midnight shielded `mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q`
