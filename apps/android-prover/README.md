# Midnight Prover — Android app (v0.8.3)

An Android client for Midnight's official proof server: it sends one
proving payload to the server and gets the proof back. The goal is to run
that server on the phone itself; that phone run happened on 2026-12-05
(see **Device verification** below).
**The public v0.8.3 APK is testnet only** (Preview and Preprod are testnets).

The mainnet build (`gradle assembleMainnet`, package
`tech.kshot.midnightprover.mainnet`) is signed with the owner's private
release key — never the public testnet sideload key. Its proving was
verified on a real device on 2026-12-05: a mainnet DUST spend proven on
a Galaxy Z Fold7 and confirmed on-chain in block 3,754,184. The proof
payload does not identify its originating network. The wallet must
verify, balance, sign and submit the transaction.
Mission context: help take the Midnight ZK prover mobile, building on the
same proof-server line this team verified on Windows (Proof Station) and
in the cloud.

This is the Fold7 sideload build (versionCode 14). The first on-device
run was completed by the owner on 2026-12-05.

## Design — Route 3 (CLAUDE-AP-1 verdict)

The app does **not** reimplement the prover. It talks to Midnight's
official **midnight-proof-server 9.0.2** over its standard HTTP API:

- `GET /version` — expect `9.0.2`
- `GET /proof-versions` — `["V2","V3"]`
- `GET /ready` — readiness + job capacity (`503` with `"status":"busy"`
  when the queue is full — shown as **busy**, never as unreachable)
- `POST /prove` — prove one serialized proving payload (raw binary body)

**Protocol correction (v0.3, CLAUDE-AP-4).** v0.1–v0.2 called
`POST /prove-tx` with a JSON body — a format the server has never
accepted; every prove attempt would have failed with HTTP 400. Verified
live against the real 9.0.2 server (2026-11-25): proving is per-circuit
via `POST /prove`, whose body is the raw serialized proving payload — a
`(proof-preimage-versioned, option(proving-data), option(fr-bls))`
tuple, exactly what Midnight.js and the wallet SDK send — and whose
response is raw proof bytes headed `midnight:proof-versioned:`.
Midnight's own local-proving guide marks `/prove-tx` "Deprecated.
Midnight.js doesn't use it." The app speaks this protocol: payloads and
proofs are handled as hex in the UI, proofs can be copied, shared or
saved, in-flight proves can be cancelled, and failures are classified
(unreachable / timed out / queue full 429 / busy 503 / server-rejected
400 with the server's own message, stripped of non-printable characters /
cancelled).

GROK-17 ships a real proving payload as the test fixture
(`app/src/test/resources/fixtures/dust-spend-payload.hex`, 1,509 bytes,
`midnight/dust/spend`). It was captured from the official hello-world flow
on a **local `undeployed` devnet** — not testnet, not mainnet.

Per the CLAUDE-AP-1 feasibility verdict (`research/android-prover-feasibility.md`),
the v1 deployment runs the official **arm64** proof-server build inside a
Linux environment on the phone (e.g. a Termux/proot Debian), reached by
this app at `http://127.0.0.1:6300`. The engine behind that interface is
swappable — a future native route can replace it without changing the app.
The server listens on `0.0.0.0`; the app describes it as **reachable at**
`127.0.0.1`, not as starting only on loopback.

