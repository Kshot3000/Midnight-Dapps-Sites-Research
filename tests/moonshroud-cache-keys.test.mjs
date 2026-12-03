import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// CLAUDE-SHROUD-25: the Moonshroud pages cache-bust their assets with
// ?v= keys, but four keys had gone stale — the asset changed in a
// later slice and the key did not move, so a returning visitor's
// browser (or the GitHub Pages CDN) could serve JS/CSS that no
// longer matches the page. Found by audit against git history:
//   index.html  vault-ui.js  ?v=4 set in slice 14; the file changed
//               again in slices 18 and 20 -> key is now 6.
//   popup.html  popup-vault.js ?v=3 set in slice 17; the file changed
//               again in slices 22 and 24 -> key is now 5.
//   popup.html  popup.js ?v=2 set in slice 5; the file changed again
//               in slice 10 -> key is now 3.
//   popup.html  popup.css ?v=1 set in slice 3; the file changed again
//               in slice 8 -> key is now 2.
// shroud.css?v=2 and shroud-ui.js?v=2 were bumped in the same slices
// that last changed them and are correct as they stand.
// CLAUDE-SHROUD-26 changed vault-ui.js again (GROK-66 F2) -> key 7.
// CLAUDE-SHROUD-28 changed popup-vault.js with the key left at 5 —
// the missed bump GROK-69 F1/F3 record; slice 29's move to 6 covered it.
// CLAUDE-SHROUD-29 changed vault-ui.js and popup-vault.js again
// (change-passphrase surfaces) -> keys 8 and 6.
// CLAUDE-SHROUD-30 changed popup-vault.js again -> key 7.
// CLAUDE-SHROUD-31 changed vault-ui.js and popup-vault.js again
// (entry edit + remove surfaces) -> keys 9 and 8.
// CLAUDE-SHROUD-32 changed vault-ui.js and popup-vault.js again
// (entry filter surfaces) -> keys 10 and 9.
// CLAUDE-SHROUD-33 changed vault-ui.js and popup-vault.js again
// (passphrase confirmation) -> keys 11 and 10.
// CLAUDE-SHROUD-34 changed vault-ui.js and popup-vault.js again
// (hide-revealed-secret control) -> keys 12 and 11.
// CLAUDE-SHROUD-35 changed popup-vault.js again (Forget reads the
// stored blob before clearing, GROK-71 F3) -> key 12.
// CLAUDE-SHROUD-36 changed vault-ui.js and popup-vault.js again
// (revealed-secret auto-hide timer) -> keys 13 and 13.
// CLAUDE-SHROUD-37 changed vault-ui.js and popup-vault.js again
// (idle auto-lock timer) -> keys 14 and 14.
// GROK-75 changed shroud.css and popup.css (visual-only moonlit
// shroud theme) -> keys 3 and 3.
// GROK-77 changed shroud.css and popup.css again (bold black-and-white
// theme, Midnight symbol, Moonshroud icon) -> keys 4 and 4.
// CLAUDE-SHROUD-39 changed shroud-ui.js (review-your-own-request
// panel on the review page) -> key 3.
// CLAUDE-SHROUD-41 changed popup.js (the same panel in the
// extension popup) -> key 4.
// CLAUDE-SHROUD-38 changed vault-ui.js and popup-vault.js again
// (GROK-72 F2 startEdit re-render) -> keys 15 and 15.
// CLAUDE-SHROUD-47 changed popup-vault.js again (GROK-74 F1
// forget re-entry guard) -> key 16. vault-ui.js is unchanged in
// slice 47; the slice's adapter fix is in the chrome-storage
// module under the app source folder, which carries no cache
// key (see GROK-74 F7, still open).
// CLAUDE-SHROUD-48 changed vault-ui.js and popup-vault.js again
// (GROK-74 F7: their ./src/*.mjs imports now carry a ?v= key) ->
// keys 16 and 17; shroud-ui.js and popup.js changed the same
// way (their review-core imports are the cache-validation
// brief's F2 remainder) -> keys 4 and 5. The import keys start at 1 and are pinned in
// EXPECTED_IMPORTS below, together with a fingerprint of the
// core modules: any change to a module under apps/moonshroud/src/
// (or its byte-identical extension copy) fails the fingerprint
// test until the import ?v= keys AND the importing scripts' own
// HTML keys are bumped and the fingerprint is re-pinned — that is
// what makes a core-only fix reach a returning visitor.
//
// CLAUDE-SHROUD-49 changed src/vault.mjs (addEntry is now
// persist-first, like slice 38's update/remove) -> the vault.mjs
// import keys in vault-ui.js and popup-vault.js move to 2, and
// the importing scripts' own HTML keys move with them:
// vault-ui.js -> 17, popup-vault.js -> 18.
// CLAUDE-SHROUD-50 changed src/vault.mjs again (GROK-76 F1: a
// lock epoch stops an in-flight write after lock()) -> the
// vault.mjs import keys move to 3, and the importing scripts'
// own HTML keys move with them: vault-ui.js -> 18,
// popup-vault.js -> 19.
// CLAUDE-SHROUD-51 changed shroud-ui.js (GROK-78 F1: showReview
// hides a stale custom-review error line) -> key 5.
// CLAUDE-SHROUD-52 changed src/chrome-storage.mjs (a mid-queue
// external change no longer diverges the cache from the area) ->
// the chrome-storage.mjs import key in popup-vault.js moves to 2,
// and popup-vault.js's own HTML key moves with it: -> 20.
// CLAUDE-SHROUD-53 changed src/chrome-storage.mjs again (a write
// queued during the slice-52 drain reconcile is no longer
// clobbered by it) -> the chrome-storage.mjs import key in
// popup-vault.js moves to 3, and popup-vault.js's own HTML key
// moves with it: -> 21.
// CLAUDE-SHROUD-54 changed extension/popup.js (GROK-79 F1: show()
// hides a stale custom-review error) -> popup.js key 6; and it
// changed src/review.mjs (GROK-79 F4/F5) -> the review.mjs import
// keys in shroud-ui.js and popup.js move to 2, and the importing
// scripts' own HTML keys move with them: shroud-ui.js -> 6,
// popup.js -> 6.
// CLAUDE-SHROUD-56 changed src/chrome-storage.mjs again (a
// refresh() read is now queue-coherent: an external change or a
// queued write arriving during it is no longer clobbered by the
// refresh adopting its pre-change snapshot) -> the
// chrome-storage.mjs import key in popup-vault.js moves to 4,
// and popup-vault.js's own HTML key moves with it: -> 23.
// CLAUDE-SHROUD-57 changed shroud-ui.js (GROK-81 F1: a refused
// paste on the review page now hides the reviewed-only note) ->
// key 7.
// CLAUDE-SHROUD-58 changed src/chrome-storage.mjs again (the
// initial load now registers the change listener before its
// first read and re-reads when a change arrives during it) ->
// the chrome-storage.mjs import key in popup-vault.js moves to
// 5, and popup-vault.js's own HTML key moves with it: -> 24.
// CLAUDE-SHROUD-61 changed src/vault.mjs (createVault's
// check-and-seal is now serialised on the shared claimVaultSlot
// chain) and src/backup.mjs (imports use that same chain) ->
// the vault.mjs import keys in vault-ui.js and popup-vault.js
// move to 5, the backup.mjs import keys move to 3, and the
// importing scripts' own HTML keys move with them:
// vault-ui.js -> 21, popup-vault.js -> 26.
// CLAUDE-SHROUD-64 changed src/chrome-storage.mjs (flush()
// now loops until the queue generation settles, so a write
// queued while a flush was awaiting is awaited by it too) ->
// the chrome-storage.mjs import key in popup-vault.js moves to
// 6, and popup-vault.js's own HTML key moves with it: -> 29.
// CLAUDE-SHROUD-65 changed src/vault.mjs (the lock epoch is
// re-checked after persist()'s baseline re-read, immediately
// before the write) -> the vault.mjs import keys in
// vault-ui.js and popup-vault.js move to 8, and the importing
// scripts' own HTML keys move with them:
// vault-ui.js -> 24, popup-vault.js -> 30.
// CLAUDE-SHROUD-66 changed src/vault.mjs (createVault's
// slot-claim read and persist()'s write are now awaited, so a
// promise-returning storage is judged on its value, not its
// Promise, and a seal only resolves once its write has landed)
// -> the vault.mjs import keys in vault-ui.js and
// popup-vault.js move to 9, and the importing scripts' own
// HTML keys move with them:
// vault-ui.js -> 25, popup-vault.js -> 31.
// CLAUDE-SHROUD-67 changed src/vault.mjs (persist() re-checks
// the lock epoch after its write lands and rolls the baseline
// blob back when a lock landed during the write) -> the
// vault.mjs import keys in vault-ui.js and popup-vault.js move
// to 10, and the importing scripts' own HTML keys move with
// them: vault-ui.js -> 26, popup-vault.js -> 32.
// CLAUDE-SHROUD-69 changed src/vault.mjs (persist()'s
// slice-67 rollback re-reads immediately before writing the
// baseline back, so a replacement that landed during the
// first verification read's resolution is not clobbered by
// the rollback) -> the vault.mjs import keys in vault-ui.js
// and popup-vault.js move to 12, and the importing scripts'
// own HTML keys move with them:
// vault-ui.js -> 28, popup-vault.js -> 34.
// CLAUDE-SHROUD-70 changed src/vault.mjs (persist()'s
// slice-68 post-write read is confirmed by a second read
// immediately before the change commits, so a replacement
// that landed during the first read's resolution refuses the
// mutation instead of diverging memory from storage) -> the
// vault.mjs import keys in vault-ui.js and popup-vault.js move
// to 13, and the importing scripts' own HTML keys move with
// them: vault-ui.js -> 29, popup-vault.js -> 35.
// CLAUDE-SHROUD-71 changed src/vault.mjs (persist() re-checks
// the lock epoch after its final post-write confirmation read
// and rolls the write back when a lock landed during that
// read, so a lock at any point in the seal wins) -> the
// vault.mjs import keys in vault-ui.js and popup-vault.js move
// to 14, and the importing scripts' own HTML keys move with
// them: vault-ui.js -> 30, popup-vault.js -> 36.
// CLAUDE-SHROUD-72 changed src/vault.mjs (openVault's
// slice-62 confirmation read is itself confirmed by a second
// read immediately before the vault is handed out, so a
// replacement or forget landing during the first read's
// resolution refuses the open instead of resurrecting the
// stale vault) -> the vault.mjs import keys in vault-ui.js
// and popup-vault.js move to 15, and the importing scripts'
// own HTML keys move with them: vault-ui.js -> 31,
// popup-vault.js -> 37.
// CLAUDE-SHROUD-73 changed src/vault.mjs (persist()'s
// slice-63 baseline read is itself confirmed by a second read
// immediately before the write, so a replacement landing
// during the first read's resolution refuses the mutation
// instead of being sealed over) -> the vault.mjs import keys
// in vault-ui.js and popup-vault.js move to 16, and the
// importing scripts' own HTML keys move with them:
// vault-ui.js -> 32, popup-vault.js -> 38.
// CLAUDE-SHROUD-74 changed src/backup.mjs (the import's
// emptiness check is confirmed by a second read immediately
// before its write, and its write is confirmed by a double
// read after it lands, so a replacement landing during either
// resolution refuses the restore instead of being overwritten
// by it or silently replacing it) -> the backup.mjs import
// keys in vault-ui.js and popup-vault.js move to 4, and the
// importing scripts' own HTML keys move with them:
// vault-ui.js -> 33, popup-vault.js -> 39.
// CLAUDE-SHROUD-75 changed src/backup.mjs (the export's read
// is confirmed by a double re-read immediately before the
// backup is handed out, so a replacement landing during any
// of its reads' resolutions refuses the export instead of
// handing out a stale backup of a vault that no longer
// exists) -> the backup.mjs import keys in vault-ui.js and
// popup-vault.js move to 5, and the importing scripts' own
// HTML keys move with them:
// vault-ui.js -> 34, popup-vault.js -> 40.
// CLAUDE-SHROUD-76 changed src/chrome-storage.mjs (refresh()
// now settles its queue the slice-64 way — looping until the
// chain it awaited is still the whole chain and the generation
// has stopped moving — before capturing the generation its
// read is judged against, so a write or clear queued while
// refresh was settling is no longer invisible to both checks
// and clobbered by the read's pre-write snapshot) -> the
// chrome-storage.mjs import key in popup-vault.js moves to 7,
// and popup-vault.js's own HTML key moves with it: -> 41.
// CLAUDE-SHROUD-77 changed popup-vault.js (its Export now
// re-reads the storage area before exporting, like Create /
// Open / Restore / Forget since slice 24 — over the
// chrome-storage adapter slice 75's in-export re-reads only
// ever read this instance's synchronous cache, so a
// replacement whose change event was missed was invisible to
// them) -> popup-vault.js's own HTML key moves with it: -> 42.
// CLAUDE-SHROUD-79 changed src/chrome-storage.mjs (a failed
// operation's echo entry now transfers to a still-queued
// duplicate operation carrying the same landed value, instead
// of being dropped while that duplicate's set still fires the
// echo the entry was counting) -> the chrome-storage.mjs
// import key in popup-vault.js moves to 8, and
// popup-vault.js's own HTML key moves with it: -> 43.
// CLAUDE-SHROUD-80 changed src/chrome-storage.mjs (the failure
// path now recomputes every still-queued operation's expected
// echo against what the area will actually hold when it runs,
// so a rewrite of the persisted value queued behind a failed
// clear loses the entry whose echo never fires instead of
// leaving it to swallow a later genuine external change) ->
// the chrome-storage.mjs import key in popup-vault.js moves
// to 9, and popup-vault.js's own HTML key moves with it: -> 44.
// CLAUDE-SHROUD-62 changed src/vault.mjs (openVault re-reads
// the storage after its awaited unlock and refuses when the
// blob moved mid-open) -> the vault.mjs import keys in
// vault-ui.js and popup-vault.js move to 6, and the importing
// scripts' own HTML keys move with them:
// vault-ui.js -> 22, popup-vault.js -> 27.
// CLAUDE-SHROUD-68 changed src/vault.mjs (persist() now
// re-reads the storage after its write lands and refuses when
// a replacement landed during the write's resolution, instead
// of fulfilling over a vault it no longer holds) -> the
// vault.mjs import keys in vault-ui.js and popup-vault.js move
// to 11, and the importing scripts' own HTML keys move with
// them: vault-ui.js -> 27, popup-vault.js -> 33.
// CLAUDE-SHROUD-89 changed src/vault.mjs (openVault now
// validates the decrypted payload's shape before trusting it)
// -> the vault.mjs import keys in vault-ui.js and popup-vault.js
// move to 17, and the importing scripts' own HTML keys move with
// them: vault-ui.js -> 35, popup-vault.js -> 45.
// CLAUDE-SHROUD-91 changed src/vault.mjs (the stored blob, each
// sealed part and the payload object are now exact-shape on
// open: six blob fields, { iv, data } parts, { entries } payload)
// -> the vault.mjs import keys in vault-ui.js and popup-vault.js
// move to 19, and the importing scripts' own HTML keys move with
// them: vault-ui.js -> 37, popup-vault.js -> 47.
// CLAUDE-SHROUD-93 changed src/vault.mjs (addEntry/updateEntry
// now refuse a non-object argument and any field outside the
// four entry fields, with the vault's own errors, instead of a
// raw TypeError or a silently ignored caller-supplied id)
// -> the vault.mjs import keys in vault-ui.js and popup-vault.js
// move to 20, and the importing scripts' own HTML keys move
// with them: vault-ui.js -> 38, popup-vault.js -> 48.
// CLAUDE-SHROUD-94 changed src/review.mjs (a non-string method
// no longer coerces through Object.hasOwn into a known reviewer;
// it takes the unknown-method path under its string label)
// -> the review.mjs import keys in shroud-ui.js and popup.js
// move to 3, and the importing scripts' own HTML keys move
// with them: shroud-ui.js -> 8, popup.js -> 7.
// CLAUDE-SHROUD-95 changed src/review.mjs (a non-string network
// no longer coerces through String() into a labelled testnet;
// the testnet gate requires the exact string)
// -> the review.mjs import keys in shroud-ui.js and popup.js
// move to 4, and the importing scripts' own HTML keys move
// with them: shroud-ui.js -> 9, popup.js -> 8.
// CLAUDE-SHROUD-96 changed src/review.mjs (formatReview now
// names a non-string network by its JSON shape in the rendered
// header, through the shared networkLabel helper, instead of
// printing it through template coercion as a genuine testnet)
// -> the review.mjs import keys in shroud-ui.js and popup.js
// move to 5, and the importing scripts' own HTML keys move
// with them: shroud-ui.js -> 10, popup.js -> 9.
// CLAUDE-SHROUD-101 changed src/mediate.mjs (its pre-review
// error log now names a failed request's method by the review
// core's JSON-shape rule instead of String() coercion) and
// src/review.mjs (methodLabel is exported for that use)
// -> the review.mjs import keys in shroud-ui.js and popup.js
// move to 10, the mediate.mjs import keys move to 2, and the
// importing scripts' own HTML keys move with them:
// shroud-ui.js -> 15, popup.js -> 14.
// CLAUDE-SHROUD-102 changed src/review.mjs (networkLabel is
// exported for the review page UI, whose header and mediation
// log now name networks by that label instead of raw coercion)
// and shroud-ui.js -> the review.mjs import keys in shroud-ui.js
// and popup.js move to 11, and the importing scripts' own HTML
// keys move with them: shroud-ui.js -> 16, popup.js -> 15.
// CLAUDE-SHROUD-103 changed popup.js only (the popup review
// gains the page's identifying header and its mediation log
// names origin + network through networkLabel) -> popup.js's
// own HTML key moves to 16; no core module changed, so the
// review.mjs import keys stay at 11.
// CLAUDE-SHROUD-104 changed src/review.mjs (the JSON-shape
// labels no longer throw on values JSON cannot serialize — a
// BigInt or circular network/method is named by an
// unserializable-type tag and blocked, not an exception)
// -> the review.mjs import keys in shroud-ui.js and popup.js
// move to 12, and the importing scripts' own HTML keys move
// with them: shroud-ui.js -> 17, popup.js -> 17.
// CLAUDE-SHROUD-107 changed src/vault.mjs (a blank label or
// secret is now refused, and an entry origin is stored trimmed
// with a blank origin stored as null) -> the vault.mjs import
// keys in vault-ui.js and popup-vault.js move to 23, and the
// importing scripts' own HTML keys move with them:
// vault-ui.js -> 41, popup-vault.js -> 51.
// CLAUDE-SHROUD-108 changed src/vault.mjs again (stored entry
// origins are normalised on open too, so a blob sealed before
// slice 107 cannot hand out a padded or blank origin) -> the
// vault.mjs import keys in vault-ui.js and popup-vault.js move
// to 24, and the importing scripts' own HTML keys move with
// them: vault-ui.js -> 42, popup-vault.js -> 52.
// CLAUDE-SHROUD-111 changed src/vault.mjs (openVault now
// refuses a whitespace-only entry id — blank counts as none,
// as with passphrases, entry fields and adapter keys) -> the
// vault.mjs import keys in vault-ui.js and popup-vault.js move
// to 25, and the importing scripts' own HTML keys move with
// them: vault-ui.js -> 44, popup-vault.js -> 54.
// CLAUDE-SHROUD-112 changed src/vault.mjs (createVault /
// openVault now hand out a copy of the built vault without the
// internal sealNew / unlockWith entry points, so a holder of
// an open vault can no longer swap its in-memory contents for
// another vault's) -> the vault.mjs import keys in vault-ui.js
// and popup-vault.js move to 26, and the importing scripts'
// own HTML keys move with them: vault-ui.js -> 45,
// popup-vault.js -> 55.
// CLAUDE-SHROUD-113 changed src/vault.mjs (requireStorage now
// tests the adapter's clear member too — its error always
// named read/write/clear, but a clear-less adapter passed
// every entry point and only failed later at a surface's
// Forget, on a raw TypeError) -> the vault.mjs import keys in
// vault-ui.js and popup-vault.js move to 27, and the importing
// scripts' own HTML keys move with them: vault-ui.js -> 46,
// popup-vault.js -> 56.
// CLAUDE-SHROUD-110 changed src/storage.mjs and
// src/chrome-storage.mjs (a whitespace-only adapter key is now
// refused — blank counts as none, as with origins, amounts,
// passphrases and entry fields) -> the storage.mjs import key in
// vault-ui.js moves to 2 and the chrome-storage.mjs import key
// in popup-vault.js moves to 10, and the importing scripts' own
// HTML keys move with them: vault-ui.js -> 43, popup-vault.js
// -> 53.
// CLAUDE-SHROUD-116 changed src/review.mjs (the TESTNETS gate
// list and REVIEWED_METHODS are frozen — the gate list was
// handed out live, so a push of "mainnet" unblocked a mainnet
// submission) and src/samples.mjs (the fixed sample set is
// frozen deep — a sample could be rewritten in place, softening
// the replayed-challenge case from high to low risk) -> the
// review.mjs import keys in shroud-ui.js and popup.js move to
// 13, the samples.mjs import keys move to 2, and the importing
// scripts' own HTML keys move with them: shroud-ui.js -> 20,
// popup.js -> 20.
// CLAUDE-SHROUD-117 changed src/review.mjs (the review record
// now snapshots the network value at review time instead of
// holding the caller's by reference, so a caller mutating its
// request's network in place can no longer rewrite the issued
// review's header) -> the review.mjs import keys in
// shroud-ui.js and popup.js move to 14, and the importing
// scripts' own HTML keys move with them: shroud-ui.js -> 21,
// popup.js -> 21.
// CLAUDE-SHROUD-118 changed src/mediate.mjs (the wallet stub's
// recorded call and the mediator's log entry now snapshot the
// network value before freezing it, instead of holding — and
// freezing — the caller's own value on the stub's direct path
// and the returned review's own value in the log) -> the
// mediate.mjs import keys in shroud-ui.js and popup.js move
// to 5, and the importing scripts' own HTML keys move with
// them: shroud-ui.js -> 22, popup.js -> 22.
// CLAUDE-SHROUD-120 changed src/storage.mjs and
// src/chrome-storage.mjs (an adapter write now refuses a
// non-string or blank value instead of letting the backend
// coerce it into the vault slot, destroying the sealed blob
// with no error) -> the storage.mjs import key in vault-ui.js
// moves to 3 and the chrome-storage.mjs import key in
// popup-vault.js moves to 11, and the importing scripts' own
// HTML keys move with them: vault-ui.js -> 47,
// popup-vault.js -> 57.
// CLAUDE-SHROUD-121 changed src/backup.mjs (parseSealedBackup
// now holds a backup to the core's exact shape — six top-level
// fields, { iv, data } parts — instead of silently dropping
// extra fields in its canonical rebuild before validateBlob
// could see them) -> the backup.mjs import keys in vault-ui.js
// and popup-vault.js move to 7, and the importing scripts' own
// HTML keys move with them: vault-ui.js -> 48,
// popup-vault.js -> 58.
// CLAUDE-SHROUD-122 changed src/chrome-storage.mjs (every read
// path now refuses a present non-string slot value instead of
// coercing it to "no vault") -> the chrome-storage.mjs import
// key in popup-vault.js moves to 12, and the importing script's
// own HTML key moves with it: popup-vault.js -> 59.
// CLAUDE-SHROUD-124 changed src/mediate.mjs (the simulated
// wallet stub's handle() now refuses a request it cannot name
// instead of recording a methodless call) -> the mediate.mjs
// import keys in shroud-ui.js and popup.js move to 6, and the
// importing scripts' own HTML keys move with them:
// shroud-ui.js -> 23, popup.js -> 23.
// CLAUDE-SHROUD-125 changed src/mediate.mjs (the mediator now
// claims forwarded only once the wallet has handled the request,
// so a wallet refusal is logged as not forwarded) -> the
// mediate.mjs import keys in shroud-ui.js and popup.js move
// to 7, and the importing scripts' own HTML keys move with
// them: shroud-ui.js -> 24, popup.js -> 24.
// CLAUDE-SHROUD-126 changed src/mediate.mjs (the wallet stub
// now records and answers the trimmed method it judged, not
// the raw padded string) -> the mediate.mjs import keys in
// shroud-ui.js and popup.js move to 8, and the importing
// scripts' own HTML keys move with them:
// shroud-ui.js -> 25, popup.js -> 25.
// CLAUDE-SHROUD-123 changed src/vault.mjs (the memory adapter's
// write now refuses a non-string or blank value instead of
// silently replacing or erasing the sealed blob) -> the
// vault.mjs import keys in vault-ui.js and popup-vault.js move
// to 28, and the importing scripts' own HTML keys move with
// them: vault-ui.js -> 49, popup-vault.js -> 60.
// CLAUDE-SHROUD-129 changed src/chrome-storage.mjs (every read
// path now refuses a present blank-string slot value instead of
// adopting it as the vault) -> the chrome-storage.mjs import
// key in popup-vault.js moves to 13, and the importing script's
// own HTML key moves with it: popup-vault.js -> 61.
// CLAUDE-SHROUD-131 changed src/chrome-storage.mjs (the
// onChanged listener now judges the change entry's own shape —
// a non-object entry is a foreign event, never a removal) ->
// the chrome-storage.mjs import key in popup-vault.js moves
// to 14, and the importing script's own HTML key moves with
// it: popup-vault.js -> 62.
// CLAUDE-SHROUD-132 changed src/chrome-storage.mjs (every
// read path now judges the get result's own shape — a
// non-record result is refused, never adopted as "no
// vault") -> the chrome-storage.mjs import key in
// popup-vault.js moves to 15, and the importing script's
// own HTML key moves with it: popup-vault.js -> 63.
// CLAUDE-SHROUD-133 changed src/chrome-storage.mjs (the
// onChanged listener now judges the change entry as a
// record — an array entry is a foreign event, never a
// removal) -> the chrome-storage.mjs import key in
// popup-vault.js moves to 16, and the importing script's
// own HTML key moves with it: popup-vault.js -> 64.
// The EXPECTED table below is the guard: it pins every ?v= reference
// in both HTML files. Any change to one of these assets MUST bump its
// key in the HTML and in this table in the same PR — a mismatch in
// either direction fails here instead of reaching a visitor.
const root = fileURLToPath(new URL("../", import.meta.url));
const read = (path) => readFileSync(join(root, path), "utf8");

