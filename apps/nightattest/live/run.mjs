// NightAttest — live Preview (testnet) proof run.
//
// Deploys the NightAttest contract to Midnight Preview, has the issuer
// register one credential, generates a fresh off-chain verifier challenge,
// bound to the asking site,
// has the holder answer it with a proof-backed `present`, then verifies —
// by reading the contract state back through the Midnight-hosted Preview
// indexer — that the exact request was answered.
//
// Wallet: the shared team Preview testnet wallet, rebuilt from its seed.
// The seed is read from the JSON file named by NIGHTATTEST_SEED_FILE
// ({"seed": "<hex>"}), which must live OUTSIDE this repository. The seed,
// the issuer/holder secrets, and all private witnesses stay in memory and
// in the local private-state store only — never in git, logs, or output.
// The results JSON (public data only: addresses, tx ids, timings) is
// written to the path named by NIGHTATTEST_RESULTS (default:
// ./live-run-results.json).
//
// Versions (project matrix): Compact 0.36.1 / language 0.28,
// Midnight.js 5.0.1, Wallet SDK 2.0.1, proof server 9.0.2,
// indexer 4.4.101 (Midnight-hosted, Preview), Ledger 9.
//
// Runbook: ../RUNBOOK-LIVE-PREVIEW.md

import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pino from 'pino';
import WebSocket from 'ws';

globalThis.WebSocket = WebSocket; // GraphQL subscriptions in Node.

import { CompiledContract } from '@midnight-ntwrk/midnight-js-protocol/v9/compact-js';
import { ContractState } from '@midnight-ntwrk/midnight-js-protocol/v9/compact-runtime';
import { deployContract } from '@midnight-ntwrk/midnight-js-contracts';
import { httpClientProofProvider } from '@midnight-ntwrk/midnight-js-http-client-proof-provider';
import { indexerPublicDataProvider } from '@midnight-ntwrk/midnight-js-indexer-public-data-provider';
import { levelPrivateStateProvider } from '@midnight-ntwrk/midnight-js-level-private-state-provider';
import { NodeZkConfigProvider } from '@midnight-ntwrk/midnight-js-node-zk-config-provider';
import { FluentWalletBuilder, MidnightWalletProvider, logger as testkitLogger } from '@midnight-ntwrk/testkit-js';
import { Contract, ledger, pureCircuits } from '../managed/nightattest/contract/index.js';
import { createRequest, isAnswered } from '../src/verifier-request.mjs';

testkitLogger.level = 'warn';

const here = path.dirname(fileURLToPath(import.meta.url));
const zkConfigPath = path.resolve(here, '..', 'managed', 'nightattest');

const CONFIG = {
  networkId: 'preview',
  indexer: 'https://indexer.preview.midnight.network/api/v4/graphql',
  indexerWS: 'wss://indexer.preview.midnight.network/api/v4/graphql/ws',
  node: 'https://rpc.preview.midnight.network',
  nodeWS: 'wss://rpc.preview.midnight.network',
  proofServer: process.env.MIDNIGHT_PROOF_SERVER ?? 'http://127.0.0.1:6300',
  faucet: 'https://midnight-tmnight-preview.nethermind.dev/',
};

// A made-up site for the demo; nothing is served there.
const VERIFIER_SITE = 'https://members.example';
const DUST_WAIT_MS = Number(process.env.NIGHTATTEST_DUST_WAIT_MS ?? 100 * 60_000);
const log = (msg) => console.log(`[${new Date().toISOString()}] ${msg}`);
const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
const timed = async (label, fn) => {
  const t0 = performance.now();
  const out = await fn();
  const ms = Math.round(performance.now() - t0);
  log(`${label}: ${ms} ms`);
  return { out, ms };
};

function nonzeroRandom() {
  let b;
  do {
    b = randomBytes(32);
  } while (b.every((x) => x === 0));
  return new Uint8Array(b);
}

