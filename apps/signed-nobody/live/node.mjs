// Talks to a deployed contract, with a wallet and a proof server on this computer.
import { fileURLToPath } from "node:url";
import { deployContract, findDeployedContract } from "@midnightntwrk/midnight-js-contracts";
import { CompiledContract } from "@midnightntwrk/midnight-js-protocol/v9/compact-js";
import { ContractState } from "@midnight-ntwrk/compact-runtime";
import { nameId, readLedger, reporterState, witnesses } from "../src/contract.mjs";
import { mailbox, seal, toBase64 } from "../src/seal.mjs";
import { providersFor } from "./network.mjs";
import { Contract, ledger } from "./managed/signed-nobody/contract/index.js";

// A build of its own, so the contract and Midnight.js load the same runtime.
const build = fileURLToPath(new URL("./managed/signed-nobody", import.meta.url));
const compiledContract = CompiledContract.make("SignedNobody", Contract).pipe(CompiledContract.withWitnesses(witnesses), CompiledContract.withCompiledFileAssets(build));

export function openNode({ provider }) {
  const providers = providersFor(provider, build, `signed-nobody-${Date.now()}`);
  let count = 0;
  /** The contract as one person sees it, with their own private state. */
  const as = (address, initialPrivateState) => findDeployedContract(providers, { compiledContract, contractAddress: address, privateStateId: `person-${count++}`, initialPrivateState });
  const read = async (address) => {
    const found = await providers.publicDataProvider.queryContractState(address);
    if (!found) throw new Error("There is no contract at this address.");
    return readLedger(ledger(found.contractState.deserialize({ v9: ContractState }).data));
  };
  return {
    as,
    read,
    deploy: (organiserDigest) => deployContract(providers, { compiledContract, privateStateId: "organiser", initialPrivateState: {}, args: [organiserDigest] }),
    /** Proves the email on this computer and sends the report. Returns the transaction. */
    async report(address, { secret, email, reader, text, mayPublish }) {
      const receiver = (await read(address)).readers.find(({ name }) => name === reader);
      if (!receiver) throw new Error(`${reader} is not on this contract's list.`);
      const { publicKey } = await mailbox(secret, reader);
      const letter = await seal({ text, answerTo: toBase64(publicKey) }, receiver.sealKey);
      const person = await as(address, reporterState(secret, email));
      return person.callTx.report(nameId(email.company), nameId(reader), mayPublish, letter);
    },
  };
}
