# Moonshroud — request-review core (slice 1)

> The working extension that guards real wallets is in [`guard/`](guard/README.md).
> This page describes the earlier simulator.

Backlog idea #15: a browser where the user reviews what a site is
asking for **before** sharing a proof or submitting a transaction.
This slice is the review brain, not the browser: a pure, tested model
of the review screen, built on the method-by-method surface mapped in
[`research/moonshroud-feasibility.md`](../../research/moonshroud-feasibility.md)
(GROK-31) and the platform validation in
[`research/moonshroud-platform-validation.md`](../../research/moonshroud-platform-validation.md)
(HERMES-10, verdict: extension route first).

**Status: simulated — review core + review-screen simulator UI + a loadable extension
shell that reviews fixed sample requests only + a simulated mediation layer over a
wallet stub, now wired into both surfaces (slice 5) + the local vault core (slice 6)
with surfaces on the review page (slice 7) and in the extension popup (slice 8),
in-memory adapter only + the review core corrected to the real DApp Connector
4.1.0 method names (slice 9) + the extension made self-contained and the mediator
hardened (slice 10) + an opt-in persistent storage backend for the vault on the
review page (slice 11; the popup was in-memory only until slice 17) + sealed-blob backup and
restore on the review page (slice 13) + that backup surface in the
extension popup (slice 15) + mediation and review fixes (slice 16) +
persistent vault storage in the extension popup (slice 17 — the
manifest's first permission, `storage`, taken for exactly this) +
byte-exact bucket padding (slice 18) + sealed-blob format version 2
with part-binding and pre-derivation header validation — every v1
vault and v1 backup is refused; migration is Forget + create
(slice 19) +
backup and storage-messaging fixes (slice 20) + a CI workflow that runs the app suite, the extension-sync check and the root guards (slice 21) + popup-backup flush rollback and guard fixes (slice 22) + DOM-driving browser tests for both surfaces (slice 23) + cross-instance vault coherence and flush fixes (slice 24) + a cache-key refresh pinned by a root guard (slice 25) + vault-validation and Forget-messaging fixes (slice 26) + an honesty-boundary persistence-claim correction (slice 27) + CI-guard hardening, a popup restore-rollback correction and restore-failure DOM coverage (slice 28) + a change-passphrase surface on both surfaces (slice 29) + the GROK-68 fix sweep: own-echo recognition for queued writes, an honest external-change status, and DOM coverage for the popup's external-change lock, failed-open clear and failed-add lock (slice 30) + entry edit and remove on both surfaces (slice 31) + a metadata-only entry filter on both surfaces (slice 32) + passphrase confirmation on both surfaces (slice 33) + a Hide secret control inside the revealed box on both surfaces (slice 34) + the GROK-70 + GROK-71 fix sweep: the honesty boundary states the popup's by-default persistence, the CI guard forbids step-level conditionals and failure-swallowing, change-passphrase is atomic against a throwing write, the echo multiset no longer leaks unechoable entries, and the popup's Forget reads before it clears (slice 35) + a revealed-secret auto-hide 30 seconds after Reveal (slice 36) + an idle auto-lock after 1 minute without activity on either surface (slice 37) + the GROK-72 fix sweep: atomic entry edit and remove against a throwing write, a stale armed Remove cleared by Edit, and the edit-secret clears guarded on cancel and failed save (slice 38) + a review-your-own-request panel on the review page: a pasted request is reviewed locally by the same core and never forwarded (slice 39) + incomplete-request warnings in the review core: a transfer, intent or signature whose recipient, amount or message is not shown warns at reject level (slice 40) + the review-your-own-request panel in the extension popup: the slice-39 panel on the popup surface, reviewed only and never mediated (slice 41) + an unshown-claim warning in the review core (slice 42) + unshown-transaction warnings for the balance and submit reviews (slice 43) + blank-detail warnings: a blank amount or a blank presentation challenge warns at reject level (slice 44) + an unshown-detail shares correction: a non-scalar amount and an unshown challenge no longer list anything as shown (slice 45) + an unshown-transaction proof warning for the proving-provider review (slice 46) + the GROK-74 fix sweep: the chrome-storage adapter decides expected echoes against the value the area will hold once its queued operations run, the popup's Forget ignores a click while one is in flight, and the honesty-boundary pin forbids reworded popup contradictions (slice 47) + the GROK-74 remaining-findings sweep: the Hide nothing-else-moves rule and the Hide button's hidden-until-reveal rule are behaviour-tested on both surfaces, the shipped popup restore is driven in the browser against a second vault arriving mid-write, Forget on an empty area is DOM-tested, and the surfaces' core-module imports carry a pinned cache key (slice 48) + an atomic add-entry fix: an entry add whose storage write fails no longer stays in memory to be sealed by the next write (slice 49) + a write-after-lock fix: a lock landing inside a write's sealing await refuses the write on a lock epoch, for every mutating method (slice 50) + the GROK-76 + GROK-78 fix sweep: per-function idle-arming pins, the Confirm armed-id pin on both surfaces, the review page hiding a stale custom-review error for every sample kind, both-method blank-recipient assertions, the shipped sign-data sample warning pins, and the sample-first paste mediation browser test (slice 51) + persistent-storage mid-queue coherence: an external change adopted mid-queue no longer diverges the adapter cache from the storage area (slice 52) + a drain-reconcile race fix: a write queued while the slice-52 reconcile read is in flight is no longer clobbered by it (slice 53) + the GROK-79 fix sweep: the popup hides a stale custom-review error when a sample is shown and clears the reviewed-only note on a refused paste, the popup custom-review browser test approves a sample before pasting and re-renders the log, the slice-43 test asserts no shares at all for an unshown transaction, a presentation lists its NightPass contract only when the request names one, and a usage hint lists the methods it names or says none are shown (slice 54) + the GROK-80 fix sweep: concurrent vault mutations are refused instead of last-writer-wins, the popup's flush-failure locks are vault-guarded and an external drop mid-write keeps its honest status, the failed-write adapter reset and the popup Forget re-entry guard are behaviour-tested, and this README gains the missing slice-50/51 sections with a derived Status-line pin (slice 55) + a refresh-reconcile race fix: an external change or a queued write arriving during a refresh() read is no longer clobbered by the refresh adopting its pre-change snapshot (slice 56) + the GROK-81 fix sweep: a refused paste on the review page hides the earlier reviewed-only note, Create-alone arming and the popup's Open arming are exercised by DOM steps on both surfaces, and this Status line's slice-51 entry is corrected from the popup to the review page (slice 57) + an initial-load race fix: the chrome-storage adapter registers its change listener before its first read and re-reads when a change arrives during the load, so an external commit or Forget in that window is no longer lost to a stale snapshot (slice 58) + a backup-restore race fix: concurrent imports into the same empty storage are serialised on a per-storage chain, so the second is refused instead of silently overwriting the first (slice 59) + the GROK-82 fix sweep: the slice-52 drain reconcile's three unpinned branches are behaviour-tested — the drain itself serves the external value before any flush rollback, `queued` moves with the reconcile so a later no-op write pushes no stale echo, and a failed reconcile read keeps the landed state (slice 60) + a vault-create race fix: concurrent creates on one storage, and a create racing a backup import, are serialised on one shared per-storage slot-claim chain, so the second claim is refused instead of silently overwriting the first (slice 61) + a stale-open fix: an open whose storage is replaced during its awaited unlock is refused instead of handing out the old vault, whose first write would have destroyed the replacement (slice 62) + a stale-write fix: a vault whose storage is replaced or forgotten by another surface after it was opened is refused at its next write instead of sealing its stale entries over the replacement (slice 63) + a flush-settle fix: the chrome-storage adapter's flush() now loops until the queue generation settles, so a write queued while a flush was awaiting is awaited by it too and its failure rejects the flush instead of being reported as persisted (slice 64) + a lock-epoch recheck fix: the vault core's persist() re-checks the lock epoch after its baseline re-read, immediately before the write, so a lock landing during that read refuses the write instead of sealing the change into storage after the key was dropped (slice 65) + an async-storage await fix: createVault's slot-claim read and persist()'s write are now awaited, so a promise-returning storage is judged on its value rather than its Promise and a seal only resolves once its write has landed (slice 66) + a lock-during-write rollback fix: persist() re-checks the lock epoch after its write lands and writes the baseline blob back when a lock landed during the write, so the lock wins over an in-flight seal for every mutating method (slice 67) + a post-write re-read fix: persist() re-reads the storage after its write lands and refuses when a replacement landed during the write's resolution, so a mutation no longer fulfills over a vault it no longer holds (slice 68) + a rollback-recheck fix: persist()'s lock-during-write rollback re-reads the storage immediately before writing the baseline back, so a replacement that landed during the rollback's own verification read is left intact instead of being clobbered by the rollback (slice 69) + a post-write re-read fix: persist()'s slice-68 post-write check is confirmed by a second read immediately before the change commits, so a replacement that landed during the first read's resolution refuses the mutation instead of silently diverging memory from storage (slice 70) + a final-read lock fix: persist() re-checks the lock epoch after its final post-write confirmation read and rolls the write back when a lock landed during that read, so a lock at any point in the seal wins instead of the change staying sealed after the key was dropped (slice 71) + an open confirmation re-read fix: openVault re-reads immediately before handing the vault out, so a replacement landing during its confirmation read's resolution refuses the open instead of resurrecting the replaced vault in memory (slice 72) + a baseline re-read fix: persist()'s slice-63 baseline check is confirmed by a second read immediately before the write, so a replacement that landed during the first read's resolution refuses the mutation instead of being sealed over by the stale vault's write (slice 73) + a backup-restore re-read fix: the import's emptiness check is confirmed by a second read immediately before its write and its write is confirmed by a double read after it lands, so a replacement landing during either resolution refuses the restore instead of being overwritten by it or silently replacing it (slice 74) + a backup-export re-read fix: the export's read is confirmed by a double re-read immediately before the backup is handed out, so a replacement landing during any of its reads' resolutions refuses the export instead of handing out a stale backup of a vault that no longer exists (slice 75) + a refresh queue-settle fix: the chrome-storage adapter's refresh() settles its whole write queue before capturing the generation its read is judged against, so a write queued during its settle await is no longer invisible to that generation (slice 76) + a popup export-refresh fix: the popup's Export now re-reads the storage area before exporting, like Create / Open / Restore / Forget, so a replacement whose change event this window missed is the vault backed up, not the stale cached one (slice 77) + a missing-sections doc sweep: the README sections and Status entries that slices 68, 72 and 76 shipped without are restored from their board rows and code comments, and the boundary guard now requires the documented slices from 47 on to be contiguous, so an undocumented slice fails the suite instead of waiting for a later sweep (slice 78) + an echo-transfer fix: a failed storage operation's expected-echo entry now transfers to a still-queued duplicate operation carrying the same value, instead of being dropped while that duplicate's set still fires the echo the entry was counting (slice 79) + a failure-recompute fix: the adapter's failure path now recomputes every still-queued operation's expected echo against what the area will actually hold when it runs, so a rewrite of the persisted value queued behind a failed clear loses the entry whose echo never fires, instead of leaving it to swallow another window's genuine change back to that value (slice 80) + a failure-accounting pin sweep: slice 80's double-failure recomputation, its transfer to a queued clear, and a fresh write of the same value after a failed write's rollback are behaviour-tested instead of resting on the code comment alone (slice 81) + a vault-core pin sweep: the slot-claim chain's no-poison rule on both the create and import sides, the lock rollbacks' already-replaced guard on the slice-67 and slice-71 paths, and export's refusal of a corrupted stored blob are behaviour-tested instead of resting on their code comments alone (slice 82) + an adapter pin sweep: the slice-80 failure recomputation's gain case for a queued clear and its lose case for a clear behind a failed write, and refresh()'s settle-failure throw-and-rollback, are behaviour-tested instead of resting on their code comments alone (slice 83) + a review-core pin sweep: the nine simple read reviews — connection status, configuration, both address reads, both balance reads, both DUST reads and transaction history — are behaviour-tested method by method, exact shares, keeps-private and warnings and their low/medium risk, instead of resting on the surface test and the per-finding tests alone (slice 84) + a review-core pin sweep, part 2: the remaining reviewers' shown cases — connect, hintUsage (named and unnamed), both balance reviews, submit, the proving provider, and the fully-shown transfer, intent, signature and presentation reviews — are behaviour-tested method by method, exact shares, proves, keeps-private, warnings and risk, instead of resting on fragment assertions alone (slice 85) + a mediator pin sweep: only the exact string "approve" from the decider forwards (every other return — "yes", "APPROVE", a truthy value, nothing at all — rejects), the three error log entries (decider throws, wallet throws, request fails before review) record their full fields and the failure text, the blocked and forwarded entries record the review's method, origin, network and risk in full, and the wallet stub's recorded call and canned result are pinned, instead of resting on fragment assertions alone (slice 86) + a samples pin sweep: the seven fixed sample requests every surface and suite drives are pinned field by field — ids, labels, methods, origins, networks and params — including the fresh-vs-replayed pair sharing one challenge string and differing only in freshness, the origin-mismatch presentation's distinct challenge, and mainnet appearing only on the must-be-blocked submit sample, instead of resting on the schematic-only scan and the surfaces' wiring checks alone (slice 87) + a backup-validation pin sweep: parseSealedBackup's refusal branches are pinned one by one — non-string and whitespace-only input, JSON scalars, non-integer / negative / over-cap / string-typed iteration counts, a non-string salt, and empty or mistyped sealed parts — its canonical form is pinned (the six fields in the core's order, extras inside the sealed parts dropped, whatever order the input used), export and import treat an undefined read as an empty storage, and the Web Storage adapter's custom key, per-method backend refusals, bad-key refusals, void write and live pass-through read are pinned, instead of resting on the earlier tests' few examples alone (slice 88) + a payload-shape validation on open: the vault core validates the decrypted payload's shape before trusting it, so a decryptable payload that is not a payload this core sealed is refused as corrupted instead of dying on a raw TypeError, opening with malformed entries, or silently collapsing duplicate entry ids (slice 89) + an exact entry-shape validation on open: an entry carrying a field this core never writes, or missing one it always writes, is refused as corrupted instead of being handed out and re-sealed verbatim forever (slice 90) + an exact blob-shape validation on open: the stored blob carries exactly the six fields this core writes, each sealed part exactly { iv, data }, and the payload object exactly { entries } — a foreign field at any of those layers is refused instead of being silently accepted at open and dropped at the next persist (slice 91) + a review-core strictness pin sweep: a presentation's freshness and origin-match count only the boolean true — a truthy stand-in ("true", 1, an object) still warns at reject level — and the testnet check folds the network's case on both the risk path and the blocked-warning path, so a cased testnet is never blocked or blamed by mistake (slice 92) + an entry-argument validation fix: addEntry and updateEntry refuse a non-object argument and any field outside the four entry fields with the vault's own errors, instead of dying on a raw TypeError or silently dropping a caller-supplied id (slice 93) + a method-strictness fix in the review core: a method counts only as the exact string — a non-string method no longer coerces through the reviewer lookup into a known method, and takes the unknown-method path, blocked, under its string label (slice 94) + a network-strictness fix in the review core: a network counts only as the exact string — a non-string network no longer coerces through String() into a labelled testnet, and is blocked, named by its JSON shape in the warning (slice 95) + a rendered-header network-strictness fix in the review core: formatReview's header names a non-string network by its JSON shape through the shared networkLabel helper, instead of printing it through template coercion as a genuine testnet (slice 96) + an origin-normalisation fix in the review core: normalizeOrigin returns the trimmed origin it judged, instead of the raw padded string, so the header, the mediation log and the presentation binding all carry the same canonical origin (slice 97) + a shown-detail normalisation fix in the review core: every detail a review lists as shown — recipient, amount, message, transaction, claim and contract — is displayed trimmed, the value that was judged, instead of the raw padded string (slice 98) + a method-list normalisation fix in the review core: a usage hint's method names are displayed trimmed, the values that were judged, instead of the raw padded strings (slice 99) + a method-label strictness fix in the review core: a non-string method on the unknown-method path is named by its JSON shape instead of its String() coercion, so a malformed method can no longer read as a genuine connector call in the header or the warning (slice 100) + a mediation error-log method-label fix: the mediator's pre-review error log names the method through the review core's methodLabel instead of String() coercion, so a malformed method can no longer read as a genuine connect in the mediator's own record (slice 101) + a review-page network-label fix: the page's header and mediation log name the network through the review core's networkLabel instead of raw template coercion, so a blocked non-string network can no longer display as a genuine testnet name (slice 102) + popup header and log parity: the extension popup renders the same identifying header (method / origin / network) as the review page and its mediation log names method, origin and network the same way (slice 103) + an unserializable-value label fix in the review core: a network or method JSON cannot serialize (BigInt, circular, symbol, function) is named by an (unserializable type) tag instead of throwing inside the review, so a malformed request still gets its blocked review (slice 104) + backup storage-argument validation: the backup module's export and import entry points refuse a missing or malformed storage up front with the vault core's adapter error instead of dying on raw TypeErrors, import still parsing the backup text first so a bad backup reports its own error (slice 105) + a blank-passphrase refusal: an all-whitespace passphrase is refused at create, open and change, while a passphrase with content keeps its surrounding spaces for key derivation (slice 106) + blank entry fields and stored-origin normalisation: a whitespace-only label or secret is refused at add, update and open, and entry origins are stored trimmed with blank stored as null (slice 107) + stored-origin normalisation on open: entries handed out on unlock are normalised through the same stored-origin rule, so a blob sealed before slice 107 no longer hands out a padded origin or a whitespace string instead of null (slice 108) + a missing-sections doc sweep restoring the slice 101–108 sections and Status entries from their board rows (slice 109) + a blank storage-adapter key refusal: both storage adapters refuse a whitespace-only key instead of storing the vault under a key no surface names (slice 110) + a blank entry-id refusal on open: a whitespace-only entry id is refused as corrupted instead of opening under a blank id no surface names (slice 111) + an internal-entry-point hand-out fix: createVault and openVault hand out a copy of the built vault without the internal sealNew / unlockWith entry points, so a holder of an open vault can no longer swap its in-memory contents for another vault's entries (slice 112) + a storage-adapter clear validation: the vault core's adapter check now tests the clear member its own error always named, so a clear-less adapter is refused up front at create, open and backup export/import instead of sealing fine and dying on a raw TypeError at Forget (slice 113) + a mediation-log deep-freeze fix: log entries are frozen all the way down, so a nested network value recorded on an entry can no longer be rewritten by a holder of the log (slice 114) + a wallet-stub calls hand-out fix: the simulated wallet's recorded calls are handed out as a frozen copy of frozen entries, so a holder can no longer push a forged call into the stub's record or rewrite a recorded call's method (slice 115) + a shared-constants freeze fix: the review core's TESTNETS gate list and reviewed-method list are frozen and the fixed sample set is frozen all the way down, so a holder of the import can no longer push "mainnet" into the gate list to unblock a mainnet submission or rewrite a sample in place to soften the case it exercises (slice 116) + a review-network snapshot fix: the review record snapshots the network value at review time instead of holding the caller's by reference, so mutating a request's network in place after its review can no longer rewrite the issued review's header (slice 117) + a mediation-record snapshot fix: the wallet stub's recorded call and the mediator's log entry now snapshot the network value before freezing it, instead of holding — and freezing — the caller's own value on the stub's direct path and the returned review's own value in the log (slice 118) + a mediation-record cycle pin sweep: slice 118's "cycles copied as cycles pointing at the copy" claim is behaviour-tested on both mediation records — the stub's recorded call and the mediator's log entry each snapshot a cyclic network as a cycle pointing at their own copy, the caller's value is never frozen, and two records of one shared value mutated between calls each keep the value as it stood at their own record time (slice 119) + a storage-adapter write-validation fix: both vault storage adapters refuse a non-string or blank write instead of letting the backend coerce it into the vault slot and destroy the sealed blob with no error (slice 120) + a backup exact-shape fix: the backup parser now refuses a backup carrying fields a sealed blob does not — at the top level or inside a sealed part — instead of silently dropping them in its canonical rebuild before the core's own validation could see them (slice 121) + a chrome-storage slot-shape fix: every read path of the popup's storage adapter now refuses a present non-string slot value with the adapter's own error instead of coercing it to "no vault", and a change event carrying one is never adopted as a removal (slice 122) + a memory-storage write-shape fix: the memory adapter's write refuses a non-string or blank value instead of silently replacing the sealed blob or erasing the vault record with no error, the slice-120 defect in the one adapter it did not reach (slice 123) + a wallet-stub request-shape fix: the simulated wallet’s handle() refuses a request it cannot name — a non-object request, or a method that is missing, blank or not a string — with its own error and records nothing for it, instead of dying on a raw TypeError or recording a methodless call and answering for it (slice 124) + a mediator forwarded-flag fix: the mediation log now claims a request was forwarded only once the wallet has actually handled it, so a wallet refusal is logged as not forwarded with its error instead of contradicting the wallet's own record (slice 125) + a wallet-stub method-normalisation fix: the simulated wallet records and answers the trimmed method it judged, instead of the raw padded string its non-blank check had discarded (slice 126) + a wallet-stub origin-normalisation fix: the simulated wallet records the origin it judged — the trimmed string the review core counts, or no origin for a blank, missing or non-string one — instead of the raw value it was handed, so its record agrees with the mediation log (slice 127) + a method-label trim fix in the review core: an unknown string method is named trimmed — the name that counted — in the review header, the unknown-method warning and the mediation log, instead of the raw padded string every other shown string had already stopped carrying (slice 128) + a chrome-storage blank-slot fix: every read path of the popup's storage adapter now refuses a present blank-string slot value with the adapter's own error instead of adopting it as the vault, and a change event carrying one is never adopted as the vault or as a removal (slice 129) + a web-storage read-shape fix: the review page's storage adapter now refuses a present non-string or blank slot value on read with its own error instead of serving it as the sealed blob, the slice-122/129 defect in the one adapter they did not reach (slice 130) + a chrome-storage change-entry shape fix: the popup adapter's change listener now judges the change entry's own shape — an entry that is not a change object is a foreign event, never adopted and never reported as a removal, instead of having its missing newValue coerced to the removal null while the slot still held the vault (slice 131) + a chrome-storage get-result shape fix: every read path of the popup's storage adapter now refuses a storage result that is not a slot record with the adapter's own error instead of adopting it as "no vault" while the slot still held the vault (slice 132) + a chrome-storage change-entry record fix: the popup adapter's change listener now treats an array change entry as a foreign event like any other non-object entry, never adopted and never reported as a removal, instead of having its missing newValue coerced to the removal null while the slot still held the vault (slice 133) + a chrome-storage foreign-entry pin sweep: the slice-131/133 foreign-entry branch's load-window path (a foreign entry arriving during the initial load only marks the load dirty — the surface is not notified, the load re-reads and adopts the area's true value) and its mid-queue path (never adopted, never reported as a removal, a nullish entry reported as undefined rather than the removal null, and the queued write still lands and is served after the drain) are behaviour-tested instead of resting on the code comments alone (slice 134) + a chrome-storage change-area fix: the popup adapter's change listener now judges the event's storage-area name — the popup subscribes to the global onChanged, which fires for every area, so a change to the same key in a different area (sync, session, managed) is not this vault's event at all and is never adopted, never reported as a removal, and never consumes an own echo, instead of replacing or nulling the cache while the local slot still held the vault (slice 135) + a chrome-storage change-record fix: the popup adapter's change listener now judges the changes argument's own shape — an event whose changes is not a key→change record is a foreign event, never adopted and never reported as a removal, treated as mid-queue so the next refresh re-reads the slot and marking the initial load dirty in the load window, instead of being dropped in silence while the cache kept serving a superseded blob the slot no longer held (slice 136) + a chrome-storage change-area-name fix: the popup adapter's change listener now judges the event's area argument's shape — an area argument that is not a non-blank string name (a number, an array, an object, a boolean, a blank string) cannot be confirmed as this adapter's area, so the event is a foreign event, never adopted and never reported as a removal, treated as mid-queue so the next refresh re-reads the slot and marking the initial load dirty in the load window, instead of being judged as this area's event while the slot's true state was never established (slice 137) + a chrome-storage foreign-event mid-queue pin sweep: the mid-queue paths of the slice-136 and slice-137 foreign branches — a non-record changes event and a malformed-area event arriving while this instance's own write is still in flight are never adopted and never reported as a removal, the surface is told with the value that arrived, the queued write still lands and is served after the drain, and the drain reconcile re-reads the slot exactly once — are behaviour-tested instead of resting on the code comments alone (slice 138) + a chrome-storage foreign-area mid-queue pin: the slice-135 branch's remaining path — a change event naming a different storage area arriving while this instance's own write is still in flight is ignored entirely, never adopted, never reported as a removal, never surfaced and never marking the queue mid-queue, so the drain performs no reconcile re-read for it while the queued write still lands and is served after the drain — is behaviour-tested instead of resting on the code comment alone (slice 139) + a pin that a change event carrying a foreign value (a non-string or a blank string) arriving mid-queue is treated as mid-queue — never adopted, never a removal, the surface told with the value that arrived, and the drain reconcile re-reading the slot exactly once while the queued write still lands (slice 140) + a chrome-storage stale-value mid-queue pin: an event arriving while this instance's own write is still in flight carrying the superseded value the slot held before that write — equal to what the adapter last persisted, though the write-through cache already serves the queued write — is a genuine external change, never adopted, the surface told with the value that arrived, treated as mid-queue so the drain reconcile re-reads the slot exactly once while the queued write still lands, instead of being dropped as a no-change event (slice 141).** Nothing here connects to
a wallet, a network, or a real site. Every sample request is
schematic sample data. Networks named are Preview / Preprod (testnets).

## What the core does

`src/review.mjs` reviews one request shaped like a DApp Connector
**4.1.0** call — the real 4.1.0 method names only (`connect`,
`hintUsage`, connection/configuration reads, address, balance, DUST
and history reads, `balanceUnsealedTransaction`,
`balanceSealedTransaction`, `makeTransfer`, `makeIntent`, `signData`,
`getProvingProvider`, `submitTransaction`), plus the one invented
`presentCredential` — and returns, in plain terms:

- **Shares** — what the site learns if the user approves
- **Proves** — what is proven without revealing the underlying data
- **Keeps private** — what never leaves the user's side
- **Warnings** and a **risk level** (`low` / `medium` / `high` /
  `blocked`)

The default action is always **reject**: the review informs the
user's decision, it never approves anything itself. A request naming
any network other than the labelled testnets (Preview / Preprod) is
blocked outright, as is any method outside the reviewed surface.

