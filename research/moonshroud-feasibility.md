# Moonshroud Browser feasibility: what a wallet-linked browser with a local vault can honestly do today

**Task:** GROK-31 (backlog idea #15, Moonshroud Browser — Windows and Android browser with a wallet-linked encrypted local profile). **Checked:** 2026-11-29. **Network:** no chain interaction. This is a source-reading brief. Nothing here was installed, built, deployed, signed, proven or funded. Where a network is named, Preview and Preprod are **testnets**. No build is queued for Moonshroud; this brief is one input that decides whether one should be.

**Stack this brief assumes (repo pin sheet, [`stack-versions.md`](stack-versions.md)):** Compact toolchain 0.36.1 (language 0.28.0), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector API 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9.

This brief contains **no real credentials, no real browsing data, and no saved sign-ins.** Every vault entry, site and credential below is schematic ("site S", "credential C", "challenge N").

**Relation to HERMES-10.** HERMES-10 (queued in `council/feed/HERMES_NEXT_FEED.md`, not yet written when I checked) owns the architecture comparison (extension vs Chromium fork vs companion app, with solo-builder costs), the capability list (per-dApp connection control, proof-status, shielded-balance views) and the build / no-build call with a v0. This brief does not repeat those. It covers the four things the GROK-31 packet asks for and HERMES-10 does not: the request-review surface method by method, the vault design space, NightPass in the site-request flow, and Windows vs Android.

## The short answer

**A local vault is a local security claim, not a Midnight claim.** Encrypting history, bookmarks and saved sign-ins on the device protects them against someone who copies the disk while the user is logged out. It does not make anything private on-chain, and it does not protect against malware running as the user — Microsoft says this plainly for its own browser vault (opened, below). Nothing in the vault touches the ledger; the vault stays off-chain by the backlog's own definition.

**The DApp Connector 4.1.0 already gives a wallet the hooks to review every Midnight action a site requests** — connect, balancing, transfers, data signing, proving and submission all go through the wallet, and it can reject with `Rejected` or `PermissionRejected`. **What it does not have is a credential-presentation method, an origin field, or any way to show the user a human-readable summary of what a proof discloses.** Those three are new surface and are marked invented below.

**A browser cannot block what the user pastes or submits outside the mediated flow.** If a user types a secret into a site's form, pastes a credential, or a site reads its own page, the browser's Midnight review never sees it. Moonshroud can only review requests that come through `window.midnight`.

**Windows first.** On Windows the pieces exist today: desktop Chromium runs extensions, the wallet the Midnight browser guide uses is an extension, and Chromium's OSCrypt already protects a profile key with DPAPI. On Android, Chrome does not run extensions, the Lace Mobile page lists Cardano and Bitcoin (not Midnight), a custom browser would have to inject a wallet bridge into arbitrary pages through a mechanism Android's own docs warn against, and on-device proving is a developer setup only (CLAUDE-AP-1).

| What you can honestly promise | What you cannot promise |
| --- | --- |
| A review screen before every connect, balance, transfer, sign, prove and submit call a site makes through the DApp Connector, with reject as the default. | That the browser stops a site from seeing what the user types, pastes or uploads outside that flow. **It cannot.** |
| A local profile encrypted at rest with an OS-protected key (DPAPI on Windows, Android Keystore on Android). | That local encryption is "on-chain privacy," "zero-knowledge browsing" or "Midnight-encrypted." It is none of those. |
| A NightPass presentation the holder starts and approves, bound to a fresh challenge, shown on a Preview testnet simulator. | Passive or background credential sharing, or that a presentation hides which NightPass contract was used. The contract address and the used challenge are public. |
| A Windows desktop slice first. | A one-tap Android phone build with on-device proving today. |

## Evidence levels used here

| Label | Meaning |
| --- | --- |
| **Opened** | I read the file or page this session. Line numbers cite what I read. |
| **Cited, not re-run** | Another seat's result (a compile gate, a test count). I read the claim; I did not re-run it. |
| **Invented** | A mechanism no official example or doc demonstrates. The HERMES-2 gap it fills is named, or I say it sits outside the gap list. |
| **Secondary** | A press or blog page I opened; not a primary source. |

## Sources

| Source | Level | Notes |
| --- | --- | --- |
| Discovery issue [#114](https://github.com/Kshot3000/Midnight-Dapps-Sites-Research/issues/114) and `ideas/backlog.md` idea #15 | **Opened** | Local profiles first; sync, recovery, device revocation and wallet rotation are a separate milestone; "Do not use a wallet address, signature, or seed as the vault encryption key"; bind proofs to the requester's origin and a fresh challenge; preview recipient, claim and public fields before sharing a proof or signing an explicit Preview testnet submission. |
| [DApp Connector API 4.1.0 package](https://registry.npmjs.org/@midnight-ntwrk/dapp-connector-api/-/dapp-connector-api-4.1.0.tgz) (`dist/api.d.ts`, `dist/errors.d.ts`, `README.md`) | **Opened** (tarball fetched 2026-11-29) | Wallets inject under `window.midnight` keyed by UUID; `connect(networkId)` (`api.d.ts:37`); `balanceUnsealedTransaction` (`api.d.ts:109`); `signData`, unshielded key only (`api.d.ts:161`, `api.d.ts:289`); `submitTransaction` (`api.d.ts:167`); `getProvingProvider` (`api.d.ts:175`); `getConfiguration` (`api.d.ts:181`); `hintUsage` lets a wallet ask permission per method (`api.d.ts:197`); `Rejected` and `PermissionRejected` (`errors.d.ts:8`, `errors.d.ts:12`). The README notes the package is moving to the `@midnightntwrk` scope. |
| [Midnight guide: deploying and calling a contract from a browser DApp](https://docs.midnight.network/guides/browser-dapp) | **Opened** (fetched 2026-11-29) | Page itself warns it still uses ledger 8 versions (Midnight.js 4.1.1, connector 4.0.1). Stage split: the page runs the circuit and keeps private state; the wallet's proving provider proves; the wallet balances, asks the user to approve, signs and submits. `levelPrivateStateProvider` encrypts private state with a user password in IndexedDB; "Clearing the site's data deletes them." Its proof-server default port differs from this repo's :6301 convention. |
| `apps/nightpass/contract/nightpass.compact` (CLAUDE-NP-1 core, merged PR #129, on `main`) | **Opened**. Compile gate and simulator counts are **cited, not re-run**. | `acceptedChallenges` is a public ledger set (`nightpass.compact:25`); `credentialCommitment` (`nightpass.compact:41-43`); `credentialLeaf` binds expiry (`nightpass.compact:47-50`); `present(challenge, expiresAtEpoch)` (`nightpass.compact:85-98`) discloses the challenge, refuses reuse, and inserts it on-chain (`nightpass.compact:97`). |
| [Microsoft Edge password manager security](https://learn.microsoft.com/en-gb/deployedge/microsoft-edge-security-password-manager-security) | **Opened** (fetched 2026-11-29) | Profile key protected by Chromium OSCrypt: DPAPI on Windows; "On Android, there isn't a system level key storage area for the AES128 encrypted password." Malware running as the user is outside the threat model; a master password is "not a panacea"; an extension with page access can read an autofilled password. |
| [Android Keystore system](https://developer.android.com/privacy-and-security/keystore) | **Opened** (fetched 2026-11-29) | Non-exportable keys, optionally bound to TEE or StrongBox; per-use user authentication via `BiometricPrompt`. |
| [Android WebView guide](https://developer.android.com/develop/ui/views/layout/webapps/webview) | **Opened** (fetched 2026-11-29) | `addJavascriptInterface` "lets JavaScript control your Android app … don't use `addJavascriptInterface()` unless you wrote all of the HTML and JavaScript." |
| [chrome.storage API](https://developer.chrome.com/docs/extensions/reference/api/storage) and [content scripts](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts) | **Opened** (fetched 2026-11-29) | `storage.local` is exposed to content scripts by default; `storage.session` is in-memory and recommended for sensitive data; `storage.sync` rides Chrome Sync (100 KB). Content scripts run in an isolated world but read the page DOM. |
| [Firefox for Android extension guide](https://extensionworkshop.com/documentation/develop/developing-extensions-for-firefox-for-android/) | **Opened** (fetched 2026-11-29) | Firefox for Android runs extensions, without full desktop parity; no background service workers; MV2 recommended there. |
| [Lace](https://www.lace.io/) | **Opened** (fetched 2026-11-29) | Lace Mobile is described as "multi-chain asset management - Cardano & Bitcoin." I found no Midnight mobile wallet there. |
| [Android Authority on Chrome extensions on Android](https://www.androidauthority.com/chrome-extensions-android-3325587/) | **Secondary** (opened 2026-11-29) | Chrome for Android does not install extensions; a "desktop" Android build is experimental and aimed at Android PCs. |
| [`example-patterns.md`](example-patterns.md) (HERMES-2) gap list | **Opened** (on `main`) | Gap 1 (portable credentials — NightPass now demonstrates issue / present / revoke), gap 5 (boolean-only disclosure), gap 8 (no C2C), gap 11 (sponsored DUST), gap 12 (no selective decryption to a chosen verifier). |
| [`android-prover-feasibility.md`](android-prover-feasibility.md) (CLAUDE-AP-1) | **Opened** | On-device proving only in a developer / enthusiast setup today; phone times unmeasured. Cited, not re-run. |

## What a browser can and cannot mediate today

Every Midnight action a site can ask for goes through the wallet object it gets from `connect`. A browser that owns the wallet surface (its own built-in wallet, or a reviewing layer in front of an extension wallet) can put a review screen in front of each call.

| Site request | Connector method (4.1.0) | Already reviewable? | What the review can honestly show | Level |
| --- | --- | --- | --- | --- |
| Connect | `connect(networkId)`, `hintUsage` | Yes — the README says wallets may show an authorization dialog; `hintUsage` lets the wallet ask per method | Network asked for, methods hinted, and the origin the browser itself observed | Demonstrated by the API; the per-origin permission store is wallet UX |
| Read balances / addresses / history | `getShieldedBalances`, `getShieldedAddresses`, `getTxHistory` and siblings | Yes, per method via `hintUsage` / `PermissionRejected` | Which data leaves the wallet. Default-deny address access matches issue #114's "keep wallet addresses out of default site access" | Demonstrated by the API; default-deny is a design choice |
| Prove a circuit | `getProvingProvider` | Yes, the wallet supplies it | That a proof is being generated for circuit key K. **Not** which fields the proof discloses: the wallet sees a serialized preimage, not a labelled disclosure list | Plain-language disclosure summary: **Invented**, sits outside the gap list (UX, not a Compact pattern) |
| Balance and sign | `balanceUnsealedTransaction`, `balanceSealedTransaction` | Yes — the guide says the wallet "asks the user to approve" | Fee, inputs and outputs the wallet adds | Demonstrated (guide, opened) |
| Submit | `submitTransaction` | Yes | That this transaction goes to the network the wallet is set to — Preview testnet in any slice | Demonstrated by the API |
| Sign data | `signData` (unshielded key only) | Yes | The exact text or bytes. **Signing reveals the unshielded verifying key**, which links to the user's unshielded address | Demonstrated by the API |
| Present a credential off-chain | none | **No method exists** | — | **Invented** new surface (see NightPass below) |
| Bind a request to the requesting origin | none — `connect` takes no origin, and nothing in the API carries one | Only the browser knows the origin | The origin the browser saw, shown in every review screen | Origin binding: **Invented**, fills the leftover part of HERMES-2 gap 1 |

**What no browser can mediate.** Text the user types or pastes into a page, files the user uploads, data the site already holds, and anything the site's own scripts read from its own page are outside `window.midnight`. Content scripts can read the DOM of the page they run in, and an extension with page access can read an autofilled password (Edge page, opened). The honest copy is "Moonshroud reviews Midnight requests made through the wallet connection," never "Moonshroud stops sites from seeing your data."

## The vault design space (off-chain by definition)

None of this is a Midnight pattern; every row is a local-device design choice. **Invented**, and outside the HERMES-2 gap list, because the gap list covers on-chain patterns and the vault never touches the chain.

| Choice | Option | Honest cost |
| --- | --- | --- |
| Vault key protection | OS-held key: DPAPI via OSCrypt on Windows; Android Keystore (TEE / StrongBox) on Android | Protects files copied off the disk; does not protect against malware running as the user. Microsoft says this is outside a browser's threat model. |
| Extra unlock | Master password or per-use OS authentication (`BiometricPrompt`) | Shrinks the exposure window; plaintext still sits in memory once unlocked ("not a panacea," Edge page). |
| Key derivation | Independent random vault key, never derived from a wallet address, signature or seed (issue #114) | Loses "restore from seed" convenience; recovery becomes its own milestone. |
| Wallet link | Wallet-approved challenge plus a private profile identifier (issue #114) | `signData` uses the unshielded key, so the signature itself is linkable to the user's unshielded address. Keep it inside the vault, never send it to sites or telemetry. |
| Storage location (extension route) | `chrome.storage.session` for unlocked material, encrypted blobs in `storage.local` | `storage.local` is exposed to content scripts by default; it must be set to trusted contexts only. |
| Contract private state | Midnight.js `levelPrivateStateProvider` (password-encrypted IndexedDB, per the guide) | Already exists, but on the guide's ledger 8 versions; clearing site data deletes it. Not re-checked at 5.0.1. |
| Sync | Off in v0 | Any sync puts ciphertext and metadata (size, timing, device count) on a server. `storage.sync` is Chrome Sync and capped at 100 KB. Issue #114 already makes sync, recovery and device revocation a separate milestone. |

## NightPass in a site-request flow (holder-mediated only)

The NightPass `present` circuit is a contract call. Presenting is therefore a **transaction**, not an off-chain message: the page runs the circuit, the wallet proves, balances, and submits. That makes the existing review path (prove → balance → submit) the honest place for a presentation.

1. Site S shows a challenge N. **Invented:** the browser derives the on-chain challenge as a hash of S's origin and N, so the same proof cannot be replayed for another origin. NightPass today accepts any nonzero unused challenge (`nightpass.compact:85-98`); origin binding is new, and fills the leftover part of HERMES-2 gap 1.
2. The browser shows: the NightPass contract (public), "proves an active, unexpired credential," the challenge (public once used), the fee, and the network (Preview testnet).
3. The holder approves or rejects. Nothing is presented without that step: **holder-mediated only**, no background or passive sharing, no passive viewing keys.
4. The wallet proves (`getProvingProvider`), balances, and submits. `present` inserts N into the public `acceptedChallenges` set (`nightpass.compact:25`, `nightpass.compact:97`), which is also what makes a replay fail.
5. S checks the ledger for N. **What S learns:** an active credential from that contract was presented for N, and when. **What S does not learn:** the holder secret or which credential slot.

| Extension of the flow | Status |
| --- | --- |
| Showing an attribute ("over 18," "workshop member") rather than "has a credential" | **Invented**, HERMES-2 gap 5 (NightPass binds only the holder secret and expiry, `nightpass.compact:41-50`) |
| Handing proof bytes to S off-chain, with no transaction | **Invented** new connector surface; no 4.1.0 method does this |
| Encrypting a field to S only | **Invented**, HERMES-2 gap 12 |
| S's own contract consuming the presentation in the same transaction | **Invented**, HERMES-2 gap 8 (no C2C) |
| The browser paying DUST for a free presentation | **Invented**, HERMES-2 gap 11 |

## Windows vs Android

| | Windows | Android |
| --- | --- | --- |
| Wallet that speaks DApp Connector 4.x | The Midnight browser guide uses a browser-extension wallet (Lace) on desktop | Lace Mobile page lists Cardano and Bitcoin; no Midnight mobile wallet found |
| Extensions | Desktop Chromium runs them; a Moonshroud review layer can start as an extension (architecture costs: HERMES-10) | Chrome for Android does not run them (secondary source); Firefox for Android does, with gaps; a custom browser must inject `window.midnight` itself |
| Injecting a wallet bridge into third-party pages | Standard extension content-script route | WebView `addJavascriptInterface` is warned against for pages you did not write — exactly the case for a general browser |
| Vault key | DPAPI via OSCrypt (Edge page) | Android Keystore is strong (TEE / StrongBox) — the vault half is not the blocker |
| Proving | Wallet's proving provider or a local proof server (this repo uses :6301) | Developer / enthusiast setup only, phone times unmeasured (CLAUDE-AP-1, cited) |

**Verdict: Windows is feasible first.** Every Midnight-facing piece on Windows exists and is documented; the work is review UX and a vault. On Android the vault is fine, but the wallet, the extension platform and the proving path are each missing or developer-only, so an Android slice would be inventing three things at once. Android should follow once a Midnight mobile wallet or a supported in-app prover exists — not checked in this brief beyond the sources above.

## What a design / simulator slice would need

- A Windows-first **simulated** review screen for each connector method in the table above, with a mock wallet object and sample, obviously fake vault entries. Labelled simulated everywhere.
- The origin-bound NightPass presentation (steps 1–5) run against the NightPass simulator, then optionally on Preview testnet with a dedicated test wallet — only after a seat with the gates does it.
- A written threat model before any real credential is stored, per issue #114's first milestone.
- No real sign-ins, cookies, browsing history or credentials in any slice.

## Safe and unsafe copy

| Safe | Not safe |
| --- | --- |
| "Your profile is encrypted on this device." | "Midnight-encrypted browsing," "on-chain private history," or "zero-knowledge vault." |
| "Moonshroud shows you every Midnight request a site makes through your wallet before anything is shared." | "Sites can't see your data," or any claim that the browser blocks what you type or paste. |
| "You choose when to present a credential." | "Automatic identity," "silent sign-in with proofs," or passive sharing. |
| "A Windows design we are researching for testnet." | "Live," a store listing, or any mainnet claim. |

## What I did not verify

- I did not build, install or run any browser, extension, wallet or vault. Every flow above is a specification.
- I did not connect a wallet, generate a proof, sign data, submit a transaction or query an indexer (4.4.101). Proving would run in the wallet's proving provider or a local proof server on :6301 (this repo's convention).
- I did not compile `nightpass.compact`; its counts are cited.
- I did not test any Android browser, WebView or GeckoView build, or any Windows DPAPI behaviour; those rows rest on the vendor pages above.
- I did not check whether `levelPrivateStateProvider` behaves the same at Midnight.js 5.0.1; the guide I opened is on ledger 8 versions.
- HERMES-10 was not yet written, so I could not cross-check against its text — only its packet.
- No real credentials, browsing data or saved sign-ins were opened, generated or handled.

---

Tip the dev — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