**Privacy.** Proving payloads carry private witness data, so plain http
is allowed **only to this phone** (`127.0.0.1`, `localhost`, and `::1`,
enforced by `res/xml/network_security_config.xml` in lockstep with the
app's on-phone check). A server off the phone — **LAN included** — needs
an explicit opt-in in Settings, behind a warning that private
inputs leave the phone, and must use **https**. Proof server 9.0.2 only
speaks plain http, so a LAN (or any off-phone) server must sit behind a TLS
reverse proxy; there is no https mode in 9.0.2 itself.

The app stores no cloud backup (`android:allowBackup="false"`, with
`dataExtractionRules` / `fullBackupContent` excluding app data).

## What v0.5.0 adds (GROK-18)

- Job flow: Paste or Open file, a payload summary, a progress track, and
  a result card with Copy, Share and Save.
- Fold7 two-pane layout with a navigation rail (window size classes).
- First-run onboarding that walks through server-setup.
- Auto-polling server status card: Online, Busy, Wrong version,
  Unencrypted, Timeout, and Unreachable (a timed-out check is a timeout,
  not unreachable).
- Foreground service with a notification and a Cancel action while
  proving; the job is restored after process death.
- Splash screen API, edge-to-edge, and motion that respects
  reduced-motion.
- About / Tip sheet with both tip addresses exact, the Tip wording,
  @kshot9000, and the independence line.
- TalkBack labels on the tab icons, live announcements, a starfield that
  pauses during proofs, and "Check server" no longer hiding the proof.
- Android Gradle Plugin 8.7.3 (Gradle 8.9, compileSdk 35).

## What v0.8.3 changes

The headline change is the look: **Sol's holographic GUI** (PR #653 —
the holographic theme and logo treatment, with the committed
screenshots re-recorded for it in CLAUDE-AP-45) reaches a shipped
build for the first time; v0.8.2 predated it. Also included: the
CLAUDE-AP-44 status-redaction and `/ready` classification fix, and
the CLAUDE-AP-40…53 hardening and test work merged since v0.8.2.
The proving code path is unchanged from the device-verified v0.8.2
below. Same sideload key — installs in place over v0.8.2, no
uninstall needed. Proof server **9.0.2** is still required.

## What v0.8.2 changes (GROK-23)

Import-surface hardening by the Grok swarm (Victor), merged in
PR #131 — this release ships that already-merged work; the
proof-server client and circuit protocol are unchanged:

- Payload imports accept `content://` only. The `file` scheme and
  the `BROWSABLE` category are gone from both `ACTION_VIEW`
  intent-filters, and `importDocument` refuses any non-`content://`
  URI in code as well — another app can no longer point a `file://`
  view at this app's own private files (shared preferences, drafts).
  A refused import explains itself and leaves the current draft
  intact. Covered by a new Kotlin unit test (`ImportSchemeTest`)
  and a root guard test (`tests/android-prover-import-surface.test.mjs`).
- The off-phone wording is finished: no copy in the app or the
  READMEs describes an off-phone server as a "cloud" server any
  more. An off-phone server is still an explicit Settings opt-in
  and must use https; the setup README now correctly points at the
  Settings tab for that opt-in.

v0.8.2 installs in place over v0.8.1 (same stable sideload key,
CLAUDE-AP-9) — no uninstall needed. Proof server **9.0.2** is
still required. At release time no phone timings were claimed
(this release was verified by CI and the JVM (Robolectric/Compose)
test suite only); the release has since been run on a real device
— see **Device verification (2026-12-05)** below.

## Device verification (2026-12-05)

On 2026-12-05 the owner ran the full stack on a real **Samsung
Galaxy Z Fold7**: this release (v0.8.2) plus proof server 9.0.2
installed on the phone via `server-setup/setup-proof-server.sh`
(Termux + proot Debian, arm64 image). The app imported the
1,509-byte DUST-spend fixture and generated its proof against the
on-phone server: **proof returned in 1.9 s as timed by the app**
(network included; not a benchmark), 2.9 KB, Midnight proof
header check passed. The mainnet candidate build (PR #633 head
`9b8f5f89`) was proven on the same device the same day (proof
2,944 bytes, header verified). Evidence:
`research/evidence/fold7-2026-12-05/`.

## What v0.8.1 fixes (CLAUDE-AP-9)