## The honesty boundary — read this before quoting Moonshroud

- **Moonshroud reviews only requests that arrive through the wallet
  connection** (`window.midnight`). It cannot see — and never claims
  to stop — what a user types, pastes or uploads into a page
  directly, or what a site's own scripts read from their own page.
- **The connector carries no origin field and has no
  credential-presentation method.** Origin binding and the
  `presentCredential` review are **invented** surface (marked
  `invented` in every review that uses them), filling the leftover
  part of HERMES-2 gap 1.
- **A presentation hides the credential, not the contract.** The
  NightPass contract address and the answered challenge are public
  once presented; the review says so.
- **`signData` signs with the unshielded key** — the signature is
  linkable to the user's unshielded address, and the review warns
  about exactly that.
- **The local vault is a local security claim, not on-chain
  privacy.** The two surfaces persist differently. The review
  page persists the sealed blob only on explicit opt-in:
  since slice 11 the review page can persist the sealed blob
  on this device on explicit opt-in (ciphertext only — see the
  slice-11 section), and otherwise it runs on the in-memory
  adapter. The popup persists by default:
  since slice 17 the popup persists the sealed blob by default
  in the extension's own storage area under the manifest's
  single `storage` permission (ciphertext only — see the
  slice-17 section), and the in-memory adapter is only its
  fallback when the extension storage area is unavailable. No
  saved sign-ins, no browsing data, no real credentials anywhere
  in this app — invented sample entries only. A wallet address,
  signature or seed is never a vault key (issue #114).

## Run it

```sh
cd apps/moonshroud
npm test   # node --test, no dependencies
```

`src/samples.mjs` holds the fixed simulated requests the tests and
the review-screen UI exercise: a connect, a clean
over-21 presentation, the same presentation with a replayed
challenge and with a mismatched origin, a sample testnet transfer, a
non-testnet submission (blocked), and a data signature.

## The review-screen simulator UI (slice 2)

`index.html` + `shroud-ui.js` + `shroud.css` render the review
screen over the slice-1 core: one button per sample request, and the
review — risk badge, Shares / Proves / Keeps private / Warnings, and
the Invented surface section whenever a review uses invented
surface — rendered from the same `src/review.mjs` the tests
exercise. The approve / reject buttons are part of the simulation:
they record the decision on screen only. Nothing is signed, proved,
submitted, or sent anywhere, and all rendering is `textContent`-only
so sample data can never inject markup. Open `index.html` in a
browser to use it.

## The extension shell (slice 3)

`extension/` is a loadable Manifest V3 shell (HERMES-10's route:
extension first) whose popup is the review screen over the same
slice-1 core and fixed sample requests. It requests **no permissions,
no host access, no content scripts and no background worker**, stores
nothing, and does **not** intercept `window.midnight` or any real site
request. Since slice 5 the popup's decisions run through the
simulated mediation layer (below): an approval forwards the sample
request to the simulated wallet stub, a rejection forwards nothing.
Load it unpacked from `apps/moonshroud/extension/` in a
Chromium browser to try the shell. Store listing, signing and phone
steps stay owner-only gates.

## The simulated mediation layer (slice 4)

`src/mediate.mjs` models the step after the review: a mediator
between a simulated site and a simulated wallet stub. Every request
is reviewed by the slice-1 core first; only an explicit user approval
forwards it to the stub, a blocked review is never forwarded — not
even if the decision callback approves it — and with no decider at
all everything is rejected, so the review's default-reject holds
end to end. The stub records what it receives and answers with
canned simulated results, and the mediator keeps an in-memory log of
every request, its risk, the decision, and whether it was forwarded.
This is a simulator: no real site, no real wallet, no interception
of `window.midnight` or of any real request, no network.

## The mediation flow in the surfaces (slice 5)

Both user surfaces now run their decisions through the slice-4
mediator instead of only recording them: in the review-screen UI
(`index.html`) and in the extension popup, approving a sample request
forwards it to the simulated wallet stub and shows the stub's canned
simulated answer; rejecting forwards nothing; and a blocked review is
never forwarded, whichever button is pressed. Each surface renders
the mediator's own session log — method, risk, decision, forwarded or
not — in tab or popup memory only: stored nowhere, sent nowhere. The
manifest is unchanged (still no permissions, no host access, no
content scripts, no background worker) and neither surface intercepts
`window.midnight` or any real request.

## The local vault core (slice 6)

Backlog idea #15 also names an encrypted local profile — the vault —
for browsing data, saved sign-ins and private credentials. This slice
is its pure core (`src/vault.mjs`), in the slice-1 pattern: a tested
model first, no surface yet. Everything stored — labels, kinds,
origins and secrets — lives inside one AES-256-GCM ciphertext under a
key derived from the user's passphrase with PBKDF2-HMAC-SHA-256
(WebCrypto); outside the ciphertext the sealed blob carries only the
format version, KDF parameters and the random salt, so the blob
reveals no entry count or content: since slice 12 the payload is
padded to a fixed 4 KiB size bucket before sealing, so the blob's
length shows at most which size bucket the vault falls into. A
wrong passphrase unlocks nothing, a tampered blob is rejected, and
locking drops the key and every decrypted entry from memory.
Persistence goes through a caller-supplied storage adapter; this
slice ships only an in-memory adapter, so nothing here writes to a
disk, a browser storage area, or a network, and the tests use
invented sample entries only — no real credentials.

The vault is a **local security claim, not on-chain privacy**: it
protects data at rest on this device, as strong as the passphrase is.
It is not an audited password manager, and it never sees what a user
types, pastes or uploads into a page directly (the slice-1 boundary).

## The vault surface (slice 7)

*(Slice 7 as built; slice 11 added the opt-in persistent backend
below, and slice 14 corrected this section's "in-memory only"
wording — see those sections.)*

The review page (`index.html`) now carries the vault's first surface
(`vault-ui.js` over the slice-6 core): create a vault with a
passphrase, add entries, lock it, and open it again — all over the
core's **in-memory storage adapter only**, so the sealed blob lives
in the tab's memory and nowhere else, and reloading the tab destroys
it. The entry list renders metadata only (label, kind, origin, from
`listEntries()`); a secret is rendered only after the user clicks
that entry's Reveal button (an explicit `getEntry()` call), and it
is cleared again on lock. The passphrase field is cleared on every
create, open and lock. Rendering is `textContent`-only and there is
no network call anywhere in the surface. Entries in this simulator
are invented samples the user types for the exercise — never a real
credential: this is a model of the surface, not an audited password
manager, and the vault remains a local security claim, not on-chain
privacy.

## The vault surface in the extension popup (slice 8)

*(Slice 8 as built; slice 17 gave the popup persistent storage
and its one permission — see that section. The present-tense
"in-memory only" and "still no permissions" wording below is
the slice-8 state, not the current one.)*

The extension popup now carries the same vault surface
(`extension/popup-vault.js` over the slice-6 core): create a vault
with a passphrase, add entries, lock it, and open it again — all over
the core's **in-memory storage adapter only**, so the sealed blob
lives in the popup's memory and nowhere else, and closing the popup
destroys it. The entry list renders metadata only (label, kind,
origin, from `listEntries()`); a secret is rendered only after the
user clicks that entry's Reveal button (an explicit `getEntry()`
call), and it is cleared again on lock. The passphrase field is
cleared on every create, open and lock. Rendering is
`textContent`-only, there is no network call anywhere in the surface,
and the manifest is unchanged (still no permissions, no host access,
no content scripts, no background worker). Entries in this simulator
are invented samples the user types for the exercise — never a real
credential: this is a model of the surface, not an audited password
manager, and the vault remains a local security claim, not on-chain
privacy.

## The review-core correction (slice 9)

GROK-57's verification sweep (`research/moonshroud-qa.md`) found the
slice-1 core reviewed three method names that are **not** in DApp
Connector 4.1.0 — `balanceTransaction`, `transferTransaction` and
`proveTransaction` — without marking them invented, while the real
4.1.0 names reviewed as unknown and blocked (F1, High). This slice
fixes that and the sweep's two Medium findings against the core:

- The reviewers now use the real 4.1.0 names:
  `balanceUnsealedTransaction` / `balanceSealedTransaction` for
  balancing, `makeTransfer` (and `makeIntent`) for transfers, and
  `getProvingProvider` for proving — whose plain-language disclosure
  summary is marked **invented**, because the wallet sees a
  serialized preimage, not a labelled disclosure list (GROK-31).
  Reviewers for the remaining real read methods are added
  (`getShieldedAddresses`, `getUnshieldedAddress`, `getDustBalance`,
  `getDustAddress`, `getTxHistory`, `getConfiguration`,
  `getConnectionStatus`, `hintUsage`). The old names now review as
  unknown and blocked.
- `connect()` no longer claims to share the wallet's addresses: in
  4.1.0 it hands over none — addresses leave only through the
  `get*Address` calls, each reviewed on its own (F4).
- A method named like an inherited object key (`constructor`,
  `__proto__`, …) reviews as blocked instead of throwing (F2).
- A `presentCredential` with no origin at all is now reject-worthy
  (high), and every review marks the shown origin as the one the
  browser would observe — sample data in this simulator (F3).

Nothing else changes: still simulated, still no wallet, no network,
no storage, and the default action is still always reject.

## The extension + mediation fixes (slice 10)

GROK-58's verification sweep (`research/moonshroud-ext-qa.md`) found
the shell did not actually load the way the slice-3 text said (F1,
High): the popup imported `../src/*.mjs`, outside the extension root,
so loaded unpacked every module 404'd and the popup rendered no
samples, no log and a dead vault. This slice fixes that and the
sweep's remaining findings against the mediation layer:

- The extension package is now **self-contained**: byte-identical
  copies of the app sources live under `extension/src/`, the popup
  imports `./src/*.mjs`, and `scripts/sync-extension-src.mjs`
  refreshes the copies. A test fails if a copy drifts from `src/` or
  any popup import resolves outside `extension/` (F1, F6).
- The mediator snapshots the request at review time (F2): the
  decider and the wallet stub each work on copies of the reviewed
  snapshot, so a mutation during the decider's await cannot change
  what was reviewed or what gets forwarded.
- A throwing decider or wallet stub still leaves a log entry (F3):
  the log records every request, including failed ones, before the
  error propagates.
- The log is read-only from outside (F7): callers get a frozen copy
  of frozen entries and cannot append to or rewrite the record.

Nothing else changes: the manifest is still permissionless, nothing
is intercepted, everything is still simulated, and the default
action is still always reject.

## The persistent vault backend (slice 11)

The vault's "later, separately-claimed decision" from slices 6–8 is
taken here, scoped to the review page: `src/storage.mjs` is a
storage adapter over a Web Storage backend (`window.localStorage`
on the page) that persists **only the sealed blob** — format
version, KDF parameters, salt and AES-256-GCM ciphertext — under
one key (`moonshroud.vault.v1`), so a vault survives a tab reload
on this device. The surface stays in-memory by default; persistence
is an explicit opt-in (the "keep on this device" checkbox, chosen
before Create/Open), the passphrase is never stored, and the page's
Forget button removes the stored blob outright — after that, the
vault is gone unless the user kept their own backup of the blob.

Stated plainly, because persistence changes the threat model:
anyone who can read this browser profile can copy the blob, and
its only protection is the passphrase, exactly as strong as the
passphrase is. The vault remains a **local security claim, not
on-chain privacy**, and not an audited password manager; entries
are still invented samples in this simulator — never type a real
credential into it. The extension popup does **not** persist in
this slice: it stays on the in-memory adapter and the manifest
stays permissionless (no `storage` permission); persisting inside
the extension is a separate later decision.

## Vault browser + validation fixes (slice 12)

GROK-59 found the vault core did not run in a browser at all: it
encoded base64 with Node's `Buffer`, so Create threw on both shipped
surfaces (F1, High). Slice 12 makes the core portable (`btoa`/`atob`,
present in Node ≥24 and browsers), pads the sealed payload to a
4 KiB bucket so ciphertext length shows at most which 4 KiB bucket
the vault falls into, not an entry count (F2),
and runs `updateEntry` through the same field validation as
`addEntry`, origin type included (F3). Regression tests run the
core with `Buffer` deleted, assert equal blob lengths across
0–2 small entries, and refuse the invalid updates GROK-59 sealed.

## Sealed-blob backup and restore (slice 13)

Slice 11's Forget text promised a stored vault "is gone unless the
user kept their own backup of the blob" — but the blob lived inside
local storage with no way to copy it out. Slice 13 is that surface
(`src/backup.mjs` + the review page's backup controls): Export
downloads the **sealed blob only** from the storage the "keep on
this device" checkbox picks (and shows it in the backup box), and
Restore writes a pasted backup back into that storage. A backup
contains no passphrase and no plaintext — labels, origins and
secrets exist only inside its ciphertext — but anyone who holds
both the file and the passphrase has the vault, so a backup is a
secret-bearing file and must be kept like one. Restore **never
overwrites**: importing into a storage that already holds a vault
is refused (forget it first if replacement is intended), malformed
backups are refused before anything is written, and restoring
unlocks nothing — a tampered backup fails later at open time, on
a GCM tag check (verifier or payload), never silently.

## Vault-surface fixes (slice 14)

GROK-60's verification sweep (`research/moonshroud-vault-surface-qa.md`)
checked the slice-7/8 surfaces and found five defects (F1 Medium,
F2–F5 Low); this slice fixes all five, in both surfaces where they
apply:

- **F1** — the page's honesty list still said the surface "runs on
  an in-memory adapter only: no real storage backend", stale since
  slice 11. It now says in-memory **by default**, with the explicit
  opt-in keeping the sealed blob (ciphertext only) in local storage.
- **F2** — the passphrase field is now cleared in a `finally` block
  of create/open, so it clears on every attempt, not only success.
- **F3** — a failed add now clears any revealed secret and the typed
  secret field, matching the successful-add behaviour.
- **F4** — create/open lock the previously unlocked vault before
  the new one takes its place, so its key and decrypted entries do
  not linger until garbage collection.
- **F5** — the Web Storage backend is created lazily inside a try;
  when the browser denies site storage the opt-in is unticked and
  disabled with a plain-text note, and the in-memory default keeps
  working instead of the whole surface dying at module load.

F6 (the surface tests are static, so none of this was caught) is
answered partially: slice 14 adds static regression assertions for
each fix's shape; DOM-driving tests remain an open gap **(until
slice 23)**, stated honestly.

## Sealed-blob backup in the extension popup (slice 15)

Slice 13 gave the review page a backup surface; the popup vault had
none, and its blob lived in popup memory only **(until slice 17)** —
closing the popup destroyed the vault with no way to keep it. Slice 15 brings the same
surface to the popup (`extension/popup-vault.js` over the bundled
`extension/src/backup.mjs`, kept byte-identical to `src/backup.mjs`
by the sync script and the drift test): Export shows the **sealed
blob only** in the popup's backup box for the user to copy out
before closing the popup, and Restore writes a pasted backup back
into popup memory **(at slice 15; since slice 17 the popup's storage
is the persistent extension storage area — see the slice-17
section)**. The slice-13 rules hold unchanged: a backup
contains no passphrase and no plaintext, restore **never
overwrites** a vault already in memory and unlocks nothing, and a
tampered backup fails at open on a GCM tag check (verifier or payload). The
manifest was unchanged at slice 15 — no permissions, no storage backend,
no network **(until slice 17, which took the `storage` permission
for popup persistence and nothing else)**: a backup leaves the popup only as text the user copies
themselves.

## Mediation and review fixes (slice 16)

GROK-61's verification sweep (`research/moonshroud-fixes-qa.md`)
left five Low findings on slices 9–10; slice 16 applies its fix list
as written:

- **F1** — a blank or whitespace origin is no origin at all:
  `normalizeOrigin` treats a non-string or blank origin as absent in
  the review core, so an empty-origin `presentCredential` reviews
  **high** with the reject warnings instead of low with none.
- **F2** — a request that fails before review (uncloneable,
  non-object, method-less) now records a frozen `decision: "error"`
  entry in the mediator's log before the error is rethrown, so the
  log really does record every request, including failed ones. (This
  also resolves GROK-59's F6, the same defect seen from the vault
  sweep.)
- **F3** — the extension drift test derives the bundled set with
  `readdir` and asserts it equals the transitive closure of the
  modules the popup imports; a new or stale bundled file fails the
  test instead of passing unguarded.
- **F4** — the decider receives a copy of the review and the wallet
  a copy of the reviewed snapshot, so neither can rewrite what the
  caller gets back or what was forwarded — the "each work on copies"
  wording is now literally true.
- **F5** — tests cover all of the above: the blank-origin
  presentation, the pre-review failure log entry, a decider that
  mutates its review, and a wallet that mutates the request it
  receives.

## Persistent vault storage in the extension popup (slice 17)

The decision the next-slices list carried since slice 8 is taken
here, as its own claim: the popup vault now persists. The manifest
requests its **first and only permission — `storage`** — and nothing
else (still no host access, no content scripts, no background
worker, no network). `src/chrome-storage.mjs` is a write-through
cache adapter over the extension storage area: the sealed blob is
loaded once at popup start, the synchronous vault core reads and
writes the cache, every write is queued to the storage area in
order, and `flush()` surfaces a storage failure instead of letting
the surface claim persistence that did not land. The popup gains a
**Forget** control that removes the stored blob for good.

What persists is the **sealed blob only** — format version, KDF
parameters, salt, AES-256-GCM ciphertext — under the same key as
slice 11 (`moonshroud.vault.v1`). Anyone who can read this browser
profile's extension storage can copy the blob; its only protection
is the passphrase, exactly as strong as the passphrase is. The
slice-15 backup remains the user's copy outside the profile. If the
extension storage area is unavailable, the popup falls back to the
in-memory adapter and says so on screen — in that mode closing the
popup still destroys the vault, exactly as slices 8–16 behaved.

## Vault byte-padding + backup storage fixes (slice 18)

GROK-62 swept slices 11–12 and found five defects; this slice fixes
all five, and its brief's findings are marked RESOLVED there:

- **F1 (Medium)** — the 4 KiB bucket was measured in UTF-8 bytes but
  padded in UTF-16 code units (`padEnd`), so any non-ASCII entry
  overshot the bucket and the sealed length tracked content size
  again. `encryptPaddedJson` now encodes first and pads the byte
  array with ASCII spaces to the bucket; a regression test seals
  ASCII and non-ASCII secrets of equal byte count and asserts one
  identical bucket length.
- **F2** — the backup buttons re-picked the page's storage, rebinding
  `activeStorage`, so Lock / Forget afterwards described (and Forget
  acted on) a storage the open vault did not live in. The buttons now
  use their own `backupStorage()` choice; `activeStorage` is set only
  by Create / Open. (One guard assertion in `tests/vault-ui.test.mjs`
  flipped from the `pickStorage()` shape to the `backupStorage()`
  shape — stated here, as slice 14 stated its flip.)
- **F3** — the slice-12 README sentence now states the bucket bound
  exactly ("at most which 4 KiB bucket"), not "cannot track entry
  count".
- **F4** — stale present-tense comments in `src/vault.mjs` and
  `src/storage.mjs` (in-memory only / manifest permissionless) are
  marked as the slice history they are; slices 11 and 17 shipped the
  real backends.
- **F5** — tests for F1 and F2 above.

## Vault part-binding + header validation (slice 19)

GROK-59's two remaining vault findings — left open by every slice
since, and named as still open in GROK-62's brief — are fixed here,
under a new sealed-blob **format version 2**:

- **F4** — the verifier and payload were separate GCM ciphertexts
  bound to nothing, so parts could be spliced. The verifier is now
  sealed with the canonical header fields (version, KDF, iterations,
  salt) as AES-GCM additional data, and the payload with those
  fields plus the exact verifier ciphertext — a verifier or payload
  from another vault, or from under a different header, fails the
  tag check and opens nothing. Honest remainder: replacing the
  payload with an older payload from the SAME vault (same header,
  same verifier) still opens, because that is a rollback to an
  earlier genuine state — stopping it needs a backend-side counter
  no sealed blob can keep for itself, and no claim here says
  otherwise.
- **F5** — the header is validated before any key is derived:
  non-JSON storage, a string or zero or absurd iteration count, a
  salt that is not 16 bytes of base64, and malformed verifier /
  payload parts all fail as the vault's own "unsupported vault
  format" — never a raw `SyntaxError` / `DOMException`, never a
  silently accepted field. The iteration check is a ceiling
  (10,000,000) against a crafted blob stalling the unlock; no
  minimum is enforced on open, and the create default stays
  210,000.

Format version 1 blobs are **not** opened by this slice — they fail
as "unsupported vault format", and a v1 backup is refused at import
the same way. The vault holds only entries the user typed into a
simulator demo, so the migration is Forget + create again; no
silent fallback decryption of unbound v1 parts is offered, because
that fallback would keep the F4 splice open. (One guard assertion
in `tests/backup.test.mjs` flipped from `version: 2` to
`version: 3` as the refused future version, with v1 now asserted
refused too — stated here, as slices 14 and 18 stated their flips.)
The storage keys (`moonshroud.vault.v1`) name where the blob lives,
not its format, and are unchanged.

## Backup + storage-messaging fixes (slice 20)

GROK-63's verification sweep (`research/moonshroud-backup-qa.md`)
checked slices 13–14 and found six Low defects (F1–F6); this slice
fixes all six:

- **F1** — Create / Open on the review page no longer rebind the
  page's storage before the attempt: they compute the candidate with
  `backupStorage()` and assign `activeStorage` only after the call
  succeeds, so a failed attempt can no longer make Lock claim a
  stored blob that does not exist or Forget drop an in-memory vault
  while saying it was untouched. `pickStorage()` is gone.
- **F2** — `parseSealedBackup` now runs the core's own exported
  `validateBlob` over the canonical blob, so restore refuses
  everything open would refuse (a 1-byte salt, a short IV, non-base64
  fields) instead of writing a blob that occupies the slot and can
  never open.
- **F3** — site storage is probed once at load (a denial disables
  the opt-in up front), the denial note is re-attached to later
  statuses while storage is denied, and Forget / Restore say which
  storage they actually acted on.
- **F4** — the tamper wording is exact: a tampered backup fails at
  open on a GCM tag check (verifier or payload) — a payload-only
  edit passes the verifier and fails on the payload's own tag.
- **F5** — the Status line above no longer says the popup stays
  in-memory only; slice 17 gave the popup its own persistent
  storage.
- **F6** — the root GROK-60 guard predicate now counts exactly two
  `finally` clears per surface (the root suite is what CI runs), and
  tests cover F1–F3's shapes: no `pickStorage()` in the page surface,
  the bind-on-success assignment, the load-time probe, and a
  1-byte-salt restore refusal. (Guard flips in this slice, stated
  here as slices 14/18/19 stated theirs: the GROK-63 guard's
  canonical-blob and restore-call assertions follow the new shapes,
  the GROK-60 guard's F2 predicate counts instead of merely matching,
  and the Forget assertions follow `webStorage.clear()` replacing
  `getWebStorage()?.clear()` now that the backend is probed at load.)

## CI for the app suite (slice 21)

Moonshroud was the only app in this repo with no CI workflow — the
gap the Grok QA briefs kept flagging (GROK-60 F6, GROK-63 G1: the
app test that counts the surfaces' `finally` clears is stronger
than the root guard, "but no CI workflow runs the app suite").
`.github/workflows/moonshroud.yml` now runs, on any change to
`apps/moonshroud/`, the Moonshroud root guards, or the workflow
itself: the app suite (`npm test` in `apps/moonshroud/`), the
extension re-sync with a drift failure (the six bundled modules in
`extension/src/` must stay byte-identical to their `src/` sources —
`src/storage.mjs` is page-only and deliberately not bundled), and
the root guard suite. A root guard
(`tests/moonshroud-ci.test.mjs`) pins the workflow's shape so it
cannot silently lose a step. Honest limits: this closes the
"no CI runs the app suite" half of F6 — DOM-driving surface tests
remain an open gap **(until slice 23)**, as GROK-60 stated — and a workflow only runs
when GitHub Actions runs on the account; until then the same three
commands are the local verification, and they are what this
slice's PR reports.

## Popup backup flush rollback + guard fixes (slice 22)

GROK-64's verification sweep (`research/moonshroud-popup-backup-qa.md`)
checked slice 15's popup backup surface as it runs on slice 17's
persistent storage and found three Low defects (F1–F3); this slice
fixes all three, and its brief's findings are marked RESOLVED there:

- **F1** — a restore whose storage write failed reported failure
  while the write-through cache already held the blob: a retry was
  refused as "already holds a vault", Open unlocked it in-session,
  and nothing had persisted. The chrome-storage adapter now tracks
  the last value the storage area actually holds, and a failed
  `flush()` rolls the cache back to it before rethrowing — a write
  that never landed no longer serves from the cache, for restore,
  create, add and Forget alike — and the popup's restore surface
  rolls back explicitly on a flush failure and says the restore
  did not land. (One existing adapter test flipped:
  "flush surfaces a storage failure" used to assert the cache kept
  serving the failed write; it now asserts the rollback — stated
  here, as slices 14/18/19 stated their flips.)
- **F2** — the slice-15 guards drove the cores over memory storage
  only and matched call shapes, so GROK-64's mutations (a restore
  that unlocks; a passphrase reaching the backup box) passed every
  test. The backup flow now also runs end to end through
  `createChromeStorageCache` over a fake area, a failing-area
  restore regression pins F1's behaviour, and wiring assertions pin
  the surface: `restoreBackup` never assigns the surface vault,
  never calls `openVault`/`createVault` and never reads the
  passphrase field, and the backup box is assigned only from
  `exportSealedBackup(storage)` (or cleared). DOM-driving tests
  remain the open GROK-60 F6 gap **(until slice 23)**, stated as before.
- **F3** — the slice-15 section above now marks its memory-only and
  permissionless sentences "(until slice 17)", and the slice-15
  test comment names the slice-17 persistent store and its
  in-memory fallback.

## DOM-driving surface tests (slice 23)

GROK-60's F6 named the gap every later sweep repeated: the surface
tests drove the cores in Node and grep'd the surface source, so no
test drove the DOM — the F2–F5 defects (passphrase left in its field
after a failed open, a revealed secret surviving a failed add, the
surface dying when storage is denied) all shipped behind green
tests. Slice 14 added static regression assertions and stated the
remainder honestly; this slice closes it. `tests/surfaces.browser.mjs`
(Playwright, `npm run test:browser`) serves the real pages with a
plain node http server — the app has no build step — and drives them
in Chromium:

