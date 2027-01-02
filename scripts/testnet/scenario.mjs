// Plays one scenario and writes what happened to apps/<app>/live/last-run-preview.json.
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { placeOf } from "./notes.mjs";
import { loadContract } from "./wallet.mjs";

/** 32 random bytes: a secret, an id or a nonce. */
export const random = () => new Uint8Array(randomBytes(32));
export const seconds = () => Math.floor(Date.now() / 1000);

/** Waits until the chain's clock has surely passed this time. Blocks run a few seconds behind. */
export async function waitUntil(time) {
  const left = time + 30 - seconds();
  if (left > 0) console.log(`  waiting ${left} s for a deadline`);
  await new Promise((resolve) => setTimeout(resolve, Math.max(left, 0) * 1000));
}

export async function runApp(wallet, app) {
  const { default: scenario } = await import(`./apps/${app}.mjs`);
  const contract = await (scenario.load ?? loadContract)(wallet, app, scenario.witnesses);
  const steps = [];
  const contracts = [];
  const used = {};
  const note = (step) => { steps.push(step); console.log(`  ✓ ${step.what}`); };
  console.log(app);

  const deploy = async (what, args, secrets) => {
    const deployed = await contract.deploy(args, secrets);
    contracts.push(deployed.address);
    note({ what, contract: deployed.address, transaction: deployed.transaction.txId, block: Number(deployed.transaction.blockHeight) });
    return {
      address: deployed.address,
      prover: deployed.prover,
      read: deployed.read,
      /** Somebody calls a circuit, and it ends up on the chain. */
      async does(what, secrets, circuit, ...args) {
        const { public: sent } = await (await deployed.as(secrets))[circuit](...args);
        assert.equal(sent.status, "SucceedEntirely");
        used[circuit] = (used[circuit] ?? 0) + 1;
        note({ what, circuit, transaction: sent.txId, block: Number(sent.blockHeight) });
      },
      /** Several calls in one transaction: [secrets, circuit, ...args] each. All of them land, or none. */
      async doesTogether(what, ...calls) {
        const sent = await deployed.together(calls);
        for (const [, circuit] of calls) used[circuit] = (used[circuit] ?? 0) + 1;
        note({ what, circuit: [...new Set(calls.map(([, circuit]) => circuit))].join(", "), transaction: sent.txId, block: Number(sent.blockHeight) });
      },
      /** The contract's own rule stops a call, read against the chain's current data. Nothing is sent. */
      async refuses(what, message, secrets, circuit, ...args) {
        await assert.rejects((await deployed.as(secrets))[circuit](...args), (error) => {
          const text = [error, error.cause].map((each) => String(each?.message ?? "")).join(" ");
          assert.ok(text.includes(message), `Expected "${message}", got: ${text}`);
          return true;
        });
        note({ what, circuit, refused: message });
      },
    };
  };
  /** Somebody uses a contract that isn't the app's own. */
  const uses = async (what, circuit, ...call) => {
    const sent = await contract.other(...call);
    note({ what, circuit, transaction: sent.txId, block: Number(sent.blockHeight) });
  };
  await scenario.run({ deploy, uses, wallet: contract.wallet, pure: contract.pure, check: (what) => note({ what, read: true }) });

  const circuits = Object.fromEntries(contract.circuits.map((name) => [name, used[name] ?? 0]));
  assert.ok(Object.values(circuits).every(Boolean), `Never used: ${Object.keys(circuits).filter((name) => !circuits[name])}`);

  const source = await readFile(new URL(`../../${scenario.source ?? `apps/${app}/contract/${app}.compact`}`, import.meta.url));
  const { run: file } = placeOf(app);
  await mkdir(new URL("./", file), { recursive: true });
  const record = {
    network: "preview",
    date: new Date().toISOString(),
    contracts,
    // Tests compare this with the contract, so a later change can't pass as tested.
    source: createHash("sha256").update(source).digest("hex"),
    circuits,
    steps,
  };
  await writeFile(file, `${JSON.stringify(record, null, 2)}\n`);
  console.log(`  ${steps.filter(({ transaction }) => transaction).length} transactions, ${steps.filter(({ refused }) => refused).length} refusals`);
}
