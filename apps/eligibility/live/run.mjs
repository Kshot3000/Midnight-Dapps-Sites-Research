// Eligibility-Without-KYC — live Preview (testnet) proof run (CLAUDE-LIVE-3).
//
// Deploys the Eligibility contract to Midnight Preview, has the issuer
// register one credential binding the holder's attested attribute (30)
// with expiry epoch 1, confirms a presentation against a threshold the
// attribute does NOT meet (31) is rejected by the contract's threshold
// assert, has the holder answer a fresh off-chain relying-site request
// with a proof-backed `presentEligibility` at the site's threshold 21,
// advances the issuer epoch past the expiry, confirms a second present
// is rejected by the contract's expiry assert, then verifies — by
// reading the contract state back through the Midnight-hosted Preview
// indexer — that only the in-threshold, in-window request was
// accepted, and the epoch advanced. The attribute itself is a witness:
// it never appears in any circuit argument, transaction, or this output.
//
// Wallet: the shared team Preview testnet wallet, rebuilt from its seed.
// The seed is read from the JSON file named by ELIGIBILITY_SEED_FILE
// ({"seed": "<hex>"}), which must live OUTSIDE this repository. The seed,
// the issuer/holder secrets, the attribute, and all private witnesses
// stay in memory and in the local private-state store only — never in
// git, logs, or output. The results JSON (public data only) is written
// to the path named by ELIGIBILITY_RESULTS (default:
// ./live-run-results.json).
//
// Versions (project matrix): Compact 0.36.1 / language 0.28,
// Midnight.js 5.0.1, Wallet SDK 2.0.1, proof server 9.0.2,
// indexer 4.4.101 (Midnight-hosted, Preview), Ledger 9.
//
// SETUP NOTE (learned on this run, CLAUDE-LIVE-3): the managed
// contract imports @midnight-ntwrk/compact-runtime resolved from the
// APP's node_modules, while midnight-js resolves its own copy from
// this directory's node_modules. Two physical copies put the contract
// state and the maintenance authority in two different runtime
// instances and deploy fails with "expected instance of
// ContractMaintenanceAuthority". Fix before running: replace the app
// copy with a symlink to this directory's copy —
//   cd ../node_modules/@midnight-ntwrk && rm -rf compact-runtime &&
//   ln -s <abs path to live/node_modules/@midnight-ntwrk/compact-runtime> compact-runtime
// (the NightPass / Silent Gavel live worktrees carry the same symlink.)
//
// NOT YET RUN in this form: the recorded 2026-11-29 run used the earlier
// contract, before each answer was bound to the site and threshold
// and before the commitment was made from the holder's key.
//
// Runbook: ../RUNBOOK-LIVE-PREVIEW.md

import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pino from 'pino';
import WebSocket from 'ws';
import HttpsProxyAgentModule from 'https-proxy-agent';
const HttpsProxyAgent = HttpsProxyAgentModule.HttpsProxyAgent ?? HttpsProxyAgentModule.default ?? HttpsProxyAgentModule;

// This sandbox reaches the internet only through an HTTP egress proxy
// (HTTPS_PROXY). The `ws` package ignores proxy env vars, so a direct
// wss:// connection dies on TLS ("wrong version number" — it is talking
// to the proxy). Route WebSocket connections through the proxy when one
// is configured; with no proxy env this is exactly the stock behaviour.
const proxyUrl = process.env.HTTPS_PROXY ?? process.env.https_proxy;
if (proxyUrl) {
  const agent = new HttpsProxyAgent(proxyUrl);
  class ProxiedWebSocket extends WebSocket {
    constructor(url, protocols, options) {
      super(url, protocols, { ...(options ?? {}), agent });
    }
  }
  globalThis.WebSocket = ProxiedWebSocket;
} else {
  globalThis.WebSocket = WebSocket; // GraphQL subscriptions in Node.
}

import { CompiledContract } from '@midnight-ntwrk/midnight-js-protocol/v9/compact-js';
import { ContractState } from '@midnight-ntwrk/midnight-js-protocol/v9/compact-runtime';
import { deployContract } from '@midnight-ntwrk/midnight-js-contracts';
import { httpClientProofProvider } from '@midnight-ntwrk/midnight-js-http-client-proof-provider';
import { indexerPublicDataProvider } from '@midnight-ntwrk/midnight-js-indexer-public-data-provider';
import { levelPrivateStateProvider } from '@midnight-ntwrk/midnight-js-level-private-state-provider';
import { NodeZkConfigProvider } from '@midnight-ntwrk/midnight-js-node-zk-config-provider';
import { FluentWalletBuilder, MidnightWalletProvider, logger as testkitLogger } from '@midnight-ntwrk/testkit-js';
import { Contract, ledger, pureCircuits } from '../managed/eligibility/contract/index.js';
import { createRequest, isAnswered, requestKeyOf } from '../src/site-request.mjs';
import { credentialFor } from '../src/holder-credential.mjs';

