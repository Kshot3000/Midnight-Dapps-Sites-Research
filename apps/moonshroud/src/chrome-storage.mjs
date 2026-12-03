// Moonshroud vault storage adapter for the extension popup
// (CLAUDE-SHROUD-17, slice 17).
//
// Slices 8/15 kept the popup vault on the in-memory adapter only, and
// the README named the follow-on explicitly: "Persisting the vault
// inside the extension popup (it would need the manifest's first
// permission) is a later, separately-claimed decision". This slice is
// that claim. The manifest now requests exactly one permission —
// "storage" — and nothing else: still no host access, no content
// scripts, no background worker, no network.
//
// The vault core's storage shape is synchronous ({ read, write,
// clear }) while chrome.storage.local is promise-based, so this
// adapter is a write-through cache: an async factory loads the one
// sealed blob out of the extension storage area once, the core then
// reads and writes the cache synchronously, and every write is also
// queued to the storage area in order. flush() awaits the queue and
// rethrows the last storage error, so a surface can tell the user
// when a write did not land instead of pretending it persisted.
// Since CLAUDE-SHROUD-22 (GROK-64 F1) a failed flush also rolls the
// cache back to the last value the storage area actually holds: a
// write that never landed must not keep serving from the cache —
// before this fix a failed restore left the blob in the cache, so a
// retry was refused as "already holds a vault" and Open unlocked a
// vault that existed nowhere on disk.
//
// What is stored — and what is not:
// - One string under one key: the vault's sealed blob (format
//   version, KDF parameters, salt, AES-256-GCM ciphertext). Labels,
//   origins and secrets exist only inside that ciphertext.
// - The passphrase is never passed to, derived by, or stored by this
//   adapter. Anyone who can read this browser profile's extension
//   storage can copy the blob; its only protection is the
//   passphrase, exactly as strong as the passphrase is. The vault
//   remains a local security claim, not on-chain privacy, and not
//   an audited password manager.
// - clear() removes the blob from the cache and the storage area
//   outright ("forget this device") — after it, nothing short of a
//   backup the user made themselves can bring the vault back.

export const POPUP_VAULT_KEY = "moonshroud.vault.v1";