- **Review page:** all seven samples render; the clean over-21
  presentation review shows its invented-surface block; an approval
  is forwarded through the mediator and the rendered log records it;
  the non-testnet submission is never forwarded, even on Approve.
- **Page vault:** create clears the passphrase field; add lists
  metadata only (the secret renders nowhere before Reveal); Reveal
  shows the secret; Lock hides the panel and clears the revealed
  secret; a failed open leaves the passphrase field empty — F2
  asserted at DOM level.
- **Extension popup** (served as a page; extension storage is absent
  there, so the in-memory fallback must be — and is — stated on
  screen): samples mediate, the vault seals / reveals / locks the
  same way, and the exported backup parses as a format-version-2
  sealed blob containing neither the passphrase nor the secret.

Every driven page is also asserted to throw nothing and to make no
request outside its own origin. The Moonshroud CI workflow now runs
these tests after the app suite (slice 21's shape guard extended to
pin the step). Honest limits: the popup is driven as a page, not as
an installed extension — GROK-58/61/62's real unpacked-load probes
remain the extension-load evidence — and a workflow only runs when
GitHub Actions runs on the account; until then `npm run test:browser`
locally is the verification, and it is what this slice's PR reports.

## Cross-instance vault coherence + flush fixes (slice 24)

GROK-65 swept slices 16–17 and found the persistence rules held per
popup instance but not across two of them (F1, Medium): the
write-through cache loaded the storage area once and never
refreshed, so a second open instance could create over the first
one's stored vault, and an instance opened before a Forget still
opened the forgotten vault. This slice fixes all five findings:

- **F1 — instances follow each other.** The chrome-storage adapter
  subscribes to `chrome.storage.onChanged` when the caller passes
  it: an external change to the vault key moves the cache and the
  rollback target to the new value, and the popup locks and drops
  its open vault with a status saying the vault was changed in
  another window. A change carrying the value the cache already
  holds is this instance's own write echoing back and is ignored.
  As a second defence, Create / Open / Restore call the adapter's
  new `refresh()` first, so their never-create-over /
  never-overwrite checks judge the area as it is now even if a
  change event was missed. Still no new permission — `onChanged`
  rides on the existing `storage` permission.
- **F2 — a failed flush leaves no vault ahead of storage.** Create
  flushes before the new vault becomes the popup's vault; if the
  write does not land, the unlocked object is locked and dropped.
  A failed Add flush locks the vault, so the unsaved entry drops
  with the key instead of being persisted by the next write.
- **F3 — the mediator's pre-review log entry is built defensively:**
  a request whose property access itself throws is recorded with
  method `"(unreadable)"` instead of throwing inside the catch and
  escaping the log.
- **F4 — the in-memory fallback is named at load:** the popup's
  load-time status now says extension storage is unavailable and
  the vault would live in popup memory only, before any action.
- **F5 — tests:** two-instance coherence and missed-event refresh
  in `chrome-storage.test.mjs`, the throwing-getter log entry in
  `mediate.test.mjs`, popup wiring pins in `vault-popup.test.mjs`,
  and the load-time fallback asserted at DOM level in
  `tests/surfaces.browser.mjs`.

Honest limits: two instances are still separate in-memory vault
objects — coherence here means the stored blob's stated rules
(never create or restore over a stored vault; Forget removes it
for every instance) now hold across instances, not that open
instances share a live session. The multi-instance behaviour is
verified in Node over a fake storage hub; a real two-popup
unpacked-load probe remains Grok-lane evidence (GROK-68).

## Cache-key refresh (slice 25)

The pages cache-bust their assets with `?v=` keys, and an audit
against git history found four keys had gone stale — the asset
changed in a later slice and the key did not move, so a returning
visitor could be served JS/CSS that no longer matches the page
(the stale-cache class behind the `vault-ui.js?v=4` flag the Grok
backup loop carried across several runs):

- `index.html`: `vault-ui.js` `?v=4` → `?v=6` (the file changed in
  slices 18 and 20 after the key was set in slice 14).
- `extension/popup.html`: `popup-vault.js` `?v=3` → `?v=5` (changed
  in slices 22 and 24 after slice 17), `popup.js` `?v=2` → `?v=3`
  (changed in slice 10 after slice 5), `popup.css` `?v=1` → `?v=2`
  (changed in slice 8 after slice 3).
- `shroud.css?v=2` and `shroud-ui.js?v=2` were audited and are
  correct — each was bumped in the slice that last changed it.

`tests/moonshroud-cache-keys.test.mjs` now pins every `?v=`
reference in both HTML files: any change to one of these assets
must bump its key in the HTML and in that guard's table in the
same PR, or the root suite fails. No behaviour changes in this
slice — the assets themselves are untouched.

## Vault-validation and Forget-messaging fixes (slice 26)

Fixes all five GROK-66 findings (all Low) from the slices 18–20
verification sweep (`research/moonshroud-vault-fixes-qa.md`):

- **F1:** `validateBlob` now refuses what open would refuse. A
  sealed part's `data` must decode to at least 16 bytes (the GCM
  tag it must contain), and every base64 field must be canonical
  (`atob` silently skips whitespace, so a space-split salt used to
  pass). Both cases now fail as "unsupported vault format" at open
  AND at restore — restore no longer writes a blob that opens
  nothing into the vault slot, where it blocked every later
  restore until Forget.
- **F2:** Forget reads the stored blob before clearing it and,
  when storage was empty, says "Nothing was stored on this device,
  so nothing was removed" instead of claiming a removal.
- **F3:** the Status line at the top of this README now names
  slices 18 and 19 — including the format-version-2 break (v1
  vaults and backups refused; migration is Forget + create) — and
  slices 24–26.
- **F4:** a dangling comment fragment left by slice 18's rewrite
  in `src/vault.mjs` is deleted.
- **F5:** regression tests for F1 (open + `parseSealedBackup`) and
  F2 (Forget wiring pins).

`extension/src/vault.mjs` is re-synced byte-identical, and
`vault-ui.js` changed, so its cache key moves `?v=6` → `?v=7` in
`index.html`, the app pin and the root cache-key guard.

## Honesty-boundary persistence-claim correction (slice 27)

The honesty boundary at the top of this README still said the
popup "still persists nothing" — true until slice 16, false since
slice 17 gave the popup persistent vault storage in the extension's
own storage area. The boundary now states both surfaces' current
behaviour (sealed blob only, ciphertext only, explicit opt-in on
the review page; the manifest's single `storage` permission in the
popup). Historical slice sections keep their as-built wording,
each carrying its "(until slice 17)" marker or an italic
as-built note — except the slice-8 section, which carried
neither until slice 35 added its note (GROK-70 F2). A regression
test (`tests/readme-boundary.test.mjs`) pins the boundary claim
against the shipped manifest, so the claim cannot silently go
stale again when a later slice changes storage behaviour.

## CI-guard hardening + popup restore-rollback correction (slice 28)

GROK-67's verification sweep (`research/moonshroud-ci-backup-fixes-qa.md`)
checked slices 21–22 and found five Low defects (F1–F5); this slice
fixes all five, and its brief's findings are marked RESOLVED there:

- **F1:** the popup's restore catch also called `storage.clear()` +
  a second flush after a failed restore flush — redundant with the
  adapter's rollback, and since slice 24 the persisted value can be
  another window's vault, so the unconditional clear could remove
  THAT vault. The catch now relies on the adapter's rollback alone
  and keeps the "did not land" status.
- **F2:** the CI shape guard matched text, not structure. It now
  pins each trigger's `paths` block separately, pins the app and
  browser steps as blocks with their `working-directory`, and
  forbids `continue-on-error`, `|| true` and a job-level `if:`; the
  workflow's drift step also fails on untracked extension copies
  (`git status --porcelain`), which `git diff` cannot see.
