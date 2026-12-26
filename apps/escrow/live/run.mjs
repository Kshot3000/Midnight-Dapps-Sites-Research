// Confidential Freelance Escrow — live Preview (testnet) proof run (CLAUDE-LIVE-4).
//
// Deploys the Escrow contract to Midnight Preview, confirms a delivery
// claim before funding is rejected by the contract's phase assert, has
// the client fund against the sealed amount commitment (the amount and
// its nonce are witnesses — they never land on the ledger), has the
// freelancer claim delivery with an off-chain work commitment, has the
// client accept and release, then verifies — by reading the contract
// state back through the Midnight-hosted Preview indexer — that the
// escrow reached the released phase (4) with the claimed work digest.
// This contract moves NO tokens: the lock/release are contract state
// only, exactly as the app README states.
//
// Wallet: the shared team Preview testnet wallet, rebuilt from its seed.
// The seed is read from the JSON file named by ESCROW_SEED_FILE
// ({"seed": "<hex>"}), which must live OUTSIDE this repository. The seed,
// the per-run role secrets, the amount opening, and all private
// witnesses stay in memory and in the local private-state store only —
// never in git, logs, or output. The results JSON (public data only) is
// written to the path named by ESCROW_RESULTS (default:
// ./live-run-results.json). One shared wallet submits every transaction
// — the client / freelancer / arbiter identities are circuit-level
// witnesses (role secrets), not separate wallets.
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
import { Contract, ledger, pureCircuits } from '../managed/escrow/contract/index.js';

testkitLogger.level = 'warn';

const here = path.dirname(fileURLToPath(import.meta.url));
const zkConfigPath = path.resolve(here, '..', 'managed', 'escrow');

const CONFIG = {
  networkId: 'preview',
  indexer: 'https://indexer.preview.midnight.network/api/v4/graphql',
  indexerWS: 'wss://indexer.preview.midnight.network/api/v4/graphql/ws',
  node: 'https://rpc.preview.midnight.network',
  nodeWS: 'wss://rpc.preview.midnight.network',
  proofServer: process.env.MIDNIGHT_PROOF_SERVER ?? 'http://127.0.0.1:6300',
  faucet: 'https://midnight-tmnight-preview.nethermind.dev/',
};

const DUST_WAIT_MS = Number(process.env.ESCROW_DUST_WAIT_MS ?? 100 * 60_000);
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
// holds all three role secrets in its private state for this run.
const witnesses = {
  clientSecret: ({ privateState }) => [privateState, privateState.clientSecret],
  freelancerSecret: ({ privateState }) => [privateState, privateState.freelancerSecret],
  arbiterSecret: ({ privateState }) => [privateState, privateState.arbiterSecret],
  amountOpening: ({ privateState }) => [privateState, privateState.amountOpening],
  splitTerms: ({ privateState }) => [privateState, privateState.splitTerms], // Unused by this run.
};

