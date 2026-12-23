// The examples run the same check as real input. The builds are real compiler
// output (see fixtures/README.md). The "chain" is a contract state assembled
// here, in the browser, around those real keys.
import { readBuild } from "./build.mjs";
import { decodeState } from "./chain.mjs";

const urls = import.meta.glob("../fixtures/*/*/**/*.{json,verifier,zkir}", { query: "?url", import: "default", eager: true });

function folder(name) {
  const prefix = `../fixtures/${name}/`;
  return Object.entries(urls).filter(([path]) => path.startsWith(prefix)).map(([path, url]) => ({
    path: path.slice(prefix.length),
    bytes: async () => new Uint8Array(await (await fetch(url)).arrayBuffer()),
  }));
}

async function pretendChain(runtime, files, committee) {
  const state = new runtime.ContractState();
  for (const file of files.filter(({ path }) => path.endsWith(".verifier"))) {
    const operation = new runtime.ContractOperation();
    operation.verifierKey = await file.bytes();
    state.setOperation(file.path.slice("keys/".length, -".verifier".length), operation);
  }
  state.maintenanceAuthority = new runtime.ContractMaintenanceAuthority(committee, 1);
  return decodeState(runtime, state.serialize());
}

export async function loadExample(name, loadRuntime) {
  if (name === "same") {
    return {
      about: "Example: this project's NightPass contract, compiled with toolchain 0.36.1 and again with 0.37.0. Its key files were not generated, so the circuits are compared instead.",
      previous: await readBuild(folder("nightpass/toolchain-0.36.1")),
      next: await readBuild(folder("nightpass/toolchain-0.37.0")),
      chain: null,
    };
  }
  const runtime = await loadRuntime();
  const old = folder("midnight-js/toolchain-0.31.1");
  const committee = name === "locked" ? [] : [runtime.signatureVerifyingKey(runtime.sampleSigningKey())];
  return {
    about: `Example: a small counter contract from the Midnight.js test suite, in an old and a newer build. The contract on chain is made up${name === "locked" ? ", with nobody in charge of it" : ""}.`,
    previous: await readBuild(old),
    next: await readBuild(folder("midnight-js/toolchain-0.38.0-rc.1")),
    chain: await pretendChain(runtime, old, committee),
  };
}