- **F3:** the popup wiring guards now also forbid `open(`/`create(`
  calls inside `restoreBackup` and any `backupText.value +=`
  (GROK-67's G1b/G2b mutations), and the browser popup test re-fills
  the passphrase field before Export so the "passphrase is never in
  a backup" check can actually fail.
- **F4:** the slice-14, slice-21 and slice-22 sections above now
  mark their DOM-test gap sentences "(until slice 23)", and the
  slice-21 section states the drift check covers the six bundled
  modules (`src/storage.mjs` is page-only).
- **F5:** a new DOM browser test drives the popup's restore-failure
  branch itself, over an injected `chrome.storage.local` whose
  `set` rejects (a simulated quota error): the restore says it did
  not land, the storage area stays empty, Open finds no vault, and
  a retry lands and opens.

No cache keys move in this slice: no surface script changed except
`extension/popup-vault.js`. That script is in fact cache-keyed
(`popup-vault.js?v=5` when this slice merged), and slice 28
changed it without a bump — the missed bump GROK-69 F1 recorded,
covered by slice 29's move to `?v=6` and noted in the root
cache-key guard since slice 31. (Corrected in slice 35,
GROK-70 F4: this sentence originally claimed the extension
loads the script unversioned, which was false.)

## Change-passphrase surface (slice 29)

The vault core has re-sealed a vault under a new passphrase since
slice 6 (`changePassphrase`: fresh salt, same entries, old
passphrase stops opening it), but no surface exposed it — changing
a passphrase meant Forget + recreate + re-add every entry. Both
surfaces now wire it:

- **Review page:** a new-passphrase field and Change button appear
  only while the vault is unlocked (they follow the Lock button's
  visibility), and the field is cleared on every change attempt,
  on lock and on forget.
- **Popup:** the same controls live inside the unlocked-only entry
  panel. After the re-seal the surface flushes like every other
  popup mutation; if the flush fails, the change did not land —
  the adapter has rolled its cache back to the stored blob, so the
  surface locks its in-memory copy and says the stored vault still
  opens with the **old** passphrase.

A change is never a recovery path, and both surfaces say so next
to the field: a locked vault cannot change its passphrase, and
there is no way back from a forgotten new passphrase. DOM browser
tests drive the full cycle on both surfaces (create → change →
lock → old passphrase refused → new passphrase opens → entries
intact), and the cache keys moved with the changed scripts
(`vault-ui.js?v=8`, `popup-vault.js?v=6`).

## GROK-68 fix sweep (slice 30)

Fixes GROK-68 F1–F6 (all Low), the verification sweep over slices
23–24:

- **F3:** the chrome-storage adapter recognised its own writes'
  echoes only when the echoed value still equalled the cache, so
  two writes queued back to back (two quick Add clicks) made the
  first write's echo look external — the window locked itself and
  claimed another window had changed the vault. Echoes are now
  recognised against the multiset of this instance's writes not yet
  echoed; a hub test with two back-to-back writes asserts no
  external-change callback, and a later genuinely external write
  still fires it. `extension/src/` re-synced byte-identical.
- **F4:** the popup's external-change status always said "this
  window's copy was locked and dropped", even in a window with no
  vault open. It now branches: locked-and-dropped only when a
  vault was open; otherwise it says the stored vault changed (or
  was removed) in another window and that nothing was locked.
- **F1:** a DOM browser test drives the popup's
  lock-on-external-change end to end — the injected
  `chrome.storage` keeps a real listener list and exposes a change
  trigger: an external change hides the panel, clears the
  passphrase field and names another window; a removal afterwards
  leaves Open finding no vault.
- **F2:** the slice-24 Add-flush wiring guard sliced `addEntry()`
  up to `exportBackup()`, and slice 29's inserted
  `changePassphrase()` masked it — deleting Add's `vault.lock()`
  passed every suite. The guard now ends the slice at the next
  top-level function (verified by mutation: the deletion fails the
  app suite again), and a DOM test drives a failed Add: the vault
  locks and the unsaved entry never lands.
- **F5:** the root CI guard now pins the workflow's step order by
  index (app suite → `npm ci` → Playwright install → browser tests
  → drift check → root guards), not only each step's presence.
- **F6:** a DOM browser test drives a failed open in the popup
  itself and asserts `#pv-passphrase` is cleared — previously
  pinned by text only.

Cache key moved with the changed surface script:
`popup-vault.js?v=7` (popup.html, the app pin and the root guard).

## Entry edit and remove (slice 31)

The vault core has updated and removed entries since slice 6
(`updateEntry` / `removeEntry`, validated exactly like `addEntry`),
but both surfaces could only add, reveal and lock — fixing a typo
meant Forget + recreate + re-add every entry. Both surfaces now
wire edit and remove:

- **Edit:** each entry row gains an Edit control, shown only while
  the vault is unlocked. It opens an edit form filled from an
  explicit `getEntry()` call — label, kind, origin and the secret,
  held the way the add form holds them. Save calls
  `vault.updateEntry`; Cancel abandons the edit. The edit form's
  secret field is cleared on save, on cancel, on lock and on
  forget, and a failed save clears it too, exactly like the add
  form's secret field.
- **Remove:** each row's Remove control is two-step — Remove arms
  a per-entry Confirm remove / Cancel pair, and only Confirm calls
  `vault.removeEntry`. Removal is never one-click, and it cannot
  be undone.
- **Flush semantics (popup):** Edit and Remove flush after the
  core mutation, like Add and change-passphrase. If the flush
  fails, the change did not land — the adapter has rolled its
  cache back to the stored blob — so the popup locks its in-memory
  copy and says the stored vault is unchanged (for a remove, that
  the stored vault still holds the entry). A core validation error
  (an empty label or secret) is not a flush failure: it surfaces
  as the surface's normal error text and the vault stays unlocked,
  mirroring Add. The review page follows its existing
  mutation/error pattern — its storage writes are synchronous, so
  a core error is the failure mode for its in-memory default; with
  the opt-in device storage, a storage write can also throw
  (for example a quota error). (Corrected in slice 38,
  GROK-72 F1: the earlier wording claimed a core error was the
  only failure mode there, which was false for the opt-in
  storage; since slice 38 the core's edit and remove persist
  before committing, so a throwing write leaves the entry
  unchanged in memory and in storage alike.)

DOM browser tests drive the full cycles on both surfaces
(create → add → edit label + secret → lock → reopen → edited
values present; add → remove with confirm → lock → reopen →
entry gone), plus the popup's failed-flush edit and remove: the
vault locks and the stored vault still holds the pre-change
entry. Wiring guards pin each surface's own `vault.lock()` and
flush calls in the slice-30 F2 style, so deleting them fails a
suite. (One guard flip in this slice, stated here as slices
14/18/19/20 stated theirs: the root GROK-60 guard counted exactly
one `vault.getEntry(` call site per surface — Reveal's. Edit is a
second sanctioned call site, inside the Edit button's click
handler in the same shape, so the count is now 2, both
click-gated.) Cache keys moved with the changed surface scripts:
`vault-ui.js?v=9` and `popup-vault.js?v=8` (both HTML files, the
app pins and the root guard).

## Entry filter (slice 32)

With more than a handful of entries, both surfaces made the user
read the whole list to find one. Both surfaces now carry a filter
field inside the unlocked-only entry panel:

- **Metadata only, by construction:** the filter matches against
  exactly what `listEntries()` returns — label, kind and origin,
  case-insensitively — and never calls `getEntry()`. A stored
  secret can therefore never be a filter match (the DOM tests
  prove it: filtering by an entry's own secret shows the
  no-match row), and filtering can never reveal anything.
- **View-only:** filtering changes which rows render, never the
  vault. Clearing the field restores every row; the count line
  (`Showing X of Y entries`) appears only while a filter is
  typed, and a filter with no matches says so and names the way
  back. Locking or forgetting clears the filter field, so a
  reopened vault always starts unfiltered — and the lock →
  reopen DOM cycle shows every entry still present.
- Typing in the filter re-renders the list, which — like every
  re-render on these surfaces — clears any revealed secret and
  any armed remove-confirmation.

DOM browser tests drive the filter on both surfaces (label,
kind and origin matches, the secret-never-matches case, the
count line, and the lock-clears-filter cycle). Wiring guards pin
the matcher's field set and its no-`getEntry` / no-secret rule,
so widening the filter to secrets fails a suite. Cache keys
moved with the changed surface scripts: `vault-ui.js?v=10` and
`popup-vault.js?v=9` (both HTML files, the app pins and the
root guard).

## Passphrase confirmation (slice 33)

Creating a vault and changing its passphrase used to take the
passphrase from a single field. The vault core has no recovery by
design, so one typo at create time sealed the vault under a
passphrase nobody knew — indistinguishable from success until the
first failed open — and a typo in the new passphrase at change
time locked the owner out the same way. Both surfaces now carry a
confirmation field beside each passphrase field:

- **Compared before the core runs:** Create and Change check the
  pair first. On a mismatch they create and change nothing, clear
  both fields, and say exactly that — the vault keeps its current
  passphrase (for Change) or does not exist (for Create). The DOM
  tests prove the aftermath on both surfaces: after a mismatched
  Create, opening with the intended passphrase fails because
  nothing was ever sealed; after a mismatched Change, the current
  passphrase still opens the vault.
- **Open never reads the confirmation fields:** opening proves
  the passphrase against the sealed blob itself, so there is
  nothing to confirm — the fields exist only where a NEW
  passphrase is chosen.
- The confirmation fields are cleared everywhere the fields they
  confirm are cleared: on every create / open / change attempt,
  on lock, on forget, and (in the popup) when another window
  changes the stored vault.

Wiring guards pin the compare-before-core order on both surfaces,
so moving the check after the core call fails a suite. Cache keys
moved with the changed surface scripts: `vault-ui.js?v=11` and
`popup-vault.js?v=10` (both HTML files, the app pins and the root
guard).

## Hide a revealed secret (slice 34)

Revealing an entry put its secret on the screen, and it stayed
there until some unrelated action — locking, adding, editing,
revealing another entry — happened to clear it. There was no way
to simply take it back off the screen. Both surfaces now carry a
**Hide secret** button inside the revealed box itself, so it is
only reachable while a secret is actually showing:

- **Hide does exactly one thing:** it clears the revealed text
  and hides the box (the same `clearRevealed()` every other path
  uses). The vault stays unlocked, the entry list stays rendered,
  no entry changes — and Reveal shows the secret again on the
  next explicit click.
- Nothing about the reveal itself changes: a secret still appears
  only after its own Reveal click, in this tab / popup only, and
  every existing clearing path (lock, forget, add, edit, external
  change in the popup) still clears it too.

DOM tests drive reveal → hide → reveal-again on both surfaces and
assert the vault stays unlocked throughout; wiring guards pin
that Hide is wired straight to `clearRevealed()` and that
`clearRevealed()` neither locks nor re-renders. Cache keys moved
with the changed surface scripts: `vault-ui.js?v=12` and
`popup-vault.js?v=11` (both HTML files, the app pins and the root
guard).

## GROK-70 + GROK-71 fix sweep (slice 35)

Fixes all twelve findings from GROK-70's honesty-boundary + CI
sweep (`research/moonshroud-boundary-ci-fixes-qa.md`, 7 Low) and
GROK-71's change-passphrase sweep
(`research/moonshroud-passphrase-grok68-fixes-qa.md`, 2 Medium +
3 Low). Everything here is still **simulated**: the vault is a
local-vault surface over invented sample entries, storage
failures in the new tests are simulated, and no live
Preview (testnet) run exists or is claimed.

- **Boundary honesty (GROK-70 F1–F3):** the honesty boundary at
  the top of this README no longer says the surfaces run
  "in-memory by default" with the popup doing "the same" as the
  opt-in page. It now states the defaults as built: the review
  page persists only on explicit opt-in, and the popup persists
  **by default** in the extension storage area, with the
  in-memory adapter only as its fallback. The slice-8 section
  gains the same italic as-built note slice 7 carries (slice 17
  gave the popup persistent storage and its one permission),
  the slice-27 section's "every section already carries its
  marker" claim is corrected above, and
  `tests/readme-boundary.test.mjs` now also pins the popup's
  by-default wording, forbids popup-memory-only / never-persists
  / host-access wording inside the boundary, and pins that the
  slice-8 section carries its slice-17 note.
- **Slice-28 cache-key sentence (GROK-70 F4):** corrected in
  place above — `popup-vault.js` is cache-keyed and slice 28
  missed its bump.
- **CI guard (GROK-70 F5):** the root guard
  (`tests/moonshroud-ci.test.mjs`) now forbids any `if:` under
  the workflow's steps, any `|| ` or `; true` in a `run:`,
  requires the drift step's literal
  `test -z "$(git status --porcelain -- apps/moonshroud/extension/src)"`,
  and pins the root-guard step as a block with no
  `working-directory`. The workflow itself is unchanged.
- **Restore rollback is behaviour-tested (GROK-70 F6):** a new
  app test runs GROK-67's R1 two-window case end to end — two
  chrome-storage adapters over one area with a working
  `onChanged` fan-out, a restore whose write fails (simulated)
  while the other window persists its vault — and asserts the
  second vault survives in the area, in both caches, and opens.
  The browser restore test's injected `onChanged` is now a real
  fan-out too. The GROK-64 root guard's F1 check is re-keyed to
  the adapter's `flush:` body (GROK-70 F7).
- **Atomic change-passphrase (GROK-71 F1, Medium):** the core's
  `changePassphrase` derives the new key and header into locals,
  persists with them, and assigns them only after the write
  succeeds — a throwing write (simulated quota error) now leaves
  the vault open on the **old** passphrase, and a core test with
  a throwing write asserts the stored vault still opens with the
  old passphrase and not the new one. `extension/src/` re-synced
  byte-identical.
- **Echo-multiset leak (GROK-71 F2, Medium):** the
  chrome-storage adapter no longer queues an expected echo for a
  write/clear that cannot echo (a value equal to the persisted
  one, or removing an absent key — Chrome fires no `onChanged`
  for either), and a queued operation that fails drops its
  entry. Hub tests cover both: a no-op clear in one instance,
  and a failed clear, must not swallow another instance's later
  genuine removal. `extension/src/` re-synced byte-identical.
- **Popup Forget messaging (GROK-71 F3):** the popup's Forget
  refreshes and reads `storage.read()` before clearing, and when
  nothing was stored it says "nothing was stored, so nothing
  was removed", mirroring the review page's slice-26 fix.
- **Failed-change DOM coverage (GROK-71 F4):** a browser test
  injects a rejecting `chrome.storage.local.set` (simulated)
  around a popup passphrase change and asserts the panel hides
  (locked), the status names the old passphrase, the attempted
  passphrase is refused, and the previous one opens with the
  entries.
- **Lock/Forget field clears pinned (GROK-71 F5):** wiring pins
  now tie `newPassphraseInput.value = ""` to the popup's `lock()`
  and `forget()` bodies.

Cache key moved with the changed surface script:
`popup-vault.js?v=12` (popup.html, the app pin and the root
guard). `vault-ui.js` is unchanged in this slice.

## Revealed-secret auto-hide (slice 36)

Slice 34 gave a revealed secret a manual way off the screen; it
could still sit there indefinitely if the user simply walked
away. Both surfaces now auto-hide a revealed secret **30 seconds
after Reveal**:

- **One timer per reveal:** Reveal arms a single timer that
  fires the same `clearRevealed()` the Hide button uses — no
  second clearing path. Revealing again (or revealing another
  entry) restarts the 30 seconds; timers never stack.
- **Every other clear cancels it:** Hide, lock, forget, add,
  edit and every re-render already run `clearRevealed()`, which
  now cancels the timer first, so no stale timer can fire later
  and hide a secret revealed after it was armed.
- **Auto-hide is not a lock:** when the timer fires, the vault
  stays unlocked and the entry list stays rendered — only the
  revealed text clears, exactly as with Hide. The revealed box
  copy states the 30-second auto-hide next to the secret.

DOM tests on both surfaces reveal a secret and — with no further
click — wait for the timer to clear it, asserting the vault
stays unlocked; wiring guards pin the 30-second constant, the
timer's target and the cancel-on-clear wiring. Cache keys moved
with the changed surface scripts: `vault-ui.js?v=13` and
`popup-vault.js?v=13` (both HTML files, the app pins and the
root guard).

## Idle auto-lock (slice 37)

Slice 36 hides a revealed secret when the user walks away; the
vault itself stayed unlocked until the user pressed Lock. Both
surfaces now lock an unlocked vault **after 1 minute without
activity**:

- **Activity restarts the minute:** a pointer press or a key
  press anywhere on the surface re-arms the timer while the
  vault is unlocked. Create and Open arm it on success.
- **One locking path:** the timer fires the same `lock()` the
  Lock button uses, with its auto flag — the status says the
  vault auto-locked, and the key and every decrypted entry are
  dropped exactly as with a manual lock. The sealed blob stays
  where it was (tab memory, device storage or extension
  storage), so the vault re-opens with the same passphrase.
- **No stale timers:** `lock()` cancels the timer first, and
  the locked branch of the entry render cancels it again, so
  the Forget and external-change paths — which lock the core
  directly — leave nothing behind that could fire into a later
  session and lock a vault that was just opened.

DOM tests on both surfaces create a vault and, with no further
interaction, wait for the auto-lock and its status; the page
test also clicks at 40 seconds and verifies the minute
restarted. Wiring guards pin the 60-second constant, the
timer's target, the activity listeners and the cancel wiring.
Cache keys moved with the changed surface scripts:
`vault-ui.js?v=14` and `popup-vault.js?v=14` (both HTML files,
the app pins and the root guard).

## Review your own request (slice 39)

Until this slice the review page could only review the seven
fixed samples. It now also reviews a request the user pastes
themselves — JSON shaped like a DApp Connector call (`method`,
`origin`, `network`, `params`) — through the same slice-1
`reviewRequest` core, rendered in the same review card:

- **Review only, never mediated.** A pasted request is never
  handed to the simulated mediator: the approve / reject buttons
  act on the fixed samples only, and showing a custom review
  clears the current sample so the buttons cannot act on the
  pasted request either. The mediation log stays untouched.
- **Bad input reviews nothing.** Invalid JSON, and JSON that is
  not a reviewable request object (no `method`), gets an error
  line naming the problem; the previous review stays as it was.
- **Same honesty rules.** The review is computed on this page —
  nothing is sent anywhere — and a pasted request is still
  schematic: its origin is whatever the paste claims, which the
  core's invented-surface note already states.

DOM tests paste a non-testnet transfer (reviews `blocked`, and
Approve afterwards leaves the mediation log empty), invalid
JSON and a method-less object (both refused with the error
line), and a clean Preview (testnet) `connect` (reviews
`medium` — connect carries its session-identification warning).
Wiring
guards pin the panel, the parse → review path, and the
clear-the-sample-before-render order. Cache key moved with the
changed surface script: `shroud-ui.js?v=3` (the HTML, the app
pin and the root guard).

## Incomplete-request warnings (slice 40)

The review core now says so when a request hides the very
details the user is being asked to judge:

- **Transfers and intents** (`makeTransfer`, `makeIntent`): a
  request with no recipient shown — missing, or blank, which
  counts as no recipient exactly like a blank origin (slice
  16) — warns "you cannot see where this transfer would go" at
  reject level, and a request with no amount shown warns the
  same way about how much would move. A shown recipient and
  amount (including an amount of 0) still list under Shares.
- **Signatures** (`signData`): when the request carries a
  message, the review lists the exact message being signed
  under Shares; when it does not, the review warns "never sign
  what you cannot read" at reject level. The shipped sign-data
  sample carries no message, so its review now shows that
  warning alongside the unshielded-key linkability warning.

Core-only slice: no surface changed, no cache key moved; the core file's synced extension copy moved with it, as the sync guard requires. The
default stays reject for every review, and nothing here
connects to a wallet or a network — reviews remain local and
schematic.

## Review your own request in the popup (slice 41)

Slice 39 gave the review page a panel for a request the user
pastes themselves; the extension popup could still only review
its seven fixed samples. The popup now carries the same panel,
with the same contract:

- **Review only, never mediated.** A pasted request is parsed
  and run through the same slice-1 `reviewRequest` core in the
  popup, and it is never handed to the simulated mediator:
  showing a custom review clears the approve / reject buttons,
  so they cannot act on the pasted request either. The
  mediation log stays untouched.
- **Bad input reviews nothing.** Invalid JSON, and JSON that
  is not a reviewable request object (no `method`), gets an
  error line naming the problem; the previous review stays as
  it was.
- **Same honesty rules.** The review is computed in the popup —
  nothing is sent anywhere — and a pasted request is still
  schematic: its origin is whatever the paste claims, which the
  core's invented-surface note already states.

DOM tests mirror the slice-39 page test on the popup surface
(a pasted non-testnet transfer reviews `blocked` with no
approve button left standing and the mediation log empty,
invalid JSON and a method-less object refused with the error
line, a clean Preview (testnet) `connect` reviews `medium`).
Wiring guards pin the panel, the parse → review path, and the
clear-the-buttons-before-the-note order. Cache key moved with
the changed surface script: `popup.js?v=4` (the HTML, the app
pins and the root guard).
## Unshown-transaction warning (slice 43)

Slices 40 and 42 taught the review core to say so when a transfer,
intent, signature or presentation hides the details being judged.
The three transaction-carrying reviews had the same hole:
`balanceUnsealedTransaction`, `balanceSealedTransaction` and
`submitTransaction` asserted what the transaction shares and (for
the balance calls) that it balances, without the request showing
any transaction at all.

- **No transaction shown warns at reject level.** A request to
  balance or submit whose transaction summary is missing, blank
  (blank counts as none, exactly like a blank origin since
  slice 16), or not a string now warns "no transaction is shown:
  you cannot see what this request would balance / submit —
  reject", lists nothing about a transaction under Shares, and
  (for the balance calls) claims no proof that it balances.
- **A shown transaction is unchanged in kind.** A request carrying
  a transaction summary lists it under Shares, and the balance
  calls keep their "inputs cover outputs plus fees" proof line.

Core-only slice: no surface changed, no cache key moved; the core
file's synced extension copy moved with it, as the sync guard
requires. The default stays reject for every review, and nothing
here connects to a wallet or a network — reviews remain local and
schematic.

## Blank-detail warnings (slice 44)

Slices 40 and 42 applied the blank-counts-as-none rule to the
recipient, message and claim, but two details slipped through:

- **Blank amount** (`makeTransfer`, `makeIntent`): the slice-40
  check rejected a missing or empty-string amount, but a
  whitespace-only amount listed under Shares as the amount
  shown. A blank amount is no amount: it now warns "no amount
  is shown: you cannot see how much this transfer / intent
  would move — reject" at reject level and lists no amount. A
  shown amount — including 0, as slice 40 held — is unchanged.
- **Blank challenge** (`presentCredential`): a whitespace-only
  challenge string is truthy, so it passed the fresh-challenge
  check and a presentation bound to nothing reviewed clean
  (`low`, no warnings). A challenge that is missing, blank or
  not a string now takes the existing "no fresh challenge: a
  presentation without one can be replayed — reject" warning.

Core-only slice: no surface changed, no cache key moved; the core
file's synced extension copy moved with it, as the sync guard
requires. The default stays reject for every review, and nothing
here connects to a wallet or a network — reviews remain local and
schematic.

## Unshown-transaction proof warning (slice 46)

Slice 43 taught the balance and submit reviews to say so when a
request showed no transaction. One transaction-carrying review
was missed:

- **Unshown transaction** (`getProvingProvider`): the review
  listed "the resulting zero-knowledge proof and the
  transaction's public inputs" under Shares and "the
  transaction's circuits hold" under Proves — and reviewed `low`
  with no warnings — even when the request carried no
  transaction at all: missing, blank (blank counts as none, as
  with origins since slice 16) or not a string. A transaction
  that is not shown now warns "no transaction is shown: you
  cannot see what this request would prove — reject" at reject
  level, and the review lists no proof share and no circuit
  proof. A shown transaction is listed under Shares, with the
  proof share and circuit proof unchanged. The invented-surface
  marking for this method's disclosure summary is unchanged.

Core-only slice: no surface changed, no cache key moved; the core
file's synced extension copy moved with it, as the sync guard
requires. The default stays reject for every review, and nothing
here connects to a wallet or a network — reviews remain local and
schematic.

## Unshown-detail shares correction (slice 45)

Two reviews still asserted a detail as shown when it was not
legibly shown at all:

- **Non-scalar amount** (`makeTransfer`, `makeIntent`): the
  slice-44 amount check fell through to "shown" for anything
  that was not missing or null, so a boolean, object or array
  amount listed under Shares as "the amount: true",
  "[object Object]" or "" — none of which tells the user how
  much would move. An amount counts as shown only as a finite
  number (0 included) or a non-blank string; anything else now
  takes the existing no-amount reject warning and lists no
  amount.
- **Unshown challenge** (`presentCredential`): the review listed
  "the challenge that was answered" under Shares even when the
  request carried no challenge at all — missing, blank or not a
  string — the slice-43 defect (asserting a share for content
  never shown) in the presentation review. That line now appears
  only when a non-blank challenge string is shown; freshness
  stays the separate reject-level warning from slice 44.

Core-only slice: no surface changed, no cache key moved; the core
file's synced extension copy moved with it, as the sync guard
requires. The default stays reject for every review, and nothing
here connects to a wallet or a network — reviews remain local and
schematic.

## Unshown-claim warning (slice 42)

Slice 40 taught the review core to say so when a transfer, intent
or signature hides the details being judged. The invented
`presentCredential` review had the same hole: with no claim in the
request it listed no proof and said nothing, so a user could be
asked to present a credential without ever seeing what the
presentation would prove about them.

- **No claim shown warns at reject level.** A `presentCredential`
  request whose claim is missing, blank (blank counts as none,
  exactly like a blank origin since slice 16), or not a string now
  warns "no claim is shown: you cannot see what this presentation
  would prove about you — reject", and lists nothing under Proves.
- **A shown claim is unchanged.** A request carrying a claim
  still lists exactly that claim under Proves, with the existing
  fresh-challenge, origin and tab-match warnings untouched.

Core-only slice: no surface changed, no cache key moved; the core
file's synced extension copy moved with it, as the sync guard
requires. The default stays reject for every review, and nothing
here connects to a wallet or a network — reviews remain local and
schematic, and `presentCredential` remains invented surface (the
DApp Connector 4.1.0 API has no such method), marked as such in
every review.

## GROK-72 fix sweep (slice 38)

Fixes the findings from GROK-72's entry edit + remove
verification sweep (`research/moonshroud-entry-edit-remove-qa.md`,
1 Medium + 5 Low; F6 is a board-row wording fix, handled on the
board). Everything here is still **simulated**: the vault is a
local-vault surface over invented sample entries, storage
failures in the new tests are simulated, and no live
Preview (testnet) run exists or is claimed.

- **Atomic edit and remove (GROK-72 F1, Medium):** the core's
  `updateEntry` and `removeEntry` now build the next entry map,
  `persist()` it first, and commit it to the live entries only
  after the write succeeds — the slice-35 `changePassphrase`
  pattern. A storage write that throws during an edit or remove
  on the review page (opt-in storage, simulated quota error) now
  leaves the in-memory entries exactly as they were, instead of
  reporting failure while keeping the change for the next write
  to seal. Core tests with a throwing write prove both, a page
  DOM test with a throwing `setItem` drives edit and remove and
  reloads to prove neither "failed" change landed, and the
  slice-31 section above corrects its claim that a core error
  was the only failure mode on the page. `extension/src/`
  re-synced byte-identical.
- **Stale armed Remove (GROK-72 F2):** `startEdit` on both
  surfaces re-renders after resetting the armed remove, so a
  Confirm remove / Cancel pair armed on one row no longer stays
  on screen after Edit is pressed on another row (the edit panel
  stays open), and the Confirm handler now acts only when its
  entry is still the armed one. DOM tests on both surfaces arm
  Remove on one entry, press Edit on another, and assert no
  Confirm button remains.
- **Cancel / failed-save clears guarded (GROK-72 F3, F5):** DOM
  tests on both surfaces fill the edit form, press Cancel edit,
  and assert the edit secret field is empty; they then make an
  empty-label save and assert the secret field is empty — and,
  on the popup, that the edit panel is still visible and the
  vault stays unlocked, pinning that a validation error does
  not lock.
- **Lock / forget pins sliced to their functions (GROK-72 F4):**
  the app wiring pins for the lock and forget edit-secret clears
  now slice each function body to its closing brace (the root
  guards' `fn()` pattern) instead of matching lazily past the
  function's end, and additionally pin the `clearEditForm()`
  call in each `renderEntries` locked branch and the popup's
  external-change edit-secret clear.

Cache keys moved with the changed surface scripts:
`vault-ui.js?v=15` and `popup-vault.js?v=15` (both HTML files,
the app pins and the root guard).

## GROK-74 fix sweep (slice 47)

Fixes four findings from GROK-74's hide-secret + GROK-70/71-fixes
verification sweep (`research/moonshroud-hide-fixes-qa.md`,
1 Medium + 8 Low): F1, F5, F8 and F9. F2, F3, F4, F6 and F7 stay
open for a later slice, exactly as marked in the brief.
Everything here is still **simulated**: the vault is a
local-vault surface over invented sample entries, storage
failures in the tests are simulated, and no live
Preview (testnet) run exists or is claimed for these surfaces.

- **Queued-echo leak (GROK-74 F1, Medium):** the chrome-storage
  adapter decided whether to expect an `onChanged` echo by
  comparing against `persisted` — the last value that had
  landed — so a second `clear()` queued while the first remove
  was still pending pushed a second expected `null` echo that
  Chrome never fires (only the one real removal echoes). The
  stale `null` then swallowed another window's genuine Forget:
  this window kept the forgotten blob in its cache, stayed
  unlocked with no status, and its next write could persist the
  forgotten vault again. The adapter now tracks `queued` — the
  value the area will hold once its queued operations run,
  updated on every write/clear and on every followed external
  change, and reset to `persisted` when an operation fails —
  and pushes an expected echo only when the next value differs
  from `queued`. The popup's `forget()` also ignores a click
  while a forget is already in flight, so a double-click cannot
  start the sequence twice. A hub test queues two `clear()`
  calls before `flush` and then has another instance write and
  remove, and asserts this instance still follows both.
  `extension/src/` re-synced byte-identical.
- **Write-side echo rule tested (GROK-74 F5):** a hub test has
  instance B write the value already persisted (a no-op set that
  never echoes), then instance A move the area away and back to
  that value, and asserts B still follows the return — the
  slice-35 write half of the no-push rule is now behaviour-
  tested, not just its clear half.
- **Boundary pin vs rewording (GROK-74 F8):**
  `tests/readme-boundary.test.mjs` now also forbids "destroys",
  "asks before" and "opt-in" wording next to "popup" inside the
  honesty boundary (sentence-bounded, so the page's own opt-in
  wording cannot false-positive), closing GROK-74's B5b/B8
  reworded-contradiction mutations.
- **Status line completed (GROK-74 F9):** the Status line at
  the top of this README now names the slices it had skipped —
  passphrase confirmation (slice 33), the Hide control
  (slice 34), auto-hide (slice 36), idle auto-lock (slice 37),
  the GROK-72 fix sweep (slice 38) and the review-core warning
  slices 42–46 — alongside this sweep (slice 47).

Cache key moved with the changed surface script:
`popup-vault.js?v=16` (popup.html, the app pin and the root
guard). `vault-ui.js` is unchanged in this slice; the adapter
fix is in `src/chrome-storage.mjs`, which the surfaces import
without a cache key (GROK-74 F7, still open).

## GROK-74 remaining-findings sweep (slice 48)

Fixes the five findings GROK-74's hide-secret + GROK-70/71-fixes
verification sweep (`research/moonshroud-hide-fixes-qa.md`)
left open after slice 47: F2, F3, F4, F6 and F7 — all Low, all
test-hardening except F7, which versions the surfaces' core
imports. The GROK-74 sweep is fully closed by this slice.
Everything here is still **simulated**: the vault is a
local-vault surface over invented sample entries, storage
failures in the tests are simulated, and no live
Preview (testnet) run exists or is claimed for these surfaces.

- **Hide moves nothing else, now behaviour-tested (GROK-74
  F2):** both browser Hide flows half-type into the add-entry
  label, the filter and the new-passphrase field before Reveal,
  then assert across Hide that the status text, each field
  value, the entry list HTML and the Lock button are unchanged;
  both wiring guards count the `revealedHideButton` listeners
  and require exactly one, so an extra listener that re-renders
  or wipes fields now fails.
- **Hide reachable only while a secret shows, pinned tightly
  (GROK-74 F3):** the wiring guards slice the revealed box to
  its own closing `</p>` — markup after the box no longer
  counts — and both browser flows assert the Hide button is
  not visible while unlocked with nothing revealed.
- **The shipped popup restore, driven (GROK-74 F4):** a
  browser test runs the shipped popup restore with a pre-loaded
  second vault arriving through the injected `onChanged`
  fan-out while `set` rejects (simulated), and asserts that
  vault survives in the storage area and still opens with its
  own passphrase. The app-suite R1 test remains a model of the
  catch and now says so; the shipped surface is covered here.
- **Forget on an empty area, DOM-tested (GROK-74 F6):** a
  browser step presses Forget with nothing stored and reads
  "Forgotten: nothing was stored, so nothing was removed."
- **Core imports cache-keyed (GROK-74 F7):** `vault-ui.js`
  and `extension/popup-vault.js` import their `./src/*.mjs`
  core modules with a `?v=1` key; `shroud-ui.js` and
  `extension/popup.js` version their review-core imports the
  same way, closing the cache-validation brief's F2 as well.
  The guard's fingerprint covers every keyed asset too, so an
  asset change without a key bump now fails the guard — the
  cache-validation brief's F1, also marked RESOLVED. The root cache-key guard
  pins those import versions and a fingerprint of the core
  modules: a core change fails the guard until the import
  keys and the importing scripts' own keys are bumped and
  the fingerprint is re-pinned, so a core-only fix reaches a
  returning visitor instead of pairing with a cached pre-fix
  core.

Cache keys moved with the changed surface scripts:
`vault-ui.js?v=16`, `popup-vault.js?v=17`, `shroud-ui.js?v=4`
and `popup.js?v=5` (both HTML files, the app pins and the
root guard); core-module imports at `?v=1` in all four
surface scripts. No `src/` module changed in this slice, so
`extension/src/` needed no re-sync.

## Atomic add-entry fix (slice 49)

Slice 38 (GROK-72 F1) made `updateEntry` and `removeEntry`
persist-first — build the next entry map, write it, commit it
to memory only after the write succeeds — and slice 35 did the
same for `changePassphrase`. One entry-mutating method escaped
that sweep: `addEntry` set the new entry in the live map
BEFORE `persist()`, so a throwing storage write (a simulated
quota failure in the probe and the test) told the caller the
add had failed while the entry stayed in memory — and the
next ordinary write sealed the "failed" entry into the stored
vault. Probe on the pre-fix tree: arm the storage write to
throw, `addEntry` rejects, `listEntries()` still shows the
failed entry, and after one good add the reopened vault holds
both labels. `addEntry` now follows the same persist-first
pattern; the regression test asserts the in-memory list stays
empty after a failed add and the reopened vault holds only
the entry whose write succeeded. Everything here is still
**simulated**: storage failures are simulated and no live
Preview (testnet) run is claimed for this fix.

Cache keys moved with the changed core module: the
`vault.mjs` imports in `vault-ui.js` and
`extension/popup-vault.js` move to `?v=2`, and the importing
scripts' own keys move to `vault-ui.js?v=17` and
`popup-vault.js?v=18` (both HTML files, the app pins and the
root guard, whose core fingerprint is re-pinned).
`extension/src/vault.mjs` is re-synced byte-identical.

## Write-after-lock fix (slice 50)

A lock landing inside a write's sealing await used to stop
nothing: the in-flight update resolved and sealed into storage
after `lock()` had dropped the key, and an in-flight passphrase
change died on a raw `TypeError`. The vault core now carries a
lock epoch — `lock()` bumps it, every mutating method captures
it before `persist()`, and `persist()` refuses to write when it
has moved, with the vault's own error and nothing written.

## GROK-76 + GROK-78 fix sweep (slice 51)

The guard gaps left by the GROK-76 and GROK-78 sweeps, closed:
per-function idle-arming pins that fail when either function's
own pin is mutated, the Confirm armed-id pin on both surfaces,
`showReview()` hiding the stale custom-review error for every
sample kind, both-method blank-recipient reject-suffix
assertions, the shipped sign-data sample's warning pins, and
the sample-first paste mediation browser test.

## Mid-queue external-change cache fix (slice 52)

The chrome-storage adapter (slice 17) follows external changes
to its key (slice 24), but an external change adopted while this
instance's own writes were still queued diverged the cache from
the storage area for good: the adoption moved the cache to the
external value, the queued write then landed and overwrote the
area, and that write's echo was consumed as an own echo — so
nothing ever moved the cache back, and the popup kept serving a
blob the area no longer held (and could refuse a Create or open
the wrong vault from it). Probe on main `38740e2`: gate this
instance's `set`, adopt an external value mid-queue, release —
cache `sealed-elsewhere`, area `sealed-mine`, permanently.
Because `chrome.storage` only reports committed writes, an
external event arriving mid-queue names a write that committed
before this instance's queued writes land, so those writes
supersede it in the area: the adapter now notifies the surface
(locking is the safe direction) without adopting the value
mid-queue, and reconciles cache / persisted / queued against
the area when the queue drains — which also covers the case
where every queued write fails and the area still holds the
external value. Regression tests pin both outcomes. Everything
here is still **simulated**: storage areas and change events
are fakes in tests, and no live Preview (testnet) run is
claimed for this fix.

Cache keys moved with the changed core module: the
`chrome-storage.mjs` import in `extension/popup-vault.js`
moves to `?v=2`, and the importing script's own key moves to
`popup-vault.js?v=20` (the popup HTML, the app pins and the
root guard, whose core fingerprint is re-pinned).
`extension/src/chrome-storage.mjs` is re-synced byte-identical.

## Drain-reconcile race fix (slice 53)

Slice 52's fix reconciles the chrome-storage adapter's cache
against the storage area when a queue that saw a mid-queue
external change drains — but the reconcile itself opened a race
window of the same kind. It awaited its `area.get()` with the
queue already counted drained, so a write queued during that
read moved the cache to the new value and chained its operation
behind the reconcile — and the reconcile then adopted the
pre-write value it had read, resetting cache / persisted /
queued. The queued write landed in the area afterwards and its
echo was consumed as an own echo, so nothing ever moved the
cache back: the popup kept serving the previous blob while the
area held the new one. Probe on main `9a7b603`: gate the first
write's `set`, adopt an external value mid-queue, gate the
reconcile `get`, queue a second write during it, release —
cache `sealed-mine`, area `sealed-second`, permanently. The
reconcile read is now part of the queue for coherence purposes:
external changes arriving during it are treated as mid-queue
(not adopted, surface still notified), and the reconcile adopts
its read only when nothing new queued or arrived during it —
otherwise it defers to the next drain or re-reads. Regression
tests pin both windows (a write queued during the reconcile;
an external change committed during it). Everything here is
still **simulated**: storage areas and change events are fakes
in tests, and no live Preview (testnet) run is claimed for
this fix.

Cache keys moved with the changed core module: the
`chrome-storage.mjs` import in `extension/popup-vault.js`
moves to `?v=3`, and the importing script's own key moves to
`popup-vault.js?v=21` (the popup HTML, the app pins and the
root guard, whose core fingerprint is re-pinned).
`extension/src/chrome-storage.mjs` is re-synced byte-identical.

## GROK-79 fix sweep (slice 54)

Fixes all five GROK-79 findings (all Low) from the verification
sweep over slices 41–46 (`research/moonshroud-unshown-detail-qa.md`),
and its findings are marked RESOLVED there:

- **F1** — the popup kept a refused paste's error line on screen
  over a later sample review, and kept the earlier reviewed-only
  note beside a later refusal. `show()` in `extension/popup.js`
  now hides `#custom-review-error`, and a refused paste removes
  the reviewed-only note. A DOM step in the CLAUDE-SHROUD-41
  browser test pastes bad JSON, then clicks a sample, and asserts
  the error line is hidden; a second step asserts a refused paste
  clears the note.
- **F2** — the popup DOM test pasted before any sample was shown,
  so no button existed to clear and the mediation log was never
  re-rendered. The CLAUDE-SHROUD-41 test now shows a sample and
  clicks Approve first, then pastes and asserts no Approve /
  Reject buttons remain, then shows a sample and decides again so
  `renderLog()` runs, and asserts the log holds only the two
  sample entries.
- **F3** — the slice-43 test excluded only shares containing
  "the transaction", which `submitTransaction`'s "the proved
  transaction" share does not. It now asserts `shares.length === 0`
  (and that no share contains "transaction") for the unshown
  forms. `Infinity` joins the slice-44 amount list.
- **F4** — `presentCredential` listed "which NightPass contract
  the credential belongs to" whether or not any request named
  one. It now lists the contract only when `params.contract` is
  a non-blank string, shown by name; otherwise the share says
  the contract is not shown in the request. An app test covers
  both forms.
- **F5** — `hintUsage` listed "which connector methods the site
  says it intends to use" without showing them. When
  `params.methods` is a non-empty array of strings it now lists
  them in the share; otherwise it says no method list is shown.
  The review stays `low` — a usage hint grants no access. An app
  test covers both forms.

Cache keys moved with the changed assets: `popup.js?v=6` and
`shroud-ui.js?v=6` (both HTML files, the app pins and the root
guard), the `review.mjs` imports in `popup.js` and `shroud-ui.js`
move to `?v=2`, and the root guard's core fingerprint is
re-pinned. `extension/src/review.mjs` is re-synced byte-identical.
Everything here is still **simulated**: no live Preview (testnet)
run is claimed for this fix.

## GROK-80 fix sweep (slice 55)

The five Lows from the GROK-80 sweep of slices 47–50, closed.
Concurrent vault mutations are refused while another is still
sealing (F5) — two mutations started together used to be
last-writer-wins on the whole entry map. The popup's
flush-failure `vault.lock()` calls are vault-guarded and its
write handlers keep the external-change status when a drop
lands mid-write instead of overwriting it or throwing on a
nulled vault (F4). The adapter's failed-operation `queued`
reset (F3) and the popup Forget re-entry guard (F2) now have
behaviour tests that fail without them. This README gains the
missing slice-50 and slice-51 sections, the Status line names
slices 50–52, and a derived pin requires every documented
slice from 47 on to appear in the Status line (F1).
Cache keys moved with the changed core module: the
`vault.mjs` imports in `vault-ui.js` and
`extension/popup-vault.js` move to `?v=4`, and the importing
scripts' own keys move to `vault-ui.js?v=19` and
`popup-vault.js?v=22` (both HTML files, the app pins and the
root guard, whose core fingerprint is re-pinned).
`extension/src/vault.mjs` is re-synced byte-identical.
Everything here is still **simulated**: no live Preview (testnet)
run is claimed for this fix.

## Refresh-reconcile race fix (slice 56)

Slices 52–53 made the chrome-storage adapter's drain reconcile
queue-coherent, but `refresh()` — the adapter's other
storage-area read, called before Create / Open / Restore — kept
its own unguarded `area.get()`. An external change arriving
during a refresh read was adopted by the change listener (cache
moved, surface notified) and then clobbered when refresh
adopted its pre-change snapshot over it: cache `sealed-v1`,
area `sealed-elsewhere` after refresh, permanently (probe on
main b5152aa: gated refresh get, external commit + event
during it, release). A write queued during the read could be
clobbered the same way, and an external change carrying the
cached value did not invalidate the read at all. `refresh()`
now reads under the same guard as the drain reconcile: it
adopts its read only when nothing queued or arrived during
it — tracked with a queue generation, because a write queued
during a refresh can land before the read completes — and
re-reads otherwise. Regression tests pin all three windows
and fail on the pre-fix adapter. Cache keys moved with the
changed core module: the `chrome-storage.mjs` import in
`extension/popup-vault.js` moves to `?v=4`, and the importing
script's own key moves to `popup-vault.js?v=23` (the popup
HTML, the app pins and the root guard, whose core fingerprint
is re-pinned). `extension/src/chrome-storage.mjs` is
re-synced byte-identical. Everything here is still
**simulated**: no live Preview (testnet) run is claimed for
this fix.

## GROK-81 fix sweep (slice 57)

The three Lows left by the GROK-81 verification sweep of
slice 51, closed:

- **F1** — the review page's `reviewCustom()` refused branches
  (bad JSON, and valid JSON that is not a reviewable request)
  now hide the decision note before showing the error, so an
  earlier paste's "reviewed only" note no longer sits beside a
  refusal. This is the D7 half of GROK-78 F1: slice 51 fixed
  the stale *error* line (D6), the popup fixed its note in
  slice 54, and the page's note is fixed here. The
  CLAUDE-SHROUD-39 browser test now asserts the note is hidden
  after both refusal kinds.
- **F2** — Create's idle-arming on both surfaces and the
  popup's Open arming were held only by source pins. Three DOM
  steps now exercise them: Create with no further activity
  auto-locks on the page and on the popup, and the popup gains
  the Open twin of the page's slice-51 step (Create, Lock,
  Open, then wait for the auto-lock). Each step waits out the
  real idle minute.
