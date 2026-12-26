// Silent Gavel — live Preview (testnet) proof run (CLAUDE-LIVE-2).
//
// Deploys the sealed-bid auction contract to Midnight Preview with a
// per-run auction id, a fixed deposit ceiling of 100 units and a
// committed reserve of 70. Two bidders commit sealed bids (76 and 92)
// inside the commit window; after the commit deadline passes on-chain
// both reveal, which also hands the auctioneer each amount encrypted;
// after the reveal deadline the auctioneer finalizes and
// the highest opened bid (92) must be the winner at clearing price 92.
// The outcome is verified by reading the contract state back through
// the Midnight-hosted Preview indexer.
//
// The contract's windows are Compact blockTime (seconds). Deadlines
// are computed at deploy time from the wall clock: commit closes
// 900 s after deploy, reveal closes 900 s after that. The runner
// sleeps until each deadline has passed before moving to the next
// phase, so a full run takes ~35–50 minutes including wallet sync.
//
// This runner was updated for the encrypted handoff and the finalize
// deadline after the 2026-11-29 run. The updated version has not been run.
//
// Honesty boundaries: the bids, reserve, nonces and auction id are
// per-run demo values on Preview testnet; the contract holds no token
// transfers (the deposit is an admission ceiling, not a payment). One
// shared team wallet submits and pays for every transaction — bidder
// identities are circuit-level witnesses, not wallets. Amounts stay
// sealed until reveal by design; the results JSON records them only
// because this is a scripted demo auction whose openings the runner
// itself created.
//
// Wallet: the shared team Preview testnet wallet, rebuilt from its
// seed. The seed is read from the JSON file named by GAVEL_SEED_FILE
// ({"seed": "<hex>"}), which must live OUTSIDE this repository. The
// seed and all private witnesses stay in memory and in the local
// private-state store only — never in git, logs, or output. The
// results JSON (public data only) is written to the path named by
// GAVEL_RESULTS (default: ./live-run-results.json).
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
import { ContractState, JUBJUB_SCALAR_MODULUS } from '@midnight-ntwrk/midnight-js-protocol/v9/compact-runtime';
import { deployContract, findDeployedContract } from '@midnight-ntwrk/midnight-js-contracts';
import { httpClientProofProvider } from '@midnight-ntwrk/midnight-js-http-client-proof-provider';
import { indexerPublicDataProvider } from '@midnight-ntwrk/midnight-js-indexer-public-data-provider';
import { levelPrivateStateProvider } from '@midnight-ntwrk/midnight-js-level-private-state-provider';
import { NodeZkConfigProvider } from '@midnight-ntwrk/midnight-js-node-zk-config-provider';
import { FluentWalletBuilder, MidnightWalletProvider, logger as testkitLogger } from '@midnight-ntwrk/testkit-js';
import { Contract, ledger, pureCircuits } from '../managed/silent-gavel/contract/index.js';

testkitLogger.level = 'warn';

const here = path.dirname(fileURLToPath(import.meta.url));
const zkConfigPath = path.resolve(here, '..', 'managed', 'silent-gavel');

const CONFIG = {
  networkId: 'preview',
  indexer: 'https://indexer.preview.midnight.network/api/v4/graphql',
  indexerWS: 'wss://indexer.preview.midnight.network/api/v4/graphql/ws',
  node: 'https://rpc.preview.midnight.network',
  nodeWS: 'wss://rpc.preview.midnight.network',
  proofServer: process.env.MIDNIGHT_PROOF_SERVER ?? 'http://127.0.0.1:6300',
  faucet: 'https://midnight-tmnight-preview.nethermind.dev/',
};

const DUST_WAIT_MS = Number(process.env.GAVEL_DUST_WAIT_MS ?? 100 * 60_000);
const COMMIT_WINDOW_S = Number(process.env.GAVEL_COMMIT_WINDOW_S ?? 900);
const REVEAL_WINDOW_S = Number(process.env.GAVEL_REVEAL_WINDOW_S ?? 900);
const FINALIZE_WINDOW_S = Number(process.env.GAVEL_FINALIZE_WINDOW_S ?? 3600);
const log = (msg) => console.log(`[${new Date().toISOString()}] ${msg}`);
const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
const timed = async (label, fn) => {
  const t0 = performance.now();
  const out = await fn();
  const ms = Math.round(performance.now() - t0);
  log(`${label}: ${ms} ms`);
  return { out, ms };
};
const sleepUntil = async (unixSeconds, label) => {
  for (;;) {
    const remaining = unixSeconds - Math.floor(Date.now() / 1000);
    if (remaining <= 0) return;
    log(`${label}: waiting ${remaining} s for on-chain deadline ${unixSeconds}`);
    await new Promise((r) => setTimeout(r, Math.min(remaining, 60) * 1000));
  }
};

function nonzeroRandom() {
  let b;
  do {
    b = randomBytes(32);
  } while (b.every((x) => x === 0));
  return new Uint8Array(b);
}

