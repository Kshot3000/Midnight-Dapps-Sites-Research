// BlackBox — live Preview (testnet) proof run (CLAUDE-BB-2).
//
// Deploys the threshold-escrow contract to Midnight Preview, registers
// a demo org with threshold T=3 over a depth-10 insider Merkle tree
// built off-chain from three per-run insider secrets, then has the
// three distinct insiders corroborate one incident (same org /
// category / target) so the incident's reportCount reaches 3 and its
// unlocked flag flips. Two rejection checks follow: a duplicate report
// from insider 1 must fail the contract's nullifier assert, and a
// report from a non-member secret must fail (no membership path
// exists, so proving cannot start). The outcome is verified by reading
// the contract state back through the Midnight-hosted Preview indexer.
//
// Honesty boundaries (spec §8): corroboration means three distinct
// SECRETS (distinct nullifiers), never proven distinct people. One
// shared team wallet submits and pays for every transaction — the
// insider identities are circuit-level witnesses, not wallets. The
// demo org, incident, pointers and capsule hashes are per-run random
// values on Preview testnet; nothing here is a real report.
//
// Wallet: the shared team Preview testnet wallet, rebuilt from its
// seed. The seed is read from the JSON file named by BLACKBOX_SEED_FILE
// ({"seed": "<hex>"}), which must live OUTSIDE this repository. The
// seed, the admin/insider secrets, and all private witnesses stay in
// memory and in the local private-state store only — never in git,
// logs, or output. The results JSON (public data only) is written to
// the path named by BLACKBOX_RESULTS (default: ./live-run-results.json).
//
// Versions (project matrix): Compact 0.36.1 / language 0.28,
// Midnight.js 5.0.1, Wallet SDK 2.0.1, proof server 9.0.2,
// indexer 4.4.101 (Midnight-hosted, Preview), Ledger 9.
//
// Runbook: ../RUNBOOK-LIVE-PREVIEW.md

import { randomBytes } from 'node:crypto';
import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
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
import { deployContract, findDeployedContract } from '@midnight-ntwrk/midnight-js-contracts';
import { httpClientProofProvider } from '@midnight-ntwrk/midnight-js-http-client-proof-provider';
import { indexerPublicDataProvider } from '@midnight-ntwrk/midnight-js-indexer-public-data-provider';
import { levelPrivateStateProvider } from '@midnight-ntwrk/midnight-js-level-private-state-provider';
import { NodeZkConfigProvider } from '@midnight-ntwrk/midnight-js-node-zk-config-provider';
import { FluentWalletBuilder, MidnightWalletProvider, logger as testkitLogger } from '@midnight-ntwrk/testkit-js';
import { Contract, ledger, pureCircuits } from '../managed/threshold-escrow/contract/index.js';
import { buildOrgTree } from '../src/credentials.mjs';

testkitLogger.level = 'warn';

const here = path.dirname(fileURLToPath(import.meta.url));
const zkConfigPath = path.resolve(here, '..', 'managed', 'threshold-escrow');

const CONFIG = {
  networkId: 'preview',
  indexer: 'https://indexer.preview.midnight.network/api/v4/graphql',
  indexerWS: 'wss://indexer.preview.midnight.network/api/v4/graphql/ws',
  node: 'https://rpc.preview.midnight.network',
  nodeWS: 'wss://rpc.preview.midnight.network',
  proofServer: process.env.MIDNIGHT_PROOF_SERVER ?? 'http://127.0.0.1:6300',
  faucet: 'https://midnight-tmnight-preview.nethermind.dev/',
};

const DUST_WAIT_MS = Number(process.env.BLACKBOX_DUST_WAIT_MS ?? 100 * 60_000);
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

// Per-run demo identities, generated in main() and captured here so the
// membershipPath witness can resolve any insider leaf to its path in
// the org tree built off-chain. A leaf with no entry (a non-member)
// makes the witness throw, so proving cannot start — the rejection the
// ladder asks us to document.
let leafPaths = new Map();
const witnesses = {
  registryAdminSecret: ({ privateState }) => [privateState, privateState.registryAdminSecret],
  reporterSecret: ({ privateState }) => [privateState, privateState.reporterSecret],
  membershipPath: ({ privateState }, leaf) => {
    const p = leafPaths.get(hex(leaf));
    if (!p) throw new Error('No insider path available for this reporter');
    return [privateState, p];
  },
};

const CompiledBlackBox = CompiledContract.make('BlackBoxContract', Contract).pipe(
  CompiledContract.withWitnesses(witnesses),
  CompiledContract.withCompiledFileAssets(zkConfigPath),
);

