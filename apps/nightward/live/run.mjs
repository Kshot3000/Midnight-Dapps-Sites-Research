// NightWard — live Preview (testnet) proof run (CLAUDE-LIVE-5).
//
// Deploys the NightWard consent contract to Midnight Preview, grants a
// scoped consent credential (purpose 1 / criteria class 1, window ending
// at epoch 3 — the simulator's fixed demo setup), confirms an
// out-of-scope presentation is rejected by the contract's scope assert,
// presents in-scope against a fresh request, records a licence
// against the live consent, presents to an auditor, advances the epoch
// past the consent window, confirms an expired presentation is
// rejected, then verifies — by reading the contract state back through
// the Midnight-hosted Preview indexer — that the counts and the
// recorded licence match this run. The records themselves never enter
// the contract; the licence payment is a disclosed public value and NO
// tokens move — exactly as the app README states.
//
// Wallet: the shared team Preview testnet wallet, rebuilt from its seed.
// The seed is read from the JSON file named by NIGHTWARD_SEED_FILE
// ({"seed": "<hex>"}), which must live OUTSIDE this repository. The seed,
// the role secrets, the holder's scope witnesses, and all private
// witnesses stay in memory and in the local private-state store only —
// never in git, logs, or output. The results JSON (public data only) is
// written to the path named by NIGHTWARD_RESULTS (default:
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
// NOT YET RUN in this form: the recorded 2026-11-29 run used the earlier
// contract, before each answer was bound to the asker's question and before
// the commitment was made from the donor's key. It does not
// exercise the donor's own `withdraw` circuit, added later.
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
import { Contract, ledger, pureCircuits } from '../managed/nightward/contract/index.js';
import { createRequest, isAnswered, requestKeyOf } from '../src/asker-request.mjs';
import { consentFor } from '../src/donor-credential.mjs';

testkitLogger.level = 'warn';

const here = path.dirname(fileURLToPath(import.meta.url));
const zkConfigPath = path.resolve(here, '..', 'managed', 'nightward');

const CONFIG = {
  networkId: 'preview',
  indexer: 'https://indexer.preview.midnight.network/api/v4/graphql',
  indexerWS: 'wss://indexer.preview.midnight.network/api/v4/graphql/ws',
  node: 'https://rpc.preview.midnight.network',
  nodeWS: 'wss://rpc.preview.midnight.network',
  proofServer: process.env.MIDNIGHT_PROOF_SERVER ?? 'http://127.0.0.1:6300',
  faucet: 'https://midnight-tmnight-preview.nethermind.dev/',
};

const DUST_WAIT_MS = Number(process.env.NIGHTWARD_DUST_WAIT_MS ?? 100 * 60_000);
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
  holderPurpose: ({ privateState }) => [privateState, privateState.holderPurpose],
  holderCriteriaClass: ({ privateState }) => [privateState, privateState.holderCriteriaClass],
  holderPath: ({ privateState, ledger: publicState }, leaf) => {
    const p = publicState.activeConsents.findPathForLeaf(leaf);
    if (!p) throw new Error('holderPath: leaf is not in the active tree');
    return [privateState, p];
  },
};