- **F3** — the Status line at the top of this README credited
  slice 51's stale-error fix to the popup; slice 51 changed
  the review page (`showReview()` in `shroud-ui.js`), and the
  popup's equivalent fix was slice 54's. The Status line now
  names the review page.

Cache keys moved with the changed surface script: the
`shroud-ui.js` import in `index.html` moves to `?v=7` (the app
pins and the root guard, whose core fingerprint is
re-pinned). Everything here is still **simulated**: no live
Preview (testnet) run is claimed for this fix.

## Initial-load race fix (slice 58)

The chrome-storage adapter's initial load was its one
unguarded storage-area read. Slices 53 and 56 gave the drain
reconcile and `refresh()` the queue-coherence rule — a read
adopts its snapshot only when nothing arrived during it —
but the load ran before the `onChanged` listener was even
registered, so an external change that committed while the
load was in flight was never delivered to the new instance
at all, and the load adopted its pre-change snapshot over
it: cache `sealed-v1`, area `sealed-elsewhere`, permanently,
with no surface callback (probe on main 42886df: gated
initial get, another instance commits + fires during it —
zero listeners registered at that point — release;
divergence with no later reconcile). A Forget landing in
the same window was lost the same way, leaving the new
instance serving a vault another window had just removed.

The listener is now registered before the load, a change
arriving during the load only marks it dirty, and the load
re-reads until a read completes with nothing arriving
during it — the slice-53/56 rule applied to the adapter's
first read. The surface callback does not fire for a
load-window change: the adapter has not been returned yet,
and the value the load finally adopts is the changed value,
so the surface starts from the true state. Regression tests
pin both windows (a commit and a removal during the load)
and fail on the pre-fix adapter. Cache keys moved with the
changed core module: the `chrome-storage.mjs` import in
`extension/popup-vault.js` moves to `?v=5`, and the importing
script's own key moves to `popup-vault.js?v=24` (the popup
HTML, the app pins and the root guard, whose core fingerprint
is re-pinned). `extension/src/chrome-storage.mjs` is
re-synced byte-identical. Everything here is still
**simulated**: no live Preview (testnet) run is claimed for
this fix.

## Backup-restore race fix (slice 59)

`importSealedBackup` stated "restore never overwrites", but
its check was check-then-act over two awaited storage calls:
two imports started together into an empty async storage
both read "no vault" before either wrote, both fulfilled,
and the second silently overwrote the first (probe on the
pre-fix module: gated reads snapshot at call time, in the
slices 53/56/58 pattern — two concurrent imports, both
fulfilled). Imports into the same storage are now serialised
on a per-storage promise chain — the chrome-storage
adapter's queue pattern — so the second import's check runs
only after the first import's write has landed and is
refused with the usual "already holds a vault" error; a
refused import does not poison the chain, and imports into
different storages still both land. Regression tests pin
the race and fail on the pre-fix module. Cache keys moved
with the changed core module: the `backup.mjs` imports in
both vault surfaces move to `?v=2`, and the importing
scripts' own keys move to `vault-ui.js?v=20` and
`popup-vault.js?v=25` (the HTML, the app pins and the root
guard, whose core fingerprint is re-pinned).
`extension/src/backup.mjs` is re-synced byte-identical.
Everything here is still **simulated**: no live Preview (testnet)
run is claimed for this fix.

## Drain-reconcile guard sweep (slice 60)

GROK-82 verified slice 52's drain reconcile held, but found
three of its branches were held by no test (all Low,
test-only): removing the reconcile's `cache = actual` (M5),
its `queued = actual` (M7), or resetting the cache in the
failed-reconcile-read branch (M12) each passed every app
test — guard gaps that would let a regression of slice 52's
own class (a cache that disagrees with the storage area)
ship. Three tests now pin the branches directly: the drain
itself serves the external value while the queue settles,
observed by polling `read()` before any `flush()` call
(flush's rollback would mask a drain that forgot the cache);
`queued` moves with the reconcile, so a later write of the
value the area already holds — a no-op set Chrome fires no
event for — pushes no stale expected echo that could
swallow another instance's genuine return to that value
(probed against a Chrome-faithful hub that suppresses
no-op-set events); and a failed reconcile read keeps the
landed state, with `refresh()` re-reading to agreement.
Each new test was verified to fail under its GROK-82
mutation and pass on the shipped adapter. No adapter code
changes in this slice. Everything here is still
**simulated**: no live Preview (testnet) run is claimed
for this sweep.

## Vault-create race fix (slice 61)

`createVault` stated a create "can never silently overwrite
someone's entries", but its emptiness check ran before an
awaited key derivation: two creates started together on one
empty storage both read "no vault" before either write
landed, both fulfilled, and the second silently overwrote
the first — the first passphrase simply stopped opening the
storage (probe on main 153057a). A create racing a backup
import had the same hole in reverse, because slice 59's
serialisation chain was private to the backup module and
could not exclude a create. Slot claims are now serialised
on ONE per-storage promise chain in the vault core
(`claimVaultSlot`), shared by `createVault` and
`importSealedBackup`: the second claim's check runs only
after the first claim's write has landed and is refused
with the usual "already holds a vault" error; claims on
different storages are unaffected, and a refused claim does
not poison the chain. Regression tests pin the
create/create and create/import races and the
different-storages guard, and were verified to fail on the
pre-fix modules (exactly the two race tests) and pass
post-fix. Cache keys moved with the changed core modules:
the `vault.mjs` imports in both vault surfaces move to
`?v=5`, the `backup.mjs` imports to `?v=3`, and the
importing scripts' own keys move to `vault-ui.js?v=21` and
`popup-vault.js?v=26` (the HTML, the app pins and the root
guard, whose core fingerprint is re-pinned).
`extension/src/vault.mjs` and `extension/src/backup.mjs`
are re-synced byte-identical. Everything here is still
**simulated**: no live Preview (testnet) run is claimed
for this fix.

## Stale-open fix (slice 62)

`openVault` read the sealed blob, then awaited the key
derivation before handing out the unlocked vault. If the
storage was replaced in that window — forgotten and
re-created, or a backup imported, from another surface
sharing the storage — the pre-fix open still succeeded on
the STALE blob (probe on main 5225ce0: open started, the
storage was cleared and re-created under a new passphrase,
the stale open fulfilled with the old entries, and its
first `addEntry` sealed them over the replacement vault,
leaving the new passphrase opening nothing). The open now
re-reads the storage after the unlock and refuses —
"the stored vault changed while it was being opened" —
whenever the blob moved, so an open only ever hands out a
vault whose storage still holds the blob it unlocked; a
storage merely forgotten mid-open is refused the same way.
Regression tests pin both races and were verified to fail
on the pre-fix core (exactly the two new tests) and pass
post-fix. Cache keys moved with the changed core module:
the `vault.mjs` imports in both vault surfaces move to
`?v=6`, and the importing scripts' own keys move to
`vault-ui.js?v=22` and `popup-vault.js?v=27` (the HTML, the
app pins and the root guard, whose core fingerprint is
re-pinned). `extension/src/vault.mjs` is re-synced
byte-identical. Everything here is still **simulated**: no
live Preview (testnet) run is claimed for this fix.

## Stale-write fix (slice 63)

Slice 62 stopped a stale *open*, but a vault opened *before* its
storage was replaced still sealed its next write over the
replacement. The vault core tracked nothing about what its
storage held, so if another tab or surface sharing the storage
forgot the vault and created a new one — or imported a backup —
the still-unlocked stale vault's first `addEntry` sealed its old
entries over the new vault, silently destroying it: the new
passphrase then opened nothing (probe on main 2e94e3a: the stale
vault's `addEntry` and `changePassphrase` both fulfilled after
an external forget + re-create, and the replacement vault was
gone). The review page's Web Storage backend has no
external-change listener, so two tabs are exactly this case.

The core now remembers the last blob it knows its storage
holds — the blob it was opened from, or the last blob its own
writes landed — and `persist()` re-reads the storage after
sealing and refuses, "the stored vault changed since this
vault was opened; nothing was written", whenever the storage
no longer holds that blob. Every mutating method goes through
`persist()`, so add, update, remove and passphrase change are
all covered; a stale vault must be locked and the stored vault
opened fresh. A vault whose storage nobody else touched keeps
writing normally. Regression tests pin the stale add, the
stale update/remove/passphrase-change trio (with the stored
blob byte-identical afterwards), the forget-alone case, and
the untouched-storage guard, and were verified to fail on the
pre-fix core (exactly the three stale-write tests) and pass
post-fix. Cache keys moved with the changed core module: the
`vault.mjs` imports in both vault surfaces move to `?v=7`, and
the importing scripts' own keys move to `vault-ui.js?v=23` and
`popup-vault.js?v=28` (the HTML, the app pins and the root
guard, whose core fingerprint is re-pinned).
`extension/src/vault.mjs` is re-synced byte-identical.
Everything here is still **simulated**: no live Preview (testnet)
run is claimed for this fix.

## Flush-settle fix (slice 64)

The chrome-storage adapter's `flush()` awaited the write queue
once — a snapshot of the operations queued when the flush
started. A write queued while a flush was already awaiting
extended the queue past that snapshot: the flush resolved as
soon as the older operations landed, claiming persistence for
a write still in flight, and when that write then failed the
flush had already reported success and the slice-22 rollback
never ran, so the cache kept serving a blob the storage area
does not hold (probe on main 72a25d3: write A gated in flight,
flush started, write B queued behind it, A released — the
flush resolved with B still gated; B then failed, the cache
still served B's value and the area held A's). `flush()` now
loops until the queue generation stops moving — the slice-56
`refresh()` rule applied to flush — so a flush is settled only
when the chain it awaited is still the whole chain and nothing
is pending, and a late-queued write's failure rejects that
flush and rolls the cache back to the persisted value. The
adapter tests pin both halves (a flush still pending while a
late-queued write is gated, then resolving once it lands; and
a late-queued write's failure rejecting the flush with the
cache rolled back), verified to fail on the pre-fix adapter
(exactly the two slice-64 tests) and pass post-fix. Cache keys
moved with the changed core module: the `chrome-storage.mjs`
import in the popup surface moves to `?v=6`, and the importing
script's own key moves to `popup-vault.js?v=29` (the HTML, the
app pins and the root guard, whose core fingerprint is
re-pinned). `extension/src/chrome-storage.mjs` is re-synced
byte-identical. Everything here is still **simulated**: no
live Preview (testnet) run is claimed for this fix.

## Lock-epoch recheck fix (slice 65)

Slice 50's lock epoch refused a write when a lock landed inside
persist()'s sealing await — the epoch was checked once, right
after sealing. Slice 63 then added a second await after that
check: persist() re-reads the storage to compare it against the
vault's baseline blob before writing. A lock landing during
THAT read slipped past the epoch check, and the write landed
anyway: an `addEntry` fulfilled and sealed its entry into
storage after `lock()` had dropped the key (probe on main
0593d39: gated baseline read, lock during it, release — the
stored vault held the "locked-away" entry), and a
`changePassphrase` in the same window went on to install its
new key over the lock, leaving the object claiming to be
unlocked with its entry map dropped. persist() now checks the
epoch AGAIN after the baseline re-read, immediately before the
write, so a lock at any point up to the write refuses it with
the slice-50 error. The vault tests pin both halves with a
gated baseline read (a lock during it rejects an add and a
passphrase change, the stored blob byte-identical, the old
passphrase still opening the vault), verified to fail on the
pre-fix core (exactly the two slice-65 tests) and pass
post-fix. Cache keys moved with the changed core module: the
`vault.mjs` imports in both vault surfaces move to `?v=8`, and
the importing scripts' own keys move to `vault-ui.js?v=24` and
`popup-vault.js?v=30` (the HTML, the app pins and the root
guard, whose core fingerprint is re-pinned).
`extension/src/vault.mjs` is re-synced byte-identical.
Everything here is still **simulated**: no live Preview (testnet)
run is claimed for this fix.

## Async-storage await fix (slice 66)

Every storage read in the vault core was awaited — openVault's
two reads, persist()'s baseline re-read — except one:
createVault's slot-claim check compared `storage.read()` against
null directly. With a promise-returning storage (the shape
backup.mjs documents for this same adapter contract: read/write
may be sync or async) that comparison judged the Promise, not
the value, so creating into an EMPTY async storage was refused
as "storage already holds a vault" (probe on main 1606b25).
persist()'s write had the matching gap: it was never awaited,
so createVault resolved while its seal was still in flight
(probe: gated write, create resolved, storage still empty) —
reopening, for async storages, the check-then-act window the
slice-61 claim chain closes, and turning a rejecting write into
an unhandled rejection after the caller had been told the
change was sealed. Both calls are now awaited: the claim check
judges the value the read resolves to, persist() resolves only
once its write has landed, a rejecting write fails the mutation
with the slice-63 baseline untouched, and `lastStoredBlob` moves
only after the write lands. The vault tests pin all three
behaviours (an async-stored vault round-trips and refuses a
second create; a gated write holds create unresolved until it
lands; a rejecting write fails the add and commits nothing),
verified to fail on the pre-fix core (exactly the three
slice-66 tests) and pass post-fix. Cache keys moved with the
changed core module: the `vault.mjs` imports in both vault
surfaces move to `?v=9`, and the importing scripts' own keys
move to `vault-ui.js?v=25` and `popup-vault.js?v=31` (the HTML,
the app pins and the root guard, whose core fingerprint is
re-pinned). `extension/src/vault.mjs` is re-synced
byte-identical. Everything here is still **simulated**: no live
Preview (testnet) run is claimed for this fix.

## Lock-during-write rollback fix (slice 67)

Slice 65 re-checked the lock epoch immediately before the
write, and slice 66 then made the write itself an await — which
opened the one window neither guard covered: a lock landing
while the write was in flight. persist() never looked at the
epoch again after the write landed, so the mutation fulfilled
and sealed into storage after `lock()` had dropped the key
(probe on main 4b32642: gated write, lock during it, release —
an add sealed its "locked-away" entry, and a
`changePassphrase` re-sealed the vault under the new passphrase
and then installed its new key over the lock, leaving the
object claiming to be unlocked — `isUnlocked()` true — with
its entry map dropped). persist() now checks the epoch a third
time, after the write: when it has moved, the write is rolled
back — if storage still holds the blob just written, the
baseline blob this persist started from is written back — and
the mutation refuses with the slice-50 error, so a lock at any
point in the seal wins exactly as if the write had never
started. If another surface replaced the blob after this write
landed, the replacement is left alone (the slice-63 rule) and
the refusal still stands. The vault tests pin all three
mutating shapes with a gated write (a lock during it rejects an
add, a remove and a passphrase change, the stored blob restored
byte-identical, the old passphrase still opening the vault),
verified to fail on the pre-fix core (exactly the three
slice-67 tests) and pass post-fix. Cache keys moved with the
changed core module: the `vault.mjs` imports in both vault
surfaces move to `?v=10`, and the importing scripts' own keys
move to `vault-ui.js?v=26` and `popup-vault.js?v=32` (the HTML,
the app pins and the root guard, whose core fingerprint is
re-pinned). `extension/src/vault.mjs` is re-synced
byte-identical. Everything here is still **simulated**: no live
Preview (testnet) run is claimed for this fix.

## Post-write re-read fix (slice 68)

Every persist() check guarded a point up to and including
the write, but nothing re-read the storage AFTER the write
resolved. A replacement landing while the write was in
flight — after this persist's own write had landed, before
its resolution reached persist — left the storage holding
another surface's vault while the mutation still fulfilled
and committed its change in memory: the caller was told the
change was sealed, the in-memory vault listed an entry the
stored vault has never held, and the two silently diverged
until the NEXT mutation tripped the slice-63 baseline check
(probe on main 1e927fe: write lands, replacement lands
during the write's resolution, release — the add fulfilled,
storage held the replacement, memory held the entry).
persist() now re-reads after the slice-67 epoch check and
refuses when the storage no longer holds the blob just
written: the mutation does not commit (the persist-first
callers assign only on success), lastStoredBlob keeps the
old baseline so every later mutation refuses at the
slice-63 check instead of sealing over the replacement,
and the replacement itself is left exactly as it landed.
The same refusal covers a create's seal (sealNew runs
through persist). Honest residual: a replacement whose own
write is still in flight underneath this one is outside
what a read/write adapter contract can order — stated in
the code, not hidden. The vault tests pin the fix, verified
to fail on the pre-fix core (exactly the 3 slice-68 tests)
and pass post-fix. Cache keys moved with the changed core
module: the `vault.mjs` imports in both vault surfaces move
to `?v=11`, and the importing scripts' own keys move to
`vault-ui.js?v=27` and `popup-vault.js?v=33` (the HTML, the
app pins and the root guard, whose core fingerprint is
re-pinned). `extension/src/vault.mjs` is re-synced
byte-identical. Everything here is still **simulated**: no
live Preview (testnet) run is claimed for this fix. (This
section was restored by slice 78 — slice 68 shipped with
no README section and no Status-line entry; its board row
and code comments were its record until now.)

## Rollback-recheck fix (slice 69)

Slice 67's rollback writes the baseline blob back when a lock
landed during persist()'s write — but it decided that from a
single verification read, and that read is itself an await: a
replacement landing while the read was resolving left it
holding a stale snapshot, and the rollback then wrote the
baseline over the replacement, destroying the stored vault it
was meant to leave alone (probe on main 2c35df3: gated write,
lock during it, replacement landing during the rollback read's
resolution — the mutation refused, but the stored vault was the
rolled-back baseline and the replacement was gone). The
rollback now re-reads immediately before the write back and
rolls back only when storage still holds the blob just
written; a replacement the fresh read can see is left exactly
as it landed, and the lock refusal stands either way. Honest
residual (the slice-68 one): a replacement whose own write is
still in flight underneath the write back is outside what a
read/write adapter contract can order. The vault tests pin
both mutating shapes whose rollback carries user data (an add
and a passphrase change), verified to fail on the pre-fix core
(exactly the two slice-69 tests) and pass post-fix. Cache keys
moved with the changed core module: the `vault.mjs` imports in
both vault surfaces move to `?v=12`, and the importing scripts'
own keys move to `vault-ui.js?v=28` and `popup-vault.js?v=34`
(the HTML, the app pins and the root guard, whose core
fingerprint is re-pinned). `extension/src/vault.mjs` is
re-synced byte-identical. Everything here is still
**simulated**: no live Preview (testnet) run is claimed for
this fix.

## Post-write re-read fix (slice 70)

Slice 68's post-write check is a single awaited read, and its
snapshot can predate a replacement that lands while the read
is resolving — persist then saw the blob it wrote, fulfilled,
and committed the change in memory while storage held the
replacement: the slice-68 divergence, one await later (probe
on main b2f5c61: write lands, post-write read gated,
replacement lands during its resolution, release — the add
fulfilled and listed an entry the stored vault has never
held). persist() now re-reads immediately before committing
and refuses on the same slice-68 error when the fresh read no
longer holds the blob just written; a replacement the fresh
read can see is left exactly as it landed, and the stale
vault's later mutations refuse at the slice-63 baseline
check. Honest residual (the slice-68 one): a replacement
whose own write is still in flight underneath this read is
outside what a read/write adapter contract can order. The
vault tests pin an add and a passphrase change, verified to
fail on the pre-fix core (exactly the two slice-70 tests) and
pass post-fix. Cache keys moved with the changed core module:
the `vault.mjs` imports in both vault surfaces move to
`?v=13`, and the importing scripts' own keys move to
`vault-ui.js?v=29` and `popup-vault.js?v=35` (the HTML, the
app pins and the root guard, whose core fingerprint is
re-pinned). `extension/src/vault.mjs` is re-synced
byte-identical. Everything here is still **simulated**: no
live Preview (testnet) run is claimed for this fix.

## Final-read lock fix (slice 71)

Slice 70's confirmation read closed the post-write divergence
window for replacements, but the post-write reads are awaits
too and no lock-epoch check ran after them — a lock landing
while the final confirmation read was resolving was never
seen, so the mutation fulfilled and its change stayed sealed
in storage after lock() had dropped the key: an add sealed
its "locked-away" entry, and a passphrase change left the
stored vault sealed under the new passphrase (probe on main
3e23244: final confirmation read gated, lock during it,
release — the add fulfilled and the stored vault held the
entry). persist() now re-checks the epoch after the final
read: when it has moved, the write is rolled back under the
slice-69 double-read guard — the baseline is written back
only when storage still holds the blob just written, so a
replacement the fresh read can see is left exactly as it
landed — and the mutation refuses with the slice-50 error,
so a lock at any point in the seal wins exactly as if the
write had never started. The vault tests pin an add and a
passphrase change, verified to fail on the pre-fix core
(exactly the two slice-71 tests) and pass post-fix. Cache
keys moved with the changed core module: the `vault.mjs`
imports in both vault surfaces move to `?v=14`, and the
importing scripts' own keys move to `vault-ui.js?v=30` and
`popup-vault.js?v=36` (the HTML, the app pins and the root
guard, whose core fingerprint is re-pinned).
`extension/src/vault.mjs` is re-synced byte-identical.
Everything here is still **simulated**: no
live Preview (testnet) run is claimed for this fix.

## Open confirmation re-read fix (slice 72)

openVault's slice-62 post-unlock confirmation is a single
awaited read, and its snapshot can predate a replacement
that lands while it is resolving — the open then handed
out the STALE vault over a storage that no longer holds
its blob: a Forget + re-create landing in that window
resurrected the forgotten vault's entries in memory, the
slice-58 sin one layer up (probe on main 4d888b8:
confirmation read snapshot-gated, storage forgotten and
re-created during its resolution, release — the open
fulfilled and listed the forgotten entry while storage
held the replacement). openVault now re-reads immediately
before handing the vault out — the slice-70 double-read
rule, applied to the open — and refuses on the same
slice-62 error when the fresh read no longer holds the
blob that was unlocked; the replacement is left exactly as
it landed. A replacement whose own write lands after this
final read is outside what a read/write adapter contract
can order — the slice-68 residual, stated honestly, not
hidden; the handed-out vault's first write still refuses
at the slice-63 baseline check in that case, so the
replacement can never be overwritten by it. The vault
tests pin the fix, verified to fail on the pre-fix core
(exactly the 2 slice-72 tests) and pass post-fix. Cache
keys moved with the changed core module: the `vault.mjs`
imports in both vault surfaces move to `?v=15`, and the
importing scripts' own keys move to `vault-ui.js?v=31` and
`popup-vault.js?v=37` (the HTML, the app pins and the root
guard, whose core fingerprint is re-pinned).
`extension/src/vault.mjs` is re-synced byte-identical.
Everything here is still **simulated**: no live
Preview (testnet) run is claimed for this fix. (This
section was restored by slice 78 — slice 72 shipped with
no README
section and no Status-line entry; its board row and code
comments were its record until now.)

## Baseline re-read fix (slice 73)

Slice 63's baseline check is a single awaited read, and its
snapshot can predate a replacement that lands while the read
is resolving — persist then checked a storage that no longer
existed and its write sealed over the replacement: a Forget
plus a backup restore that COMPLETED during the baseline
read's resolution was silently destroyed by the stale
vault's write (probe on main 882fac0: baseline read
snapshot-gated, storage forgotten and the replacement
imported during its resolution, release — the add fulfilled,
storage held the stale vault's blob, and the replacement no
longer opened). persist() now re-reads immediately before
the write — the slice-70 double-read rule, applied to the
pre-write side — and refuses on the same slice-63 error when
the fresh read no longer holds the baseline; the epoch is
checked once more after the new read (the slice-65/71 rule),
and the replacement is left exactly as it landed. A
replacement whose own write is still in flight underneath
this write remains outside what a read/write adapter
contract can order — the slice-68 residual, stated honestly.
The vault tests pin an add and a passphrase change, verified
to fail on the pre-fix core (exactly the two slice-73 tests)
and pass post-fix. Cache keys moved with the changed core
module: the `vault.mjs` imports in both vault surfaces move
to `?v=16`, and the importing scripts' own keys move to
`vault-ui.js?v=32` and `popup-vault.js?v=38` (the HTML, the
app pins and the root guard, whose core fingerprint is
re-pinned). `extension/src/vault.mjs` is re-synced
byte-identical. Everything here is still **simulated**: no
live Preview (testnet) run is claimed for this fix. (Doc
note: slice 72, like slice 68 before it, shipped with no
README section and no Status-line entry — its board row and
code comments were its record; the missing sections and
Status entries were restored by slice 78.)

## Backup-restore re-read fix (slice 74)

The backup import was the one check-then-write left in the
vault modules with no re-verification: vault.mjs's persist
and open got their re-reads in slices 62–73, but
`importSealedBackup` checked the storage was empty with a
single awaited read and wrote on that snapshot alone. Two
windows followed (probes on main 6b9c579). First, a vault
landing from another surface sharing the storage — through
a different adapter instance over the same backend, so
outside the slice-59/61 claim chain — that COMPLETED while
the import's check read was resolving was silently
overwritten by the import's write, breaking this module's
own "restore never overwrites" rule. Second, a replacement
landing while the import's write was resolving — after the
write landed, before its resolution reached the import —
left the import fulfilling and returning the canonical blob
while storage held the other vault: the caller was told the
restore had landed and the user would try to open a vault
that is not there. The import now re-reads immediately
before its write (the slice-73 pre-write re-read) and
refuses on the same already-holds-a-vault error when the
fresh read no longer shows an empty storage, and confirms
its write with a double read after it lands (the slice-68/
70 rule) and refuses with a not-the-stored-vault error when
the storage no longer holds the blob just written; either
way the replacement is left exactly as it landed. A
replacement whose own write is still in flight underneath
the import's write remains outside what a read/write
adapter contract can order — the slice-68 residual, stated
honestly. The backup tests pin all three windows, verified
to fail on the pre-fix module (exactly the three slice-74
tests) and pass post-fix. Cache keys moved with the changed
core module: the `backup.mjs` imports in both vault
surfaces move to `?v=4`, and the importing scripts' own
keys move to `vault-ui.js?v=33` and `popup-vault.js?v=39`
(the HTML, the app pins and the root guard, whose core
fingerprint is re-pinned). `extension/src/backup.mjs` is
re-synced byte-identical. Everything here is still
**simulated**: no live Preview (testnet) run is claimed
for this fix.

## Backup-export re-read fix (slice 75)