// Fail fast on a split compact-runtime: if the compiled contract (resolved
// from apps/blackbox/node_modules) and this runner (resolved from live/)
// load two physical copies of @midnight-ntwrk/compact-runtime, there are
// two WASM instantiations and deploy dies ~25 minutes in at
// "Failed to set the maintenance authority on the given contract state"
// (the setter's instanceof check crosses the two copies). Live attempts 1
// and 2 on 2026-11-29 failed exactly this way. One copy must win: symlink
// or dedupe so both resolutions land on the same realpath.
{
  const fromContract = createRequire(path.resolve(here, '..', 'managed', 'threshold-escrow', 'contract', 'index.js'));
  const fromRunner = createRequire(import.meta.url);
  const contractCopy = realpathSync(fromContract.resolve('@midnight-ntwrk/compact-runtime'));
  const runnerCopy = realpathSync(fromRunner.resolve('@midnight-ntwrk/compact-runtime'));
  if (contractCopy !== runnerCopy) {
    throw new Error(
      `Split @midnight-ntwrk/compact-runtime detected — deploy would fail at the maintenance-authority step.\n` +
        `  contract resolves: ${contractCopy}\n  runner resolves:   ${runnerCopy}\n` +
        `Point one install at the other (symlink/dedupe) so a single copy is loaded, then rerun.`,
    );
  }
}

// Fail fast on a dead proof server: every live attempt on 2026-11-29
// after ~16:09Z burned a full ~16-minute wallet sync and then died at
// deploy with a redacted `balanceTx rejected` ProviderFailedError,
// because the local proof server (9.0.2, port 6300) had died with an
// earlier sandbox cycle and nothing checked it before syncing. Probe
// /version up front so the run aborts in seconds with the real cause.
{
  const proofServer = process.env.MIDNIGHT_PROOF_SERVER ?? 'http://127.0.0.1:6300';
  let version = null;
  try {
    const res = await fetch(`${proofServer}/version`, { signal: AbortSignal.timeout(10_000) });
    if (res.ok) version = (await res.text()).trim();
  } catch {
    version = null;
  }
  if (version !== '9.0.2') {
    throw new Error(
      `Proof server preflight failed — expected 9.0.2 at ${proofServer}/version, got ${version ?? 'no response'}.\n` +
        `Start the pinned proof server 9.0.2 before launching; without it deploy dies at balanceTx after a full wallet sync.`,
    );
  }
  log(`proof server preflight: ${proofServer} reports 9.0.2`);
}

