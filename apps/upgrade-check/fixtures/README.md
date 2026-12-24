# Compiled contracts used by the tests and examples

| Folder | What it is |
| --- | --- |
| `midnight-js/toolchain-0.31.1` | `double-counter`, copied from `testkit-js/testkit-js-e2e/src/contract/compiled-ledger8` in [midnight-js](https://github.com/midnightntwrk/midnight-js) at commit `f6792db218c23206cf7b4620e85ab932f3ed191b` |
| `midnight-js/toolchain-0.38.0-rc.1` | The same contract from `compiled` in the same commit. This is a release candidate. |
| `nightpass/toolchain-0.36.1` and `toolchain-0.37.0` | This repository's NightPass contract, compiled with each toolchain. The language pragma was widened to `>= 0.28` so that both toolchains accept it. |
| `nightpass/preview-state.hex` | Public state of NightPass on the Preview testnet, address `168c0957fe188b537b0c8be849191fea3abfad7b251d2e7de8a59a679a2869e2`, read from the public indexer on 2026-12-23 |

Only the files Upgrade Check reads were copied: compiler information, verifier keys and ZKIR. The midnight-js files are Copyright (C) Midnight Foundation and licensed under Apache-2.0.

Cardano (ADA): `addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v`

Midnight (shielded): `mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q`

@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.
