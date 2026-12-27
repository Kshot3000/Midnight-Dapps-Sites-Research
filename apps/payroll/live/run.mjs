// Private Payroll Proof — live Preview (testnet) proof run (CLAUDE-LIVE-6).
//
// Deploys the Payroll contract to Midnight Preview, issues one payroll
// credential (attested salary 85000 and tenure 36 months — both are
// witnesses and never land on the ledger — expiry epoch 1), confirms an
// above-threshold compensation presentation (90000) is rejected by the
// contract's threshold assert, presents compensation in-threshold
// (80000) and tenure (24 months) against fresh requests, advances the
// epoch past expiry, confirms an expired presentation is rejected, then
// verifies — by reading the contract state back through the
// Midnight-hosted Preview indexer — that the accepted requests and
// counts match this run and the rejected requests are absent.
//
// A proof shows the issuer ATTESTED the fact — it does not show the
// underlying payroll record was honest. Disclosure is holder-mediated:
// there is no passive employer feed and no viewing key.
//
// Wallet: the shared team Preview testnet wallet, rebuilt from its seed.
// The seed is read from the JSON file named by PAYROLL_SEED_FILE
// ({"seed": "<hex>"}), which must live OUTSIDE this repository. The seed,
// the role secrets, the salary/tenure witnesses, and all private
// witnesses stay in memory and in the local private-state store only —
// never in git, logs, or output. The results JSON (public data only) is
// written to the path named by PAYROLL_RESULTS (default:
// ./live-run-results.json). One shared wallet submits every transaction
// — the issuer / holder identities are circuit-level witnesses (role
// secrets), not separate wallets.
//
// Versions (project matrix): Compact 0.36.1 / language 0.28,
// Midnight.js 5.0.1, Wallet SDK 2.0.1, proof server 9.0.2,
// indexer 4.4.101 (Midnight-hosted, Preview), Ledger 9.
//
// SETUP NOTE (learned on CLAUDE-LIVE-3): the managed contract imports
// @midnight-ntwrk/compact-runtime resolved from the APP's node_modules,
// while midnight-js resolves its own copy from this directory's
// node_modules. Two physical copies fail deploy with "expected instance
// of ContractMaintenanceAuthority". Fix before running: replace the app
// copy with a symlink to this directory's copy —
//   cd ../node_modules/@midnight-ntwrk && rm -rf compact-runtime &&
//   ln -s <abs path to live/node_modules/@midnight-ntwrk/compact-runtime> compact-runtime
//
// NOT YET RUN in this form: the recorded 2026-11-30 run used the earlier
// contract, before each answer was bound to the verifier's question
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
// wss:// connection dies on TLS. Route WebSocket connections through
// the proxy when one is configured; with no proxy env this is exactly
// the stock behaviour.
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
import { Contract, ledger, pureCircuits } from '../managed/payroll/contract/index.js';
import { createRequest, isAnswered, requestKeyOf } from '../src/verifier-request.mjs';
import { credentialFor } from '../src/holder-credential.mjs';

testkitLogger.level = 'warn';

const here = path.dirname(fileURLToPath(import.meta.url));
const zkConfigPath = path.resolve(here, '..', 'managed', 'payroll');

const CONFIG = {
  networkId: 'preview',
  indexer: 'https://indexer.preview.midnight.network/api/v4/graphql',
  indexerWS: 'wss://indexer.preview.midnight.network/api/v4/graphql/ws',
  node: 'https://rpc.preview.midnight.network',
  nodeWS: 'wss://rpc.preview.midnight.network',
  proofServer: process.env.MIDNIGHT_PROOF_SERVER ?? 'http://127.0.0.1:6300',
  faucet: 'https://midnight-tmnight-preview.nethermind.dev/',
};

const DUST_WAIT_MS = Number(process.env.PAYROLL_DUST_WAIT_MS ?? 100 * 60_000);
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

// Witnesses: the same shapes the in-repo simulator uses. Each role call
// carries only that role's secret in a real deployment; here one wallet
// holds both role secrets in its private state for this run.
// holderPath derives the Merkle path from the CURRENT public ledger
// state, exactly as the NightPass live runner does.
const witnesses = {
  issuerSecret: ({ privateState }) => [privateState, privateState.issuerSecret],
  holderSecret: ({ privateState }) => [privateState, privateState.holderSecret],
  holderSalary: ({ privateState }) => [privateState, privateState.holderSalary],
  holderTenureMonths: ({ privateState }) => [privateState, privateState.holderTenureMonths],
  holderPath: ({ privateState, ledger: publicState }, leaf) => {
    const p = publicState.activeCredentials.findPathForLeaf(leaf);
    if (!p) throw new Error('holderPath: leaf is not in the active tree');
    return [privateState, p];
  },
};

const CompiledPayroll = CompiledContract.make('PayrollContract', Contract).pipe(
  CompiledContract.withWitnesses(witnesses),
  CompiledContract.withCompiledFileAssets(zkConfigPath),
);

