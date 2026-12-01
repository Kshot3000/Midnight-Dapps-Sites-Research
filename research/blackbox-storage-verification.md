# BlackBox evidence-storage verification

- **Task:** HERMES-15 (Midnight council board, `hermes/hermes-15-blackbox-storage`)
- **Checked:** 2026-12-01
- **Scope:** research only. No signups, no API keys, no funds moved, nothing signed or uploaded. Read-only endpoint probes only.

## Question

The BlackBox spec (`research/blackbox-spec.md`, Phase 3) names **Lumera Cascade** as the storage-adapter target and fixes the on-chain pointer as a 32-byte content hash:

> **On-chain pointer format is a 32-byte content hash** — exact for the hash-addressed local mock adapter. A Cascade adapter must map its CID scheme into this schema or the schema changes first; Cascade itself is an unverified external dependency and the MVP builds against the mock. (spec, L103)

The spec's Phase 3 build line (L136): "storage adapters (mock first) + sponsor relay". This brief verifies, from primary sources, for the three permanent-storage candidates — **Lumera Cascade, IPFS, Arweave** — (1) what content identity each system exposes and whether it fits a `Bytes<32>` field, (2) per-byte cost (live where quotable), (3) durability guarantees, (4) the API shape an adapter would speak, and (5) whether any Midnight-native integration path exists.

## Status labels

- **Verified** — confirmed on a primary-source page fetched 2026-12-01, or against a live endpoint on that date.
- **Live-probed** — endpoint answered HTTP 200 on 2026-12-01; read-only, no write performed.
- **Unverified** — not confirmed in the pages fetched; flagged inline where it matters.

## 1. Lumera Cascade

Pages fetched 2026-12-01: `docs.lumera.io/cascade/overview.md`, `cascade/how-cascade-works.md`, `cascade/concepts/download-lifecycle.md`.

**Content identity (Verified).** The permanent on-chain identity of an upload is `data_hash` = **BLAKE3 of the file bytes**. The upload job carries two further ids: `action_id` (the registering `MsgRequestAction` transaction) and `task_id` (the async encode job).

**Upload flow (Verified, how-cascade-works).** BLAKE3 hash → RaptorQ (RFC 6330) layout (systematic fountain coding; two partitions; 256 KiB chunks) → sign layout → `MsgRequestAction` transaction → `action_registered` event → `action_id` → multipart `POST /api/v1/actions/cascade` (action_id, ADR-036 signature, file bytes) → `task_id` → RaptorQ encoding across the SuperNode mesh → `DONE` → fee released. Writes are async: `PENDING → PROCESSING → DONE`. An upload not finalized by its `expirationTime` gets the escrowed fee refunded. Minimum file 4 bytes; files are **private by default**; content is opaque bytes (no indexing or search).

**Retrieval (Verified, download-lifecycle).** Downloads are keyed by **`action_id`, not `data_hash`**: the SDK signs the `action_id` string with ADR-036 (`signArbitrary(chainId, address, actionId)`), then `POST /api/v1/actions/cascade/{action_id}/downloads` → `task_id` → progress via SSE on `GET /api/v1/downloads/cascade/{task_id}/status` → stream on `GET /api/v1/downloads/cascade/{task_id}/file`. Any wallet can download a public file; only authorized wallets can download a private one.

**Fees (Verified, how-cascade-works).** Mainnet: **30,000 `ulume` base + 10 `ulume`/KB**; testnet: 10,000 `ulume` base. The docs' own conversion: 1 MB ≈ **0.04 LUME**. Parameters are changeable via governance. LUME→USD conversion: **Unverified** (not fetched this pass).

**Durability (partly Verified).** Everlight storage challenges plus RaptorQ reconstruction from a subset of symbols; LEP-4 exposes `cascade_kademlia_db_bytes`. **No published SLA figure (latency, availability, RTO) appears on the fetched pages — Unverified.**

**API shape (Verified).** Two paths: SN-API over HTTP (JS/Rust SDKs) and gRPC `CascadeService` (Go SDK, operators). SN-API uses versioned `/api/v1/...` paths with fallback to legacy `/api/...` on 404.

**Live state (Live-probed, 2026-12-01).** `snapi.lumera.io` → HTTP 200; `snapi.testnet.lumera.io` → HTTP 200. Read-only.

**Midnight integration.** No Lumera/Cascade entry in the Midnight ecosystem catalog extract (fetched 2026-11-30); no Midnight-specific SDK documentation found. Any Midnight use is custom adapter code. **Unverified** whether a native path is planned.

### Fit vs the 32-byte pointer

- `data_hash` (BLAKE3) has a 32-byte default output, so it maps **one-to-one into `Bytes<32>`** with no schema change. (The 32-byte output length is a property of the BLAKE3 algorithm; the fetched pages state BLAKE3 is used but do not restate the byte length.)
- The **fetch path needs `action_id`** — a variable-length transaction string that does not fit `Bytes<32>`. The on-chain pointer alone identifies and integrity-checks the evidence but cannot retrieve it; the adapter (or client) must carry `action_id` off-chain: retained at upload time, or via an off-chain `data_hash → action_id` mapping.
- Verdict: **fits with a one-value side channel** — pointer stores `data_hash`; `action_id` travels off-chain.

