// The page's end of prover.worker.mjs, in the shape the ledger asks for. Paying
// out takes up to four proofs, so there are several workers and they run together.
const SORRY = {
  lookupKey: "The files for making the proof could not be loaded, so nothing was sent. Check your connection and try again.",
  prove: "Your browser could not make the proof, so nothing was sent. It may have run out of memory. Close other tabs or use a computer, then try again.",
};
const newWorker = () => new Worker(new URL("./prover.worker.mjs", import.meta.url), { type: "module" });

/** start: makes a worker. from: where the proving files are. most: how many workers at once. */
export function openProver({ start = newWorker, from = new URL("./keys/", document.baseURI).href, most = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1)) } = {}) {
  const team = new Set();
  let jobs = 0;

  function open() {
    const worker = start(), waiting = new Map();
    let loaded, failed;
    const mine = { worker, waiting, busy: 0, ready: new Promise((resolve, reject) => { loaded = resolve; failed = reject; }) };
    mine.ready.catch(() => {}); // Whoever asked for work hears about it there.
    // A worker that broke stays broken, so the next try gets a new one.
    mine.close = (error) => {
      team.delete(mine);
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
    team.add(mine);
    return mine;
  }

  const leastBusy = () => {
    const [first] = [...team].sort((a, b) => a.busy - b.busy);
    return first && (!first.busy || team.size >= most) ? first : open();
  };

  const ask = (name) => async (...input) => {
    const mine = leastBusy();
    mine.busy++;
    try {
      await mine.ready;
      return await new Promise((resolve, reject) => {
        const id = ++jobs;
        mine.waiting.set(id, { name, resolve, reject });
        mine.worker.postMessage({ id, job: name, input, from });
      });
    } finally { mine.busy--; }
  };
  return { lookupKey: ask("lookupKey"), verifierKey: ask("verifierKey"), check: ask("check"), prove: ask("prove"), close: () => { for (const each of team) each.close(new Error("Stopped.")); } };
}