// Fail fast if the local proof server is dead (CLAUDE-BB-2 lesson: a
// dead server otherwise surfaces only after a full ~16-minute sync).
async function proofServerPreflight() {
  const res = await fetch(`${CONFIG.proofServer}/version`);
  if (!res.ok) throw new Error(`proof server preflight failed: HTTP ${res.status}`);
  const version = (await res.text()).trim();
  log(`proof server preflight: version ${version}`);
  if (version !== '9.0.2') throw new Error(`proof server version ${version}, expected 9.0.2`);
}

async function expectReject(label, resultsKey, fn, results) {
  const c0 = performance.now();
  try {
    await fn();
    throw new Error(`${label} unexpectedly succeeded`);
  } catch (e) {
    if (String(e?.message ?? e).includes('unexpectedly succeeded')) throw e;
    results[`${resultsKey}Rejected`] = true;
    results[`${resultsKey}Error`] = String(e?.message ?? e).slice(0, 300);
    results.steps[`${resultsKey}Ms`] = Math.round(performance.now() - c0);
    log(`${label} rejected as required: ${results[`${resultsKey}Error`]}`);
  }
}

async function main() {
  const results = { network: 'preview (testnet)', startedAt: new Date().toISOString(), steps: {} };
  const seedFile = process.env.PAYROLL_SEED_FILE;
  if (!seedFile) throw new Error('PAYROLL_SEED_FILE is not set (path to {"seed": hex} outside the repo)');
  const { seed } = JSON.parse(readFileSync(seedFile, 'utf8'));
  if (!/^[0-9a-f]{64}$/i.test(seed ?? '')) throw new Error('seed file does not contain a 32-byte hex seed');

  await proofServerPreflight();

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
      privateStateStoreName: 'payroll-live-preview',
      privateStoragePasswordProvider: () => 'Payroll-Live-Preview-2026-local',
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
  // state store, never printed). The demo facts mirror the simulator's
  // fixed setup: attested salary 85000, tenure 36 months, credential
  // expiry at epoch 1. Salary and tenure are witnesses — they never
  // land on the ledger; only the threshold comparison results do.
  const issuerSecret = nonzeroRandom();
  const holderSecret = nonzeroRandom();
  const SALARY = 85000n;
  const TENURE = 36n;
  const EXPIRY_EPOCH = 1n;
  const VERIFIER = 'https://lender.example'; // Made-up verifier.
  const HIGH_THRESHOLD = 90000n;
  const COMP_THRESHOLD = 80000n;
  const TENURE_THRESHOLD = 24n;
  results.demoSalary = String(SALARY);
  results.demoTenureMonths = String(TENURE);
  results.expiresAtEpoch = String(EXPIRY_EPOCH);
  results.aboveThreshold = String(HIGH_THRESHOLD);
  results.compensationThreshold = String(COMP_THRESHOLD);
  results.tenureThresholdMonths = String(TENURE_THRESHOLD);
  const issuerDigest = pureCircuits.issuerKey(issuerSecret);
  const commitment = credentialFor(pureCircuits.holderKey(holderSecret), { salary: SALARY, tenureMonths: TENURE });
  results.credentialCommitment = hex(commitment);

  const initialPrivateState = {
    issuerSecret,
    holderSecret,
    holderSalary: SALARY,
    holderTenureMonths: TENURE,
  };

  const { out: deployed, ms: deployMs } = await timed('deploy', () =>
    deployContract(providers, {
      compiledContract: CompiledPayroll,
      privateStateId: 'payroll-live',
      initialPrivateState,
      args: [issuerDigest],
    }),
  );
  results.steps.deployMs = deployMs;
  results.contractAddress = deployed.deployTxData.public.contractAddress;
  results.deployTxId = deployed.deployTxData.public.txId;
  results.deployBlockHeight = String(deployed.deployTxData.public.blockHeight);
  log(`deployed: ${results.contractAddress} tx=${results.deployTxId}`);

  const { out: issueTx, ms: issueMs } = await timed('issue (issuer, expiry epoch 1)', () =>
    deployed.callTx.issue(commitment, EXPIRY_EPOCH),
  );
  results.steps.issueMs = issueMs;
  results.issueTxId = issueTx.public.txId;
  results.issueBlockHeight = String(issueTx.public.blockHeight);
  log(`issued: tx=${results.issueTxId}`);

  // An above-threshold compensation presentation (threshold 90000,
  // attested salary 85000) must be rejected by the contract's threshold
  // assert when the circuit executes, so no transaction is submitted
  // and no request is consumed.
  const highRequest = await createRequest(VERIFIER, 'salary', HIGH_THRESHOLD);
  results.aboveThresholdRequest = hex(requestKeyOf(highRequest));
  await expectReject('above-threshold presentCompensation', 'aboveThreshold', () =>
    deployed.callTx.presentCompensation(highRequest.verifierId, highRequest.threshold, highRequest.nonce, EXPIRY_EPOCH), results);

  const request = await createRequest(VERIFIER, 'salary', COMP_THRESHOLD);
  results.request = hex(requestKeyOf(request));
  const { out: presentTx, ms: presentMs } = await timed('presentCompensation (in-threshold, fresh request)', () =>
    deployed.callTx.presentCompensation(request.verifierId, request.threshold, request.nonce, EXPIRY_EPOCH),
  );
  results.steps.presentCompensationMs = presentMs;
  results.presentTxId = presentTx.public.txId;
  results.presentBlockHeight = String(presentTx.public.blockHeight);
  log(`compensation presented: tx=${results.presentTxId}`);

  const tenureRequest = await createRequest(VERIFIER, 'tenure', TENURE_THRESHOLD);
  results.tenureRequest = hex(requestKeyOf(tenureRequest));
  const { out: tenureTx, ms: tenureMs } = await timed('presentTenure (in-threshold, fresh request)', () =>
    deployed.callTx.presentTenure(tenureRequest.verifierId, tenureRequest.threshold, tenureRequest.nonce, EXPIRY_EPOCH),
  );
  results.steps.presentTenureMs = tenureMs;
  results.tenureTxId = tenureTx.public.txId;
  results.tenureBlockHeight = String(tenureTx.public.blockHeight);
  log(`tenure presented: tx=${results.tenureTxId}`);

  // Advance the epoch past the credential expiry (epoch 1): two issuer
  // advances take the ledger epoch from 0 to 2.
  const { ms: advanceMs } = await timed('advanceEpoch x2 (past expiry)', async () => {
    let last;
    for (let i = 0; i < 2; i++) last = await deployed.callTx.advanceEpoch();
    return last;
  });
  results.steps.advanceEpochMs = advanceMs;
  log('epoch advanced past the credential expiry');

  // A presentation after expiry must be rejected by the contract's
  // expiry assert when the circuit executes.
  const expiredRequest = await createRequest(VERIFIER, 'salary', COMP_THRESHOLD);
  results.expiredRequest = hex(requestKeyOf(expiredRequest));
  await expectReject('expired presentCompensation', 'expiredPresent', () =>
    deployed.callTx.presentCompensation(expiredRequest.verifierId, expiredRequest.threshold, expiredRequest.nonce, EXPIRY_EPOCH), results);

  // Verify through the hosted indexer: the finalized contract state must
  // show this run's counts, both accepted requests recorded, and the
  // two rejected requests absent.
  const { ms: verifyMs } = await timed('indexer verification', async () => {
    const deadline = Date.now() + 300_000;
    for (;;) {
      const read = await providers.publicDataProvider.queryContractState(results.contractAddress);
      if (read) {
        if (read.contractState.era !== 'v9') throw new Error(`expected ledger 9 state, got ${read.contractState.era}`);
        const data = read.contractState.deserialize({ v9: ContractState }).data;
        const state = ledger(data);
        if (
          String(state.issuedCount) === '1' &&
          String(state.acceptedCount) === '2' &&
          String(state.epoch) === '2'
        ) {
          if (!isAnswered(state, request)) throw new Error('compensation request not in indexer contract state');
          if (!isAnswered(state, tenureRequest)) throw new Error('tenure request not in indexer contract state');
          if (isAnswered(state, highRequest)) throw new Error('rejected above-threshold request found in indexer contract state');
          if (isAnswered(state, expiredRequest)) throw new Error('rejected expired request found in indexer contract state');
          const record = state.credentials.member(commitment) ? state.credentials.lookup(commitment) : null;
          if (!record) throw new Error('issued credential not found in indexer contract state');
          if (record.active !== true || String(record.expiresAtEpoch) !== String(EXPIRY_EPOCH)) {
            throw new Error('credential record on-chain does not match this run');
          }
          results.verifiedAtBlockHeight = String(read.blockHeight ?? '');
          results.issuedCount = String(state.issuedCount);
          results.acceptedCount = String(state.acceptedCount);
          results.epochAtVerify = String(state.epoch);
          return;
        }
      }
      if (Date.now() > deadline) throw new Error('final Payroll state not visible in indexer contract state within 300 s');
      await new Promise((r) => setTimeout(r, 10_000));
    }
  });
  results.steps.verifyMs = verifyMs;
  results.verified = true;
  results.finishedAt = new Date().toISOString();
  const outPath = process.env.PAYROLL_RESULTS ?? path.join(here, 'live-run-results.json');
  writeFileSync(outPath, JSON.stringify(results, null, 2));
  log(`VERIFIED: credential issued, in-threshold compensation + tenure presentations accepted, above-threshold and expired presentations rejected on Preview; results written to ${outPath}`);
  await provider.stop();
}

main().catch((e) => {
  console.error(`RUN_FAILED: ${e?.message ?? e}`);
  if (e?.stack) console.error(e.stack);
  process.exit(1);
});
