// A new test wallet makes its fee money (DUST) slowly, so wait for it instead of failing.
export const patient = (api) => ({
  submitTransaction: (tx) => api.submitTransaction(tx),
  async balanceUnsealedTransaction(tx, options) {
    for (const until = Date.now() + 20 * 60_000; ;) {
      try { return await api.balanceUnsealedTransaction(tx, options); } catch (error) {
        if (!/Insufficient Funds/i.test(String(error?.message ?? error)) || Date.now() > until) throw error;
        console.log("Waiting for the wallet to make more DUST for the fee.");
        await new Promise((resolve) => setTimeout(resolve, 20_000));
      }
    }
  },
});