The backup export was the last single read left in the
vault modules: `exportSealedBackup` read the sealed blob
once and handed out a backup of that snapshot alone, while
every other read a decision rests on had gained its
re-read in slices 62–74. A replacement landing from
another surface sharing the storage — a Forget +
re-create, or a restore, that COMPLETED while the export's
read was resolving — left the export fulfilling with the
STALE blob while storage held the replacement (probe on
the slice-74 tree: read snapshot-gated, replacement landed
during its resolution, release — the export returned the
stale blob). The harm is quieter than the write-side
races but real: the user files a "backup" of a vault that
no longer exists, and the vault that does exist is never
backed up — discovered only at restore time, when the
filed backup resurrects a forgotten vault and the current
one has no copy. The export now re-reads immediately
before handing the backup out — twice, the slice-70
double-read rule, because the first re-read's snapshot can
itself predate a replacement landing during its
resolution — and refuses with a changed-while-backing-up
error when the storage no longer holds the blob that was
first read; the replacement is left exactly as it landed
and the user backs up again against the vault that is
actually there. A replacement landing after the final
read remains outside what a read/write adapter contract
can order — the slice-68 residual, stated honestly. The
backup tests pin both windows, verified to fail on the
pre-fix module (exactly the two slice-75 tests) and pass
post-fix. Cache keys moved with the changed core module:
the `backup.mjs` imports in both vault surfaces move to
`?v=5`, and the importing scripts' own keys move to
`vault-ui.js?v=34` and `popup-vault.js?v=40` (the HTML,
the app pins and the root guard, whose core fingerprint
is re-pinned). `extension/src/backup.mjs` is re-synced
byte-identical. Everything here is still **simulated**:
no live Preview (testnet) run is claimed for this fix.

## Refresh queue-settle fix (slice 76)

The chrome-storage adapter's refresh() settled its queue
by awaiting the `chain` snapshot taken when refresh
started — the slice-64 flush bug, one caller over. A write
or clear queued while that settle await was in flight was
queued BEFORE refresh captured its queue generation, so
neither the generation check nor the pending count could
see it when it landed during refresh's read: the counts
settled back to zero and refresh adopted its pre-write
snapshot over the queued change, leaving cache and storage
area permanently diverged (probe on the slice-75 tree:
write A gated in flight, refresh started, write B queued
during its settle await, A released, B landed during the
refresh read's resolution, release — refresh returned true
and the cache served the superseded blob; the same
sequence with a Forget left refresh resurrecting the
forgotten vault in cache). refresh() now settles the
slice-64 way — looping until the chain it awaited is still
the whole chain and the generation has stopped moving —
before capturing the generation its read is judged
against. Honest residual (the slice-68 one): a change
whose own write is still in flight underneath the final
read is outside what a read/write adapter contract can
order. The adapter tests pin the fix, verified to fail on
the pre-fix module (exactly the 2 slice-76 tests) and pass
post-fix. Cache keys moved with the changed module: the
`chrome-storage.mjs` import in the popup moves to `?v=7`,
and the popup script's own key moves to `popup-vault.js?v=41`
(the HTML, the app pins and the root guard, whose core
fingerprint is re-pinned). `extension/src/chrome-storage.mjs`
is re-synced byte-identical. Everything here is still
**simulated**: no live Preview (testnet) run is claimed
for this fix. (This section was restored by slice 78 —
slice 76 shipped with no README section and no Status-line
entry; its board row and code comments were its record
until now.)

## Popup export-refresh fix (slice 77)

Slice 75 fixed the backup export inside the core — and on
the review page that fix is complete, because the page's
Web Storage adapter reads its backend live on every read.
The popup is different: its chrome-storage adapter's
`read()` is this instance's synchronous write-through
cache, so slice 75's double re-read inside
`exportSealedBackup` all read the SAME cache. Create,
Open, Restore and Forget have re-read the area first
(`storage.refresh()`) since slice 24, for exactly the case
where a change event is missed — Export was the one
guarded action that never got the step. A replacement
another window committed whose `onChanged` event this
instance missed was therefore invisible to every one of
the export's reads, and the popup handed out a backup of
the stale cached vault while the area held the
replacement: the slice-75 harm, one layer up, through the
one surface its fix could not reach (probe on main
bba543c, at core level: cache stale after a missed event,
export-from-cache returns the replaced vault's blob;
refresh-then-export returns the stored one). The popup's
Export now refreshes before exporting, in the same order
as the other guarded actions; the surface pin is verified
to fail on the pre-fix popup and pass post-fix, and the
popup tests pin the missed-event hazard and the fixed
sequence against the real adapter and backup core. Cache
keys moved with the changed surface script:
`popup-vault.js?v=42` (the HTML, the app pin and the root
guard, whose core fingerprint is re-pinned). No core
module changed, so no `extension/src/` re-sync applies.
Doc note: slice 76, like slices 68 and 72 before it,
shipped with no README section and no Status-line entry —
the missing sections and Status entries for all three were
restored by slice 78, and the boundary guard now fails the
suite on an undocumented slice. Everything here is still **simulated**: no
live Preview (testnet) run is claimed for this fix.

## Missing-sections doc sweep (slice 78)

Three shipped slices — 68, 72 and 76 — landed with no
README section and no Status-line entry; each later
section flagged the gap "for a later sweep", and the
slice-55 derived pin could not catch it, because it only
checks that DOCUMENTED slices appear in the Status line —
an undocumented slice is invisible to it. This sweep
restores the three sections and Status entries from their
board rows and code comments (the fixes themselves are
unchanged; no code in this slice), and closes the class:
the boundary guard now requires the documented slices
from 47 on to be CONTIGUOUS up to the latest one, so the
next slice that ships without its section fails the app
suite in its own PR instead of being flagged for a later
sweep. The new pin is verified to fail on the pre-sweep
README (slices 68, 72 and 76 undocumented) and pass
post-sweep. Everything here is still **simulated**: no
live Preview (testnet) run is claimed for this sweep.

## Failed-write echo-transfer fix (slice 79)

Slice 35 taught the chrome-storage adapter to drop a failed
operation's expected-echo entry: a failed write never echoes,
so leaving the entry would let it swallow a later genuine
external change carrying the same value. The drop assumed
the entry was the failed operation's alone. It is not, when
a duplicate write of the SAME value is queued behind the
failed one: the duplicate pushed no entry of its own
(against `queued` it was a no-op, slice 47) — but because
the first write never landed, the duplicate's set is not a
no-op against the area: it changes the area and fires the
one echo the dropped entry was counting. That echo arrived
unrecognised and was adopted as an external change — the
surface callback fired (a false external-change lock) — and
once the queue had drained, the stale value stayed adopted
over a later write whose own echo was then consumed as its
own: cache "sealed-A", area "sealed-B", permanently (probe
on main 0c95ea5: first set gated to fail, duplicate write,
third write, flush, echoes delivered in commit order). The
failure path now keeps one record per queued operation: the
entry TRANSFERS to the next still-queued operation carrying
the same landed value without an entry of its own, and is
dropped only when no such operation exists — the slice-35
rule, preserved and pinned by its own test. The failure
path's `queued` reset gets the same correction: with later
operations still queued it names the last one's landed
value, not the persisted one they have yet to supersede.
The new tests are verified to fail on the pre-fix adapter
(the duplicate test) and pass post-fix. Cache keys moved
with the changed core module: `chrome-storage.mjs?v=8`,
`popup-vault.js?v=43` (the import, popup.html, the app pin
and the root guard, whose core fingerprint is re-pinned);
the extension copy is re-synced byte-identical. Everything
here is still **simulated**: no live Preview (testnet) run
is claimed for this fix.

## Failed-operation echo recomputation fix (slice 80)

Slice 79's transfer fixed the case where a queued operation
fires an echo it never pushed an entry for. The mirror case
survived it: an operation that DID push an entry can stop
firing its echo when an operation ahead of it fails. A
rewrite of the persisted value queued behind a clear pushes
its entry against the clear's null (`queued` says the area
will hold nothing when the rewrite runs, so its set should
change the area and echo) — but when the clear's remove
FAILS, the area never stopped holding that value, the
rewrite's set is a no-op against the area, and Chrome fires
no onChanged for it. The entry stayed in the multiset
forever: another window's later genuine change back to that
value was consumed as this instance's own echo and never
adopted — cache "sealed-B", area "sealed-A", permanently,
with no surface callback (probe on main 43775f8: area holds
"sealed-A", clear gated to fail, rewrite of "sealed-A"
behind it, flush, then the other instance's B adopted and
its A swallowed). The failure path now recomputes every
still-queued operation's echo expectation against what the
area will actually hold when it runs: starting from the
last persisted value (the failed operation never landed)
and applying each queued operation's landed value in queue
order, an operation keeps or gains an entry exactly when
its value differs from the running expectation and loses
it when it no longer differs. Slice 79's transfer is the
gain case of this walk and slice 35's drop its no-heir
case; if a later operation fails too, its own failure path
re-runs the recomputation from the then-current persisted
value. The new tests are verified to fail on the pre-fix
adapter (exactly the two slice-80 tests) and pass post-fix.
Cache keys moved with the changed core module:
`chrome-storage.mjs?v=9`, `popup-vault.js?v=44` (the
import, popup.html, the app pin and the root guard, whose
core fingerprint is re-pinned); the extension copy is
re-synced byte-identical. Everything here is still
**simulated**: no live Preview (testnet) run is claimed
for this fix.

## Failure-accounting pin sweep (slice 81)

Slices 79–80 rewrote the chrome-storage adapter's failure
accounting, and their tests pinned the headline cases — the
transfer to a duplicate write, the no-heir drop, the mirror
rewrite behind a failed clear, the whole-queue walk. Three
branches the slice-80 code comment claims were exercised by
no test. (1) "If a later operation fails too, its own failure
path re-runs this recomputation from the then-current
persisted value": a clear gated to fail, a write landing
behind it, and a second clear gated to fail — the second
failure recomputes from the value the write landed, the
flush throws that second error and rolls the cache back to
it, and no echo entry survives either failure. (2) The
transfer with a CLEAR as the heir: a write gated to fail,
a clear queued behind it — the recomputation keeps the
clear's null entry against the persisted value, the clear
lands, and its echo is recognised as this instance's own.
(3) A fresh write of the same value after a failed write's
flush rollback is a new operation: it pushes a fresh echo
entry, its echo is recognised, and nothing is left behind
once consumed. All three probes were run against the
adapter on main f82f773 before being pinned — they passed
unmodified, so this slice is test-only (the slice-60
precedent): no app code, no cache keys, no extension
re-sync. Everything here is still **simulated**: no live
Preview (testnet) run is claimed for this sweep.

## Vault-core pin sweep (slice 82)

Slices 61–75 hardened the vault core and the backup module,
and their tests pinned the headline races — concurrent
claims, stale opens, stale writes, replacements landing
during each guarded read. Five branches their code comments
claim were exercised by no test. (1) The slot-claim chain's
"a refused claim does not poison the chain" rule, on both
sides: a create refused because the storage already holds a
vault, and an import refused for the same reason, each leave
the chain usable — after a clear, a later claim on the SAME
storage object lands. (2) The slice-67 rollback's outer
guard: when a lock lands during persist's write AND a
replacement lands after the write but before persist
resumes, the rollback's verification read already sees the
replacement, so no baseline is written back over it (the
slice-69 tests cover a replacement landing DURING that
read). (3) The same guard on the slice-71 path: a lock and
a replacement both landing during the final confirmation
read's resolution leave the replacement intact. (4) Export
validates what it read: a storage holding a blob the core
would refuse at open, or a non-JSON value, is refused at
export instead of being handed out as a backup file that
looks valid. All five probes were run against the core on
main 6f22525 before being pinned — they passed unmodified,
so this slice is test-only (the slice-60/81 precedent): no
app code, no cache keys, no extension re-sync. Everything
here is still **simulated**: no live Preview (testnet) run
is claimed for this sweep.

## Adapter pin sweep (slice 83)

Slices 79–80 rewrote the chrome-storage adapter's failure
accounting, slice 81 pinned its headline branches, and
slice 82 swept the vault core. Three adapter branches the
code comments claim were still exercised by no test. (1)
The slice-80 recomputation's GAIN case for a queued clear:
a second clear queued behind a first clear pushed no echo
entry of its own (against `queued` it was a no-op, slice
47), but when the first clear's remove fails the second
clear's remove is not a no-op against the area — it fires
the one null echo, and the recomputation must give it an
entry so that echo is recognised as this instance's own
(slice 79 pinned the gain for a duplicate write; slice 81
pinned a clear KEEPING an entry behind a failed write —
neither pins a clear gaining one). (2) The recomputation's
LOSE case for a queued clear: a clear behind a write on an
empty area pushed its null entry against the write's value,
but when the write fails the area never stopped being
empty, the clear's remove fires no echo, and the entry
must be dropped or it swallows another window's genuine
Forget (slice 80 pinned the lose case for a write). (3)
refresh()'s failure path: a queued write that fails while
refresh settles the queue makes refresh throw the storage
error and roll the cache back to the persisted value,
exactly like flush — and the error is consumed, so a later
refresh reads normally. All three probes were run against
the adapter on main 9ae6360 before being pinned — they
passed unmodified, so this slice is test-only (the
slice-60/81/82 precedent): no app code, no cache keys, no
extension re-sync. Everything here is still **simulated**:
no live Preview (testnet) run is claimed for this sweep.

## Review-core pin sweep (slice 84)

The pin sweeps turn to the review core. Its nine simple
read reviewers — `getConnectionStatus`, `getConfiguration`,
`getShieldedAddresses`, `getUnshieldedAddress`,
`getShieldedBalances`, `getUnshieldedBalances`,
`getDustBalance`, `getDustAddress` and `getTxHistory` —
were covered only by the surface test (each method exists
in the reviewed set) and the default-reject test: the
disclosure text a user would actually read rested on the
reviewer code alone, while the transfer / signature /
presentation reviewers accumulated per-finding pins
(slices 40–46, 51, 54). This slice pins each read review
method by method: the exact shares, proves (empty for all
nine), keeps-private and warnings, and the resulting risk
— low for the four warning-free reads, medium for the
five whose recognition, linkability or fingerprint
warning is the whole reason they are not low.
`getUnshieldedBalances` is pinned with an empty
keeps-private list on purpose: the totals and the address
they belong to are public-chain data, so the review
honestly lists nothing as kept private. All nine probes
were run against the core on main ad364a5 before being
pinned — they passed unmodified, so this slice is
test-only (the slice-60/81/82/83 precedent): no app code,
no cache keys, no extension re-sync. Everything here is
still **simulated**: no live Preview (testnet) run is
claimed for this sweep.

## Review-core pin sweep, part 2 (slice 85)

Slice 84 pinned the review core's nine simple read
reviewers; the rest of the core was still asserted only in
fragments — one keeps-private line for `connect`
(GROK-57 F4), shares only for `hintUsage` (slice 54), and
the unshown-transaction warning cases for the balance,
submit and proving reviews (slices 43/46). This slice
completes the sweep: `connect` and both `hintUsage`
branches (a named method list, and no list shown), the
shown-transaction cases of `balanceUnsealedTransaction`,
`balanceSealedTransaction`, `submitTransaction` and
`getProvingProvider` (including its invented-surface
line), and the fully-shown `makeTransfer`, `makeIntent`,
`signData` and fresh `presentCredential` reviews are each
pinned method by method — exact shares, proves,
keeps-private and warnings, and the resulting risk (low
for the shown transaction reviews and the fresh
presentation, medium for connect on its session warning,
high for the three value-moving / signing connector
methods). Every case was probed against the core on main
2031661 before being pinned — all passed unmodified, so
this slice is test-only (the slice-60/81–84 precedent):
no app code, no cache keys, no extension re-sync.
Everything here is still **simulated**: no live Preview (testnet) run is claimed for this sweep.

## Mediator pin sweep (slice 86)

Slices 84–85 pinned the review core method by method;
the mediator that sits behind it was still asserted
only in fragments — its error tests checked the entry
count and one or two fields, and nothing pinned what a
decider return other than `"approve"` actually does.
This slice completes the mediation sweep: only the
exact string `"approve"` forwards (eight other returns
— `"yes"`, `"APPROVE"`, `" approve"`, `undefined`,
`null`, `1`, `true` and an object — each reject and
never reach the wallet); the three error entries are
pinned in full (a throwing decider records the review's
method, origin, network and risk with decision `error`
and the failure text; a throwing wallet records
decision `approve`, `forwarded: true` and its failure
text; a request that fails before review records null
origin, network and risk with the clone failure text);
the blocked and forwarded entries are pinned field by
field; and the wallet stub's recorded call (method,
origin, network) and its canned result — which states
nothing was signed, proved, or submitted — are pinned
exactly. Every case was probed against the mediator on
main 6b4efbf before being pinned — all passed
unmodified, so this slice is test-only (the
slice-60/81–85 precedent): no app code, no cache keys,
no extension re-sync. Everything here is still
**simulated**: no live Preview (testnet) run is claimed for this sweep.

## Samples pin sweep (slice 87)

Slices 81–86 pinned the adapter, the vault core, the
review core and the mediator; the fixed sample set
behind all of them was still asserted only in
fragments — the schematic-only scan in the review
tests and the wiring checks on the two surfaces.
This slice pins the set itself: all seven
`SAMPLE_REQUESTS` entries field by field (id, label,
method, origin, network, and params where present);
the fresh and replayed presentation samples share
the one challenge string `sample-challenge-7f3a`
and differ only in `challengeFresh` (and their
labels); the origin-mismatch presentation is the
only one whose origin does not match the tab, with
its own challenge; ids are unique and every origin
is a schematic `.example` host; and `mainnet`
appears only on the submit sample whose label says
it must be blocked — every other sample names a
testnet (Preview / Preprod). Every case was probed
against the samples on main b08842e before being
pinned — all passed unmodified, so this slice is
test-only (the slice-60/81–86 precedent): no app
code, no cache keys, no extension re-sync.
Everything here is still **simulated**: no live
Preview (testnet) run is claimed for this sweep.

## Backup-validation pin sweep (slice 88)

Slices 81–87 pinned the adapter, the vault core, the
review core, the mediator and the sample set; the
backup module's validation branches and the Web
Storage adapter's own branches were still asserted
only by the few examples the original tests used.
This slice pins them one by one: `parseSealedBackup`
refuses non-string input (number, null, undefined,
object, array, boolean) and a whitespace-only string
as not sealed-blob text; JSON scalars (`null`, `42`,
`"x"`, `true`) as not a sealed vault blob; iteration
counts that are non-integer, negative, over the
10,000,000 cap or string-typed; a non-string salt;
and verifier / payload parts with an empty iv, an
empty data or a mistyped field. The canonical form
is pinned too: shuffled input keys and extras inside
the sealed parts come back as exactly the six fields
in the core's order (`version`, `kdf`, `iterations`,
`salt`, `verifier`, `payload`; `iv` before `data`
inside each part). Export refuses a storage whose
read resolves `undefined` exactly as it refuses
`null`, and an import into such a storage lands.
The Web Storage adapter honours a custom key without
touching the default one, refuses a backend missing
any one of getItem / setItem / removeItem (and a null
backend), refuses a non-string or null key, returns
nothing from write, and reads as a live pass-through
of the backend — never a cache. Every case was probed
against the modules on main b1ac806 before being
pinned — all passed unmodified, so this slice is
test-only (the slice-60/81–87 precedent): no app
code, no cache keys, no extension re-sync. Everything
here is still **simulated**: no live Preview (testnet) run is claimed for this sweep.

## Payload-shape validation on open (slice 89)

Opening a vault used to trust the decrypted payload's
shape blindly. A payload can decrypt cleanly under the
right passphrase and still not be a payload this core
sealed — a blob written by a different build, or plain
corruption the GCM tag cannot see because the bytes are
a genuine ciphertext of the wrong shape. On main
db81eff such payloads (sealed in this exact format for
the probe) died on raw TypeErrors
(`payload.entries.map is not a function`), an entry
missing its fields opened silently and listed with
undefined kind/label, and two entries sharing an id
silently collapsed into one. `openVault` now validates
the decrypted payload to the shape the core writes —
an object whose `entries` is an array of well-formed
entries (the addEntry field rules) with unique ids —
and every failure is the vault's own "wrong passphrase
or corrupted vault" error. Regression tests seal
malformed payloads in the real format and were verified
to fail on the pre-fix core (exactly the 4 refusal
tests) and pass now. Everything here is still
**simulated**: no live Preview (testnet) run is claimed
for this fix.

## Exact entry-shape validation on open (slice 90)

Slice 89 validated each entry field's value on open, but
not the entry's exact shape. On main 59344a8 a hand-sealed
payload (in this exact format, under the probe
passphrase) whose entry carried a field this core never
writes — `role: "admin"` — opened cleanly: `getEntry`
handed the foreign field out, and every later persist
re-sealed it verbatim, so data the vault never wrote
would ride inside it forever. An entry missing `origin`
— which `addEntry` always writes, as null when unset —
also opened and listed with the field absent. An entry
this core sealed carries exactly the five fields
`addEntry` writes (`id`, `kind`, `label`, `secret`,
`origin`) — no more, no fewer — and `openVault` now
refuses anything else on the same "wrong passphrase or
corrupted vault" error. Regression tests seal both
malformed shapes in the real format and were verified
to fail on the pre-fix core (exactly the 2 refusal
tests) and pass now. Everything here is still
**simulated**: no live Preview (testnet) run is claimed
for this fix.

## Exact blob-shape validation on open (slice 91)

Slices 89/90 made the payload's entries and each entry's
shape exact on open, but the layers around them were not.
On main 2e1c2b4 a stored blob carrying a top-level field
this core never writes opened cleanly, a sealed payload
part carrying an extra field opened cleanly, and a
hand-sealed payload carrying a field beside `entries`
opened cleanly — each foreign field silently dropped at
the next persist, accepted then erased with no refusal
anywhere. (The one exception proved the rule: an extra
field inside the verifier part was refused only
indirectly, because the payload AAD happens to bind the
whole verifier object.) The blob this core writes
carries exactly six fields (`version`, `kdf`,
`iterations`, `salt`, `verifier`, `payload`), each sealed
part exactly `{ iv, data }`, and the payload object
exactly `{ entries }` — and `openVault` now refuses
anything else: blob and part shape on the vault's
"unsupported vault format" error, before any key is
derived, and payload shape on the same "wrong passphrase
or corrupted vault" error as slices 89/90. The backup
import path is unaffected: `parseSealedBackup` already
canonicalises its input to exactly this shape before the
core's validation runs, so a backup file carrying extra
fields is still restored from its canonical form, as
slice 88 pinned. Regression tests cover all three layers
and were verified to fail on the pre-fix core (exactly
the 3 refusal tests) and pass now. Everything here is
still **simulated**: no live Preview (testnet) run is
claimed for this fix.

## Review-core strictness pin sweep (slice 92)

Test-only, in the slice-83–88 pin-sweep pattern. A
mutation pass over `src/review.mjs` on main ee9b401 found
three strict comparisons doing safety work that no test
pinned — each mutation below passed the whole review
suite before this slice:

- **Freshness is the boolean `true`, not truthiness.** The
  presentation reviewer's replay guard is
  `challengeFresh !== true`. Relaxing it to a truthiness
  test reviewed a presentation carrying
  `challengeFresh: "true"` — the string a pasted request
  (slice 39) realistically carries, since JSON the user
  supplies has no wallet behind it — as fresh, with no
  reject-level warning. The pin runs five truthy stand-ins
  (`"true"`, `"yes"`, `1`, `{}`, `[]`) through the review:
  every one still draws the "no fresh challenge" warning
  and high risk, and only the boolean reviews clean.
- **Origin-match is the boolean `true`, not truthiness.**
  The same class on `originMatchesTab !== true`, the flag
  that binds the presentation to the tab the user is
  looking at: the same five stand-ins all still draw the
  origin-mismatch warning at reject level.
- **The testnet check folds case on both paths.**
  `riskOf` and the blocked-warning check each compare the
  lower-cased network against the testnet list. Dropping
  the fold on the risk path blocked a request whose only
  fault was capitalisation — and left it blocked with no
  labelled-testnet warning, because the warning's own
  check still folded; dropping it on the warning path made
  a review blocked for an unknown method blame a cased
  testnet it should not have. The pins cover both: the
  cased testnet names (Preview, PREPROD) review on their
  merits, a cased MAINNET is blocked AND named by the
  warning, and an unknown method on a cased testnet is
  blocked for the method with no network warning.

Each new test was verified to fail under exactly its own
mutation and pass on the shipped core. No core code
changed, so no cache keys move and no fingerprint is
re-pinned. Everything here is still **simulated**: the
review core judges schematic requests only, and no live
Preview (testnet) run is claimed for these pins.

## Live Preview (testnet) mediation run (CLAUDE-LIVE-8)

The slices above are simulated, and the page and popup still are —
they hold no seed and make no network calls. The RUNNER path is now
live on Preview (testnet), per the owner's order of 2026-11-30: the
slice-1 review core judged real requests from the shared team
wallet, and its decision was load-bearing. A `makeTransfer` request
(10 tNIGHT self-transfer) reviewed **high** with default action
**reject**; carrying the user's explicit approval for that exact
testnet transfer, the runner submitted it through the local proof
server 9.0.2 — transaction identifier
`00b4259de7e0d44a931c133d898ae51ae472b0add7c03fcdd2617afc4327a0f2b2` —
and the settled self-transfer was read back in the wallet state
synced from the hosted Preview (testnet) indexer (full balance restored, new
coin visible). A second request, `submitTransaction` naming
mainnet, reviewed **blocked**; nothing was submitted for it and the
balance was unchanged afterwards. Runbook:
`RUNBOOK-LIVE-PREVIEW.md`; results:
`live-run-results-2026-11-30.json`; the in-repo runner record is
`live/run.mjs`. This supersedes the "no live Preview (testnet) run
exists" wording in the slice sections above for the runner path
only — the page, the popup, credential presentations and origin
binding remain simulated / invented surface, exactly as the honesty
boundary states.

## Entry-argument validation (slice 93)

The exact-shape rule slices 89–91 applied to everything the
vault core READS now applies to what its entry methods are
HANDED. Probing the shipped core on main 458c06f found the
write side trusting its arguments blindly:

- **A caller-supplied `id` was silently dropped.** `addEntry`
  destructured only the four entry fields, so an argument
  carrying `id` (or any other foreign field) was accepted, a
  random id was generated, and the caller believed the entry
  lived under the id it supplied — `getEntry` on that id
  returns nothing. Foreign fields are now refused, not
  ignored.