// Build a vault-core storage adapter over a chrome.storage.local-
// shaped area ({ get, set, remove }, all promise-returning). `area`
// is injected so tests drive it with a fake; the popup passes
// chrome.storage.local. The factory is async because the existing
// blob must be loaded into the cache before the core can read it.
//
// Cross-instance coherence (CLAUDE-SHROUD-24, GROK-65 F1): slice 17
// loaded the blob once per popup instance and never refreshed, so
// two open instances diverged — one created over the other's stored
// vault, and one opened before a Forget still opened the forgotten
// vault. Two defences now hold the stated rules across instances:
// (1) when the caller passes chrome.storage.onChanged as
// `onChanged`, the adapter follows external changes to its key —
// the cache and the persisted marker move to the new value, and
// `onExternalChange` fires so the surface can lock and drop an open
// vault another window replaced or removed; a change whose value
// this instance itself wrote is its own write echoing back and is
// ignored — recognised against the multiset of this instance's
// writes not yet echoed (CLAUDE-SHROUD-30, GROK-68 F3: comparing
// against the cache alone missed an older write's echo when two
// writes queued back to back, and the instance locked itself as if
// another window had changed the vault). (2) `refresh()` re-reads
// the area on demand; the popup
// calls it before Create / Open / Restore, so a guarded decision is
// never made from a cache known to be stale even if a change event
// was missed.
export async function createChromeStorageCache({ area, areaName = "local", key = POPUP_VAULT_KEY, onChanged, onExternalChange } = {}) {
  if (
    !area ||
    typeof area.get !== "function" ||
    typeof area.set !== "function" ||
    typeof area.remove !== "function"
  ) {
    throw new Error("the chrome storage adapter requires an area with get/set/remove");
  }
  // The change events this adapter follows belong to ONE
  // storage area (CLAUDE-SHROUD-135): the caller names it with
  // `areaName` — "local", the popup's area, by default — and
  // the listener below ignores any event that names a
  // different one (see the listener note). A blank name is no
  // name, as with the key below.
  if (typeof areaName !== "string" || areaName.trim().length === 0) {
    throw new Error("the chrome storage adapter requires a non-empty area name");
  }
  // A blank key is no key (CLAUDE-SHROUD-110): the check measured
  // raw length, so a whitespace-only key passed and the vault was
  // stored under "  " — a key no surface names, colliding with
  // any other blank-keyed value in the same storage area. Blank
  // counts as none, as with origins (slice 16), amounts
  // (slice 44), passphrases (slice 106) and entry fields
  // (slice 107); a key with content keeps its surrounding
  // spaces — the key itself is never trimmed. The web storage
  // adapter's identical check is fixed in the same slice.
  if (typeof key !== "string" || key.trim().length === 0) {
    throw new Error("the chrome storage adapter requires a non-empty key");
  }
  // The slot holds the sealed blob text or nothing
  // (CLAUDE-SHROUD-122): slice 120 stopped this adapter WRITING
  // a non-string into the slot, but every read path still
  // coerced one away — the initial load, refresh() and the
  // drain reconcile each mapped a present non-string value to
  // null ("no vault"), and the onChanged listener did the same
  // to a change event, so a value another writer (or corruption)
  // left in the slot was silently discarded: the cache adopted
  // "removed", and a create or restore then overwrote the
  // foreign value with no already-holds refusal anywhere (probe
  // on main 24c8b12: a numeric slot read back null on load and
  // on refresh, and a later write replaced it). chrome.storage
  // — unlike Web Storage — really can hold non-strings, so a
  // present value that is not a string is refused with the
  // adapter's own error wherever a read would judge by it; the
  // slot and the cache are left exactly as they were.
  const slotValue = (stored) => {
    // Only a result RECORD can report the slot
    // (CLAUDE-SHROUD-132): slices 122/129 judged the VALUE a
    // well-formed result carries, and slice 131 judged the
    // change ENTRY, but the get result's own shape was never
    // judged — the load, refresh() and the drain reconcile
    // each read stored[key] off whatever area.get resolved,
    // so a result that is not a key→value record at all (a
    // bare string, a number, an array, null — a differently
    // shaped backend, a mocked area, corruption in the
    // plumbing) yielded undefined for the key and was
    // adopted as null, "no vault": read() served "no vault"
    // while the slot still held the sealed blob, and a
    // create or restore then overwrote it with no
    // already-holds refusal anywhere (probe on main
    // b362eda: get resolving "sealed-real", 42 and
    // ["sealed-real"] each loaded as read() = null and
    // refresh() agreed). A non-record result is a foreign
    // result like a foreign value (slice 122): refused with
    // this adapter's own error wherever a read would judge
    // by it — the load refuses, refresh() surfaces it, the
    // reconcile treats it as a failed read — leaving the
    // slot and the cache exactly as they were.
    if (!stored || typeof stored !== "object" || Array.isArray(stored)) {
      throw new Error("the chrome storage adapter got a storage result that is not the vault slot record");
    }
    const value = stored[key];
    if (value === undefined || value === null) return null;
    if (typeof value === "string" && value.trim().length > 0) return value;
    // A blank string is not the sealed blob text either
    // (CLAUDE-SHROUD-129): slice 122 refused a present
    // non-string, but a present BLANK string — "", "   " — still
    // passed as the blob, so the load, refresh() and the drain
    // reconcile each adopted it as the vault: read() served
    // "   ", the surface was told a vault had arrived, and the
    // slot's foreign content was legitimised instead of refused
    // (probe on main dbb6a5b: a blank slot loaded as read()=
    // "   " and a blank change event was adopted the same way).
    // No write path in this project can produce a blank — the
    // write side of every adapter refuses one (slices 120/123:
    // blank counts as none) — so a blank in the slot is a
    // foreign value like any other, refused with this adapter's
    // own error, leaving the slot and the cache untouched.
    throw new Error("the chrome storage adapter found a value in the vault slot that is not the sealed blob text");
  };
  // CLAUDE-SHROUD-58: the initial load is a storage-area read
  // like any other, and it used to run BEFORE the onChanged
  // listener below was registered — so an external change that
  // committed while the load was in flight was never delivered
  // to this instance at all, and the load then adopted its
  // pre-change snapshot over it: cache "sealed-v1", area
  // "sealed-elsewhere", permanently, with no surface callback
  // (probe on main 42886df: gated initial get, external commit
  // + event during it — zero listeners registered at that
  // point — release; divergence with no later reconcile). The
  // listener is now registered BEFORE the load, events that
  // arrive during it only mark the load dirty, and the load
  // re-reads until a read completes with nothing arriving
  // during it — the slice-53/56 rule, applied to the adapter's
  // first read. The surface callback does not fire for a
  // load-window change: the adapter has not been returned yet,
  // and the value the load finally adopts IS the changed
  // value, so the surface starts from the true state.
  let loading = true;
  let loadDirty = false;
  let cache = null;
  // The last value the storage area is known to hold — the initial
  // load, updated by every queued operation that succeeds. This is
  // the rollback target when a later operation fails.
  let persisted = null;
  // CLAUDE-SHROUD-47 (GROK-74 F1): the value the area will hold
  // once every queued operation has run. Slice 35 compared each
  // new write/clear against `persisted` — the last value that had
  // LANDED — so a second clear() queued while the first remove was
  // still pending still saw the blob as persisted and queued a
  // second expected null echo; Chrome fires only one onChanged for
  // the one real removal, so the stale null stayed and later
  // swallowed another window's genuine Forget. Echo decisions are
  // now made against `queued`: an operation pushes an expected
  // echo only when its value differs from what the area will
  // already hold when it runs. `queued` moves on every write/clear
  // and on every external change this instance follows, and resets
  // to `persisted` when an operation fails (that operation never
  // landed, so the queue's expectation falls back to what the
  // area actually holds).
  let queued = null;

  let chain = Promise.resolve();
  let lastError = null;
  // CLAUDE-SHROUD-35 (GROK-71 F2): a pendingEchoes entry is dropped
  // when its queued operation FAILS — a failed write/remove never
  // echoes, so leaving the entry would let it swallow a later
  // genuine external change carrying the same value. `echoPushed`
  // records whether this operation pushed an entry at all: a no-op
  // write/clear (value already equal to `queued`) pushes none,
  // because Chrome fires no onChanged for re-setting the stored
  // value or removing an absent key, so that echo never arrives.
  const pendingEchoes = [];
  // CLAUDE-SHROUD-52: an external change adopted MID-QUEUE diverged
  // the cache from the storage area for good. applyExternal moved
  // cache/persisted/queued to the external value, but this
  // instance's already-queued writes still landed afterwards and
  // overwrote the area — and their echoes were then consumed as
  // own echoes, so nothing ever moved the cache back: read() kept
  // serving the external blob while the area held this instance's
  // (probe on main 38740e2: write gated in flight, external value
  // adopted, gate released — cache "sealed-elsewhere", area
  // "sealed-mine", permanently). chrome.storage only reports
  // COMMITTED writes, so an external event that arrives while this
  // instance's queue is pending names a write that committed
  // BEFORE this instance's queued writes land: those writes
  // supersede it in the area. Such a change is therefore NOT
  // adopted into cache/persisted/queued while the queue is
  // pending — the surface callback still fires (locking is the
  // safe direction) — and when the queue drains, the adapter
  // reconciles all three against what the area actually holds,
  // which also covers the all-writes-failed case, where the area
  // still holds the external value.
  let pendingOps = 0;
  let midQueueExternal = false;
  // CLAUDE-SHROUD-53: the slice-52 drain reconcile itself opened
  // a race window. It awaited area.get() with pendingOps already
  // back at 0, so a write queued during that read (cache/queued
  // moved to the new value, its operation chained behind the
  // reconcile) was clobbered when the reconcile adopted the
  // pre-write value: cache/persisted/queued reset to the old
  // landed value, the new operation then landed in the area and
  // its echo was consumed as an own echo — cache "sealed-mine",
  // area "sealed-second", permanently (probe on main 9a7b603:
  // gated reconcile get, write during it, release — divergence
  // after flush). `reconciling` marks the read as still part of
  // the queue for external-change purposes, and the reconcile
  // adopts its read only when nothing new queued or arrived
  // during it; otherwise it defers to the next drain / re-reads.
  // CLAUDE-SHROUD-56: refresh() below does its own area.get()
  // outside the queue, and it was never given the same treatment:
  // an external change arriving during a refresh read was
  // adopted by applyExternal (cache/persisted/queued moved, the
  // surface callback fired) and then clobbered when refresh
  // adopted its pre-change snapshot over it — cache "sealed-v1",
  // area "sealed-elsewhere" after refresh, permanently (probe on
  // main b5152aa: gated refresh get, external commit + event
  // during it, release — divergence with no later reconcile).
  // refresh() now reads under the same `reconciling` guard and
  // adopts its read only when nothing queued or arrived during
  // it, re-reading otherwise — the slice-53 rule, applied to the
  // adapter's other storage-area read.
  let reconciling = false;
  // CLAUDE-SHROUD-56: a queue generation, bumped by every
  // write/clear. The drain reconcile only needs pendingOps —
  // operations queued during its read are chained behind it and
  // cannot land first — but refresh() reads OUTSIDE the chain,
  // so a write queued during its read can land before the read
  // completes, leaving pendingOps back at 0 with the read
  // already stale. refresh() compares generations instead.
  let queueSeq = 0;
  // CLAUDE-SHROUD-79: one record per queued operation, in queue
  // order. The failure path below needs to know which operations
  // are still queued behind the one that failed — until this
  // slice it accounted for a failure as if the failed operation
  // were the only one in flight.
  const opRecords = [];
  const enqueue = (op, landed, echoPushed = false) => {
    pendingOps++;
    const record = { landed, echoPushed };
    opRecords.push(record);
    chain = chain.then(async () => {
      try {
        await op();
        persisted = landed;
        lastError = null;
      } catch (error) {
        lastError = error;
        // CLAUDE-SHROUD-79: the slice-35 accounting assumed the
        // failed operation's echo entry was the failed
        // operation's alone. A duplicate write of the SAME value
        // queued behind it pushed no entry of its own (against
        // `queued` it was a no-op, slice 47) — but because the
        // first write never landed, the duplicate's set is NOT a
        // no-op against the area: it changes the area and fires
        // the one echo the removed entry was counting. That echo
        // then arrived unrecognised, was adopted as an external
        // change (the surface callback fired — a false
        // external-change lock), and once the queue had drained
        // the stale value stayed adopted while a later write's
        // own echo was consumed as its own: cache and area
        // diverged permanently (probe on main 0c95ea5: write A
        // gated to fail, write A again, write B, flush, deliver
        // A's echo then B's — cache "sealed-A", area "sealed-B").
        // The entry therefore TRANSFERS to the next still-queued
        // operation carrying the same landed value without an
        // entry of its own; only when no such operation exists
        // is it dropped, exactly as slice 35 required. The
        // `queued` reset gets the same correction: with later
        // operations still queued it names the last one's landed
        // value, not the persisted one those operations have yet
        // to supersede.
        // CLAUDE-SHROUD-80: the transfer fixed only half of the
        // accounting — the mirror case survived it. Every queued
        // operation's echo expectation was computed against
        // `queued`, which assumed the failed operation WOULD
        // land; when it does not, a later operation that pushed
        // an entry can turn into a no-op against the area (its
        // set re-writes the value the area never stopped holding,
        // so Chrome fires no onChanged for it), and its entry
        // then stays in the multiset forever, swallowing the
        // next genuine external change carrying that value
        // (probe on main 43775f8: area holds "sealed-A", clear
        // gated to fail, write "sealed-A" behind it — its entry
        // pushed against the clear's null — flush, then another
        // instance's B adopted and its A swallowed as an own
        // echo: cache "sealed-B", area "sealed-A", permanently,
        // no surface callback). The failure path therefore now
        // RECOMPUTES every still-queued operation's expectation
        // against what the area will actually hold when it runs:
        // starting from `persisted` (the failed operation never
        // landed) and applying each queued operation's landed
        // value in queue order, an operation keeps / gains an
        // entry exactly when its value differs from the running
        // expectation, and loses it when it no longer differs.
        // The slice-79 transfer is the gain case of this walk
        // (the failed operation's own entry is dropped first;
        // entries are a value multiset, so drop + re-push is the
        // transfer), and the slice-35 drop is its no-heir case.
        // If a later operation fails too, its own failure path
        // re-runs this recomputation from the then-current
        // `persisted`.
        const at = opRecords.indexOf(record);
        if (at !== -1) opRecords.splice(at, 1);
        if (echoPushed) {
          const echoAt = pendingEchoes.indexOf(landed);
          if (echoAt !== -1) pendingEchoes.splice(echoAt, 1);
        }
        let expected = persisted;
        for (const r of opRecords) {
          const willEcho = r.landed !== expected;
          if (willEcho && !r.echoPushed) {
            pendingEchoes.push(r.landed);
            r.echoPushed = true;
          } else if (!willEcho && r.echoPushed) {
            const echoAt = pendingEchoes.indexOf(r.landed);
            if (echoAt !== -1) pendingEchoes.splice(echoAt, 1);
            r.echoPushed = false;
          }
          expected = r.landed;
        }
        queued = opRecords.length > 0 ? opRecords[opRecords.length - 1].landed : persisted;
      }
      // A settled operation is no longer queued behind anything
      // (the failure path already removed its own record).
      const settledAt = opRecords.indexOf(record);
      if (settledAt !== -1) opRecords.splice(settledAt, 1);
      pendingOps--;
      while (pendingOps === 0 && midQueueExternal) {
        midQueueExternal = false;
        reconciling = true;
        let actual;
        try {
          const storedNow = await area.get(key);
          // CLAUDE-SHROUD-122: a non-string slot value fails
          // this read like a failed get — the landed state is
          // kept and the next refresh() surfaces the error.
          actual = slotValue(storedNow);
        } catch {
          // A failed reconcile read keeps the landed state; the
          // next refresh() re-reads the area on demand.
          reconciling = false;
          break;
        }
        reconciling = false;
        if (pendingOps !== 0) {
          // A write/clear queued while the reconcile read was
          // in flight: its value is newer than this read, and
          // its own drain reconciles when it lands.
          midQueueExternal = true;
          break;
        }
        if (midQueueExternal) {
          // An external change arrived during the read, so this
          // read may predate it — loop and read again.
          continue;
        }
        cache = actual;
        persisted = actual;
        queued = actual;
      }
    });
  };

  // Follow changes made by OTHER instances (CLAUDE-SHROUD-24,
  // GROK-65 F1). chrome.storage.onChanged also reports this
  // instance's own writes. Those echoes are recognised against the
  // values this instance wrote and has not yet seen echoed — a
  // multiset, because the same value can be written twice and
  // because an older write's echo can arrive after a newer write
  // already moved the cache (CLAUDE-SHROUD-30, GROK-68 F3).
  // Anything not recognised as an own echo is external: it
  // replaces what the cache serves and what a failed flush would
  // roll back to.
  const applyExternal = (next) => {
    if (loading) {
      // CLAUDE-SHROUD-58: a change during the initial load only
      // marks the load dirty — the load loop re-reads past it.
      // Nothing is adopted yet (there is no cache to move) and
      // the surface callback does not fire (see the load note
      // above); the value the load finally adopts is this
      // change's value or a later one.
      loadDirty = true;
      return;
    }
    const own = pendingEchoes.indexOf(next);
    if (own !== -1) {
      pendingEchoes.splice(own, 1);
      return;
    }
    if (next !== null && (typeof next !== "string" || next.trim().length === 0)) {
      // CLAUDE-SHROUD-122: a change event carrying a non-string
      // value is not a removal and is never adopted — the slot
      // holds a foreign value this adapter cannot represent.
      // CLAUDE-SHROUD-129: a BLANK string is the same foreign
      // value — slice 122's branch tested only the type, so a
      // change event carrying "   " fell through and was
      // adopted below as the vault itself (see slotValue).
      // It is treated as mid-queue (the drain reconcile and the
      // next refresh() re-read and surface the adapter's error)
      // and the surface is still notified below, with the value
      // that actually arrived: locking is the safe direction,
      // and the popup's changed-elsewhere wording is the true
      // one — "removed" would be a lie about a slot that is
      // still occupied.
      midQueueExternal = true;
      if (typeof onExternalChange === "function") {
        try {
          onExternalChange(next);
        } catch {
          // A surface callback must never break the adapter.
        }
      }
      return;
    }
    if (next === cache) {
      // CLAUDE-SHROUD-56: an external event that happens to carry
      // the cached value still invalidates a reconcile/refresh
      // read in flight — the area moved during the read, so the
      // read's snapshot may predate a value the cache has never
      // served. Flag it so the reader re-reads instead of
      // adopting the stale snapshot over this change.
      if (reconciling) midQueueExternal = true;
      return;
    }
    if (pendingOps > 0 || reconciling) {
      // Mid-queue (CLAUDE-SHROUD-52): do not adopt — this
      // instance's queued writes land after this change and
      // supersede it in the area. Remember it so the drain
      // reconciles against the area, and still notify the
      // surface below.
      midQueueExternal = true;
    } else {
      cache = next;
      persisted = next;
      queued = next;
    }
    if (typeof onExternalChange === "function") {
      try {
        onExternalChange(next);
      } catch {
        // A surface callback must never break the adapter.
      }
    }
  };
  if (onChanged && typeof onChanged.addListener === "function") {
    onChanged.addListener((changes, changedArea) => {
      // Only this adapter's own area can report its slot
      // (CLAUDE-SHROUD-135): the popup subscribes to the
      // GLOBAL chrome.storage.onChanged, which fires for
      // every storage area (local, sync, session, managed),
      // but the listener never looked at the event's area
      // name — so a change to the same key in a DIFFERENT
      // area was judged as this slot's change: its value was
      // adopted as the vault, its removal entry nulled the
      // cache and told the surface the vault was removed,
      // and it could even consume one of this instance's own
      // pending echoes — while the local slot still held the
      // sealed blob untouched (probe on main c8be7ba: a
      // "sync"-area value event replaced read() with the
      // sync value, then a "session"-area removal event
      // nulled it, the slot still holding the real blob).
      // An event naming a different area is not this
      // adapter's event at all: it is not adopted, not a
      // removal, not an echo, never reported to the surface
      // and never marks the load dirty. An event carrying no
      // area name (an injected fake calling the listener
      // with one argument) is judged as this area's, exactly
      // as before this slice.
      if (changedArea !== undefined && (typeof changedArea !== "string" || changedArea.trim().length === 0)) {
        // Only an area NAME can name an area
        // (CLAUDE-SHROUD-137): slice 135 judged the area
        // name's VALUE, but never its shape — the check
        // required a non-empty string before comparing, so
        // an event whose area argument was not a name at all
        // (a number, an array, an object, a boolean, a blank
        // string — a differently shaped backend, a mocked
        // emitter, corruption in the plumbing) fell through
        // and was judged as THIS area's event: its value was
        // adopted as the vault, its removal entry nulled the
        // cache and told the surface the vault was removed,
        // and it could consume a pending own echo, while the
        // slot's true state was never established (probe on
        // main fdb51d5: events carrying 42, ["local"],
        // { name: "local" }, "" and true as the area each
        // replaced read() with the event's value). An event
        // whose area cannot be named cannot be confirmed as
        // this adapter's, so it is a foreign event like a
        // foreign entry (slice 131) or a non-record changes
        // argument (slice 136): never adopted, never a
        // removal, never an echo; treated as mid-queue so
        // the drain reconcile and the next refresh() re-read
        // the slot, and the surface is still notified with
        // the value that arrived (undefined when the event
        // carries none — never the null that means
        // "removed"). During the initial load it only marks
        // the load dirty. An event carrying NO area argument
        // at all (undefined — an injected fake calling the
        // listener with one argument) is still judged as
        // this area's, exactly as slice 135 left it.
        if (loading) {
          loadDirty = true;
          return;
        }
        midQueueExternal = true;
        if (typeof onExternalChange === "function") {
          try {
            const arrived =
              changes && typeof changes === "object" && !Array.isArray(changes) &&
              changes[key] && typeof changes[key] === "object" && !Array.isArray(changes[key])
                ? changes[key].newValue
                : undefined;
            onExternalChange(arrived);
          } catch {
            // A surface callback must never break the adapter.
          }
        }
        return;
      }
      if (typeof changedArea === "string" && changedArea.length > 0 && changedArea !== areaName) return;
      if (!changes || typeof changes !== "object" || Array.isArray(changes)) {
        // Only a change RECORD can report changes
        // (CLAUDE-SHROUD-136): slices 131/133 judged the
        // change ENTRY and slice 132 the get RESULT, but the
        // changes argument's own shape was never judged — the
        // listener read the key off whatever it was handed,
        // so a changes argument that is not a key→change
        // record at all (null, a bare value, an array — a
        // differently shaped backend, a mocked emitter,
        // corruption in the plumbing) failed the key check
        // and was dropped in silence: no adoption, but also
        // no reconcile and no surface notice, so when the
        // slot really had changed underneath, the cache kept
        // serving the superseded blob permanently and the
        // surface was never told to lock (probe on main
        // c2699c7: slot moved to a new value, events carrying
        // ["sealed-elsewhere"], "sealed-elsewhere", 42 and
        // null each left read() serving the old value with
        // zero surface callbacks; the same event during the
        // initial load did not even mark the load dirty, so
        // the load adopted its pre-change snapshot). A
        // non-record changes argument is a foreign event
        // like a foreign entry (slice 131): it is never
        // adopted and never a removal; it is treated as
        // mid-queue so the drain reconcile and the next
        // refresh() re-read the slot and surface the truth,
        // and the surface is still notified, with the value
        // that actually arrived — locking is the safe
        // direction, and "removed" would be a lie about a
        // slot that may still be occupied. During the
        // initial load it only marks the load dirty, exactly
        // as the foreign-entry branch does. A well-formed
        // record that simply does not name this key is a
        // different matter — other keys change all the time
        // — and stays silently ignored below.
        if (loading) {
          loadDirty = true;
          return;
        }
        midQueueExternal = true;
        if (typeof onExternalChange === "function") {
          try {
            // A nullish changes argument is reported as
            // undefined, never as the null that means
            // "removed" to the surface.
            onExternalChange(changes ?? undefined);
          } catch {
            // A surface callback must never break the adapter.
          }
        }
        return;
      }
      if (!(key in changes)) return;
      const entry = changes[key];
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
        // Only a change OBJECT can report a change
        // (CLAUDE-SHROUD-131): slices 122/129 judged the VALUE
        // a well-formed entry carries, but the entry's own
        // shape was never judged — the listener read
        // entry.newValue unconditionally, so an entry that is
        // a bare value, null, or undefined present under the
        // key had its missing newValue coerced to the null
        // that means "removed": the cache adopted "no vault"
        // and the surface was told the vault was removed
        // while the slot still held the sealed blob, and an
        // undefined entry threw inside the listener outright
        // (probe on main b362eda). A non-object entry is a
        // foreign event like a foreign value (slice 122): it
        // is never adopted and never a removal; it is treated
        // as mid-queue so the drain reconcile and the next
        // refresh() re-read the slot and surface the truth,
        // and the surface is still notified, with the entry
        // that actually arrived — locking is the safe
        // direction, and "removed" would be a lie about a
        // slot that is still occupied. During the initial
        // load it only marks the load dirty, exactly as
        // applyExternal's own foreign branch does.
        // CLAUDE-SHROUD-133: an ARRAY entry is foreign the
        // same way — it passed the typeof check above, so its
        // missing newValue was coerced to the removal null
        // while the slot still held the sealed blob (probe on
        // main 24df176: entry ["sealed-real"] -> read() null,
        // surface told null, slot untouched). Slice 132
        // refuses an array as a get result for exactly this
        // reason; a change entry must be a change RECORD the
        // same way, so arrays take this foreign branch too.
        if (loading) {
          loadDirty = true;
          return;
        }
        midQueueExternal = true;
        if (typeof onExternalChange === "function") {
          try {
            // A nullish entry is reported as undefined, never
            // as the null that means "removed" to the surface.
            onExternalChange(entry ?? undefined);
          } catch {
            // A surface callback must never break the adapter.
          }
        }
        return;
      }
      // Only an absent value is a removal (CLAUDE-SHROUD-122):
      // a present non-string reaches applyExternal as itself,
      // never coerced to the null that means "removed".
      applyExternal(entry.newValue === undefined ? null : entry.newValue);
    });
  }

  // The initial load (CLAUDE-SHROUD-58): read under the load
  // guard above — a read that a change arrived during is not
  // adopted; the loop reads again until a read completes
  // clean, so the cache starts from what the area actually
  // holds, never from a snapshot a committed change already
  // superseded.
  while (true) {
    loadDirty = false;
    const stored = await area.get(key);
    if (loadDirty) continue;
    // CLAUDE-SHROUD-122: the load judges by slotValue — a
    // present non-string refuses the load outright.
    cache = slotValue(stored);
    persisted = cache;
    queued = cache;
    break;
  }
  loading = false;

  return {
    read: () => cache,
    write: (next) => {
      // Only the sealed blob text can be stored (CLAUDE-SHROUD-120):
      // the write put its value into the cache and the queued
      // area.set unchecked, so a non-string or blank write replaced
      // the sealed blob in both places with a value no open could
      // ever read. The one value this adapter ever stores is the
      // vault core's sealed-blob string; anything else is refused
      // before the cache or the queue is touched (blank counts as
      // none, as with the key above), leaving the stored vault
      // untouched. The web storage adapter is fixed in the same
      // slice.
      if (typeof next !== "string" || next.trim().length === 0) {
        throw new Error("the chrome storage adapter can only store the sealed blob text");
      }
      queueSeq++;
      cache = next;
      // Skip the echo push when the value equals what the area
      // will already hold once the queued operations run
      // (CLAUDE-SHROUD-35, GROK-71 F2, against `persisted`;
      // CLAUDE-SHROUD-47, GROK-74 F1, against `queued`): Chrome
      // fires no onChanged for a no-op set, so the entry would
      // never be consumed and could swallow a later genuine
      // external write of the same value.
      const echoPushed = next !== queued;
      if (echoPushed) pendingEchoes.push(next);
      queued = next;
      enqueue(() => area.set({ [key]: next }), next, echoPushed);
    },
    clear: () => {
      queueSeq++;
      cache = null;
      // Same rule for a no-op clear: removing an absent key fires
      // no onChanged in Chrome, so a queued null echo would stay
      // forever and swallow another window's genuine Forget. A
      // second clear queued behind a pending remove is exactly
      // that no-op (CLAUDE-SHROUD-47, GROK-74 F1).
      const echoPushed = queued !== null;
      if (echoPushed) pendingEchoes.push(null);
      queued = null;
      enqueue(() => area.remove(key), null, echoPushed);
    },
    // Await every queued write/remove; throws the last storage error
    // if one failed, so callers never claim persistence that did not
    // happen. On failure the cache is rolled back to the last
    // persisted value first (CLAUDE-SHROUD-22, GROK-64 F1), so the
    // cache never keeps serving a blob the area does not hold.
    flush: async () => {
      // CLAUDE-SHROUD-64: awaiting `chain` once settles only the
      // operations queued when the flush STARTED — `chain` is a
      // snapshot of the queue at that moment. A write/clear queued
      // while the flush was awaiting (a second surface action
      // landing during the first one's storage await) extended
      // the queue past the snapshot: the flush resolved as soon
      // as the older operations landed, claiming persistence for
      // a write still in flight — and when that write then
      // FAILED, the flush had already reported success and the
      // slice-22 rollback below never ran, so the cache kept
      // serving a blob the area does not hold (probe on main
      // 72a25d3: write A gated, flush started, write B queued,
      // A released — flush resolved with B still gated; B then
      // failed, cache still "sealed-B", area "sealed-A"). Loop
      // until the queue generation stops moving — the slice-56
      // refresh() rule, applied to flush: a flush is settled
      // only when the chain it awaited is still the whole chain
      // and nothing is pending.
      while (true) {
        const awaited = chain;
        const seqAtStart = queueSeq;
        await awaited;
        if (pendingOps === 0 && chain === awaited && queueSeq === seqAtStart) break;
      }
      if (lastError) {
        const error = lastError;
        lastError = null;
        cache = persisted;
        throw error;
      }
    },
    // Re-read the storage area and adopt whatever it actually
    // holds (CLAUDE-SHROUD-24, GROK-65 F1). Queued writes settle
    // first (a failed one rolls back and throws, exactly like
    // flush), so the re-read never races this instance's own
    // writes. Returns true when the cached value changed.
    refresh: async () => {
      // CLAUDE-SHROUD-56: the read is taken under the same
      // queue-coherence guard as the slice-53 drain reconcile.
      // An external change arriving during it is treated as
      // mid-queue by applyExternal (not adopted, surface still
      // notified) and a write/clear queued during it is newer
      // than the read — in either case this read is not adopted;
      // the loop settles the queue and reads again, so refresh
      // can never adopt a pre-change snapshot over a change it
      // was already told about.
      while (true) {
        // CLAUDE-SHROUD-76: settling the queue awaited the
        // `chain` snapshot taken when refresh started — the
        // slice-64 flush bug, one caller over. A write/clear
        // queued while that await was in flight extended the
        // queue past the snapshot, and because it was queued
        // BEFORE the generation capture below, neither the
        // generation check nor the pending count could see it:
        // the write landed in the area during refresh's read,
        // the counts settled back to zero, and refresh adopted
        // its pre-write snapshot over the write's cache value —
        // cache "sealed-A", area "sealed-B", permanently (probe
        // on the slice-75 tree: write A gated in flight, refresh
        // started, write B queued during its settle await, A
        // released, B landed during the refresh read's
        // resolution, release — refresh returned true and the
        // cache served the superseded blob). Settle the way
        // flush() does since slice 64: loop until the chain
        // awaited is still the whole chain and the generation
        // has stopped moving, and only then capture the
        // generation the read is judged against.
        while (true) {
          const awaited = chain;
          const seqAtSettle = queueSeq;
          await awaited;
          if (pendingOps === 0 && chain === awaited && queueSeq === seqAtSettle) break;
        }
        if (lastError) {
          const error = lastError;
          lastError = null;
          cache = persisted;
          throw error;
        }
        const seqAtStart = queueSeq;
        reconciling = true;
        let storedNow;
        try {
          storedNow = await area.get(key);
        } finally {
          reconciling = false;
        }
        if (pendingOps !== 0 || queueSeq !== seqAtStart) {
          // A write/clear queued while the read was in flight:
          // its value is newer than this read (it may already
          // have landed — refresh reads outside the chain), and
          // settling the queue at the top of the loop re-reads
          // past it.
          continue;
        }
        if (midQueueExternal) {
          // An external change arrived during the read, so this
          // read may predate it — loop and read again.
          midQueueExternal = false;
          continue;
        }
        // CLAUDE-SHROUD-122: refresh judges by slotValue — a
        // present non-string throws the adapter's error here,
        // before any of cache/persisted/queued moves.
        const next = slotValue(storedNow);
        const changed = next !== cache;
        cache = next;
        persisted = next;
        queued = next;
        return changed;
      }
    },
  };
}
