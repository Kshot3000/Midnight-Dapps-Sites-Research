// The page's end of prover.worker.mjs, in the shape the ledger asks for.
const SORRY = {
  lookupKey: "The files for making the proof could not be loaded, so nothing was sent. Check your connection and try again.",
  prove: "Your browser could not make the proof, so nothing was sent. It may have run out of memory. Close other tabs or use a computer, then try again.",
};
const newWorker = () => new Worker(new URL("./prover.worker.mjs", import.meta.url), { type: "module" });

/** start: makes the worker. from: where the proving files are. */
export function openProver({ start = newWorker, from = new URL("./keys/", document.baseURI).href } = {}) {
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
    let started = false;
    worker.addEventListener("error", () => mine.close(new Error(started ? SORRY.prove : "This browser could not start the prover. Try a current Chrome, Firefox or Safari.")));
    worker.addEventListener("message", ({ data }) => {
      if (data.ready) { started = true; return loaded(); }
      const job = waiting.get(data.id);
      if (!job) return;
      waiting.delete(data.id);
      if (!data.error) return job.resolve(data.value);
      console.warn(data.error);
      const error = new Error(SORRY[job.name] ?? SORRY.prove);
      job.reject(error);
      mine.close(error);
    });
    return mine;
  }

  const ask = (name) => async (...input) => {
    const mine = current ??= open();
    await mine.ready;
    return new Promise((resolve, reject) => {
      const id = ++jobs;
      mine.waiting.set(id, { name, resolve, reject });
      mine.worker.postMessage({ id, job: name, input, from });
    });
  };
  return { lookupKey: ask("lookupKey"), verifierKey: ask("verifierKey"), check: ask("check"), prove: ask("prove") };
}
