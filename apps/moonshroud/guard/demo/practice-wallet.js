// A pretend wallet for trying Moonshroud. It holds nothing and signs nothing.
// It records what reaches it, which is how the tests prove what was stopped.
(() => {
  const received = window.walletReceived = [];
  const log = (method, args) => { received.push({ method, args }); window.dispatchEvent(new Event("wallet-received")); };
  let count = 0;
  class Connected {
    #network;
    constructor(network) { this.#network = network; }
    #tx(method, args) { log(method, args); count += 1; return Promise.resolve({ tx: `practice-transaction-${count}` }); }
    async getUnshieldedAddress() { log("getUnshieldedAddress", []); return { unshieldedAddress: "practice-address" }; }
    async getUnshieldedBalances() { log("getUnshieldedBalances", []); return { ["0".repeat(64)]: 1_500_000_000n }; }
    async getTxHistory(...args) { log("getTxHistory", args); return []; }
    async getConnectionStatus() { log("getConnectionStatus", []); return { status: "connected", networkId: this.#network }; }
    makeTransfer(...args) { return this.#tx("makeTransfer", args); }
    makeIntent(...args) { return this.#tx("makeIntent", args); }
    balanceUnsealedTransaction(...args) { return this.#tx("balanceUnsealedTransaction", args); }
    async submitTransaction(...args) { log("submitTransaction", args); }
    async signData(...args) { log("signData", args); return { data: args[0], signature: "practice", verifyingKey: "practice" }; }
    async getProvingProvider(provider) { log("getProvingProvider", [typeof provider?.getZKIR]); return { check() {}, prove() {} }; }
    async drainEverything(...args) { log("drainEverything", args); return "done"; }
  }
  const wallet = {
    rdns: "example.practice.wallet", name: "Practice Wallet", icon: "data:,", apiVersion: "4.1.0",
    async connect(network) { log("connect", [network]); return new Connected(network); },
  };
  const how = new URLSearchParams(location.search).get("inject") ?? "assign";
  const id = "7d1f6d3a-0000-4000-8000-000000000001";
  if (how === "assign") { window.midnight ??= {}; window.midnight[id] = wallet; }
  if (how === "spread") window.midnight = { ...window.midnight, [id]: wallet };
  if (how === "define") Object.defineProperty(window, "midnight", { value: Object.freeze({ [id]: Object.freeze(wallet) }), writable: false, configurable: false });
  if (how === "define-entry") { window.midnight ??= {}; Object.defineProperty(window.midnight, id, { value: wallet, writable: false, configurable: false, enumerable: true }); }
})();