// Witnesses: the same shapes the in-repo simulator uses. The issuer and
// holder secrets live only in the wallet's private state for this run;
// holderPath derives the Merkle path from the CURRENT public ledger
// state, so a revoked credential's stale path fails the root check.
const witnesses = {
  issuerSecret: ({ privateState }) => [privateState, privateState.issuerSecret],
  holderSecret: ({ privateState }) => [privateState, privateState.holderSecret],
  holderPath: ({ privateState, ledger: publicState }, commitment) => {
    const p = publicState.activeCredentials.findPathForLeaf(commitment);
    if (!p) throw new Error('holderPath: commitment is not in the active tree');
    return [privateState, p];
  },
};

const CompiledNightAttest = CompiledContract.make('NightAttestContract', Contract).pipe(
  CompiledContract.withWitnesses(witnesses),
  CompiledContract.withCompiledFileAssets(zkConfigPath),
);

async function main() {
  const results = { network: 'preview (testnet)', startedAt: new Date().toISOString(), steps: {} };
  const seedFile = process.env.NIGHTATTEST_SEED_FILE;
  if (!seedFile) throw new Error('NIGHTATTEST_SEED_FILE is not set (path to {"seed": hex} outside the repo)');
  const { seed } = JSON.parse(readFileSync(seedFile, 'utf8'));
  if (!/^[0-9a-f]{64}$/i.test(seed ?? '')) throw new Error('seed file does not contain a 32-byte hex seed');

  const logger = pino({ level: 'warn' });
  const env = {
    walletNetworkId: CONFIG.networkId,
    networkId: CONFIG.networkId,
    indexer: CONFIG.indexer,
    indexerWS: CONFIG.indexerWS,
    node: CONFIG.node,
    nodeWS: CONFIG.nodeWS,
    faucet: CONFIG.faucet,
    proofServer: CONFIG.proofServer,
  };
  const builder = FluentWalletBuilder.forEnvironment(env).withSeed(seed);
  // Start the DUST wallet at the Ledger 9 fork instead of replaying the
  // emptied Ledger 8 DUST history (the examples harness does the same).
  builder.config.skipLedgerV8DustHistory = true;
  const built = await builder.buildWithoutStarting();
  const provider = await MidnightWalletProvider.withWallet(logger, env, built.wallet, built.seeds, built.keystore);
  await provider.start(false);
  const wallet = provider.wallet;
  results.walletUnshieldedAddress = String(built.keystore.getBech32Address());
  log(`wallet restored: ${results.walletUnshieldedAddress}`);

  // Wait until the wallet is synced, funded, and holds spendable DUST.
  const { ms: syncMs } = await timed('wallet sync + spendable DUST wait', async () => {
    await new Promise((resolve, reject) => {
      const deadline = setTimeout(
        () => reject(new Error(`no spendable DUST coin within ${DUST_WAIT_MS} ms`)),
        DUST_WAIT_MS,
      );
      let lastLog = 0;
      const sub = wallet.state().subscribe({
        next: (s) => {
          const night = s?.unshielded?.balances?.['0'.repeat(64)] ?? 0n;
          const dustCoins = s?.dust?.availableCoins?.length ?? 0;
          const now = Date.now();
          if (now - lastLog > 30_000) {
            lastLog = now;
            log(
              `sync: NIGHT=${night} dustCoins=${dustCoins} dustIndex=${s?.dust?.progress?.appliedIndex}/${s?.dust?.progress?.highestRelevantWalletIndex}`,
            );
          }
          if (night > 0n && dustCoins >= 1) {
            clearTimeout(deadline);
            sub.unsubscribe();
            resolve();
          }
        },
        error: (e) => {
          clearTimeout(deadline);
          reject(e);
        },
      });
    });
  });
  results.steps.syncAndDustWaitMs = syncMs;

  const zkConfigProvider = new NodeZkConfigProvider(zkConfigPath);
  const providers = {
    privateStateProvider: levelPrivateStateProvider({
      privateStateStoreName: 'nightattest-live-preview',
      privateStoragePasswordProvider: () => 'nightattest-live-preview-local-only',
      accountId: provider.getCoinPublicKey(),
    }),
    publicDataProvider: indexerPublicDataProvider(CONFIG.indexer, CONFIG.indexerWS),
    zkConfigProvider,
    proofProvider: httpClientProofProvider(CONFIG.proofServer, zkConfigProvider),
    walletProvider: provider,
    midnightProvider: provider,
    config: { networkId: CONFIG.networkId, ttlSeconds: 3600 },
  };

  // Fresh per-run role secrets (never persisted outside the private
  // state store, never printed).
  const issuerSecret = nonzeroRandom();
  const holderSecret = nonzeroRandom();
  const issuerDigest = pureCircuits.issuerKey(issuerSecret);
  const commitment = pureCircuits.credentialCommitment(holderSecret);
  results.credentialCommitment = hex(commitment);

  const { out: deployed, ms: deployMs } = await timed('deploy', () =>
    deployContract(providers, {
      compiledContract: CompiledNightAttest,
      privateStateId: 'nightattest-live',
      initialPrivateState: { issuerSecret, holderSecret },
      args: [issuerDigest],
    }),
  );
  results.steps.deployMs = deployMs;
  results.contractAddress = deployed.deployTxData.public.contractAddress;
  results.deployTxId = deployed.deployTxData.public.txId;
  results.deployBlockHeight = String(deployed.deployTxData.public.blockHeight);
  log(`deployed: ${results.contractAddress} tx=${results.deployTxId}`);

  const { out: issueTx, ms: issueMs } = await timed('issue (issuer registers credential)', () =>
    deployed.callTx.issue(commitment),
  );
  results.steps.issueMs = issueMs;
  results.issueTxId = issueTx.public.txId;
  results.issueBlockHeight = String(issueTx.public.blockHeight);
  log(`issued: tx=${results.issueTxId}`);

  // Fresh verifier challenge, generated off-chain for this run only.
  const request = await createRequest(VERIFIER_SITE);
  results.verifierSite = VERIFIER_SITE;
  results.challenge = hex(request.challenge);
  log(`challenge generated off-chain: ${results.challenge}`);

  const { out: presentTx, ms: presentMs } = await timed('present (holder proof)', () =>
    deployed.callTx.present(request.challenge, request.verifierId),
  );
  results.steps.presentMs = presentMs;
  results.presentTxId = presentTx.public.txId;
  results.presentBlockHeight = String(presentTx.public.blockHeight);
  log(`presented: tx=${results.presentTxId}`);

  // Verify through the hosted indexer: the finalized contract state must
  // show an answer to this exact request in acceptedChallenges.
  const { ms: verifyMs } = await timed('indexer verification', async () => {
    const deadline = Date.now() + 300_000;
    for (;;) {
      const read = await providers.publicDataProvider.queryContractState(results.contractAddress);
      if (read) {
        if (read.contractState.era !== 'v9') throw new Error(`expected ledger 9 state, got ${read.contractState.era}`);
        const data = read.contractState.deserialize({ v9: ContractState }).data;
        const state = ledger(data);
        if (isAnswered(state, request)) {
          results.verifiedAtBlockHeight = String(read.blockHeight ?? '');
          results.issuedCount = String(state.issuedCount);
          return;
        }
      }
      if (Date.now() > deadline) throw new Error('answer not visible in indexer contract state within 300 s');
      await new Promise((r) => setTimeout(r, 10_000));
    }
  });
  results.steps.verifyMs = verifyMs;
  results.verified = true;
  results.finishedAt = new Date().toISOString();
  const outPath = process.env.NIGHTATTEST_RESULTS ?? path.join(here, 'live-run-results.json');
  writeFileSync(outPath, JSON.stringify(results, null, 2));
  log(`VERIFIED: challenge accepted on Preview; results written to ${outPath}`);
  await provider.stop();
}

main().catch((e) => {
  console.error(`RUN_FAILED: ${e?.message ?? e}`);
  if (e?.stack) console.error(e.stack);
  process.exit(1);
});