const CompiledEscrow = CompiledContract.make('EscrowContract', Contract).pipe(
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
  const seedFile = process.env.ESCROW_SEED_FILE;
  if (!seedFile) throw new Error('ESCROW_SEED_FILE is not set (path to {"seed": hex} outside the repo)');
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
      privateStateStoreName: 'escrow-live-preview',
      privateStoragePasswordProvider: () => 'Escrow-Live-Preview-2026-local',
      accountId: provider.getCoinPublicKey(),
    }),
    publicDataProvider: indexerPublicDataProvider(CONFIG.indexer, CONFIG.indexerWS),
    zkConfigProvider,
    proofProvider: httpClientProofProvider(CONFIG.proofServer, zkConfigProvider),
    walletProvider: provider,
    midnightProvider: provider,
    config: { networkId: CONFIG.networkId, ttlSeconds: 3600 },
  };

  // Fresh per-run role secrets + amount opening (never persisted outside
  // the private state store, never printed). The demo amount is 500 —
  // a public demo parameter exactly as the simulator labels it; the
  // amount and nonce themselves are witnesses and never land on-chain.
  const clientSecret = nonzeroRandom();
  const freelancerSecret = nonzeroRandom();
  const arbiterSecret = nonzeroRandom();
  const escrowTag = nonzeroRandom();
  const amountNonce = nonzeroRandom();
  const AMOUNT = 500n;
  results.demoAmount = String(AMOUNT);
  const amountOpening = { amount: AMOUNT, nonce: amountNonce };
  const clientDigest = pureCircuits.clientKey(clientSecret);
  const freelancerDigest = pureCircuits.freelancerKey(freelancerSecret);
  const arbiterDigest = pureCircuits.arbiterKey(arbiterSecret);
  const amountDigest = pureCircuits.amountCommitment(escrowTag, AMOUNT, amountNonce);
  results.amountCommitment = hex(amountDigest);
  const nowSec = BigInt(Math.floor(Date.now() / 1000));
  const deliveryEnd = nowSec + 7n * 24n * 3600n;
  const reviewEnd = nowSec + 14n * 24n * 3600n;
  const resolveEnd = nowSec + 21n * 24n * 3600n;
  results.deliveryDeadline = String(deliveryEnd);
  results.reviewDeadline = String(reviewEnd);
  results.resolveDeadline = String(resolveEnd);
  const workDigest = nonzeroRandom();
  results.workCommitment = hex(workDigest);

  const { out: deployed, ms: deployMs } = await timed('deploy', () =>
    deployContract(providers, {
      compiledContract: CompiledEscrow,
      privateStateId: 'escrow-live',
      initialPrivateState: { clientSecret, freelancerSecret, arbiterSecret, amountOpening },
      args: [escrowTag, clientDigest, freelancerDigest, arbiterDigest, amountDigest, deliveryEnd, reviewEnd, resolveEnd],
    }),
  );
  results.steps.deployMs = deployMs;
  results.contractAddress = deployed.deployTxData.public.contractAddress;
  results.deployTxId = deployed.deployTxData.public.txId;
  results.deployBlockHeight = String(deployed.deployTxData.public.blockHeight);
  log(`deployed: ${results.contractAddress} tx=${results.deployTxId}`);

  // A delivery claim before funding must be rejected by the contract's
  // phase assert when the circuit executes, so no transaction is
  // submitted and the phase stays open.
  const c0 = performance.now();
  try {
    await deployed.callTx.claimDelivery(workDigest);
    throw new Error('pre-fund claimDelivery unexpectedly succeeded');
  } catch (e) {
    if (String(e?.message ?? e).includes('unexpectedly succeeded')) throw e;
    results.preFundClaimRejected = true;
    results.preFundClaimError = String(e?.message ?? e).slice(0, 300);
    results.steps.preFundClaimMs = Math.round(performance.now() - c0);
    log(`pre-fund claim rejected as required: ${results.preFundClaimError}`);
  }

  const { out: fundTx, ms: fundMs } = await timed('fund (client, sealed amount opening)', () =>
    deployed.callTx.fund(),
  );
  results.steps.fundMs = fundMs;
  results.fundTxId = fundTx.public.txId;
  results.fundBlockHeight = String(fundTx.public.blockHeight);
  log(`funded: tx=${results.fundTxId}`);

  const { out: claimTx, ms: claimMs } = await timed('claimDelivery (freelancer, work commitment)', () =>
    deployed.callTx.claimDelivery(workDigest),
  );
  results.steps.claimMs = claimMs;
  results.claimTxId = claimTx.public.txId;
  results.claimBlockHeight = String(claimTx.public.blockHeight);
  log(`delivery claimed: tx=${results.claimTxId}`);

  const { out: releaseTx, ms: releaseMs } = await timed('acceptRelease (client)', () =>
    deployed.callTx.acceptRelease(),
  );
  results.steps.releaseMs = releaseMs;
  results.releaseTxId = releaseTx.public.txId;
  results.releaseBlockHeight = String(releaseTx.public.blockHeight);
  log(`released: tx=${results.releaseTxId}`);

  // Verify through the hosted indexer: the finalized contract state must
  // show phase 4 (released) with this run's work digest on the ledger.
  const { ms: verifyMs } = await timed('indexer verification', async () => {
    const deadline = Date.now() + 300_000;
    for (;;) {
      const read = await providers.publicDataProvider.queryContractState(results.contractAddress);
      if (read) {
        if (read.contractState.era !== 'v9') throw new Error(`expected ledger 9 state, got ${read.contractState.era}`);
        const data = read.contractState.deserialize({ v9: ContractState }).data;
        const state = ledger(data);
        if (String(state.phase) === '4') {
          if (hex(state.workDigest) !== results.workCommitment) {
            throw new Error('work digest on-chain does not match the claimed commitment');
          }
          results.verifiedAtBlockHeight = String(read.blockHeight ?? '');
          results.phaseAtVerify = String(state.phase);
          return;
        }
      }
      if (Date.now() > deadline) throw new Error('released phase not visible in indexer contract state within 300 s');
      await new Promise((r) => setTimeout(r, 10_000));
    }
  });
  results.steps.verifyMs = verifyMs;
  results.verified = true;
  results.finishedAt = new Date().toISOString();
  const outPath = process.env.ESCROW_RESULTS ?? path.join(here, 'live-run-results.json');
  writeFileSync(outPath, JSON.stringify(results, null, 2));
  log(`VERIFIED: escrow funded, delivery claimed and released on Preview; results written to ${outPath}`);
  await provider.stop();
}

main().catch((e) => {
  console.error(`RUN_FAILED: ${e?.message ?? e}`);
  if (e?.stack) console.error(e.stack);
  process.exit(1);
});
