# Moonshroud Browser platform validation: what actually happens on a real Windows machine and a real Android emulator

**Task:** HERMES-10 (queue item 6, `council/feed/HERMES_NEXT_FEED.md`; **re-pointed 2026-11-29 by Muse, issue #193**). **Checked:** 2026-11-29. **Network:** no chain interaction. Preview and Preprod are named only as **testnets**.

**Relation to GROK-31.** This is the companion platform-validation brief to [`moonshroud-feasibility.md`](moonshroud-feasibility.md) (GROK-31, merged PR #186), which stays untouched. GROK-31 read the platform from vendor pages and source; its "What I did not verify" list is this brief's checklist. Its own words: *"I did not test any Android browser, WebView or GeckoView build, or any Windows DPAPI behaviour; those rows rest on the vendor pages above"* and *"I did not check whether `levelPrivateStateProvider` behaves the same at Midnight.js 5.0.1"*. This brief executes those checks on this machine: Windows DPAPI as actually run, extension install/update as actually attempted, `levelPrivateStateProvider` as actually packed and read, and the Android browser-profile pieces on a real emulator. Where a check needs a phone or a store signing step, it is named and stopped — those stay Kyle's gates.

**Stack this brief assumes (repo pin sheet, [`stack-versions.md`](stack-versions.md)):** Compact toolchain 0.36.1 (language 0.28.0), Midnight.js 5.0.1, Wallet SDK 2.0.1, DApp Connector API 4.1.0, proof server 9.0.2, indexer 4.4.101, ledger 9.

**Honesty lines (kept, per the packet and the backlog's definition):** a local vault is a **local security claim, not an on-chain privacy claim**; there are **no passive viewing keys**; any NightPass presentation is **holder-mediated**. This brief contains **no real credentials, no real browsing data and no saved sign-ins** — the only key material handled is a labelled fake byte string, and the emulator pass touches no profile data beyond its existence and version metadata.

## The short answer

**Windows first is not just feasible — the Windows development loop is already half-built on this machine, and one of its two browsers can run the whole loop from the command line.** Edge 158 (branded stable, the exact binary on this machine) loaded an unpacked MV3 extension from the CLI into a throwaway profile and ran a main-world content script that injected a callable `window.midnight` stub — four times, in two flag combinations. Chrome 158 (branded stable) **refused**: branded Google Chrome ignores `--load-extension` and explicitly bans `--disable-extensions-except` ("not allowed in Google Chrome, ignoring"), so a Chrome dev loop on this machine is the manual developer-mode UI, not an automated one.

**DPAPI does what Chromium's OSCrypt needs it to do, and more.** Executed here: protect/unprotect round-trips in both `CurrentUser` and `LocalMachine` scopes, 40 B plaintext → 262 B blob, ciphertext **non-deterministic** across calls (a blob is not a fingerprint of its plaintext), and wrong-entropy rejection works. The vault-key primitive of the design space GROK-31 sketched is a solved problem on this OS.

**A Chromium fork is buildable on this machine but is the wrong first move.** The machine clears the official build bar by an order of magnitude (128 GB RAM vs "16 GB highly recommended"; 1.45 TB free vs "100 GB minimum NTFS"); the only missing prerequisite is Visual Studio 2026 (not installed — verified absent). But a fork costs a solo builder the store's automatic updates, forces a code-signing + SmartScreen path, and buys nothing the extension route does not already give. The extension route: **Chrome Web Store registration is a one-time $5; the Microsoft Edge Add-ons program has no registration fee** (verified against both official pages today).

**`levelPrivateStateProvider` at Midnight.js 5.0.1 is the same idea wearing a new package.** It is no longer part of the `@midnightntwrk/midnight-js` barrel (5.0.1's index exports do not include it — verified from the tarball); it ships as the sibling package `@midnightntwrk/midnight-js-level-private-state-provider` (current 5.0.3). Storage is LevelDB via the `level` package, which in a browser **selects `browser-level` over IndexedDB** — so the old guide's "encrypted in IndexedDB with the user password" is still behaviourally true, now through the Level abstraction, with PBKDF2 key derivation + AES-GCM, a documented password-strength policy, a `changePassword` rotation API — and an explicit upstream warning that **clearing the browser cache permanently destroys the private state, with no recovery mechanism**.

**The Android half: the vault's platform is fine, the browser half is the gap** — confirmed hands-on rather than read: Android 15 (API 35) on this machine's WHPX emulator runs the `keystore2` system service (the OS key-protection half of the vault) and ships Chrome for Android + the system WebView, but Chrome for Android still runs no extensions, so the browser-profile pieces GROK-31 could only read about are validated at the platform level (services, packages, versions, profile paths) — not as a working in-browser wallet surface. A real phone and any store signing remain Kyle's gates.

| What this brief verified (executed) | What it did not (Kyle's gates or not attempted) |
| --- | --- |
| DPAPI protect/unprotect, both scopes, entropy binding — on this machine, today | A cross-user decryption test (needs a second Windows account) |
| Edge CLI extension load + main-world injection, 4 runs | Clicking "Load unpacked" in a real UI session |
| Chrome CLI extension load refusal, with the verbatim vendor warning | Chrome-for-Testing or a dev-channel build |
| `levelPrivateStateProvider` packed from npm 5.0.3 and read (API, crypto, storage, warning) | Running the provider against a real browser (no app built — this is research, not a build) |
| Chromium build prerequisites measured against the official bar | Starting a Chromium fetch/build (multi-hour; not queued) |
| Android emulator boot + Keystore/WebView/Chrome/profile metadata (EMULATOR only) | Any run on a phone; Play Store or store signing steps |

## Evidence levels used here

| Label | Meaning |
| --- | --- |
| **EXECUTED** | A command ran on this machine this session; the output (or its decisive lines) is quoted. |
| **PACKED** | An npm tarball was downloaded and read from disk this session. |
| **Opened** | A page or repo file was fetched and read this session. |
| **Cited, not re-run** | Another seat's result (a compile gate, a test count, the HERMES-7 emulator setup). Read the claim; did not re-run it. |
| **NOT attempted** | Named, with the reason (Kyle's gate or out of scope), and stopped. |

## The machine (EXECUTED, 2026-11-29)

| Item | Measured |
| --- | --- |
| OS | Microsoft Windows 11 Home, build 10.0.26200.0 (24H2) |
| CPU / RAM | 16 cores (i9), 127.7 GB RAM visible |
| Disk (C:) | 1,455.5 GB free of 1,906.6 GB, NTFS |
| Host | `ALIEN` (user `kyleb_ypppor6`) |
| Browsers installed | Google Chrome **158.0.8127.88** (`C:\Program Files\Google\Chrome\Application\chrome.exe`); Microsoft Edge **158.0.4370.45** (`C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`) |
| Node.js | v26.12.1 |
| Visual Studio | **Not installed** (no `vswhere`, no `VS7` SxS registry keys, no install directories — checked three ways) |
| Android | AVD `hermes7` from HERMES-7 (API 35 / `google_apis` / x86_64, WHPX-accelerated) — disk images survived in `%USERPROFILE%\.android\avd`; the SDK tree itself (cmdline-tools, platform-tools, emulator, system image) was pruned from scratch between cycles and was re-fetched for this pass |

## Windows DPAPI, as executed (EXECUTED)

The vault design in GROK-31's brief rests on "OS-held key: DPAPI via OSCrypt on Windows." This section executes the primitive a vault would actually use, with a **fake 40-byte key string** (`HERMES-10-FAKE-VAULT-KEY-DO-NOT-USE-0000`) — no real credential ever entered the machine's scope.

| Check | Result (2026-11-29, this machine) |
| --- | --- |
| `ProtectedData.Protect` + `Unprotect`, scope `CurrentUser`, no extra entropy | **Round-trip OK**: 40 B plaintext → 262 B ciphertext; blob header `01000000d08c9ddf0115d1118c7a00c0` (standard `PData` v1 magic) |
| `Protect` called twice on identical input | **Ciphertext differs** — DPAPI output is non-deterministic per call. Consequence: a stored blob cannot be used as a fingerprint of the underlying key; the vault must decrypt-and-compare, never hash-and-match |
| Scope `LocalMachine` (machine-wide key) | **Round-trip OK** (262 B). Available if a vault ever needs cross-user access on one machine — at the cost of any logged-on user's ability to decrypt |
| Entropy binding: protect with app entropy `moonshroud-vault-v1`, unprotect with a wrong entropy | **Rejected as expected** — the blob is bound to the exact entropy string, not just the user |

Read with GROK-31's threat framing: DPAPI protects the vault against **offline copying of the disk while the user is logged out** (the key never leaves the user's logon state). It does **not** protect against malware running as the user — Microsoft says that is outside its own browser vault's threat model (the Edge password-manager page GROK-31 opened), and the same holds for a Moonshroud vault. That is the honest scope of the Windows key-protection claim.

**NOT attempted:** a cross-user decryption test (would need a second Windows account on this machine); DPAPI behaviour under user-profile migration or domain-join changes. Both named, not run.

## Extension install and update reality (EXECUTED)

Built a minimal **unpacked MV3 extension** for this purpose: a content script in the **MAIN world** at `document_start` that injects a `window.midnight` object shaped like the DApp Connector 4.1.0 wallet surface (`connect`, `balanceUnsealedTransaction`, `signData`, `submitTransaction`, `getProvingProvider`, `getConfiguration`, `hintUsage`) — no wallet, no key material, no network, no store of anything. A local test page (served from `127.0.0.1:8137`) checks the object's presence and calls one method. **This stub is validation-only; it is deliberately never shipped.**

Four runs, each in a fresh throwaway `--user-data-dir` (the user's real browser profiles were never touched):

| # | Browser | Flags | Result |
| --- | --- | --- | --- |
| 1 | Chrome 158.0.8127.88 | `--load-extension` + `--disable-extensions-except` | `midnight=false` — **not injected**; 0 extension entries in the profile. Stdout: `WARNING: ... --disable-extensions-except is not allowed in Google Chrome, ignoring.` |
| 2 | Chrome 158.0.8127.88 | `--load-extension` only | `midnight=false` — **not injected**; 0 extension entries. No error printed; the flag is silently ignored by the branded build |
| 3 | Edge 158.0.4370.45 | `--load-extension` + `--disable-extensions-except` | `midnight=true probe=true getConfiguration=OK calls=["getConfiguration"]` — **injected and callable** |
| 4 | Edge 158.0.4370.45 | `--load-extension` only | `midnight=true probe=true getConfiguration=OK calls=["getConfiguration"]` — **injected and callable** |

Consequences for the solo-builder reality:

- **The automated development loop works on this machine via Edge** — build the extension, point the CLI at it, assert on the page, repeat. That loop (repeatable, scriptable, no UI) is what a solo builder iterates with daily; it exists here today, with the exact binary a Windows user would have.
- **Chrome's loop is a UI step**: developer mode + "Load unpacked" per profile. That is minutes, not hours, and it is the normal Chrome extension dev experience — but it cannot be automated on a branded stable build, which matters for CI. (A Chrome-for-Testing or dev-channel build would restore the flag; NOT attempted here.)
- **Updates:** unpacked extensions have **no update mechanism** — every change is a manual reload, and they exist only in the developer's profile. Distribution reality, from the official pages opened today: **Chrome Web Store developer registration is a one-time $5** (developer.chrome.com registration + developer agreement); **the Microsoft Edge Add-ons program charges no registration fee** (Microsoft Learn, "Register as a Microsoft Edge extension developer" — via a Partner Center account with a Microsoft account). Both stores give the solo builder automatic updates, review, and a stable extension ID — the update problem the unpacked route cannot solve. On a machine the builder manages, Windows policy can force-install extensions by store ID; a personal machine's dev loop still lands on developer mode.
- The **MAIN-world content-script route is confirmed working**: `window.midnight` was visible to and callable by page JavaScript exactly as the DApp Connector's wallet surface requires. The review layer GROK-31 spec'd (intercepting calls to that object) is mechanically possible in both browsers' extension platforms — with the Chrome loop manual and the Edge loop scriptable on this machine.

## The Chromium-fork question (EXECUTED environment + Opened requirements)

The official Chromium Windows build requirements (chromium/src `docs/windows_build_instructions.md`, opened 2026-11-29) against this machine:

| Official requirement | This machine (EXECUTED) |
| --- | --- |
| x86-64, ≥ 8 GB RAM, "> 16 GB highly recommended" | 16 cores, **127.7 GB** — clears the recommended bar ~8× |
| ≥ 100 GB free on NTFS | **1,455.5 GB** free — clears ~14× |
| Windows 10 or newer | Windows 11 24H2 |
| Visual Studio 2026 (≥ 18.0.0) with "Desktop development with C++" + MFC/ATL, plus the Windows 11 SDK 10.0.28000.2270 | **Not installed** (checked three ways) — the single missing prerequisite, a multi-GB install |
| `depot_tools` + `fetch chromium` + `autoninja -C out\Default chrome` | Not started (NOT attempted) |

Verdict: **buildable, but the wrong first move.** A fork would run on this machine once Visual Studio 2026 is installed, but it costs the solo builder what the extension route hands over free: (1) the store's automatic update channel — a fork must stand up and maintain its own update distribution; (2) a Windows code-signing path for the browser binary itself (unsigned builds trip SmartScreen for every user); (3) every upstream security fix becomes a rebase-and-rebuild of the whole browser instead of a store refresh. The fork buys a built-in wallet and deeper mediation than an extension can reach — real, but that is a phase-2 decision to make only if the extension slice proves out. **No fetch or build was started**; the multi-hour build is not queued.

## `levelPrivateStateProvider` at Midnight.js 5.0.1 (PACKED, 2026-11-29)

GROK-31's last open question: *"I did not check whether `levelPrivateStateProvider` behaves the same at Midnight.js 5.0.1; the guide I opened is on ledger 8 versions."* Packed and read from npm this session:

- **The barrel does not export it.** `@midnightntwrk/midnight-js@5.0.1`'s `dist/index.d.ts` (23 lines, read in full) re-exports `contracts`, `types`, `utils` and `ledger9Protocol` from the scoped sub-packages — **no `levelPrivateStateProvider`**. It is also absent from `midnight-js-utils@5.0.3` and `midnight-js-contracts@5.0.1` (both packed and grepped).
- **It is its own package:** `@midnightntwrk/midnight-js-level-private-state-provider`, current stable **5.0.3** (with `5.0.4-0-pre.*` prereleases already published). Its deps pin `midnight-js-protocol/-types/-utils` 5.0.3, `level@^10`, `abstract-level@^3`, `@noble/ciphers`, `@noble/hashes`.
- **Same behaviour, new packaging.** The provider is LevelDB-backed through the `level` package, which **auto-selects `browser-level` (IndexedDB) in a browser and `classic-level` (Node) in Node** — so the ledger-8 guide's "encrypted in IndexedDB with the user password" is still behaviourally correct for browser use, now via the Level abstraction instead of raw IndexedDB. Crypto is **PBKDF2 key derivation + AES-GCM** (its `CryptoBackend` interface: `pbkdf2`, `aesGcmEncrypt/Decrypt`), backend auto-detected: `webcrypto` in the browser, `@noble` in Node.
- **Password policy is enforced and documented:** minimum 16 characters; at least 3 of the 4 character classes; no more than 3 consecutive identical characters; no sequential patterns of 4+. (This is the same policy CLAUDE-LIVE-1 met when its first live run failed pre-deploy and was re-run with a compliant local-only password.)
- **Upstream now says what the vault design must respect:** the package README warns verbatim that the provider **lacks a recovery mechanism** — "Clearing browser cache or deleting local files permanently destroys the private state (contract state/keys)… DO NOT use for production applications requiring data persistence." It also documents the concurrency limit: one database per process, and in a browser, per tab (IndexedDB takes no lock, so two tabs writing to one database are not refused).
- **New surface vs the old guide:** `changePassword` / `changeSigningKeysPassword` (full re-encryption with a new password), `invalidateEncryptionCache`, and `migrateToAccountScoped`.

For Moonshroud: the private-state storage the site side of the browser would use is off-the-shelf and browser-compatible at the current 5.0.x line — with the cache-clears-everything warning attached, which a Moonshroud vault (a separate, DPAPI/Keystore-backed store of browsing data) must not be confused with, and which the brief's honesty lines keep separate.

## Android browser-profile pieces, on the real emulator (EXECUTED, 2026-11-29 — EMULATOR only, never a phone)

The AVD `hermes7` from HERMES-7 (API 35 / `google_apis` / x86_64, WHPX, 4 cores / 4 GB) booted cold in **34 s** (HERMES-7 recorded 44.4 s on the same image line — within run variance). The SDK tree had been pruned between cycles; it was re-fetched for this pass (cmdline-tools 13114758, JDK Temurin 21.0.13.1). Identity as reported by the booted image: Android **15** (API **35**), build type **`userdebug`**, model `sdk_gphone64_x86_64`, fingerprint `google/sdk_gphone64_x86_64/emu64xa:15/AE3A.240806.043/12960925:userdebug/dev-keys`.

| Check (GROK-31's "What I did not verify": *I did not test any Android browser, WebView or GeckoView build*) | What the emulator showed (EXECUTED) |
| --- | --- |
| Android Keystore for the vault's key-protection half | **Running.** `android.system.keystore2.IKeystoreService/default` is live in the service table, with the full keystore2 complement: `legacykeystore`, `maintenance`, `metrics`, `compat`, `authorization`. The OS half of GROK-31's "Android Keystore is strong" row exists and is running on this build |
| KeyMint, the TEE-facing HAL | **Running:** `android.hardware.security.keymint.IKeyMintDevice/default` and `IRemotelyProvisionedComponent/default`, plus the key-attestation app-ID provider. But `ro.hardware.tee` is **empty**: on an x86_64 emulator KeyMint runs in **software — no TEE, no StrongBox**. GROK-31's TEE/StrongBox row describes vendor phone hardware, not this image |
| Chrome for Android present | **Yes:** `com.android.chrome` versionName **124.0.6367.219** |
| System WebView present — the bridge route a custom browser would use | **Yes:** `com.google.android.webview` versionName **124.0.6367.219** — same build number as Chrome for Android (one Chromium baseline serves both) |
| GeckoView / Firefox for Android as the extension-capable alternative GROK-31 read about | **Not present** — no gecko or firefox package on the image |
| An extension-install surface on Chrome for Android | **None.** No extension-related service exists in the table; the only package matching "extension" is `com.android.cameraextensions` (Google Camera's own naming, unrelated to browser extensions). Confirms the vendor claim on a real image: the desktop extension platform is not here |
| Where an encrypted local profile would live | Chrome's app data exists at `/data/user/0/com.android.chrome/` (top-level names only, via `adb root` on the `userdebug` image): `app_chrome`, `cache`, `code_cache`, `files`, `shared_prefs`, … — the per-app data location, behind Android's storage-permission model, where a Moonshroud vault's encrypted profile directory would sit |

Read: GROK-31's Android row is confirmed at the platform level — **the vault half (keystore2 + KeyMint) is complete and running on this Android build; the browser half remains the gap** (no extension platform; a custom browser must supply its own bridge through the WebView/app route — exactly the route whose official docs warn against `addJavascriptInterface` for pages you did not write). Version skew is normal here: Chrome for Android **124** on this image vs desktop Chrome **158** on the Windows side.

Honesty notes for this section: every line is **EMULATOR** (WHPX x86_64, `userdebug`, software KeyMint, no TEE, no biometric sensor — the Keystore's user-authenticated use cases via `BiometricPrompt` could not be exercised). No browsing data, cookies or sign-ins were opened or generated; the profile-path check listed directory **names only**. A phone run remains Kyle's gate.

## What I did NOT do, and why (Kyle's gates / NOT attempted)

- **No phone run.** The team's only physical device (Kyle's Galaxy Z Fold7) is Kyle-gated, as it was for HERMES-7. Every Android number here is **EMULATOR only** (WHPX-accelerated x86_64 on this desktop — never a phone figure).
- **No store accounts, no payments, no signing.** The $5 CWS registration, the Edge Partner Center enrollment, and any Play Store / code-signing step are account and payment actions for Kyle. This brief prices them (above) but does not perform them.
- **No Chromium fetch or build.** Measured buildable; not started (multi-hour, and the verdict says the extension slice should be proven first).
- **No real credentials anywhere.** DPAPI ran on a labelled fake byte string; the extension stub holds no key material; the emulator pass read metadata (versions, service state, package presence, profile path existence) — no browsing data, no sign-ins, no cookies.
- **No app built.** This is a research brief; no Moonshroud browser, vault or review screen was built, installed or deployed.

## Sources

| Source | Level | Notes |
| --- | --- | --- |
| `C:\Program Files\Google\Chrome\Application\chrome.exe` v158.0.8127.88 and `C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe` v158.0.4370.45, executed 2026-11-29 | **EXECUTED** | Four CLI extension-load runs in throwaway profiles; the Chrome refusal warning is quoted verbatim above |
| `System.Security.Cryptography.ProtectedData` (DPAPI), executed 2026-11-29 on this machine | **EXECUTED** | Round-trips, non-determinism and entropy rejection quoted above; fake payload only |
| `@midnightntwrk/midnight-js@5.0.1` tarball (`dist/index.d.ts` read in full) | **PACKED** | Barrel exports — no `levelPrivateStateProvider` |
| `@midnightntwrk/midnight-js-level-private-state-provider@5.0.3` tarball (`dist/index.d.ts`, README) | **PACKED** | API surface, LevelDB/browser-level storage, PBKDF2+AES-GCM, password policy, no-recovery warning, tab-concurrency note |
| `@midnightntwrk/midnight-js-utils@5.0.3`, `@midnightntwrk/midnight-js-contracts@5.0.1` tarballs | **PACKED** | Negative results: the provider is not in either |
| [Chromium Windows build instructions](https://chromium.googlesource.com/chromium/src/+/refs/heads/main/docs/windows_build_instructions.md) | **Opened** (2026-11-29) | RAM/disk/OS/VS2026 requirements quoted |
| [Register your developer account — Chrome Web Store](https://developer.chrome.com/docs/webstore/register) + [developer agreement](https://developer.chrome.com/docs/webstore/program-policies/terms) | **Opened** (2026-11-29) | One-time $5 registration fee |
| [Register as a Microsoft Edge extension developer](https://learn.microsoft.com/en-us/microsoft-edge/extensions/publish/create-dev-account) | **Opened** (2026-11-29) | "There is no registration fee for submitting extensions to the Microsoft Edge program" |
| `research/moonshroud-feasibility.md` (GROK-31, merged PR #186) | **Cited, not re-run** | The checklist this brief executes; its vendor-page rows (Edge password manager, Android Keystore, WebView guide, chrome.storage, content scripts, Firefox-for-Android, Lace) are read as read |
| `research/in-app-prove-verification.md` (HERMES-7) | **Cited, not re-run** | The AVD `hermes7` (API 35 / `google_apis` / x86_64, WHPX, boot 44.4 s) this brief reuses; its SDK tree was pruned and re-fetched |
| Android SDK platform-tools / emulator / system image, re-fetched 2026-11-29 (cmdline-tools 13114758, JDK Temurin 21.0.13.1); AVD `hermes7` booted and probed via adb 2026-11-29 | **EXECUTED** | keystore2/KeyMint service table, Chrome 124.0.6367.219 + WebView 124.0.6367.219, profile-path names — Android section above |

---

Support — both addresses, character for character, alongside @kshot9000:

- **Cardano (ADA):** addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
- **Midnight (shielded):** mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

[@kshot9000](https://x.com/kshot9000) · [github.com/Kshot3000](https://github.com/Kshot3000) · thanks to the Midnight team — [@midnightntwrk](https://github.com/midnightntwrk) — for the stack this work stands on.

*Independent builder — not affiliated with the Midnight Foundation or IOG.*
