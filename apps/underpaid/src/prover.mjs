// The page's end of prover.worker.mjs. It answers like a wallet's proving
// provider, so Midnight.js can use it in place of the wallet's: pay never
// leaves the page, and a wallet that proves on a server isn't asked to.
const newWorker = () => new Worker(new URL("./prover.worker.mjs", import.meta.url), { type: "module" });

/** params: where the proving parameters are. start: makes the worker. */
export function openProver({ params, start = newWorker }) {
  let current, jobs = 0;

  function open() {
    const worker = start(), waiting = new Map();
    let loaded, failed;
    const mine = { worker, waiting, ready: new Promise((resolve, reject) => { loaded = resolve; failed = reject; }) };
    mine.ready.catch(() => {}); // Whoever asked for work hears about it there.
    // A worker that broke stays broken, so the next try gets a new one.
    mine.close = (error) => {
      if (current === mine) current = undefined;
      worker.terminate();
      failed(error);
      for (const { reject } of waiting.values()) reject(error);
      waiting.clear();
    };
    worker.addEventListener("error", () => mine.close(new Error("The prover stopped.")));
    worker.addEventListener("message", ({ data }) => {
      if (data.ready) return loaded();
      const job = waiting.get(data.id);
      if (!job) return;
      waiting.delete(data.id);
      if (!data.error) return job.resolve(data.value);
      const error = new Error(data.error);
      job.reject(error);
      mine.close(error);
    });
    return mine;
  }

  /** files: gives a circuit's proving files by its location. */
  return (files) => {
    const ask = (job) => async (input, location, binding) => {
      const [proverKey, verifierKey, ir] = await Promise.all([files.getProverKey(location), files.getVerifierKey(location), files.getZKIR(location)]);
      const mine = current ??= open();
      await mine.ready;
      return new Promise((resolve, reject) => {
        const id = ++jobs;
        mine.waiting.set(id, { resolve, reject });
        mine.worker.postMessage({ id, job, input, binding, material: { proverKey, verifierKey, ir }, from: params });
      });
    };
    return { check: ask("check"), prove: ask("prove") };
  };
}
