// The page side: the same message shapes 1AM 6.4 and Lace 2.5 send.
(() => {
  const waiting = new Map();
  addEventListener("message", ({ data }) => { const id = data?.source === "1am-content" ? data.id : data?.baseChannelName ? data.messageId : null; waiting.get(id)?.(); });
  const post = (id, message) => new Promise((done) => { waiting.set(id, done); postMessage(message); });
  const oneam = (type, payload) => { const id = crypto.randomUUID(); return post(id, { source: "1am-injected", type, id, payload }); };
  const pack = (v) => {
    if (typeof v === "bigint") return { __type: "bigint", value: `${v}` };
    if (v === undefined) return { __type: "undefined" };
    if (Array.isArray(v)) return v.map(pack);
    return v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, pack(x)])) : v;
  };
  const lace = (method, ...args) => { const messageId = crypto.randomUUID(); return post(messageId, { messageId, request: { method, args: pack(args) } }); };
  const text = (list) => list.map((o) => ({ ...o, value: `${o.value}` }));
  window.midnight ??= {};
  Object.defineProperty(window.midnight, "1am", { enumerable: true, value: {
    rdns: "com.midnight.1am", name: "1AM", apiVersion: "4.0.0",
    async connect(networkId) {
      await oneam("ONEAM_CONNECT", { networkId });
      return {
        getShieldedBalances: () => oneam("ONEAM_GET_SHIELDED_BALANCES"), getUnshieldedBalances: () => oneam("ONEAM_GET_UNSHIELDED_BALANCES"), getDustBalance: () => oneam("ONEAM_GET_DUST_BALANCE"),
        getShieldedAddresses: () => oneam("ONEAM_GET_SHIELDED_ADDRESSES"), getUnshieldedAddress: () => oneam("ONEAM_GET_UNSHIELDED_ADDRESS"), getDustAddress: () => oneam("ONEAM_GET_DUST_ADDRESS"),
        getTxHistory: (pageNumber, pageSize) => oneam("ONEAM_GET_TX_HISTORY", { pageNumber, pageSize }),
        balanceUnsealedTransaction: (tx, options) => oneam("ONEAM_BALANCE_UNSEALED_TX", { tx, options }), balanceSealedTransaction: (tx, options) => oneam("ONEAM_BALANCE_SEALED_TX", { tx, options }),
        makeTransfer: (outputs, options) => oneam("ONEAM_MAKE_TRANSFER", { desiredOutputs: text(outputs), options }),
        makeIntent: (inputs, outputs, options) => oneam("ONEAM_MAKE_INTENT", { desiredInputs: text(inputs), desiredOutputs: text(outputs), options }),
        signData: (data, options) => oneam("ONEAM_SIGN_DATA", { data, options }), submitTransaction: (tx) => oneam("ONEAM_SUBMIT_TRANSACTION", { tx }),
        getConfiguration: () => oneam("ONEAM_GET_CONFIGURATION"), getConnectionStatus: () => oneam("ONEAM_GET_CONNECTION_STATUS"), hintUsage: (methodNames) => oneam("ONEAM_HINT_USAGE", { methodNames }),
        getProvingProvider: async () => ({ prove: () => oneam("ONEAM_PROVING_PROVE", {}) }),
        somethingNew: (x) => oneam("ONEAM_SOMETHING_NEW", { x }),
      };
    },
  } });
  const direct = ["getShieldedBalances", "getUnshieldedBalances", "getDustBalance", "getShieldedAddresses", "getUnshieldedAddress", "getDustAddress", "getTxHistory", "balanceUnsealedTransaction", "balanceSealedTransaction", "makeTransfer", "makeIntent", "signData", "submitTransaction", "getConfiguration", "getConnectionStatus"];
  window.midnight["c3f21c10-0000-4000-8000-000000000001"] = {
    rdns: "io.lace.wallet", name: "lace", apiVersion: "4.1.0",
    async connect(network) {
      await lace("midnight-authenticator#requestAccess");
      await lace("midnight-wallet#checkNetworkSupport", network);
      await lace("midnight-authenticator#requestAccess", { forceReauth: true });
      return { ...Object.fromEntries(direct.map((m) => [m, (...args) => lace(`midnight-wallet#${m}`, ...args)])), getProvingProvider: async () => ({ prove: () => lace("midnight-wallet#proofCommand", {}) }), somethingNew: (x) => lace("midnight-wallet#somethingNew", x) };
    },
  };
})();