## 2. IPFS

Pages fetched 2026-12-01: `docs.ipfs.tech/concepts/persistence`, `docs.ipfs.tech/concepts/content-addressing`. (`docs.ipfs.tech/guides/concepts/cid/` is a redirect stub, not a content page.)

**Content identity (Verified).** A CID is a label built from the content's cryptographic hash: hash + codec (multicodec), wrapped in multibase for string form. Default hash algorithm is **sha-256** via multihash. Same content added to different nodes with the same settings produces the same CID. Explicitly, "CIDs are not file hashes" — IPFS splits content into blocks and verifies through DAGs, so a plain file checksum will not match the CID.

**Byte fit (computed, not cited).** A CID encodes version + codec + multihash, so a CID string is longer than the raw hash it contains. The raw sha-256 multihash payload is 32 bytes and fits `Bytes<32>`; a full CID (base58 CIDv0 or binary CIDv1 form) does not fit without a schema change. Byte lengths here are computed from the documented components, not stated on the fetched pages.

**Persistence (Verified, persistence page).** IPFS data is cached by nodes and **garbage collection deletes unpinned data**. Pinning (local pin, MFS pin, or a third-party pinning service running many nodes) protects content. A 2011 study cited on the page finds the average web page lifespan is **100 days**. Long-term archival in practice means IPFS combined with Filecoin-style storage services. **There is no built-in permanence guarantee** — durability is only as good as the pinning you arrange and pay for. Pinning-service pricing/SLAs: **Unverified** (not fetched).

**Midnight integration.** No Midnight-native SDK found. **Unverified.**

### Fit

No direct fit: the pointer would store the sha-256 **multihash**, not the CID, and durability requires an external pinning dependency the spec does not otherwise provide. Weakest match for "evidence" semantics of the three.

## 3. Arweave

Pages fetched 2026-12-01: `developers/arweave-node-server/http-api`, `developers/development/overview.md` (Protocol), `developers/development/motivation.md`, `developers/development/querying-chunks.md`. (The transaction-structure page now 404s — the docs site was restructured; the 404 page points to a sitemap and an ask-interface, neither of which yields a transaction-format page.)

**Content identity (partly Verified).** Transactions are referenced by **TXID**; retrieval is `GET /tx/{TransactionID}/offset` → `{offset, size}`, then chunk endpoints against peers (`/peers`, `/data_sync_record/{Offset}/{Limit}`, `/footprints/...`). Example TXIDs printed on the fetched HTTP API page are 43 base64url characters = **32 bytes**, so a TXID fits `Bytes<32>` exactly. The formal derivation (SHA-256 of a data root) is **Unverified** in the pages fetched — its doc page no longer exists; the 32-byte size is established empirically from the fetched page's own examples.

**Durability (Verified, Protocol page).** SPoRA: every block must present one or two 256 KiB "Recall Chunks" picked pseudorandomly from all historical data; combined with a VDF so mining is bounded by storage volume, not read speed. The weave is split into 3.6 TB partitions, each packed with the miner's unique address as seed, so **each partition's reward goes to exactly one miner** (replica uniqueness). Incentive model: uploaders pay a transaction placement fee plus a contribution to the **storage endowment**; the design prices **200 years of replicated storage at present prices**, and only a 0.5% Kryder+ rate (declining storage cost) is needed to sustain the endowment indefinitely absent token-price change.

**Pricing (Verified + Live-probed, 2026-12-01).** The node estimates a fair price per byte; four public gateways returned identical values:

| Size | `/price/{bytes}` (WINA) | Approx |
| --- | --- | --- |
| 1 KiB (1,024) | 3,248,209,181 | — |
| 1 MiB (1,048,576) | 12,874,955,501 | ≈ 1.287 ARW ≈ **$2.93 USD** at ARW $2.28 (CoinGecko, 2026-12-01) |
| 1 GiB (1,073,741,824) | 13,143,756,936,263 | — |

Part of each fee pays the including miner; the rest funds the endowment. `/status` is not a valid endpoint (404); `/price/{bytes}` is the live availability + quote check.

**Distribution (Verified, motivation page).** Nodes are not CDNs: high-bandwidth serving is done by gateways and third parties; **seeding newly uploaded data is the uploader's responsibility** (client or seeding service); bundling many small items into shared transactions is external tooling.

**Midnight integration.** No Midnight-native SDK found. **Unverified.**

### Fit

TXID (32 bytes) fits `Bytes<32` exactly; pay-once economics with a live, quotable per-byte price; SPoRA-backed durability is the strongest of the three. Cost is denominated in ARW, a non-Midnight token.

## 4. Fit table