testkitLogger.level = 'warn';

const here = path.dirname(fileURLToPath(import.meta.url));
const zkConfigPath = path.resolve(here, '..', 'managed', 'eligibility');

const CONFIG = {
  networkId: 'preview',
  indexer: 'https://indexer.preview.midnight.network/api/v4/graphql',
  indexerWS: 'wss://indexer.preview.midnight.network/api/v4/graphql/ws',
  node: 'https://rpc.preview.midnight.network',
  nodeWS: 'wss://rpc.preview.midnight.network',
  proofServer: process.env.MIDNIGHT_PROOF_SERVER ?? 'http://127.0.0.1:6300',
  faucet: 'https://midnight-tmnight-preview.nethermind.dev/',
};

const DUST_WAIT_MS = Number(process.env.ELIGIBILITY_DUST_WAIT_MS ?? 100 * 60_000);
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
  holderAttribute: ({ privateState }) => [privateState, privateState.holderAttribute],
  holderPath: ({ privateState, ledger: publicState }, leaf) => {
    const p = publicState.activeCredentials.findPathForLeaf(leaf);
    if (!p) throw new Error('holderPath: leaf is not in the active tree');
    return [privateState, p];
  },
};

const CompiledEligibility = CompiledContract.make('EligibilityContract', Contract).pipe(
  CompiledContract.withWitnesses(witnesses),
  CompiledContract.withCompiledFileAssets(zkConfigPath),
);