Stable signing. Every build now signs with the project's own
sideload key (`keystore/midnight-prover.jks`, certificate SHA-256
42:14:91:9A:8F:64:B1:99:E2:EC:50:D0:8F:40:F1:AA:0D:1F:B2:2D:41:57:
3D:71:AC:F7:B8:27:4C:53:9A:F0), so from v0.8.1 onward new releases
install over the old one in place — settings and history survive.
Before this fix, CI builds used each runner's auto-generated debug
key, which changed between builds (HERMES-7 finding F1: v0.7.0 and
v0.7.1 carried different keys), so updating meant uninstalling
first and losing the saved server URL and activity history.

One last uninstall is needed to move from any pre-0.8.1 build to
v0.8.1, because the key changes one final time. The key is a public
sideload key for this free, open-source app — see
`keystore/README.md`. It is not a Play Store key; store distribution
would use a separate, private key.

## What v0.8.0 changes (SOL-AP-1)

Sol's native GUI refinement of the shipped app, against the UI v2
mobile reference and the black-and-white Midnight direction:

- A compact server status card brings the current connection,
  refresh, and server settings onto the Prove screen.
- The proof job opens with Paste, Import file, and Try sample. A
  loaded payload shows its circuit, size, and format before the
  primary Prove action; detailed metadata and raw hex are on demand.
  Replace payload restores the import choices without clearing the
  current draft.
- Copy, Share, and Save sit near the top of the result; the result
  keeps the privacy cloak, and Start a new job clears the draft
  while preserving activity history.
- In-app and shared file imports share one asynchronous size check
  with error feedback; a rejected file leaves the current draft
  intact. At larger font scales the step indicator gives the active
  stage its own full-width label, and an off-phone destination stays
  visible before proving.

The proof-server client and circuit protocol are unchanged.

## What v0.7.1 fixes (CLAUDE-AP-8 fixup)

The app mark is now the actual Midnight token symbol — a white ring
with three stacked squares on black — redrawn from the owner's
reference image, replacing the crescent approximation that shipped in
v0.7.0. Same vector everywhere: screen headers, the onboarding
welcome, and the launcher icon.

## What v0.7.0 changes (CLAUDE-AP-8)

A full visual redesign to a monochrome system, at the owner's
direction: true black surfaces, white primary actions and text, a
grayscale ramp for everything else — no hue anywhere; state is carried
by icon, label and lightness. The Midnight token symbol (a ring with three
stacked squares) is the app's mark: it leads every screen header,
fronts the onboarding welcome, and is the launcher icon on black. The starfield stays but whispers — dimmer, grayscale, behind
near-black cards with hairline borders. Every contrast invariant is
unchanged and still test-enforced (all text AA on the card surface;
the primary button is now white with black text at 16:1+). The design
tokens live in `Theme.kt` (`MidnightPalette`); the mark is
`res/drawable/ic_midnight_token.xml`.

## What v0.6.0 adds (CLAUDE-AP-7)

Privacy cloak, adopted from the UI v2 design package (`design/ui-v2/`):
a Settings toggle that masks proof and payload hex wherever the app
renders it read-only — the result card's proof preview and the history
rows — so screenshots and screen shares don't leak payload material.
Display only: copy, share and save always use the real proof. The
masking itself is a pure helper (`HexCloak`) with unit tests.

## What v0.5.1 fixes (GROK-20)

Joe's PR #88 nits, in this order: the onboarding copy no longer says
inputs "never leave the phone" or that the app "never sends anything to
a network" (the default on-phone server keeps inputs on the device; an
off-phone server is an explicit Settings opt-in and must use https);
nav and step labels no longer break mid-word at 360 dp / font scale 2.0;
the onboarding Skip control sits on a dark pill so it stays readable
over the moon; a second start of the foreground service no longer leaks
a wake lock or posts a "Proof failed" notification when nothing is
running; typed server URLs with a path, query, fragment or userinfo are
refused instead of being silently stripped; the README points the
off-phone opt-in at Settings; the Wi-Fi exposure note is no longer
hard-coded to port 6300; interrupted jobs are recorded in history;
file imports run off the main thread and report an oversize file
instead of ignoring it; `ACTION_VIEW` has an intent-filter so a payload
file can open the app.