- **A null argument or patch died on a raw TypeError.**
  `addEntry(null)` failed in the destructuring and
  `updateEntry(id, null)` failed reading the patch — the
  raw-TypeError class slices 19/89 removed from the open
  path, still live on the write path.
- **A string patch "succeeded" as a no-op re-seal.**
  `updateEntry(id, "label")` validated the unchanged entry,
  re-sealed it, and reported success — a typo'd call is
  indistinguishable from a real update.

Both methods now refuse a non-object argument (null, string,
number, array) and any key outside `kind` / `label` /
`secret` / `origin`, with the vault's own errors, before
anything is validated or sealed; a refused call leaves the
entries and the stored blob exactly as they were. The two
regression tests were verified to fail on the pre-fix core
(exactly those 2 tests) and pass now. Cache keys
`vault.mjs` imports `?v=20`, `vault-ui.js?v=38`,
`popup-vault.js?v=48`; root-guard fingerprint re-pinned.
Everything here is still **simulated**: no live run on
Preview (testnet) is claimed for this fix.

## Method strictness in the review core (slice 94)

The strictness rule slice 92 applied to a presentation's
freshness and origin-match flags now applies to the field the
whole review keys on: the method itself. Probing the shipped
core on main 6c1c39e found the reviewer lookup trusting it:

- **An array method reviewed as a real connector call.**
  `Object.hasOwn(REVIEWERS, ["connect"])` coerces its key to
  `"connect"`, so a request whose method was `["connect"]` ran
  the genuine connect reviewer — connect's shares, keeps-private
  and session warning — and reviewed at medium risk on a
  testnet. A malformed request was presented as a real call.
- **The review's method field could be a non-string.** A
  numeric method stayed a number in the review (and in the
  mediator's log entry built from it), so what a surface
  rendered as the method was whatever type the caller sent.

A method now counts only when it is the exact string: the
reviewer lookup and `riskOf`'s known-method check both require
`typeof method === "string"`, and a non-string method takes
the unknown-method path — blocked on any network — under its
string label, so the review's method field is always a string.
The regression tests were verified to fail on the pre-fix core
(exactly the 1 new defect test) and pass now. Cache keys
`review.mjs` imports `?v=3`, `shroud-ui.js?v=8`,
`popup.js?v=7`; root-guard fingerprint re-pinned. Everything
here is still **simulated**: no live run on Preview (testnet)
is claimed for this fix.

## Network strictness in the review core (slice 95)

The strictness rule slices 92 and 94 applied to a presentation's
flags and to the method now applies to the field that gates the
whole review: the network. Probing the shipped core on main
5676ed4 found the testnet gate trusting coercion:

- **An array network reviewed as a genuine testnet request.**
  `String(["preview"])` is `"preview"`, so a request whose
  network was `["preview"]` passed the testnet gate and reviewed
  at medium risk — as did an object whose `toString` returns
  `"preview"`. A malformed request was presented as genuinely
  on Preview (testnet).

A network now counts only when it is the exact string: a shared
`isTestnet` check requires `typeof network === "string"` before
the case-folded comparison, on both the risk path and the
blocked-warning path. A non-string network is blocked, and the
warning names it by its JSON shape (`["preview"]`), not by its
coercion, so the block never reads as if the string had been
supplied. Genuine strings keep matching case-insensitively, as
before. The regression tests were verified to fail on the
pre-fix core (exactly the 1 new defect test) and pass now.
Cache keys `review.mjs` imports `?v=4`, `shroud-ui.js?v=9`,
`popup.js?v=8`; root-guard fingerprint re-pinned. Everything
here is still **simulated**: no live run on Preview (testnet)
is claimed for this fix.

## Rendered-header network strictness in the review core (slice 96)

Slice 95 blocked a non-string network and named it by its JSON
shape in the warning, but one line of the review still trusted
coercion: `formatReview`'s header printed the raw network
through a template literal. Probing the shipped core on main
69fda3c found:

- **A blocked malformed network rendered as a genuine testnet.**
  A request whose network was `["preview"]`, or an object whose
  `toString` returns `"preview"`, was blocked with the correct
  JSON-shaped warning — yet its rendered header read
  `Request: connect from … on preview`, indistinguishable from
  a genuine Preview (testnet) request's header. The one line a
  user reads first presented the malformed request as genuinely
  on Preview (testnet).

The header now names the network through the same rule as the
warning: a shared `networkLabel` helper — a string names
itself, an unset network keeps each site's own wording
(`(unset)` in the warning, `(no network)` in the header), and
anything else is named by its JSON shape, never by its
coercion. The regression test was verified to fail on the
pre-fix core (exactly the 1 new test) and pass now. Cache keys
`review.mjs` imports `?v=5`, `shroud-ui.js?v=10`,
`popup.js?v=9`; root-guard fingerprint re-pinned. Everything
here is still **simulated**: no live run on Preview (testnet)
is claimed for this fix.

## Origin normalisation in the review core (slice 97)

Slice 16 held that a blank origin is no origin at all, and
`normalizeOrigin` judged an origin by its trimmed value — but it
returned the RAW string. Probing the shipped core on main
38a65a4 found:

- **A padded origin was shown, logged and compared with its
  padding intact.** A request whose origin was
  `" https://workshop.example "` reviewed with exactly that
  padded string as its origin: the rendered header showed the
  padding, the mediation log recorded it, and the origin a user
  compared against their active tab was not the origin the core
  had judged. An origin is an exact string; the padding is not
  part of it.

The origin that counts is now the trimmed string everywhere the
review carries it — the review's `origin` field, the rendered
header, the mediation log entry and the presentation binding
check all see the same canonical origin. A whitespace-only
origin is still no origin (slice 16), and an unpadded origin is
unchanged. The regression test was verified to fail on the
pre-fix core (exactly the 1 new test) and pass now. Cache keys
`review.mjs` imports `?v=6`, `shroud-ui.js?v=11`,
`popup.js?v=10`; root-guard fingerprint re-pinned. Everything
here is still **simulated**: no live run on Preview (testnet)
is claimed for this fix.

## Shown-detail normalisation in the review core (slice 98)

Slice 97 fixed the origin: judged trimmed, displayed raw. The
same defect sat in every detail field. Probing the shipped core
on main ce58107 found:

- **A padded shown detail was displayed with its padding.** A
  transfer to `"  addr1xyz  "` for `"  5  "`, a signature over
  `"  hello  "`, a transaction `"  txabc  "`, a claim
  `"  over-21  "` and a contract `"  nightpass  "` all reviewed
  with the padded strings in their Shares/Proves lines — the
  value shown was not the value the blank checks had judged.

Every shown detail is now displayed trimmed — recipient and
intended recipient, amount and intended amount (string amounts;
numbers unchanged), the signed message, the balanced / proved /
submitted transaction, the presentation claim and its contract.
Blank still counts as not shown, exactly as before. The
regression test was verified to fail on the pre-fix core
(exactly the 1 new test) and pass now. Cache keys `review.mjs`
imports `?v=7`, `shroud-ui.js?v=12`, `popup.js?v=11`;
root-guard fingerprint re-pinned. Everything here is still
**simulated**: no live run on Preview (testnet) is claimed for
this fix.

## Method-list normalisation in the review core (slice 99)

Slice 98 trimmed every shown detail — except one list. Probing
the shipped core on main dcdfe2d found:

- **A padded hintUsage method name was displayed with its
  padding.** The usage hint's method list was filtered by each
  name's trimmed value (blank names dropped, slice 54) but the
  surviving names were joined raw, so a request naming
  `"  connect  "` and `" signData "` listed them with their
  padding in the Shares line — the names shown were not the
  names the filter had judged, the slice-98 defect in the one
  reviewer its pass missed.

The method names are now trimmed when the list is built, so
the Shares line names exactly the methods that were judged;
a blank-only list still counts as no list shown (slice 54).
The regression test was verified to fail on the pre-fix core
(exactly the 1 new test) and pass now. Cache keys `review.mjs`
imports `?v=8`, `shroud-ui.js?v=13`, `popup.js?v=12`;
root-guard fingerprint re-pinned (05f07182…). Everything here
is still **simulated**: no live run on Preview (testnet) is
claimed for this fix.

## Method-label strictness in the review core (slice 100)

Slices 95/96 named a non-string network by its JSON shape in
every line of the review — but the method field kept the older
rule. Probing the shipped core on main 33ba5db found:

- **A non-string method was named by its coercion.** Slice 94
  sent a non-string method down the unknown-method path, but
  labelled it with `String()`: `["connect"]` became the method
  `"connect"`, so the formatted header read `Request: connect
  from …` — identical to a genuine connect review's header —
  and the warning called it an unknown method named
  `"connect"`, a method that is in fact known. An object whose
  `toString` returns `"signData"` was likewise labelled
  `"signData"`.

A non-string method is now named by its JSON shape — through a
`methodLabel` helper mirroring `networkLabel` — in the review's
method field, the unknown-method warning and therefore the
formatted header: `["connect"]` reviews as method
`"[\"connect\"]"`, the object as `"{}"`. String methods are
unchanged, and a numeric method's label (`"42"`) is the same
under either rule. The regression test was verified to fail on
the pre-fix core (exactly the 1 new test) and pass now; the
slice-94 test's label expectations were updated to the shape.
Cache keys `review.mjs` imports `?v=9`, `shroud-ui.js?v=14`,
`popup.js?v=13`; root-guard fingerprint re-pinned (2ee25c72…).
Everything here is still **simulated**: no live run on Preview (testnet) is claimed for this fix.

## Mediation error-log method labels (slice 101)

Slice 100 named a non-string method by its JSON shape in the
review itself, but the mediator's pre-review error log (slice
24) still read the method with `String()` coercion. Probing
the shipped mediator on main a5c4f84 found a request that
failed before review (uncloneable params) with method
`["connect"]`, and one with a `toString` object returning
`"connect"`, both logged as method `"connect"` —
indistinguishable in the mediator's own record from a genuine
connect that had errored. The error entry now names the
method through the review core's exported `methodLabel` (JSON
shape for non-strings; a missing method keeps `"(none)"`; a
throwing getter keeps `"(unreadable)"`). The regression test
was verified to fail on the pre-fix mediator (exactly 1 test)
and pass now. Cache keys `review.mjs?v=10`, `mediate.mjs?v=2`
imports in both surfaces, `shroud-ui.js?v=15`, `popup.js?v=14`;
root-guard fingerprint re-pinned (cb777227…). Everything
here is still **simulated**: no live run on Preview (testnet) is claimed for this fix.

## Review-page network labels (slice 102)

Slice 96 named a non-string network by its JSON shape in the
core's `formatReview` header, but the review page UI rendered
its own header — and its mediation log — from the RAW network
through template coercion, so a pasted request with network
`["preview"]` (blocked by the core, risk blocked) still
displayed "on preview" on the page, indistinguishable from a
genuine Preview (testnet) request (probe on main e10ba29: the core
header read `on ["preview"]`, the UI header read
`on preview`). The page now names the network through the
review core's exported `networkLabel` in both places (JSON
shape for non-strings; a missing network keeps
`"(no network)"`). The regression tests were verified to
fail on the pre-fix UI (exactly 2 tests) and pass now. Cache
keys `review.mjs?v=11` imports in both surfaces,
`shroud-ui.js?v=16`, `popup.js?v=15`; root-guard fingerprint
re-pinned (bafe0b49…). Everything here is still
**simulated**: no live run on Preview (testnet) is claimed
for this fix.

## Popup header and log parity (slice 103)

Slice 102 gave the review PAGE an identifying header (method
/ origin / network named through the core's `networkLabel`)
and a mediation log naming origin + network, but the
extension POPUP — the other review surface, including its
pasted-request panel (slice 41) — rendered a review with only
the risk badge and logged mediations by method alone, so a
popup review never said which request, from where, on which
network it was judging. The popup now renders the same header
line, and its log names method / origin / network through
`networkLabel` (JSON shape for non-strings; a missing network
keeps `"(no network)"`). The regression test was verified to
fail on the pre-fix popup (exactly 1 test) and pass now.
Cache key `popup.js?v=16`; root-guard fingerprint re-pinned
(f20c0b1b…). Everything here is still **simulated**: no live
run on Preview (testnet) is claimed for this fix.

## Unserializable-value labels (slice 104)

Slices 95/96/100 named a non-string network/method by its
JSON shape, but the shape rule itself threw on values JSON
cannot serialize — a BigInt or circular network/method made
`networkLabel`/`methodLabel` throw inside `reviewRequest`,
so a malformed request got no review at all instead of a
blocked one named safely (probe on main 64c02a0: network
`10n` threw "Do not know how to serialize a BigInt"; a
circular network threw "Converting circular structure to
JSON"). Both labels now share a `shapeLabel` helper: a value
with no JSON shape (unserializable, or a symbol/function,
which stringify to undefined) is named by an
`(unserializable <type>)` tag no genuine string can read as.
The regression tests were verified to fail on the pre-fix
core (exactly 2 tests) and pass now. Cache keys
`review.mjs?v=12`, `shroud-ui.js?v=17`, `popup.js?v=17`;
root-guard fingerprint re-pinned (07c3b50f…). Everything
here is still **simulated**: no live run on Preview (testnet) is claimed for this fix.

## Backup storage-argument validation (slice 105)

The argument-validation rule slice 93 applied to the entry
methods now applies to the backup module's entry points.
Probing the shipped backup core on main 4e367c5 found
`exportSealedBackup` and `importSealedBackup` dying on raw
TypeErrors for a missing or malformed storage (null/undefined:
"Cannot read properties of null"; a string, number, `{}` or
`{ read: 1 }`: "storage.read is not a function"), where the
vault core's own entry points have always refused up front
with `requireStorage`'s adapter error. `requireStorage` is
now exported by the core and both backup functions call it —
export first; import after the backup text is parsed, so a
bad backup still reports its own error first and a bad
storage is refused before the slot claim touches it. The new
defect test was verified to fail on the pre-fix core (exactly
1 test) and pass now; a second test pins the
parse-before-storage ordering. Cache keys: `vault.mjs`
imports `?v=21`, `backup.mjs` imports `?v=6`,
`vault-ui.js?v=39`, `popup-vault.js?v=49`; root-guard
fingerprint re-pinned (318b1471…). Everything here is still
**simulated**: no live run on Preview (testnet) is claimed
for this fix.

## Blank-passphrase refusal (slice 106)

The vault core's `requirePassphrase` measured raw length, so
a whitespace-only passphrase passed every gate — probing the
shipped core on main 3072180 found `createVault` sealing a
vault under `"   "` and `changePassphrase("   ")` re-sealing
an existing vault under spaces (the old passphrase then
failed; the vault was protected by nothing the user would
guess they had set). Blank counts as none, as with origins
(slice 16) and amounts (slice 44): an all-whitespace
passphrase is now refused with the vault's own "a non-empty
passphrase is required" at create, open and change, and a
refused change seals nothing. The passphrase string itself is
never trimmed for key derivation — a passphrase with content
keeps its surrounding spaces, and its trimmed form is a
different passphrase that fails. The regression tests were
verified to fail on the pre-fix core (exactly 1 test) and
pass now. Cache keys `vault.mjs?v=22` imports,
`vault-ui.js?v=40`, `popup-vault.js?v=50` (union-bumped at
merge over slice 105, which had taken 21/39/49); root-guard
fingerprint re-pinned (92db8412…). Everything here is still
**simulated**: no live run on Preview (testnet) is claimed
for this fix.

## Blank entry fields and stored origins (slice 107)

The entry-field rule now matches the rest of the core.
Probing the shipped core on main 95dc4231 found
`validateEntryFields` measuring label/secret by raw length,
so a whitespace-only label listed as an invisible row and a
whitespace-only secret sealed as an entry protecting nothing
(the slice-106 blank-passphrase defect in the entry fields),
and addEntry/updateEntry stored the caller's origin verbatim,
so a padded origin was sealed and listed with padding intact
and never matched the trimmed origin a presentation is judged
against, while a whitespace-only origin was stored as a string
instead of null. Blank label/secret are now refused with the
vault's own errors at add, update and open (the payload
validation shares the same function); a label/secret with
content keeps its spaces — never trimmed. Origins are stored
by the review core's rule (slices 16/97): trimmed, blank
stored as null. The regression tests were verified to fail
on the pre-fix core (exactly 2 tests) and pass now. Cache
keys `vault.mjs?v=23` imports, `vault-ui.js?v=41`,
`popup-vault.js?v=51`; root-guard fingerprint re-pinned
(510ff96b…). Everything here is still **simulated**: no live
run on Preview (testnet) is claimed for this fix.

## Stored-origin normalisation on open (slice 108)

Slice 107's stored-origin rule now holds on the read side
too. Probing the shipped core on main 89d45da with a
hand-sealed payload in the vault's exact format found
`unlockWith` taking stored entries verbatim, so a blob sealed
before slice 107 (or by any other writer of this format)
handed out a padded origin with its padding intact (never
matching the trimmed origin a presentation is judged against)
and a whitespace-only origin as a string instead of the null
every other layer reads as "no origin" — and every later
persist re-sealed both verbatim, so the defect survived
indefinitely. Entries are now normalised through the same
`storedOrigin` helper on the way in (trimmed, blank as null);
the next persist seals the stored form. The regression test
was verified to fail on the pre-fix core (exactly 1 test) and
pass now. Cache keys `vault.mjs?v=24` imports,
`vault-ui.js?v=42`, `popup-vault.js?v=52`; root-guard
fingerprint re-pinned (a7a14dd2…). Everything here is still
**simulated**: no live run on Preview (testnet) is claimed
for this fix.

## Missing-sections doc sweep (slice 109)

Eight shipped slices — 101 through 108 — landed with no
README section and no Status-line entry, the same doc debt
slice 78 swept for slices 68, 72 and 76; the slice-55 derived
pin could not catch it, because it only checks that
DOCUMENTED slices appear in the Status line — an
undocumented slice is invisible to it. This sweep restores
the eight sections and Status entries from their board rows
(the fixes themselves are unchanged; no code in this slice).
Everything here is still **simulated**: no live Preview (testnet) run is claimed for this sweep.

## Blank storage-adapter keys (slice 110)

Both storage adapters validated their key by raw length, so a
whitespace-only key passed and the vault was stored under
`"   "` (web adapter) or `"  "` (chrome adapter) — a key no
surface names, colliding with any other blank-keyed value in
the same backend or storage area and invisible to anyone
inspecting storage by the real key (probe on main 5698598:
both adapters accepted a blank key and wrote under it). A
blank key is no key, as with origins (slice 16), amounts
(slice 44), passphrases (slice 106) and entry fields
(slice 107): both adapters now refuse a key whose trimmed
length is zero, while a key with content keeps its
surrounding spaces — the key itself is never trimmed. The
sweep covered every raw-length validation in the app: the
base64 field checks are governed by their canonical
re-encoding rules and are cleared, and the two adapter key
checks were the only open sites. The new tests were verified
to fail on the pre-fix adapters (exactly 2 tests, one per
adapter) and pass now. Cache keys `storage.mjs?v=2` and
`chrome-storage.mjs?v=10` imports, `vault-ui.js?v=43`,
`popup-vault.js?v=53`; root-guard fingerprint re-pinned
(2c8f4fe8…); the extension copy is re-synced byte-identical.
Everything here is still **simulated**: no live run on
Preview (testnet) is claimed for this fix.

## Blank entry ids on open (slice 111)

The payload-shape validation on open (slice 89) checked each
entry's id by raw length, so a whitespace-only id passed: a
hand-sealed payload carrying an entry with id `"   "` opened,
listed and was handed out under a blank id, and every later
persist re-sealed it (probe on main 38a1356: the entry opened
and listed with its blank id). This core never seals such an
id — its ids are `randomUUID()` values from addEntry. Blank
counts as none, as with passphrases (slice 106), entry fields
(slice 107) and adapter keys (slice 110): an id whose trimmed
length is zero is now refused on the vault's corruption
error, while an id with content keeps its surrounding spaces
— the id itself is never trimmed. The defect-class sweep
covered every raw-length validation left in the vault core:
this id check was the only open site (the base64 and length
checks elsewhere are governed by their canonical re-encoding
and bucket rules). The new test was verified to fail on the
pre-fix core and pass now. Cache keys: `vault.mjs?v=25`
imports, `vault-ui.js?v=44`, `popup-vault.js?v=54`;
root-guard fingerprint re-pinned (2d87da67…); the extension
copy is re-synced byte-identical. Everything here is still
**simulated**: no live run on Preview (testnet) is claimed
for this fix.

## Internal entry points stripped at hand-out (slice 112)

The built vault object carries the module-internal `sealNew`
/ `unlockWith` entry points beside its public methods, and
`createVault` / `openVault` handed that very object out — so
any holder of an open vault could call
`vault.unlockWith(otherPassphrase, otherBlob)` and silently
swap the open vault's in-memory contents for a DIFFERENT
vault's entries: vault A, open over its own storage, listed
vault B's entry and handed out B's secret while its storage
still held A's blob (probe on main 44bac04), and a following
`sealNew` call replaced the key and emptied the entry map
before its persist refused, leaving the object unlocked over
nothing it could write. The writes failed safe at the
slice-63 baseline check, but the in-memory swap itself is the
slice-62 confusion — a vault whose memory no longer matches
its storage — reachable with no other surface involved. The
internal entry points are the module's alone now:
`createVault` / `openVault` use them on the built object and
hand out a copy without them (the public methods are closures
over the built vault's state, so the copy IS the vault). The
new test was verified to fail on the pre-fix core and pass
now. Cache keys: `vault.mjs?v=26` imports, `vault-ui.js?v=45`,
`popup-vault.js?v=55`; root-guard fingerprint re-pinned
(03f11189…); the extension copy is re-synced byte-identical.
Everything here is still **simulated**: no live run on
Preview (testnet) is claimed for this fix.

## Storage-adapter clear validation (slice 113)

The vault core's storage-adapter check (`requireStorage`) has
always named the contract in its own error — "a storage adapter
with read/write/clear" — but it tested only `read` and `write`.
An adapter carrying both and no `clear` passed every entry
point that rests on the check — `createVault`, `openVault`,
and the backup module's export/import (slice 105) — sealed and
opened without complaint, and the missing member surfaced only
later: both surfaces' Forget calls `storage.clear()` directly,
where it died on a raw TypeError ("storage.clear is not a
function") instead of the vault's adapter refusal (probe on
main 82dc795: a read/write-only adapter was accepted by
createVault, the vault reported unlocked, an export succeeded,
and the Forget call TypeErrored). The check now tests all
three members the contract names — the three every shipped
backend (memory, Web Storage, chrome storage) provides — and
judges the adapter whole, up front, before any key is derived
or any blob is read. The new tests were verified to fail on
the pre-fix core (exactly those 2) and pass now. Cache keys:
`vault.mjs?v=27` imports, `vault-ui.js?v=46`,
`popup-vault.js?v=56`; root-guard fingerprint re-pinned
(c7953484…); the extension copy is re-synced byte-identical.
Everything here is still **simulated**: no live run on
Preview (testnet) is claimed for this fix.

## Mediation-log deep freeze (slice 114)

Slice 10 made the mediator's log read-only from outside —
callers get a frozen copy of frozen entries — but a freeze is
shallow, and one entry field is not a scalar: an entry's
`network` is recorded as the reviewed value itself, so a
request whose network was a non-string (`["preview"]`,
blocked and named by its JSON shape in the review) left a
nested array on its entry that any holder of the log could
still write to. Pushing `"mainnet"` into it landed in the
mediator's own record, so the next log read showed a network
that was never judged (probe on main bc4ce52). Entries are
now frozen all the way down — a `freezeDeep` helper freezes
every value inside an entry before the entry itself, on both
the recorded-entry path and the pre-review error path; a
cycle in a cloned value is frozen once, not chased forever.
The new test was verified to fail on the pre-fix mediator
(exactly that 1) and pass now. Cache keys: `mediate.mjs?v=3`
imports, `shroud-ui.js?v=18`, `popup.js?v=18`; root-guard
fingerprint re-pinned (9d47e6c5…); the extension copy is
re-synced byte-identical. Everything here is still
**simulated**: no live run on Preview (testnet) is claimed
for this fix.

## Wallet-stub calls hand-out (slice 115)

Slice 10 made the mediator's log read-only from outside, and
slice 114 froze its entries deep — but the simulated wallet
stub beside it handed out its live `calls` array itself.
That array is the record tests and surfaces read to prove
what did and did not reach the wallet side, and any holder
could falsify it: pushing a forged `makeTransfer` call into
it, or rewriting a recorded `connect` call's method to
`signData`, both landed in the stub's next `calls` read
(probe on main e220f4b). The stub now keeps its calls
private and hands out a frozen copy of frozen entries — the
mediator-log rule — and each call is frozen deep at record
time (the mediator forwards a clone, so the caller's own
object is never the one frozen on the mediated path). The
new test was verified to fail on the pre-fix stub (exactly
that 1) and pass now. Cache keys: `mediate.mjs?v=4`
imports, `shroud-ui.js?v=19`, `popup.js?v=19`; root-guard
fingerprint re-pinned (3d24b214…); the extension copy is
re-synced byte-identical. Everything here is still
**simulated**: no live run on Preview (testnet) is claimed
for this fix.

## Shared constants frozen (slice 116)

Slices 114 and 115 froze the records the mediator and the
wallet stub hand out — but the review core's own shared
constants were still handed out live. `TESTNETS` is the very
array the testnet gate reads, so any holder of the import
could push `"mainnet"` into it and a mainnet submission
stopped being blocked (probe on main 3f217d9: risk blocked
→ high after the push). The fixed sample set was the same
hand-out on the data side: rewriting the replayed-challenge
sample's `challengeFresh` to `true` in place flipped its
review from high to low risk, silently softening the case
every surface and suite drives. `TESTNETS` and
`REVIEWED_METHODS` are frozen now, and `SAMPLE_REQUESTS` is
frozen all the way down (the array, each sample, its request
and its params): a mutation attempt throws and the gate and
the samples are unchanged. The new tests were verified to
fail on the pre-fix core (exactly 3) and pass now. Cache
keys: `review.mjs?v=13` and `samples.mjs?v=2` imports,
`shroud-ui.js?v=20`, `popup.js?v=20`; root-guard fingerprint
re-pinned (0c8d5540…); the extension copies are re-synced
byte-identical. Everything here is still **simulated**: no
live run on Preview (testnet) is claimed for this fix.

## Review network snapshot (slice 117)

The records around the review core were frozen slice by
slice (114–116), but the review record itself held one
field by reference: `reviewRequest` stored the caller's
`network` value itself, so whoever supplied the request
could rewrite the issued review afterwards by mutating
that value in place — a blocked review of the array
`["preview"]` read `["PREVIEW-LOOKALIKE"]` in its own
formatted header after the caller rewrote the array
(probe on main 041a99a). Every other field the review
carries is a string extracted at review time (the origin
normalised, the details trimmed, the method labelled);
the network is now snapshotted the same way — a deep copy
taken at review time, cycles copied as cycles pointing at
the copy — so the record of what was judged cannot be
rewritten through the request afterwards. The new tests
were verified to fail on the pre-fix core (exactly 3) and
pass now. Cache keys: `review.mjs?v=14` imports,
`shroud-ui.js?v=21`, `popup.js?v=21`; root-guard
fingerprint re-pinned (f1777573…); the extension copy is
re-synced byte-identical. Everything here is still
**simulated**: no live run on Preview (testnet) is claimed
for this fix.

## Mediation record snapshots (slice 118)

Slice 117 snapshotted the network into the review record,
but the two records made from a request still held a value
by reference — and froze it in place. On the simulated
wallet stub's direct path, `handle()` recorded the caller's
`network` value itself and froze it deep: the caller's own
request object came back frozen, and the recorded call WAS
the caller's array (probe on main 051e0a5: a direct
`handle()` left the caller's `["preview"]` frozen). The
mediator's log entry did the same one layer up: it carried
the returned review's network itself, so the log's
deep-freeze landed on the review the caller was handed.
Both records now snapshot the value first — a deep copy,
cycles copied as cycles pointing at the copy, non-objects
carried as themselves — and the freeze lands on the
record's own copy: the caller's request stays theirs to
mutate (and mutating it no longer rewrites the stub's
record), the returned review stays unfrozen, and the log
still shows exactly the network that was judged, frozen
against any holder of the log. The new tests were verified
to fail on the pre-fix core (exactly 2) and pass now.
Cache keys: `mediate.mjs?v=5` imports, `shroud-ui.js?v=22`,
`popup.js?v=22`; root-guard fingerprint re-pinned
(f8eda3a2…); the extension copy is re-synced
byte-identical. Everything here is still **simulated**: no
live run on Preview (testnet) is claimed for this fix.

## Mediation record cycle pins (slice 119)

Slice 118's snapshot fix stated its rule for cyclic values —
"cycles copied as cycles pointing at the copy" — and the
review side of that rule was behaviour-tested in slice 117,
but for the two mediation records it rested on the code
comment alone (pin-sweep precedent: slices 84–88). This
slice pins it. On the wallet stub's direct path, a cyclic
network (`["preview", <itself>]`) is recorded as a copy
whose cycle points at the copy itself — never back at the
caller's value — the caller's value comes back unfrozen,
and the recorded copy is frozen deep, cycle included. In
the mediator's log, the same cyclic network (blocked, as
any non-string network is) is logged as a cycle pointing
at the log's own copy, distinct from both the caller's
value and the returned review's snapshot, whose own cycle
points at itself and which logging leaves unfrozen. And
one shared array handed to two direct stub calls, mutated
between them, is pinned to record-time semantics: the
first record keeps the value it recorded, the second
records the value as it then stood, and a later mutation
rewrites neither. No source changed in this slice — the
shipped behaviour already held; it is now tested instead
of resting on the comment alone. Everything here is still
**simulated**: no live run on Preview (testnet) is claimed
for this sweep.

## Storage-adapter write validation (slice 120)

Both vault storage adapters validated their backend and their
key (slices 88/110), but neither validated the value it was
handed: `write()` passed it straight through. On the Web
Storage adapter the backend's own coercion did the damage —
`write({...})` stored `"[object Object]"`, `write(null)`
stored `"null"`, `write(42)` stored `"42"` — in the vault
slot, replacing the sealed blob with text no open could ever
read, with no error anywhere (probe on main 0ddb3b2). The
chrome adapter had the same hole one layer up: the unchecked
value entered the cache and the queued `area.set`, replacing
the blob in both places. The one value either adapter ever
stores is the vault core's sealed-blob string, so both
writes now refuse anything else — a non-string, or a blank
string, which is no blob at all (blank counts as none, as
with adapter keys in slice 110) — before the backend, cache
or queue is touched, leaving the stored vault exactly as it
was. New tests verified fail-pre (exactly 2) / pass-post
this run. Cache keys: `storage.mjs?v=3` and
`chrome-storage.mjs?v=11` imports, `vault-ui.js?v=47`,
`popup-vault.js?v=57`; root-guard fingerprint re-pinned
(e81da16f…); the extension copy is re-synced byte-identical.
Everything here is still **simulated**: no live run on
Preview (testnet) is claimed for this fix.

## Backup exact shape (slice 121)

Slices 89–91 made the vault core exact-shape on open: a
stored blob carrying a field this core never writes is
refused, because the alternative is "accepted, then erased,
with no refusal anywhere". The backup parser escaped that
rule. `parseSealedBackup` rebuilt a canonical blob from the
six named fields and ran the core's `validateBlob` on the
REBUILT object — so an extra field at the top level, or
inside the verifier or payload part, was silently dropped
before the core's own validation could ever see it (probe on
main 1916c41: all three extras accepted and dropped). The
file a user restores from was not the blob that landed, and
nothing said so. The parser now holds a backup to the core's
exact shape before canonicalising: exactly the six top-level
fields, and exactly `{ iv, data }` in each sealed part —
anything else is refused with the backup module's own
errors, and a refused import writes nothing. A genuine
backup still parses to itself, byte for byte. New test
verified fail-pre (exactly 1) / pass-post this run. Cache
keys: `backup.mjs?v=7` imports, `vault-ui.js?v=48`,
`popup-vault.js?v=58`; root-guard fingerprint re-pinned
(38f17484…); the extension copy is re-synced byte-identical.
Everything here is still **simulated**: no live run on
Preview (testnet) is claimed for this fix.

