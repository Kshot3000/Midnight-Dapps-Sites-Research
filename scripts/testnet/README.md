# Testnet runs

Runs the apps' contracts on Midnight's Preview testnet, with real proofs and real transactions. People, amounts and bids are made up, and the tokens have no value.

Each file in [`apps/`](apps/) plays one app from start to finish. It calls every circuit the contract has, tries the things the contract should refuse, and then reads the result back from the public indexer. The record goes to `apps/<app>/live/last-run-preview.json`, with every transaction ID and block. Payroll, Savings Circle, VeilVote, NightPass, BlackBox, NightWard and Silent Gavel have two contracts, so `payday`, `real-circle`, `group-vote`, `guest-list`, `real-box`, `real-consent` and `funded-auction` are files of their own. Their records are `apps/payroll/live/payday-run-preview.json`, `apps/rosca/live/real-circle-run-preview.json`, `apps/veil-vote/live/group-vote-run-preview.json`, `apps/nightpass/live/guest-list-run-preview.json`, `apps/blackbox/live/real-box-run-preview.json`, `apps/nightward/live/real-consent-run-preview.json` and `apps/silent-gavel/live/funded-auction-run-preview.json`.

The record also holds a hash of the contract's source. [`tests/testnet-runs.test.mjs`](../../tests/testnet-runs.test.mjs) fails if a contract changes after its run, so an old run can't pass for a new one. Run the app again to fix it.

## Run it

You need a wallet with test NIGHT that makes DUST, its seed in a file outside this repository, Docker, and `compactc` 0.36.1 on your `PATH`.

```sh
docker run -d --name proof-server -p 127.0.0.1:6300:6300 midnightntwrk/proof-server:9.0.2
cd scripts/testnet
npm ci
bash compile.sh escrow nightpass        # or no names, for all of them
TESTNET_SEED_FILE=/path/to/seed.json node run.mjs escrow nightpass
```

The seed file holds `{"seed": "<64 hex characters>"}`. Never commit it.

The wallet first reads the network's DUST history, about 640,000 events in January 2027. That takes about 10 minutes. Savings Circle waits an hour, because that is the shortest deadline its contract allows.

A step marked `refused` was stopped by the contract's own rule against the chain's current data, before a proof was made. Nothing was sent for it.

Every circuit adds its key to the deployment, and a deployment has to fit in one block. On January 1, 2027 Preview refused Savings Circle with 13 circuits (26,037 bytes of verifier keys) and Freelance Escrow with 14 (27,390 bytes): "Transaction would exhaust the block limits". Both were cut to 10 circuits (20,442 bytes) and went through. Neither the compiler nor a simulator warns about this.

The apps that came later have their own runs, in `apps/<app>/live/`: Keyholders, SamePrice, VeilVote for Cardano, Signed Nobody, Underpaid and Renter's Pass.

---

Cardano (ADA): `addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v`

Midnight (shielded): `mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q`

Independent builder — not affiliated with the Midnight Foundation or IOG. — @kshot9000
