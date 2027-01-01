// Stands between the page and the person's wallet. A wallet can take a minute
// longer than this page to see that the last transaction landed, and 1AM refuses
// another one until then. So ask again instead of giving up.
const STILL_BUSY = /already pending|isn['’]t spendable yet/i;
export const isStillBusy = (error) => STILL_BUSY.test(String(error?.reason ?? "") + String(error?.message ?? error));

/** What the wallet itself answered. Midnight.js replaces it with an error of its own. */
export class WalletFailure extends Error {
  constructor(step, cause) {
    super(`The wallet stopped at ${step}.`, { cause });
    this.name = "WalletFailure";
    this.step = step;
  }
}

/**
 * api: a connected wallet. onWait hears each time the wallet is still busy.
 * run(work) does one call with `wallet`. If the wallet stops it, it throws that as a WalletFailure.
 */
export function patient(api, { onWait = () => {}, patience = 180_000, pause = 15_000 } = {}) {
  let failure;
  const noting = async (step, work) => {
    try { return await work(); } catch (error) { failure = new WalletFailure(step, error); throw error; }
  };
  const addFee = async (...args) => {
    // Each try makes the person approve again. 1AM needs about a minute, so the first wait is that long.
    let wait = 4 * pause;
    for (const until = Date.now() + patience; ;) {
      try { return await api.balanceUnsealedTransaction(...args); } catch (error) {
        if (!isStillBusy(error) || Date.now() >= until) throw error;
        onWait();
        await new Promise((resolve) => setTimeout(resolve, wait));
        wait = pause;
      }
    }
  };
  const wallet = {
    getConfiguration: () => api.getConfiguration(),
    getShieldedAddresses: () => api.getShieldedAddresses(),
    balanceUnsealedTransaction: (...args) => noting("fee", () => addFee(...args)),
    submitTransaction: (...args) => noting("send", () => api.submitTransaction(...args)),
    async getProvingProvider(...args) {
      const prover = await api.getProvingProvider(...args);
      return {
        check: (...input) => noting("proof", () => prover.check(...input)),
        prove: (...input) => noting("proof", () => prover.prove(...input)),
      };
    },
  };
  return {
    wallet,
    async run(work) {
      failure = undefined;
      try { return await work(); } catch (error) { throw failure ?? error; }
    },
  };
}