| Dimension | Lumera Cascade | IPFS | Arweave |
| --- | --- | --- | --- |
| Content identity | BLAKE3 `data_hash` (32 B) + `action_id` (tx) + `task_id` (job) | CID (multibase of codec + multihash; sha-256 default) | TXID (32 B base64url) |
| Fits `Bytes<32` | Yes — store `data_hash`; `action_id` rides off-chain | No — store the 32 B sha-256 multihash, not the CID | Yes — store the TXID |
| Cost per 1 MB (2026-12-01) | 30,000 ulume + 10/KB ≈ 0.04 LUME (docs' conversion; USD **Unverified**) | No protocol fee; pinning-service cost **Unverified** | 12,874,955,501 WINA ≈ 1.29 ARW ≈ $2.93 (live) |
| Durability model | Everlight challenges + RaptorQ reconstruction; **no SLA figure published** | Pinning-dependent; GC deletes unpinned; 100-day average page lifespan (2011 study) | SPoRA + VDF + 3.6 TB unique partitions + 200-yr endowment design |
| Retrieval key | `action_id`, ADR-036-signed | CID, via pinning service/gateway | TXID → offset → chunks |
| API shape | SN-API HTTP + gRPC; async jobs; SSE progress | Daemon / gateway / pinning service | Node HTTP (port 1984) + gateways |
| Private by default | Yes | No (public unless encrypted client-side) | No (public; encrypt client-side) |
| Midnight-native SDK | None found (absent from ecosystem catalog) | None found | None found |
| Overall fit | **Best spec fit** (pointer 1:1, + side channel) | Weakest fit (schema change or multihash + external pinning) | Strong alternative (pointer 1:1, strongest durability, non-Midnight token cost) |

## 5. Conclusions for Phase 3

1. **The spec's open question is answerable without a schema change.** Cascade's on-chain identity is a 32-byte BLAKE3 `data_hash`; it maps one-to-one into the `Bytes<32>` pointer field. The retrieval path additionally needs the variable-length `action_id`, so the adapter interface in `storage.mjs` should return both values — e.g. `{ pointer: Bytes32, actionId: string }` — or the client must retain `action_id` at upload time. The mock adapter should mirror this two-value shape from day one so the Cascade adapter is a drop-in.
2. **The mock-first stance is justified.** Cascade's API is live (both mainnet and testnet endpoints answered 2026-12-01) but it is an external dependency with no Midnight SDK, no published SLA, and no USD-priced quote; none of the three candidates has a Midnight-native integration.
3. **If a second durability opinion is ever wanted,** Arweave is the strongest alternative: 32-byte TXID, pay-once live pricing, SPoRA + endowment design. IPFS is the weakest fit for evidence semantics (persistence is only as durable as your pinning).
4. **Residual Unverified items** (none blocks the mock-first build): LUME→USD conversion; Cascade retrieval SLA figures; formal Arweave TXID derivation page (docs restructured; 32-byte size established from fetched examples); whether any of the three plans a Midnight-native integration.

## 6. Sources

Fetched 2026-12-01 unless noted:

- `docs.lumera.io/cascade/overview.md` — data_hash (BLAKE3), async write states, Everlight, LEP-4 metrics
- `docs.lumera.io/cascade/how-cascade-works.md` — upload flow, RaptorQ/RFC 6330, ADR-036, fee model (30,000 + 10/KB mainnet), expiration refund, SN-API/gRPC split
- `docs.lumera.io/cascade/concepts/download-lifecycle.md` — retrieval by `action_id`, ADR-036-signed download request, SSE progress, stream endpoint
- `docs.arweave.org/developers/arweave-node-server/http-api` — API on port 1984, block format, example TXIDs (32 B)
- `docs.arweave.org/developers/development/overview.md` (Protocol) — SPoRA, VDF, partitions, replica uniqueness, endowment, 200-yr/Kryder+ design
- `docs.arweave.org/developers/development/motivation.md` — node vs gateway vs bundler responsibilities, seeding duty
- `docs.arweave.org/developers/development/querying-chunks.md` — `/tx/{id}/offset`, peers, availability records
- `docs.ipfs.tech/concepts/persistence` — GC vs pinning, pinning services, 100-day page lifespan, IPFS+Filecoin
- `docs.ipfs.tech/concepts/content-addressing` — CID construction, sha-256 default, multihash/multicodec/multibase, "CIDs are not file hashes"
- Live endpoints (2026-12-01, read-only): `snapi.lumera.io`, `snapi.testnet.lumera.io` (HTTP 200); Arweave `/price/{bytes}` on four gateways (values in §3); CoinGecko ARW $2.28
- Midnight ecosystem catalog extract (2026-11-30): no Lumera/Cascade entry
- Repo: `research/blackbox-spec.md` (L103, L136); `apps/blackbox/contract/threshold-escrow.compact` (`Bytes<32>` pointer/capsule fields, 15 grep matches)

---

Tip the dev — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