async function main() {
  const results = { network: 'preview (testnet)', startedAt: new Date().toISOString(), steps: {} };
  const seedFile = process.env.BLACKBOX_SEED_FILE;
  if (!seedFile) throw new Error('BLACKBOX_SEED_FILE is not set (path to {"seed": hex} outside the repo)');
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
      privateStateStoreName: 'blackbox-live-preview',
      privateStoragePasswordProvider: () => 'BlackBox-Live-Preview-2026-local',
      accountId: provider.getCoinPublicKey(),
    }),
    publicDataProvider: indexerPublicDataProvider(CONFIG.indexer, CONFIG.indexerWS),
    zkConfigProvider,
    proofProvider: httpClientProofProvider(CONFIG.proofServer, zkConfigProvider),
    walletProvider: provider,
    midnightProvider: provider,
    config: { networkId: CONFIG.networkId, ttlSeconds: 3600 },
  };

  // Fresh per-run demo identities (never persisted outside the private
  // state store, never printed): one registry admin, three insiders,
  // one non-member. The demo org and incident are per-run random too.
  const adminSecret = nonzeroRandom();
  const insiderSecrets = [nonzeroRandom(), nonzeroRandom(), nonzeroRandom()];
  const outsiderSecret = nonzeroRandom();
  const orgId = nonzeroRandom();
  const category = nonzeroRandom();
  const targetId = nonzeroRandom();
  const investigatorKeyHash = nonzeroRandom();
  const THRESHOLD = 3n;
  results.orgId = hex(orgId);
  results.threshold = String(THRESHOLD);

  // This runner plays every role, so it holds all three secrets. In real
  // use each insider keeps their own and sends in only the leaf.
  const insiderLeaves = insiderSecrets.map((secret) => pureCircuits.insiderLeaf(secret, orgId));
  const tree = buildOrgTree(insiderLeaves);
  leafPaths = new Map(insiderLeaves.map((leaf) => [hex(leaf), tree.pathFor(leaf)]));
  const tag = pureCircuits.incidentTag(orgId, category, targetId);
  results.incidentTag = hex(tag);

  const { out: deployed, ms: deployMs } = await timed('deploy', () =>
    deployContract(providers, {
      compiledContract: CompiledBlackBox,
      privateStateId: 'blackbox-live-admin',
      initialPrivateState: { registryAdminSecret: adminSecret },
      args: [pureCircuits.adminCommitment(adminSecret)],
    }),
  );
  results.steps.deployMs = deployMs;
  results.contractAddress = deployed.deployTxData.public.contractAddress;
  results.deployTxId = deployed.deployTxData.public.txId;
  results.deployBlockHeight = String(deployed.deployTxData.public.blockHeight);
  log(`deployed: ${results.contractAddress} tx=${results.deployTxId}`);

  const { out: registerTx, ms: registerMs } = await timed('registerOrg (T=3 demo org)', () =>
    deployed.callTx.registerOrg(orgId, tree.root, investigatorKeyHash, THRESHOLD),
  );
  results.steps.registerOrgMs = registerMs;
  results.registerTxId = registerTx.public.txId;
  results.registerBlockHeight = String(registerTx.public.blockHeight);
  log(`org registered: tx=${results.registerTxId}`);

  // Three distinct insiders corroborate the same incident. Each joins
  // the deployment under its own privateStateId so its own reporter
  // secret is the witness; the shared wallet submits for all three.
  results.reports = [];
  for (let i = 0; i < insiderSecrets.length; i++) {
    const handle = await findDeployedContract(providers, {
      compiledContract: CompiledBlackBox,
      contractAddress: results.contractAddress,
      privateStateId: `blackbox-live-reporter-${i + 1}`,
      initialPrivateState: { reporterSecret: insiderSecrets[i] },
    });
    const pointer = nonzeroRandom();
    const capsule = nonzeroRandom();
    const { out: tx, ms } = await timed(`submitReport (insider ${i + 1} of 3)`, () =>
      handle.callTx.submitReport(orgId, category, targetId, pointer, capsule),
    );
    results.steps[`submitReport${i + 1}Ms`] = ms;
    results.reports.push({ insider: i + 1, txId: tx.public.txId, blockHeight: String(tx.public.blockHeight) });
    log(`report ${i + 1} accepted: tx=${tx.public.txId}`);
  }

  // Rejection 1: insider 1 reports the same incident again — the
  // per-incident nullifier is already used, so the circuit assert
  // fails and no transaction is submitted.
  {
    const handle = await findDeployedContract(providers, {
      compiledContract: CompiledBlackBox,
      contractAddress: results.contractAddress,
      privateStateId: 'blackbox-live-reporter-1',
      initialPrivateState: { reporterSecret: insiderSecrets[0] },
    });
    const t0 = performance.now();
    try {
      await handle.callTx.submitReport(orgId, category, targetId, nonzeroRandom(), nonzeroRandom());
      throw new Error('duplicate report unexpectedly succeeded');
    } catch (e) {
      if (String(e?.message ?? e).includes('unexpectedly succeeded')) throw e;
      results.duplicateRejected = true;
      results.duplicateError = String(e?.message ?? e).slice(0, 300);
      results.steps.duplicateMs = Math.round(performance.now() - t0);
      log(`duplicate report rejected as required: ${results.duplicateError}`);
    }
  }

  // Rejection 2: a non-member secret has no leaf in the org tree, so
  // the membershipPath witness throws and proving cannot start.
  {
    const handle = await findDeployedContract(providers, {
      compiledContract: CompiledBlackBox,
      contractAddress: results.contractAddress,
      privateStateId: 'blackbox-live-outsider',
      initialPrivateState: { reporterSecret: outsiderSecret },
    });
    const t0 = performance.now();
    try {
      await handle.callTx.submitReport(orgId, category, targetId, nonzeroRandom(), nonzeroRandom());
      throw new Error('non-member report unexpectedly succeeded');
    } catch (e) {
      if (String(e?.message ?? e).includes('unexpectedly succeeded')) throw e;
      results.nonMemberRejected = true;
      results.nonMemberError = String(e?.message ?? e).slice(0, 300);
      results.steps.nonMemberMs = Math.round(performance.now() - t0);
      log(`non-member report rejected as required: ${results.nonMemberError}`);
    }
  }

  // Verify through the hosted indexer: the finalized contract state
  // must show the org registered and the incident at reportCount 3
  // with unlocked = true (threshold copied from the org record).
  const { ms: verifyMs } = await timed('indexer verification', async () => {
    const deadline = Date.now() + 300_000;
    for (;;) {
      const read = await providers.publicDataProvider.queryContractState(results.contractAddress);
      if (read) {
        if (read.contractState.era !== 'v9') throw new Error(`expected ledger 9 state, got ${read.contractState.era}`);
        const data = read.contractState.deserialize({ v9: ContractState }).data;
        const state = ledger(data);
        if (state.organizations.member(orgId) && state.incidents.member(tag)) {
          const incident = state.incidents.lookup(tag);
          if (String(incident.reportCount) === '3' && incident.unlocked === true) {
            results.verifiedAtBlockHeight = String(read.blockHeight ?? '');
            results.reportCount = String(incident.reportCount);
            results.incidentThreshold = String(incident.threshold);
            results.unlocked = incident.unlocked;
            return;
          }
        }
      }
      if (Date.now() > deadline) throw new Error('incident unlock not visible in indexer contract state within 300 s');
      await new Promise((r) => setTimeout(r, 10_000));
    }
  });
  results.steps.verifyMs = verifyMs;
  results.verified = true;
  results.finishedAt = new Date().toISOString();
  const outPath = process.env.BLACKBOX_RESULTS ?? path.join(here, 'live-run-results.json');
  writeFileSync(outPath, JSON.stringify(results, null, 2));
  log(`VERIFIED: incident unlocked at threshold on Preview; results written to ${outPath}`);
  await provider.stop();
}

main().catch((e) => {
  console.error(`RUN_FAILED: ${e?.message ?? e}`);
  if (e?.stack) console.error(e.stack);
  process.exit(1);
});