const EXPECTED = {
  "apps/moonshroud/index.html": {
    "shroud.css": 4,
    "shroud-ui.js": 27,
    "vault-ui.js": 50,
  },
  "apps/moonshroud/extension/popup.html": {
    "popup.css": 4,
    "popup.js": 27,
    "popup-vault.js": 65,
  },
};

// CLAUDE-SHROUD-48 (GROK-74 F7): the core-module imports of the
// two vault surfaces, pinned exactly. Every ./src/*.mjs import in
// vault-ui.js and popup-vault.js must carry the pinned ?v= key —
// an unversioned or differently-versioned import fails here.
const EXPECTED_IMPORTS = {
  "apps/moonshroud/vault-ui.js": {
    "vault.mjs": 28,
    "storage.mjs": 4,
    "backup.mjs": 7,
  },
  "apps/moonshroud/extension/popup-vault.js": {
    "backup.mjs": 7,
    "chrome-storage.mjs": 17,
    "vault.mjs": 28,
  },
  "apps/moonshroud/shroud-ui.js": {
    "review.mjs": 15,
    "samples.mjs": 2,
    "mediate.mjs": 9,
  },
  "apps/moonshroud/extension/popup.js": {
    "review.mjs": 15,
    "samples.mjs": 2,
    "mediate.mjs": 9,
  },
};