## Chrome-storage slot shape (slice 122)

Slice 120 stopped the popup's storage adapter WRITING a
non-string into the vault slot, but every READ path still
coerced one away. chrome.storage — unlike Web Storage —
really can hold non-strings, and the adapter's initial load,
`refresh()` and drain reconcile each mapped a present
non-string slot value to null ("no vault"), while the
`onChanged` listener mapped a change event carrying one to
the null that means "removed" (probe on main 24c8b12: a
numeric slot read back null on load and on refresh, and a
later write silently replaced it). A value another writer —
or corruption — left in the slot was discarded with no error
anywhere, and a create or restore then overwrote it with no
already-holds refusal. Every read now judges through one
rule: an absent value is no vault, a string is the blob, and
anything else present is refused with the adapter's own
error, leaving the slot and the cache exactly as they were;
the drain reconcile treats it as a failed read (the landed
state is kept, the next refresh surfaces the error), and a
change event carrying one is never adopted — the surface is
told the stored vault changed, never that it was removed.
New tests verified fail-pre (exactly 2) / pass-post this
run. Cache keys: `chrome-storage.mjs?v=12` import,
`popup-vault.js?v=59`; root-guard fingerprint re-pinned
(88f666d8…); the extension copy is re-synced byte-identical.
Everything here is still **simulated**: no live run on
Preview (testnet) is claimed for this fix.

## Memory-storage write shape (slice 123)

Slice 120 guarded the web and chrome adapters' writes, but
the memory adapter — the third under the same
{ read, write, clear } contract, and the popup's own fallback
storage — assigned whatever its write was handed. A
non-string or blank write silently replaced the sealed blob
with a value no open could ever read, and a write of
undefined or null silently erased the vault record
altogether, with no error anywhere (probe on main 55faf9f:
write(undefined) left the storage reading "no vault",
write(42) left it reading a number, the vault gone in both
cases). The memory adapter's write now refuses anything
that is not the sealed-blob text with its own error, before
the slot is touched, leaving the stored vault untouched;
erasing stays clear()'s job, never write's. New test
verified fail-pre (exactly 1) / pass-post this run. Cache
keys: `vault.mjs?v=28` imports, `vault-ui.js?v=49`,
`popup-vault.js?v=60`; root-guard fingerprint re-pinned
(d479bcc3…); the extension copy is re-synced byte-identical.
Everything here is still **simulated**: no live run on
Preview (testnet) is claimed for this fix.

## Wallet-stub request shape (slice 124)

The simulated wallet stub's `handle()` read `req.method`
blindly. A null or undefined request died on a raw
TypeError, and a string, number or array "request" — or an
object whose method was missing, blank or not a string —
was recorded in the stub's calls as a call with NO method
and answered "simulated undefined result" (probe on main
63131db: handle("connect") and handle(42) each left a
methodless call in the record). The calls list is the
record surfaces read to prove what did and did not reach
the wallet side; a call that names nothing falsifies it.
`handle()` now refuses anything that is not a request
object carrying a non-blank string method — the review
core's own rule for what counts as a method (slices
94/100) — with the stub's own error, before anything is
recorded; a genuine request records and answers exactly
as before, and through the mediator nothing changes
(reviewRequest has already refused a methodless request
before forwarding). New test verified fail-pre (exactly
1) / pass-post this run. Cache keys: `mediate.mjs?v=6`
imports, `shroud-ui.js?v=23`, `popup.js?v=23`; root-guard
fingerprint re-pinned (f6d79a89…); the extension copy is
re-synced byte-identical. Everything here is still
**simulated**: no live run on Preview (testnet) is
claimed for this fix.

## Mediator forwarded flag (slice 125)

The mediator set its log entry's `forwarded` flag before
calling the wallet, so a wallet whose `handle()` threw —
it handled nothing and recorded nothing — still left a
log entry claiming `forwarded: true`, contradicting the
wallet's own record. The flag is now claimed only after
`handle()` succeeds; a refused request is logged with
its error and `forwarded` stays false. (This superseded
the slice-86/slice-10 forwarded-on-error pins, with the
reason recorded in the code.) New test verified fail-pre
(exactly 1) / pass-post in its run. Cache keys:
`mediate.mjs?v=7` imports, `shroud-ui.js?v=24`,
`popup.js?v=24`; root-guard fingerprint re-pinned
(5e5eb2c1…); the extension copy is re-synced
byte-identical. Everything here is still **simulated**:
no live run on Preview (testnet) is claimed for this fix.
(This section was restored by slice 127 — slices 125 and
126 shipped with Status-line entries but no sections,
and the contiguity guard only checks up to the highest
documented slice.)

## Wallet-stub method normalisation (slice 126)

Slice 124 made the simulated wallet stub judge a method
by its trimmed value, but the recorded call and the
canned answer still carried the RAW string: a
` connect ` request was recorded as a call to a method
named ` connect `, padding included, and answered
`simulated  connect  result` (probe on main 5a9c0d1) —
the slice-97 defect (judged trimmed, recorded raw) in
the wallet's own record. The stub now records and
answers the trimmed method that counted. New test
verified fail-pre (exactly 1) / pass-post in its run.
Cache keys: `mediate.mjs?v=8` imports,
`shroud-ui.js?v=25`, `popup.js?v=25`; root-guard
fingerprint re-pinned (65b499a7…); the extension copy
is re-synced byte-identical. Everything here is still
**simulated**: no live run on Preview (testnet) is
claimed for this fix. (Section restored by slice 127,
as above.)

## Wallet-stub origin normalisation (slice 127)

Slice 126 normalised the method the stub records, but
the recorded call still carried the RAW origin. The
review core counts an origin only as a non-blank string
and judges its trimmed value (`normalizeOrigin`, slice
97), yet a direct `handle()` recorded
` https://a.example ` with its padding, a blank origin
as `"   "` instead of no origin, and a non-string
origin (42) as itself (probe on main b18bb50) — so the
stub's record named an origin that is not the one the
review judged, and disagreed with the mediation log's
normalised origin for the same request. The stub now
records `normalizeOrigin`'s value: the trimmed string
that counted, or null for a blank, missing or
non-string origin; through the mediator the two records
now agree, pinned by the new test. New test verified
fail-pre (exactly 1) / pass-post this run. Cache keys:
`mediate.mjs?v=9` imports, `shroud-ui.js?v=26`,
`popup.js?v=26`; root-guard fingerprint re-pinned
(712227e9…); the extension copy is re-synced
byte-identical. Everything here is still **simulated**:
no live run on Preview (testnet) is claimed for this fix.

## Method-label trim (slice 128)

Every string the review shows is shown as judged: the
origin trimmed (slice 97), the shown details trimmed
(slice 98), a usage hint's method names trimmed (slice
99) — and the wallet stub records and answers the
trimmed method (slice 126). The one shown string still
carrying padding the judgement discarded was the
unknown method's own name: `methodLabel` returned a
string method as itself, so a ` connect ` request was
headed `Request:  connect  from ...`, warned as
unknown method `" connect "`, and recorded in the
mediation log under ` connect ` (probe on main
dde8306) — a name with padding no other layer keeps.
A string method is now named by its trimmed value in
`methodLabel`, the one helper both naming sites use
(the review's unknown-method path and the mediator's
pre-review error entry). The judgement does not move:
a padded known name is still not the exact known
method (slice 94), so the request stays blocked —
only its naming is normalised, never its risk. A
non-string method keeps its JSON shape (slice 100)
and an unserializable one its type tag (slice 104).
New test verified fail-pre (exactly 1) / pass-post
this run. Cache keys: `review.mjs?v=15` imports,
`shroud-ui.js?v=27`, `popup.js?v=27`; root-guard
fingerprint re-pinned (4f3a19e1…); the extension
copy is re-synced byte-identical. Everything here is
still **simulated**: no live run on Preview (testnet)
is claimed for this fix.

## Chrome-storage blank-slot refusal (slice 129)

Slice 122 made every read path of the popup's chrome
storage adapter refuse a present non-string slot value
instead of coercing it to "no vault". A present BLANK
string escaped the rule: `slotValue` returned any
string as the blob, so a slot holding `""` or `"   "`
— a value another writer, or corruption, left there —
was adopted as the vault on the initial load, on
`refresh()` and in the drain reconcile: `read()`
served `"   "`, and a change event carrying a blank
was adopted the same way and reported to the surface
as a vault arriving (probe on main dbb6a5b). No write
path in this project can produce a blank — the write
side of every adapter refuses one (slices 120/123:
blank counts as none) — so a blank in the slot is a
foreign value like any other. `slotValue` now refuses
a string with no content with the adapter's own
error, and a change event carrying one takes the
slice-122 foreign-value path: never adopted, never
reported as a removal, the surface still notified
with the value that actually arrived, and the next
guarded refresh surfaces the error. New tests
verified fail-pre (exactly 2) / pass-post this run.
Cache keys: `chrome-storage.mjs?v=13` import,
`popup-vault.js?v=61`; root-guard fingerprint
re-pinned (9dc1925a…); the extension copy is
re-synced byte-identical. Everything here is still
**simulated**: no live run on Preview (testnet) is
claimed for this fix.

## Web-storage read-shape refusal (slice 130)

Slice 120 stopped the review page's Web Storage adapter
WRITING a non-string or blank value, and slices 122/129
made the popup's chrome adapter refuse one on every read
path — but this adapter's `read()` still passed whatever
the backend held straight through as the blob. A slot
holding `""` or `"   "` — a value another writer, or
corruption, left there — was served as the vault, so
`openVault` misreported it as "unsupported vault
format" and `createVault` refused over it as "already
holds a vault" (probe on main a3d3794). No write path
in this project can produce a non-string or a blank,
so a present value that is not a non-blank string is a
foreign value like any other: `read()` now refuses it
with the adapter's own error, leaving the slot exactly
as it was; an absent slot still reads as no vault and
a genuine blob still passes through live. New test
verified fail-pre (exactly 1) / pass-post this run.
Cache keys: `storage.mjs?v=4` import,
`vault-ui.js?v=50`; root-guard fingerprint re-pinned
(316a9010…). Everything here is still **simulated**:
no live run on Preview (testnet) is claimed for this
fix.

## Chrome-storage change-entry shape refusal (slice 131)

Slices 122/129 made the popup's chrome storage adapter
refuse a foreign VALUE carried in a well-formed change
entry (`{ newValue }`) — but the entry's own shape was
never judged. The `onChanged` listener read
`changes[key].newValue` unconditionally, so an entry
that is not a change object at all — a bare value, null,
or undefined present under the key — had its missing
`newValue` coerced to the null that means "removed":
the cache adopted "no vault" and the surface was told
the vault was removed, while the slot still held the
sealed blob; an undefined entry threw inside the
listener outright (probe on main b362eda). Only an
object entry can report a change — its absent
`newValue` is a removal, a present one is judged like
any other value. Anything else is now a foreign event:
never adopted, never a removal, treated as mid-queue
so the drain reconcile and the next `refresh()` re-read
the slot and surface the truth, and the surface is
still notified with the entry that arrived (a nullish
entry reported as undefined, never as the removal
null). New test verified fail-pre (exactly 1) /
pass-post this run. Cache keys:
`chrome-storage.mjs?v=14` import, `popup-vault.js?v=62`;
root-guard fingerprint re-pinned (3090e547…). The
extension copy is re-synced byte-identical. Everything
here is still **simulated**: no live run on
Preview (testnet) is claimed for this fix.

## Chrome-storage get-result shape refusal (slice 132)

Slices 122/129 made the popup's chrome storage adapter
refuse a foreign VALUE inside a well-formed get result,
and slice 131 judged the change entry — but the get
result's own shape was never judged. Every read path
(the initial load, `refresh()` and the drain reconcile)
read `stored[key]` off whatever `area.get` resolved, so
a result that is not a key→value record at all — a bare
string, a number, an array, null (a differently shaped
backend, a mocked area, corruption in the plumbing) —
yielded undefined for the key and was adopted as null,
"no vault": `read()` served "no vault" while the slot
still held the sealed blob, and a create or restore
then overwrote it with no already-holds refusal
anywhere (probe on main b362eda: get resolving
"sealed-real", 42 and ["sealed-real"] each loaded as
`read()` = null, and refresh agreed). A non-record
result is now refused with the adapter's own error
wherever a read would judge by it — the load refuses,
`refresh()` surfaces it, the reconcile treats it as a
failed read — leaving the slot and the cache exactly
as they were. New test verified fail-pre (exactly 1) /
pass-post this run. Cache keys:
`chrome-storage.mjs?v=15` import, `popup-vault.js?v=63`;
root-guard fingerprint re-pinned (26bd12a9…). The
extension copy is re-synced byte-identical. Everything
here is still **simulated**: no live run on
Preview (testnet) is claimed for this fix.

## Chrome-storage change-entry record refusal (slice 133)

Slice 131 judged the change entry's shape — but only
against non-objects. An ARRAY entry passes its
`typeof entry === "object"` check, so the popup
adapter's change listener read `entry.newValue` off the
array, got undefined, and coerced it to the null that
means "removed": the cache adopted "no vault" and the
surface was told the vault was removed, while the slot
still held the sealed blob (probe on main 24df176:
entry `["sealed-real"]` -> `read()` null, surface told
null, slot untouched). Slice 132 already refuses an
array as a get RESULT for exactly this reason — a
change entry must be a change RECORD the same way. An
array entry is now a foreign event like any other
non-object entry (slice 131): never adopted, never a
removal, treated as mid-queue so the drain reconcile
and the next `refresh()` re-read the slot, and the
surface is still notified with the entry that arrived.
A genuine change and a genuine removal still land.
New test verified fail-pre (exactly 1) / pass-post this
run. Cache keys: `chrome-storage.mjs?v=16` import,
`popup-vault.js?v=64`; root-guard fingerprint re-pinned
(0929cebd…). The extension copy is re-synced
byte-identical. Everything here is still
**simulated**: no live run on Preview (testnet) is
claimed for this fix.

## Chrome-storage foreign-entry branch pins (slice 134)

Pin sweep (the slice-81/83 pattern), test-only. Slices
131/133 gave the popup adapter's change listener a
foreign-entry branch — an entry that is not a change
record is never adopted and never a removal — but two of
its paths rested on the code comments alone. The
load-window path: a foreign entry arriving during the
initial load only marks the load dirty, exactly as a
genuine load-window change has since slice 58 — the
surface callback does not fire (the adapter has not been
returned yet) and the load re-reads past the event and
adopts the area's true value. The mid-queue path: a
foreign entry arriving while this instance's own write
is still in flight is never adopted, the surface is
still told with the entry that arrived — a nullish entry
reported as undefined, never the null that means
"removed" — and the queued write still lands and is
what the cache serves after the drain. Both are now
behaviour-tested. Verified by mutation this run:
dropping the branch's load special-case fails the
load-window pin (exactly 1), and reporting the entry
itself instead of `entry ?? undefined` fails the
mid-queue pin. No shipped code changes, so no cache-key
bump and no fingerprint re-pin. Everything here is
still **simulated**: no live run on Preview (testnet)
is claimed for this sweep.

## Chrome-storage change-area refusal (slice 135)

The popup subscribes to the GLOBAL
`chrome.storage.onChanged`, which fires for every storage
area (local, sync, session, managed), but the adapter's
listener never looked at the event's area name — so a
change to the same key in a DIFFERENT area was judged as
this slot's change: its value was adopted as the vault,
its removal entry nulled the cache and told the surface
the vault was removed, and it could even consume one of
this instance's own pending echoes — while the local slot
still held the sealed blob untouched (probe on main
c8be7ba: a "sync"-area value event replaced `read()` with
the sync value; a "session"-area removal event then
nulled it, the slot still holding the real blob). The
adapter now names its area — the factory takes
`areaName` ("local", the popup's area, by default; a
blank name is refused, as with the key in slice 110) and
the popup passes it explicitly — and an event naming a
different area is not this adapter's event at all: not
adopted, not a removal, not an echo, never reported to
the surface, and it does not mark the initial load dirty.
An event carrying no area name (an injected fake calling
the listener with one argument) is judged as this area's,
exactly as before. Verified by mutation this run:
dropping the area guard fails exactly 2 of the new tests
(the adoption pin and the load pin). Cache keys:
chrome-storage import `?v=17`, popup-vault.js `?v=65`,
core fingerprint re-pinned. Everything here is still
**simulated**: no live run on Preview (testnet) is
claimed for this slice.

## Chrome-storage change-record refusal (slice 136)

The change listener judged the change ENTRY's shape
(slices 131/133), the get RESULT's shape (slice 132) and
the event's AREA name (slice 135) — but never the
`changes` argument's own shape. It read the key off
whatever it was handed, so a `changes` argument that is
not a key→change record at all (null, a bare value, an
array — a differently shaped backend, a mocked emitter,
corruption in the plumbing) failed the key check and was
dropped in silence: no adoption, but also no reconcile
and no surface notice. When the slot really had changed
underneath, the cache kept serving the superseded blob
permanently and the surface was never told to lock
(probe on main c2699c7: the slot moved to a new value,
events carrying `["sealed-elsewhere"]`,
`"sealed-elsewhere"`, `42` and `null` each left `read()`
serving the old value with zero surface callbacks; the
same event during the initial load did not even mark
the load dirty, so the load adopted its pre-change
snapshot). A non-record `changes` argument is now a
foreign event like a foreign entry: never adopted,
never a removal, never an echo — it is treated as
mid-queue so the drain reconcile and the next
`refresh()` re-read the slot and surface the truth, the
surface is still notified with the value that actually
arrived (a nullish one as undefined, never as the null
that means "removed"), and during the initial load it
only marks the load dirty. A well-formed record that
simply does not name this key stays silently ignored —
other keys change all the time. Verified by mutation
this run: dropping the record guard fails exactly the
3 new tests. Cache keys: chrome-storage import `?v=18`,
popup-vault.js `?v=66`, core fingerprint re-pinned.
Everything here is still **simulated**: no live run on
Preview (testnet) is claimed for this slice.

## Chrome-storage change-area-name refusal (slice 137)

Slice 135 judged the event's area name's VALUE, but its
check required a non-empty string before comparing — so
an event whose area argument was not a name at all (a
number, an array, an object, a boolean, a blank string —
a differently shaped backend, a mocked emitter,
corruption in the plumbing) fell through and was judged
as THIS area's event: its value was adopted as the
vault, its removal entry nulled the cache and told the
surface the vault was removed, and it could consume a
pending own echo, while the slot's true state was never
established (probe on main fdb51d5: events carrying `42`,
`["local"]`, `{ name: "local" }`, `""` and `true` as the
area each replaced `read()` with the event's value). An
event whose area cannot be named cannot be confirmed as
this adapter's, so it is now a foreign event like a
foreign entry (slice 131) or a non-record `changes`
argument (slice 136): never adopted, never a removal,
never an echo — treated as mid-queue so the drain
reconcile and the next `refresh()` re-read the slot, the
surface still notified with the value that arrived
(undefined when the event carries none, never the null
that means "removed"), and during the initial load it
only marks the load dirty. An event carrying no area
argument at all (undefined) is still judged as this
area's, exactly as slice 135 left it. Cache keys:
chrome-storage import `?v=19`, popup-vault.js `?v=67`,
core fingerprint re-pinned. Everything here is still
**simulated**: no live run on Preview (testnet) is
claimed for this slice.

## Chrome-storage foreign-event mid-queue pins (slice 138)

Pin sweep, test-only (the slice-60/81/134 precedent — no
shipped code changes, so no cache keys move). Slices 136
and 137 each pinned their foreign branch's idle, echo and
load-window paths, but the branches' MID-QUEUE claim —
treated as mid-queue so the drain reconcile re-reads the
slot — rested on the code comments alone, exactly the gap
slice 134 closed for the foreign entry. Both paths are
now behaviour-tested: a non-record `changes` event
(slice 136) and a malformed-area event (slice 137)
arriving while this instance's own write is gated in
flight are never adopted and never reported as a
removal; the surface is told with the value that arrived
(a nullish `changes` as undefined, never the removal
null; a malformed-area event with the value its entry
carried); the queued write still lands — after the
external commit it supersedes — and is what the cache
serves after the drain; and the drain reconcile re-reads
the slot exactly once, counted on the area's `get`.
Mutation-verified this run: dropping either branch's
mid-queue marking leaves its drain with no reconcile read
and fails exactly that branch's new test. Everything here is still **simulated**: no live run on Preview (testnet) is claimed for this slice.

## Next slices

- Real request mediation (intercepting a site's actual connector
  calls) is a later, separately-claimed build — the connector surface
  it would need is partly invented today (see the honesty boundary).
  Slice 4 above is its simulated precursor, not the real thing.

---

Cardano (ADA): addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v

Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.