// 64 random bytes, so reducing by the group order leaves no usable bias.
function randomScalar() {
  let scalar;
  do {
    scalar = BigInt('0x' + randomBytes(64).toString('hex')) % JUBJUB_SCALAR_MODULUS;
  } while (scalar === 0n);
  return scalar;
}

const witnesses = {
  handoffScalar: ({ privateState }) => [privateState, privateState.scalar],
  bidOpening: ({ privateState }) => [privateState, privateState.bid],
  reserveOpening: ({ privateState }) => [privateState, privateState.reserve],
  openedBids: ({ privateState }) => [privateState, privateState.openings],
};

const CompiledGavel = CompiledContract.make('SilentGavelContract', Contract).pipe(
  CompiledContract.withWitnesses(witnesses),
  CompiledContract.withCompiledFileAssets(zkConfigPath),
);

// Fail fast on a split compact-runtime (same guard as the BlackBox
// runner): two physical copies of @midnight-ntwrk/compact-runtime
// mean two WASM instantiations and deploy dies at the
// maintenance-authority step after a full wallet sync.
{
  const fromContract = createRequire(path.resolve(here, '..', 'managed', 'silent-gavel', 'contract', 'index.js'));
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

// Fail fast on a dead proof server (same guard as the BlackBox
// runner): probe /version up front so the run aborts in seconds.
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
  const seedFile = process.env.GAVEL_SEED_FILE;
  if (!seedFile) throw new Error('GAVEL_SEED_FILE is not set (path to {"seed": hex} outside the repo)');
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
      privateStateStoreName: 'silent-gavel-live-preview',
      privateStoragePasswordProvider: () => 'Silent-Gavel-Live-Preview-2026-local',
      accountId: provider.getCoinPublicKey(),
    }),
    publicDataProvider: indexerPublicDataProvider(CONFIG.indexer, CONFIG.indexerWS),
    zkConfigProvider,
    proofProvider: httpClientProofProvider(CONFIG.proofServer, zkConfigProvider),
    walletProvider: provider,
    midnightProvider: provider,
    config: { networkId: CONFIG.networkId, ttlSeconds: 3600 },
  };

  // Per-run demo auction (never persisted outside the private state
  // store, never printed): random auction id and nonces; reserve 70,
  // bids 76 and 92 under a fixed deposit ceiling of 100.
  const auctionId = nonzeroRandom();
  const reserve = { amount: 70n, nonce: nonzeroRandom() };
  const bids = [
    { amount: 76n, nonce: nonzeroRandom() },
    { amount: 92n, nonce: nonzeroRandom() },
  ];
  const emptyOpening = { amount: 0n, nonce: new Uint8Array(32) };
  const auctioneerSecret = randomScalar();
  const scalars = bids.map(() => randomScalar());
  const reserveDigest = pureCircuits.reserveCommitment(auctionId, reserve.amount, reserve.nonce);
  results.auctionId = hex(auctionId);
  results.depositUnits = '100';
  results.reserveAmount = '70';
  results.bidAmounts = bids.map((b) => String(b.amount));

  const nowS = Math.floor(Date.now() / 1000);
  const commitDeadline = BigInt(nowS + COMMIT_WINDOW_S);
  const revealDeadline = BigInt(nowS + COMMIT_WINDOW_S + REVEAL_WINDOW_S);
  const finalizeDeadline = revealDeadline + BigInt(FINALIZE_WINDOW_S);
  results.finalizeDeadline = String(finalizeDeadline);
  results.commitDeadline = String(commitDeadline);
  results.revealDeadline = String(revealDeadline);

  const { out: deployed, ms: deployMs } = await timed('deploy', () =>
    deployContract(providers, {
      compiledContract: CompiledGavel,
      privateStateId: 'gavel-live-auctioneer',
      initialPrivateState: { reserve },
      args: [
        auctionId, commitDeadline, revealDeadline, finalizeDeadline,
        pureCircuits.handoffKey(auctioneerSecret), 100n, reserveDigest,
      ],
    }),
  );
  results.steps.deployMs = deployMs;
  results.contractAddress = deployed.deployTxData.public.contractAddress;
  results.deployTxId = deployed.deployTxData.public.txId;
  results.deployBlockHeight = String(deployed.deployTxData.public.blockHeight);
  log(`deployed: ${results.contractAddress} tx=${results.deployTxId}`);

  // Two sealed bids commit inside the commit window. Each bidder joins
  // under its own privateStateId; the shared wallet submits for both.
  results.commits = [];
  for (let i = 0; i < bids.length; i++) {
    const handle = await findDeployedContract(providers, {
      compiledContract: CompiledGavel,
      contractAddress: results.contractAddress,
      privateStateId: `gavel-live-bidder-${i + 1}`,
      initialPrivateState: { bid: bids[i], scalar: scalars[i] },
    });
    const { out: tx, ms } = await timed(`commitBid (bidder ${i + 1} of 2)`, () => handle.callTx.commitBid());
    results.steps[`commitBid${i + 1}Ms`] = ms;
    results.commits.push({ bidder: i + 1, amount: String(bids[i].amount), txId: tx.public.txId, blockHeight: String(tx.public.blockHeight) });
    log(`bid ${i + 1} committed: tx=${tx.public.txId}`);
  }

  // The commit window must close on-chain before any reveal.
  await sleepUntil(Number(commitDeadline) + 15, 'commit window close');
  results.reveals = [];
  for (let i = 0; i < bids.length; i++) {
    const handle = await findDeployedContract(providers, {
      compiledContract: CompiledGavel,
      contractAddress: results.contractAddress,
      privateStateId: `gavel-live-bidder-${i + 1}`,
      initialPrivateState: { bid: bids[i], scalar: scalars[i] },
    });
    const { out: tx, ms } = await timed(`revealBid (bidder ${i + 1} of 2)`, () => handle.callTx.revealBid(BigInt(i)));
    results.steps[`revealBid${i + 1}Ms`] = ms;
    results.reveals.push({ bidder: i + 1, slot: i, txId: tx.public.txId, blockHeight: String(tx.public.blockHeight) });
    log(`bid ${i + 1} revealed: tx=${tx.public.txId}`);
  }

  // The reveal window must end before finalize.
  await sleepUntil(Number(revealDeadline) + 15, 'reveal window close');
  // The auctioneer learns the bids only from the ledger and their key.
  const openings = Array(8).fill(emptyOpening);
  {
    const read = await providers.publicDataProvider.queryContractState(results.contractAddress);
    if (read?.contractState.era !== 'v9') throw new Error('expected ledger 9 contract state before finalize');
    const state = ledger(read.contractState.deserialize({ v9: ContractState }).data);
    if (String(state.handoffs.size()) !== String(bids.length)) throw new Error('indexer does not show every opened bid yet');
    for (const [slot, handoff] of state.handoffs) {
      openings[Number(slot)] = pureCircuits.readHandoff(auctionId, auctioneerSecret, handoff);
    }
  }
  await providers.privateStateProvider.set('gavel-live-auctioneer', { reserve, openings });
  const { out: finTx, ms: finMs } = await timed('finalize', () => deployed.callTx.finalize());
  results.steps.finalizeMs = finMs;
  results.finalizeTxId = finTx.public.txId;
  results.finalizeBlockHeight = String(finTx.public.blockHeight);
  log(`finalized: tx=${results.finalizeTxId}`);

  // Verify through the hosted indexer: finalized, winner present,
  // clearing price 92, winning commitment = bid 2's commitment.
  const expectedWinner = pureCircuits.bidCommitment(auctionId, bids[1].amount, bids[1].nonce);
  results.expectedWinningCommitment = hex(expectedWinner);
  const { ms: verifyMs } = await timed('indexer verification', async () => {
    const deadline = Date.now() + 300_000;
    for (;;) {
      const read = await providers.publicDataProvider.queryContractState(results.contractAddress);
      if (read) {
        if (read.contractState.era !== 'v9') throw new Error(`expected ledger 9 state, got ${read.contractState.era}`);
        const data = read.contractState.deserialize({ v9: ContractState }).data;
        const state = ledger(data);
        if (state.finalized === true) {
          if (state.hasWinner !== true) throw new Error('finalized but hasWinner is false');
          if (String(state.clearingPrice) !== '92') throw new Error(`clearingPrice ${state.clearingPrice} != 92`);
          if (hex(state.winningCommitment) !== results.expectedWinningCommitment) {
            throw new Error('winningCommitment does not match bid 2');
          }
          if (String(state.bidCount) !== '2') throw new Error(`bidCount ${state.bidCount} != 2`);
          results.verifiedAtBlockHeight = String(read.blockHeight ?? '');
          results.clearingPrice = String(state.clearingPrice);
          results.hasWinner = state.hasWinner;
          results.finalized = state.finalized;
          return;
        }
      }
      if (Date.now() > deadline) throw new Error('finalized state not visible in indexer contract state within 300 s');
      await new Promise((r) => setTimeout(r, 10_000));
    }
  });
  results.steps.verifyMs = verifyMs;
  results.verified = true;
  results.finishedAt = new Date().toISOString();
  const outPath = process.env.GAVEL_RESULTS ?? path.join(here, 'live-run-results.json');
  writeFileSync(outPath, JSON.stringify(results, null, 2));
  log(`VERIFIED: auction finalized with winner at clearing price 92 on Preview; results written to ${outPath}`);
  await provider.stop();
}

main().catch((e) => {
  console.error(`RUN_FAILED: ${e?.message ?? e}`);
  if (e?.stack) console.error(e.stack);
  process.exit(1);
});