// The fingerprint of everything a ?v= key protects: the six
// keyed surface assets (names + contents) and the core modules
// the surfaces import (apps/moonshroud/src/*.mjs, names +
// contents, sorted). Pinned at import version 1 in
// CLAUDE-SHROUD-48. When any of those files changes, this
// fingerprint changes and the test below fails: bump the
// changed asset's HTML key in EXPECTED (and, for a core-module
// change, every ?v= import key in EXPECTED_IMPORTS plus the
// importing scripts' own HTML keys), then re-pin this value.
// This is also what closes the cache-validation brief's F1:
// the guard no longer pins key numbers only — an asset change
// without a key bump now fails here.
const CORE_FINGERPRINT = "f7969d6f63ded5169b8d3cbae8867e14828f36dba2184fa2d182ddb876d8a67e";

for (const [htmlPath, assets] of Object.entries(EXPECTED)) {
  test(`${htmlPath} carries the pinned cache keys`, () => {
    const html = read(htmlPath);
    const found = {};
    for (const match of html.matchAll(/([\w.-]+\.(?:js|css))\?v=(\d+)/g)) {
      found[match[1]] = Number(match[2]);
    }
    assert.deepEqual(found, assets);
  });
}

test("every Moonshroud HTML asset reference carries a cache key", () => {
  for (const htmlPath of Object.keys(EXPECTED)) {
    const html = read(htmlPath);
    const refs = [...html.matchAll(/(?:src|href)="\.\/([\w.-]+\.(?:js|css))(?:\?v=\d+)?"/g)].map((m) => m[1]);
    assert.ok(refs.length > 0, `${htmlPath} references no local assets`);
    for (const ref of refs) {
      assert.ok(
        html.includes(`${ref}?v=`),
        `${htmlPath} references ${ref} without a ?v= cache key`,
      );
    }
  }
});

