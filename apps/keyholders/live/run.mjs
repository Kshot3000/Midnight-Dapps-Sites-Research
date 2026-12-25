// The whole life of a shared contract on a real node:
// Midnight.js deploys it with one key, that key hands over to three people,
// and two of them replace the code of one circuit.
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { deployContract, findDeployedContract } from "@midnightntwrk/midnight-js-contracts";
import { CompiledContract } from "@midnightntwrk/midnight-js-protocol/v9/compact-js";
import { ContractState } from "@midnightntwrk/midnight-js-protocol/v9/compact-runtime";
import { fetchState } from "../../upgrade-check/src/chain.mjs";
import { readContract } from "../src/contract.mjs";
import { toHex } from "../src/hex.mjs";
import { createKey, importKey } from "../src/keys.mjs";
import { buildTransaction, createProposal, formatProposal, mergeProposals, parseProposal, signProposal } from "../src/proposal.mjs";
import { sendWithWallet } from "../src/wallet.mjs";
import { environment, openWallet, providersFor } from "./network.mjs";

const folder = (version) => fileURLToPath(new URL(`./managed/v${version}`, import.meta.url));
const steps = [];
const done = (text) => { steps.push(text); console.log(`✓ ${text}`); };

const { provider, api } = await openWallet();
done("wallet synced");

const store = `keyholders-${Date.now()}`;
async function load(version) {
  const { Contract } = await import(`./managed/v${version}/contract/index.js`);
  return {
    module: await import(`./managed/v${version}/contract/index.js`),
    providers: providersFor(provider, folder(version), store),
    compiled: CompiledContract.make("Counter", Contract).pipe(CompiledContract.withVacantWitnesses, CompiledContract.withCompiledFileAssets(folder(version))),
  };
}
const v1 = await load(1);
const v2 = await load(2);

const deployed = await deployContract(v1.providers, { compiledContract: v1.compiled });
const address = deployed.deployTxData.public.contractAddress;
done(`deployed by Midnight.js at ${address}`);
const first = importKey(JSON.stringify(deployed.deployTxData.private.signingKey));

const contract = async () => readContract((await fetchState({ url: environment.indexer, address })).bytes);
const count = async () => {
  const { bytes } = await fetchState({ url: environment.indexer, address });
  return Number(v1.module.ledger(ContractState.deserialize(bytes).data).count);
};
async function send(proposal) {
  const before = await contract();
  await sendWithWallet(api, await buildTransaction(proposal, before, environment.networkId));
  for (let tries = 0; tries < 180; tries += 1) {
    const now = await contract();
    if (now.counter > before.counter) return now;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error("The change did not reach the chain in three minutes.");
}
const propose = async (options) => createProposal({ network: environment.networkId, address, contract: await contract(), ...options });
const copy = (proposal) => parseProposal(formatProposal(proposal));

await deployed.callTx.add();
assert.equal(await count(), 1);
done("old code runs: add makes the count 1");

const people = [createKey(), createKey(), createKey()];
const handover = signProposal(await propose({ authority: { committee: people.map(({ publicKey }) => publicKey), threshold: 2 } }), await contract(), first);
let now = await send(handover);
assert.deepEqual([now.committee.length, now.threshold, now.counter], [3, 2, 1]);
done("the key Midnight.js made handed control to 2 of 3 keyholders");

const swap = await propose({ keys: { add: new Uint8Array(await readFile(`${folder(2)}/keys/add.verifier`)) } });
const signed = [2, 0].map((index) => signProposal(copy(swap), now, people[index]));
await assert.rejects(send(signed[0]), /needs 2 signatures and has 1/);
// Ask the node itself too, by pretending the contract needs one signature.
const alone = await buildTransaction(signed[0], { ...now, threshold: 1 }, environment.networkId);
const { tx } = await api.balanceUnsealedTransaction(toHex(alone.serialize()), { payFees: true });
await assert.rejects(api.submitTransaction(tx), /submission/i);
assert.equal((await contract()).counter, 1);
done("one signature is refused, by Keyholders and by the node");

now = await send(mergeProposals(...signed));
assert.equal(now.counter, 2);
done("two signatures replaced the code behind add, in one transaction");

await assert.rejects(deployed.callTx.add());
done("the old build can no longer call add");
const upgraded = await findDeployedContract(v2.providers, { compiledContract: v2.compiled, contractAddress: address });
await upgraded.callTx.add();
assert.equal(await count(), 11);
done("new code runs on the same contract and data: add makes the count 11");

await writeFile(new URL(`./last-run-${environment.networkId}.json`, import.meta.url), `${JSON.stringify({ network: environment.networkId, date: new Date().toISOString(), address, steps }, null, 2)}\n`);
await provider.stop();
process.exit(0);
