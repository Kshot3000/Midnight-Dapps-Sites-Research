// Loads Midnight's ledger library only when a transaction has to be opened.
let loading;
export function loadLedger() {
  loading ??= import("./vendor/ledger/index.js").then((module) => module.load());
  loading.catch(() => { loading = undefined; });
  return loading;
}