for (const [scriptPath, modules] of Object.entries(EXPECTED_IMPORTS)) {
  test(`${scriptPath} carries the pinned core-module import cache keys (CLAUDE-SHROUD-48, GROK-74 F7)`, () => {
    const src = read(scriptPath);
    const found = {};
    for (const match of src.matchAll(/from "\.\/src\/([\w.-]+\.mjs)(?:\?v=(\d+))?"/g)) {
      found[match[1]] = match[2] === undefined ? null : Number(match[2]);
    }
    assert.deepEqual(found, modules,
      "every ./src/*.mjs import must carry its pinned ?v= key — an unversioned import serves a stale core to returning visitors");
  });
}

test("an asset or core-module change forces the cache keys to move (CLAUDE-SHROUD-48, GROK-74 F7)", () => {
  const hash = createHash("sha256");
  const keyedAssets = [
    "apps/moonshroud/shroud.css",
    "apps/moonshroud/shroud-ui.js",
    "apps/moonshroud/vault-ui.js",
    "apps/moonshroud/extension/popup.css",
    "apps/moonshroud/extension/popup.js",
    "apps/moonshroud/extension/popup-vault.js",
  ];
  for (const path of keyedAssets) {
    hash.update(path);
    hash.update(read(path));
  }
  const srcDir = join(root, "apps/moonshroud/src");
  for (const name of readdirSync(srcDir).sort()) {
    hash.update(name);
    hash.update(readFileSync(join(srcDir, name)));
  }
  assert.equal(hash.digest("hex"), CORE_FINGERPRINT,
    "a keyed asset or a module under apps/moonshroud/src/ changed: bump the changed asset's HTML key in EXPECTED (for a core change also the ?v= import keys in EXPECTED_IMPORTS and the importing scripts' HTML keys), re-sync extension/src, then re-pin CORE_FINGERPRINT");
});