async function main() {
  const results = { network: 'preview (testnet)', startedAt: new Date().toISOString(), steps: {} };
  const seedFile = process.env.ELIGIBILITY_SEED_FILE;
  if (!seedFile) throw new Error('ELIGIBILITY_SEED_FILE is not set (path to {"seed": hex} outside the repo)');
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
      privateStateStoreName: 'eligibility-live-preview',
      privateStoragePasswordProvider: () => 'Eligibility-Live-Preview-2026-local',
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
  // The relying site's public policies for this run: the holder's
  // issuer-attested attribute is 30 (a witness — recorded here only as
  // the run's public demo setup, exactly as the simulator UI labels it);
  // threshold 21 must pass, threshold 31 must fail.
  const ATTRIBUTE = 30n;
  const THRESHOLD_PASS = 21n;
  const THRESHOLD_FAIL = 31n;
  const SITE = 'https://shop.example'; // Made-up relying site.
  results.attestedAttribute = String(ATTRIBUTE);
  results.thresholdPass = String(THRESHOLD_PASS);
  results.thresholdFail = String(THRESHOLD_FAIL);
  const commitment = credentialFor(pureCircuits.holderKey(holderSecret), ATTRIBUTE);
  results.credentialCommitment = hex(commitment);
  const EXPIRY_EPOCH = 1n;
  results.expiresAtEpoch = String(EXPIRY_EPOCH);

  const { out: deployed, ms: deployMs } = await timed('deploy', () =>
    deployContract(providers, {
      compiledContract: CompiledEligibility,
      privateStateId: 'eligibility-live',
      initialPrivateState: { issuerSecret, holderSecret, holderAttribute: ATTRIBUTE },
      args: [issuerDigest],
    }),
  );
  results.steps.deployMs = deployMs;
  results.contractAddress = deployed.deployTxData.public.contractAddress;
  results.deployTxId = deployed.deployTxData.public.txId;
  results.deployBlockHeight = String(deployed.deployTxData.public.blockHeight);
  log(`deployed: ${results.contractAddress} tx=${results.deployTxId}`);

  const { out: issueTx, ms: issueMs } = await timed('issue (issuer registers credential)', () =>
    deployed.callTx.issue(commitment, EXPIRY_EPOCH),
  );
  results.steps.issueMs = issueMs;
  results.issueTxId = issueTx.public.txId;
  results.issueBlockHeight = String(issueTx.public.blockHeight);
  log(`issued: tx=${results.issueTxId}`);

  // A presentation against a threshold the attested attribute does NOT
  // meet must be rejected by the contract's threshold assert when the
  // circuit executes, so no transaction is submitted and the request
  // is not consumed.
  const highRequest = await createRequest(SITE, THRESHOLD_FAIL);
  results.highThresholdRequest = hex(requestKeyOf(highRequest));
  const th0 = performance.now();
  try {
    await deployed.callTx.presentEligibility(highRequest.siteId, highRequest.threshold, highRequest.nonce, EXPIRY_EPOCH);
    throw new Error('above-threshold present unexpectedly succeeded');
  } catch (e) {
    if (String(e?.message ?? e).includes('unexpectedly succeeded')) throw e;
    results.highThresholdRejected = true;
    results.highThresholdError = String(e?.message ?? e).slice(0, 300);
    results.steps.highThresholdMs = Math.round(performance.now() - th0);
    log(`above-threshold present rejected as required: ${results.highThresholdError}`);
  }

  // Fresh relying-site request, generated off-chain for this run only.
  const request = await createRequest(SITE, THRESHOLD_PASS);
  results.request = hex(requestKeyOf(request));
  log(`request generated off-chain: ${results.request}`);

  const { out: presentTx, ms: presentMs } = await timed('presentEligibility (holder proof, threshold met)', () =>
    deployed.callTx.presentEligibility(request.siteId, request.threshold, request.nonce, EXPIRY_EPOCH),
  );
  results.steps.presentMs = presentMs;
  results.presentTxId = presentTx.public.txId;
  results.presentBlockHeight = String(presentTx.public.blockHeight);
  log(`presented: tx=${results.presentTxId}`);


  // Advance the issuer epoch past the credential's expiry (two advances:
  // epoch 0 -> 2, expiry is 1), then a second present with a FRESH request
  // must be rejected by the contract's expiry assert. The rejection happens
  // when the circuit executes, so no transaction is submitted.
  const { ms: advanceMs } = await timed('advanceEpoch x2 (issuer)', async () => {
    const a1 = await deployed.callTx.advanceEpoch();
    const a2 = await deployed.callTx.advanceEpoch();
    return [a1, a2];
  });
  results.steps.advanceEpochMs = advanceMs;

  const expiredRequest = await createRequest(SITE, THRESHOLD_PASS);
  results.expiredRequest = hex(requestKeyOf(expiredRequest));
  const t0 = performance.now();
  try {
    await deployed.callTx.presentEligibility(expiredRequest.siteId, expiredRequest.threshold, expiredRequest.nonce, EXPIRY_EPOCH);
    throw new Error('expired present unexpectedly succeeded');
  } catch (e) {
    if (String(e?.message ?? e).includes('unexpectedly succeeded')) throw e;
    results.expiredPresentRejected = true;
    results.expiredPresentError = String(e?.message ?? e).slice(0, 300);
    results.steps.expiredPresentMs = Math.round(performance.now() - t0);
    log(`expired present rejected as required: ${results.expiredPresentError}`);
  }

  // Verify through the hosted indexer: the finalized contract state must
  // show this exact request in acceptedRequests.
  const { ms: verifyMs } = await timed('indexer verification', async () => {
    const deadline = Date.now() + 300_000;
    for (;;) {
      const read = await providers.publicDataProvider.queryContractState(results.contractAddress);
      if (read) {
        if (read.contractState.era !== 'v9') throw new Error(`expected ledger 9 state, got ${read.contractState.era}`);
        const data = read.contractState.deserialize({ v9: ContractState }).data;
        const state = ledger(data);
        if (isAnswered(state, request)) {
          if (isAnswered(state, expiredRequest)) {
            throw new Error('expired request was accepted on-chain — expiry gate failed');
          }
          if (isAnswered(state, highRequest)) {
            throw new Error('above-threshold request was accepted on-chain — threshold gate failed');
          }
          results.verifiedAtBlockHeight = String(read.blockHeight ?? '');
          results.issuedCount = String(state.issuedCount);
          results.acceptedCount = String(state.acceptedCount);
          results.epochAtVerify = String(state.epoch);
          return;
        }
      }
      if (Date.now() > deadline) throw new Error('request not visible in indexer contract state within 300 s');
      await new Promise((r) => setTimeout(r, 10_000));
    }
  });
  results.steps.verifyMs = verifyMs;
  results.verified = true;
  results.finishedAt = new Date().toISOString();
  const outPath = process.env.ELIGIBILITY_RESULTS ?? path.join(here, 'live-run-results.json');
  writeFileSync(outPath, JSON.stringify(results, null, 2));
  log(`VERIFIED: in-threshold request answered on Preview, above-threshold and expired requests absent; results written to ${outPath}`);
  await provider.stop();
}

main().catch((e) => {
  console.error(`RUN_FAILED: ${e?.message ?? e}`);
  if (e?.stack) console.error(e.stack);
  process.exit(1);
});
