# BlackBox application design

I built this browser-only simulation to review the reporter, transparency, and investigator flows before integration. The design targets Midnight **Preview testnet**. Use fictional files and sample credentials in this demo.

## Run the front-end

From the repository root, run `npm run build:pages` and serve `sites/hub/` on localhost. Open the BlackBox simulator from the hub homepage or the Midnight Ideas directory. Both launch `/blackbox/` in the local build. GitHub Pages uses the same static files under the repository subpath. For a standalone preview, serve `apps/blackbox/ui/` directly on localhost.

```sh
npm run build:pages
python3 -m http.server 4173 --bind 127.0.0.1 --directory sites/hub
```

Open [localhost:4173/blackbox/](http://127.0.0.1:4173/blackbox/). Local encryption uses Web Crypto and requires HTTPS or localhost.

## Design language

The closed graphite vault anchors the visual identity. Muted sage signals a verified local step or available action, amber signals a sealed incident or policy boundary, and a subdued red marks a rejection. Every state also carries a text label. The four reporter steps fit on a phone, give each field a persistent label, and move keyboard focus to the next heading. The image is an original generated illustration of a fictional vault.

| View | What the demo shows |
| --- | --- |
| Reporter | A local check of the sample credential, structured organization/category/target pickers, image protection, and an anonymous receipt with the threshold count at submission. |
| Transparency Monitor | Active organizations, thresholds reached, and a sample sponsor DUST health reading. The monitor receives aggregate fields only. |
| Investigator Portal | A sample key scoped to one organization, its incident watch, a locked state below the threshold, and local sample decryption at or above it. |

## Try the hard states

1. Select **Non-member demo** and verify it. The flow stops at **Non-member rejected**.
2. Start with **Meridian Works · Insider A**. Keep **Procurement / Vendor approvals** and submit a sample image. The seed fixture contributes one simulated report, so the receipt reads **2 of 3 — still sealed**.
3. Open **Investigator Portal** and connect the Meridian Works demo key. The incident shows a lock and offers no decryption action.
4. Repeat the selected incident with the same sample credential. **Duplicate report rejected** leaves the count unchanged. Restart and choose **Meridian Works · Insider B** to reach **3 of 3 — threshold reached**.
5. Return to the portal and decrypt the images locally. The threshold count shows corroboration. An investigator still needs to establish whether the allegations are true.

## Data and integration boundary

This demo checks local fixtures and simulates the ledger and sponsor. The credential result displays “Verified on your device — zero personal data leaves this browser” for the sample credential check. The initial page and assets load from the host. The report flow makes no network requests and the content policy blocks outbound connections and form submissions.

The file picker accepts one fictional PNG or JPEG. The browser decodes and re-encodes it to remove original file metadata on a best-effort basis. Visible content can still identify people. The demo generates a fresh AES-256-GCM key and IV per image, wraps the key with a per-organization AES-KW key in memory, and holds ciphertext and the wrapped key in a separate in-memory vault. Investigator connection and scope are represented by demo handles. Disconnecting or leaving the portal clears decrypted previews. Reloading clears the session.

| Demo boundary | Phase 4 integration |
| --- | --- |
| Sample membership and structured selection | Use the Merkle credential witness and derive the contract's deterministic incident tag. The organization sets the threshold. |
| In-memory encrypted image and content reference | Send only ciphertext and its key capsule to the off-chain storage adapter. Bind the 32-byte pointer and capsule hash to the report. |
| Simulated proof, gasless submission, and receipt | Prove locally, then submit via the sponsor relay after its interface is verified. The sponsor must register NIGHT for DUST generation. |
| Aggregate and investigator reads | Read counts and unlock state through the indexer. Fetch off-chain evidence and decrypt it on the investigator device after the applicable release policy permits access. |

The planned ledger holds incident tags, counts, nullifiers, evidence pointers and capsule hashes. Ciphertext stays off-chain. Deterministic public tags may be guessable from the published taxonomy. Independent insiders are represented by distinct insider secrets. Each insider makes their own and sends the organization only its leaf, because a list of secrets would show who reported. The organization has to accept one leaf per person. Single-investigator-key mode is **policy-enforced**. A key holder who obtains a capsule early could decrypt it. The committee key-split is the production path.

The demo generates no proof bytes and submits no chain transactions. I used Compact **0.36.1**, Midnight.js **5.0.1**, proof server **9.0.2**, and **Ledger 9** as the integration baseline. The static demo does not require those services. See the [Phase 1 spec](../../../research/blackbox-spec.md), the [draft contract core](https://github.com/Kshot3000/Midnight-Dapps-Sites-Research/pull/184), and the [Midnight compatibility matrix](https://docs.midnight.network/relnotes/support-matrix).

## Support

Cardano (ADA): addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v

Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.
