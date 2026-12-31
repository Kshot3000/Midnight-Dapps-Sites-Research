// The page's end of prover.worker.mjs, in the shape the ledger asks for.
export function openProver() {
  const worker = new Worker(new URL("./prover.worker.mjs", import.meta.url), { type: "module" });
  const waiting = new Map();
  let jobs = 0;
  const ready = new Promise((resolve, reject) => {
    worker.addEventListener("error", () => reject(new Error("This browser could not start the prover. Try a current Chrome, Firefox or Safari.")));
    worker.addEventListener("message", ({ data }) => {
      if (data.ready) return resolve();
      const { resolve: done, reject: fail } = waiting.get(data.id);
      waiting.delete(data.id);
      if (data.error) fail(new Error(data.error)); else done(data.value);
    });
  });
  const ask = (job) => (...input) => ready.then(() => new Promise((resolve, reject) => {
    waiting.set(++jobs, { resolve, reject });
    worker.postMessage({ id: jobs, job, input, from: new URL("./keys/", document.baseURI).href });
  }));
  return { lookupKey: ask("lookupKey"), check: ask("check"), prove: ask("prove") };
}