const CompiledNightWard = CompiledContract.make('NightWardContract', Contract).pipe(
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

async function main() {
  const results = { network: 'preview (testnet)', startedAt: new Date().toISOString(), steps: {} };
  const seedFile = process.env.NIGHTWARD_SEED_FILE;
  if (!seedFile) throw new Error('NIGHTWARD_SEED_FILE is not set (path to {"seed": hex} outside the repo)');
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
      privateStateStoreName: 'nightward-live-preview',
      privateStoragePasswordProvider: () => 'NightWard-Live-Preview-2026-local',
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
  // state store, never printed). The demo scope mirrors the simulator's
  // fixed setup: holder consented to purpose 1 / criteria class 1, and
  // the consent window ends at epoch 3. The scope values are witnesses —
  // they never land on the ledger; only the asked scope at presentation
  // time is public.
  const issuerSecret = nonzeroRandom();
  const holderSecret = nonzeroRandom();
  const PURPOSE = 1n;
  const CRITERIA_CLASS = 1n;
  const EXPIRY_EPOCH = 3n;
  const PAYMENT = 250n;
  const ASKER = 'https://research.example'; // Made-up buyer and auditor.
  const SCOPE = { purpose: PURPOSE, criteriaClass: CRITERIA_CLASS };
  results.demoPurpose = String(PURPOSE);
  results.demoCriteriaClass = String(CRITERIA_CLASS);
  results.expiresAtEpoch = String(EXPIRY_EPOCH);
  results.demoPayment = String(PAYMENT);
  const issuerDigest = pureCircuits.issuerKey(issuerSecret);
  const commitment = consentFor(pureCircuits.donorKey(holderSecret), SCOPE);
  results.consentCommitment = hex(commitment);

  const initialPrivateState = {
    issuerSecret,
    holderSecret,
    holderPurpose: PURPOSE,
    holderCriteriaClass: CRITERIA_CLASS,
  };

  const { out: deployed, ms: deployMs } = await timed('deploy', () =>
    deployContract(providers, {
      compiledContract: CompiledNightWard,
      privateStateId: 'nightward-live',
      initialPrivateState,
      args: [issuerDigest],
    }),
  );
  results.steps.deployMs = deployMs;
  results.contractAddress = deployed.deployTxData.public.contractAddress;
  results.deployTxId = deployed.deployTxData.public.txId;
  results.deployBlockHeight = String(deployed.deployTxData.public.blockHeight);
  log(`deployed: ${results.contractAddress} tx=${results.deployTxId}`);

  const { out: grantTx, ms: grantMs } = await timed('grant (issuer, scoped consent)', () =>
    deployed.callTx.grant(commitment, EXPIRY_EPOCH),
  );
  results.steps.grantMs = grantMs;
  results.grantTxId = grantTx.public.txId;
  results.grantBlockHeight = String(grantTx.public.blockHeight);
  log(`granted: tx=${results.grantTxId}`);

  // An out-of-scope presentation (asked purpose 2, holder consented to
  // purpose 1) must be rejected by the contract's scope assert when the
  // circuit executes, so no transaction is submitted and no request
  // is consumed.
  const outRequest = await createRequest(ASKER, 'criteria', { ...SCOPE, purpose: 2n });
  results.outOfScopeRequest = hex(requestKeyOf(outRequest));
  const c0 = performance.now();
  try {
    await deployed.callTx.presentCriteria(outRequest.askerId, outRequest.purpose, outRequest.criteriaClass, outRequest.nonce, EXPIRY_EPOCH);
    throw new Error('out-of-scope presentCriteria unexpectedly succeeded');
  } catch (e) {
    if (String(e?.message ?? e).includes('unexpectedly succeeded')) throw e;
    results.outOfScopeRejected = true;
    results.outOfScopeError = String(e?.message ?? e).slice(0, 300);
    results.steps.outOfScopeMs = Math.round(performance.now() - c0);
    log(`out-of-scope presentation rejected as required: ${results.outOfScopeError}`);
  }

  const request = await createRequest(ASKER, 'criteria', SCOPE);
  results.request = hex(requestKeyOf(request));
  const { out: presentTx, ms: presentMs } = await timed('presentCriteria (in-scope, fresh request)', () =>
    deployed.callTx.presentCriteria(request.askerId, request.purpose, request.criteriaClass, request.nonce, EXPIRY_EPOCH),
  );
  results.steps.presentMs = presentMs;
  results.presentTxId = presentTx.public.txId;
  results.presentBlockHeight = String(presentTx.public.blockHeight);
  log(`presented: tx=${results.presentTxId}`);

  // The licence is stored on the ledger under its request key.
  const licenceRequest = await createRequest(ASKER, 'licence', { ...SCOPE, payment: PAYMENT });
  const licenceKey = requestKeyOf(licenceRequest);
  results.licenceRequest = hex(licenceKey);
  const { out: licenceTx, ms: licenceMs } = await timed('licence (buyer, disclosed payment)', () =>
    deployed.callTx.licence(licenceRequest.askerId, licenceRequest.purpose, licenceRequest.criteriaClass, licenceRequest.payment, licenceRequest.nonce, EXPIRY_EPOCH),
  );
  results.steps.licenceMs = licenceMs;
  results.licenceTxId = licenceTx.public.txId;
  results.licenceBlockHeight = String(licenceTx.public.blockHeight);
  log(`licence recorded: tx=${results.licenceTxId}`);

  const auditRequest = await createRequest(ASKER, 'audit', SCOPE);
  results.auditRequest = hex(requestKeyOf(auditRequest));
  const { out: auditTx, ms: auditMs } = await timed('presentAudit (auditor, fresh request)', () =>
    deployed.callTx.presentAudit(auditRequest.askerId, auditRequest.purpose, auditRequest.criteriaClass, auditRequest.nonce, EXPIRY_EPOCH),
  );
  results.steps.auditMs = auditMs;
  results.auditTxId = auditTx.public.txId;
  results.auditBlockHeight = String(auditTx.public.blockHeight);
  log(`audit presented: tx=${results.auditTxId}`);

  // Advance the epoch past the consent window end (epoch 3): four
  // issuer advances take the ledger epoch from 0 to 4.
  const { ms: advanceMs } = await timed('advanceEpoch x4 (past window end)', async () => {
    let last;
    for (let i = 0; i < 4; i++) last = await deployed.callTx.advanceEpoch();
    return last;
  });
  results.steps.advanceEpochMs = advanceMs;
  log('epoch advanced past the consent window');

  // A presentation after the window must be rejected by the contract's
  // expiry assert when the circuit executes.
  const expiredRequest = await createRequest(ASKER, 'criteria', SCOPE);
  results.expiredRequest = hex(requestKeyOf(expiredRequest));
  const c1 = performance.now();
  try {
    await deployed.callTx.presentCriteria(expiredRequest.askerId, expiredRequest.purpose, expiredRequest.criteriaClass, expiredRequest.nonce, EXPIRY_EPOCH);
    throw new Error('expired presentCriteria unexpectedly succeeded');
  } catch (e) {
    if (String(e?.message ?? e).includes('unexpectedly succeeded')) throw e;
    results.expiredPresentRejected = true;
    results.expiredPresentError = String(e?.message ?? e).slice(0, 300);
    results.steps.expiredPresentMs = Math.round(performance.now() - c1);
    log(`expired presentation rejected as required: ${results.expiredPresentError}`);
  }

  // Verify through the hosted indexer: the finalized contract state must
  // show this run's counts, the answered requests, no rejected request,
  // and the recorded licence (purpose 1, class 1, payment 250) with the ledger epoch past the window end.
  const { ms: verifyMs } = await timed('indexer verification', async () => {
    const deadline = Date.now() + 300_000;
    for (;;) {
      const read = await providers.publicDataProvider.queryContractState(results.contractAddress);
      if (read) {
        if (read.contractState.era !== 'v9') throw new Error(`expected ledger 9 state, got ${read.contractState.era}`);
        const data = read.contractState.deserialize({ v9: ContractState }).data;
        const state = ledger(data);
        if (
          String(state.grantedCount) === '1' &&
          String(state.presentationCount) === '2' &&
          String(state.licenceCount) === '1' &&
          String(state.auditCount) === '1' &&
          String(state.epoch) === '4'
        ) {
          for (const answered of [request, licenceRequest, auditRequest]) {
            if (!isAnswered(state, answered)) throw new Error(`${answered.kind} request not in indexer contract state`);
          }
          for (const rejected of [outRequest, expiredRequest]) {
            if (isAnswered(state, rejected)) throw new Error('rejected request found in indexer contract state');
          }
          const record = state.licences.member(licenceKey) ? state.licences.lookup(licenceKey) : null;
          if (!record) throw new Error('recorded licence not found in indexer contract state');
          if (String(record.purpose) !== String(PURPOSE) || String(record.scopeClass) !== String(CRITERIA_CLASS) || String(record.payment) !== String(PAYMENT)) {
            throw new Error('licence record on-chain does not match this run');
          }
          results.verifiedAtBlockHeight = String(read.blockHeight ?? '');
          results.grantedCount = String(state.grantedCount);
          results.presentationCount = String(state.presentationCount);
          results.licenceCount = String(state.licenceCount);
          results.auditCount = String(state.auditCount);
          results.epochAtVerify = String(state.epoch);
          return;
        }
      }
      if (Date.now() > deadline) throw new Error('final NightWard state not visible in indexer contract state within 300 s');
      await new Promise((r) => setTimeout(r, 10_000));
    }
  });
  results.steps.verifyMs = verifyMs;
  results.verified = true;
  results.finishedAt = new Date().toISOString();
  const outPath = process.env.NIGHTWARD_RESULTS ?? path.join(here, 'live-run-results.json');
  writeFileSync(outPath, JSON.stringify(results, null, 2));
  log(`VERIFIED: consent granted, in-scope presentation + licence + audit accepted, out-of-scope and expired presentations rejected on Preview; results written to ${outPath}`);
  await provider.stop();
}

main().catch((e) => {
  console.error(`RUN_FAILED: ${e?.message ?? e}`);
  if (e?.stack) console.error(e.stack);
  process.exit(1);
});