## Honest status

- **One on-device run, not a benchmark.** The owner ran the full stack
  on a Galaxy Z Fold7 on 2026-12-05 (see **Device verification**):
  a single app-timed prove of 1.9 s. No thermal or battery numbers
  exist for on-device proving, and this app claims none.
- The proof server fetches the public proving parameters from
  `srs.midnight.network` on first boot. On this build box a first start
  of 9.0.2 landed about 33 MB in the params cache (k=10–15, plus proving
  and verifying keys and ZKIR sources). Use Wi-Fi. The 2026-12-05
  Fold7 run completed the on-phone first boot; its download size was
  not separately measured.
- **Wi-Fi warning: the proof-server port is open to your network.** Proof
  server 9.0.2 has no bind-address option and listens on `0.0.0.0` (every
  interface), so anyone on the same Wi-Fi can reach it and send it
  proving jobs. There is no bind shim. The setup script's post-start
  check reads `/proc/net/tcp{,6}` and warns loudly unless the port is
  loopback-only; if `/proc/net/tcp6` can't be read, the check reports
  "can't verify", never OK, even when IPv4 looks like loopback. That
  check is verified on the build box only, not yet on a phone. Use
  trusted networks and stop the server when you're done. The installer
  accepts `--port N` (default 6300) and passes it through to the listen
  check. Details: `server-setup/README.md`.
- v0.4.0 (GROK-17) was the safe working build: three tabs, the classified
  failure modes, "Testnet only", Tip with both addresses, and Bob's
  accessible palette (exact hex values; 52 dp primary buttons). v0.5.0
  is the redesign plus the nits from that review.

**Live check (build box, 2026-11-25, America/Chicago).** The app's own
client was run again against official proof server 9.0.2 on
`http://127.0.0.1:6301` (this box's 9.0.2 port; do not assume port 6300
is 9.0.2). Status sweep 23 ms, version `9.0.2`, proof versions
`["V2","V3"]`, `/ready` ok, capacity 10. The 1,509-byte DUST-spend
fixture was proven twice: 708 ms then 473 ms, each returning a 2,940-byte
proof headed `midnight:proof-versioned:`. A garbage body was rejected
with the server's own header-tag message. These are sandbox CPU times,
not a phone measurement. Parameters had already been fetched in that
server process before the first prove.

## Running the server on the phone

`server-setup/` installs the official arm64 proof server inside a
Termux/proot Debian environment — no Docker: the setup script pulls the
official 9.0.2 image layers from Docker Hub and runs the genuine binary
via its own staged loader. Verified end-to-end on amd64 (2026-11-25:
fresh install → live server → real payload proven); the arm64 phone run
is still the owner's supervised step. See `server-setup/README.md`.

## Build and test

CI builds every change (`.github/workflows/android-prover.yml`):
`gradle testDebugUnitTest assembleDebug` — the debug APK is uploaded as a
workflow artifact. Locally: Android Studio, JDK 17, Gradle 8.9,
Android Gradle Plugin 8.7.3, compileSdk 35, targetSdk 35, minSdk 26.

Unit tests run on the JVM (Robolectric pinned to `sdk=34` so JDK 17
works). Screenshot fixtures for five configurations (411 dp, 360 dp,
360 dp at font scale 2.0, 884 dp unfolded, landscape) are recorded into
`docs/screenshots/`. An optional live check runs the app's client against
a real 9.0.2 proof server:

```sh
PROOF_SERVER_URL=http://127.0.0.1:6301 gradle testDebugUnitTest --tests '*LiveProofServerTest*'
```

Point `PROOF_SERVER_URL` at a 9.0.2 server. On the QA box used for this
release that is port 6301; port 6300 may be an older 9.0.0 and must not
be used for this check.

## Attribution

Built by @kshot9000. Tips welcome:
Cardano (ADA): addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

Independent builder — not affiliated with the Midnight Foundation or IOG.
