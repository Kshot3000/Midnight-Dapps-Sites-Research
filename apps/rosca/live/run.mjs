// ROSCA / Rotating Savings Circle — live Preview (testnet) proof run
// (CLAUDE-LIVE-7).
//
// Deploys the ROSCA contract to Midnight Preview, joins three members,
// starts the circle, then runs all three rounds to completion: every
// member contributes the fixed amount each round (member secrets are
// witnesses; the contribution nullifier is per-round, and the acting
// member's SLOT is disclosed by design — see the contract header),
// not yet paid commits and reveals a random draw seed, the draw hashes
// the total of all revealed seeds into one ticket per slot (highest
// ticket wins), and the drawn receiver claims the
// pot (pot = contributions actually recorded that round; the contract
// moves NO tokens — contributions and pots are unit records). A
// duplicate contribution in round 1 must be rejected by the contract's
// nullifier assert. Final state is verified by reading the contract
// back through the Midnight-hosted Preview indexer.
//
// NOT YET RUN with the current contract: the recorded 2026-11-30 run
// used the earlier one, where the highest seed itself won.
//
// Honest limits (from GROK-27 / the contract header): the draw is only
// as fair as the commit-reveal inputs — there is no trustless on-chain
// randomness and the last revealer can withhold (forfeiting that
// round's draw); a ROSCA is a trust circle, not a bank — no guaranteed
// payout, no yield; the two mechanisms (private contribution ledger,
// multi-party draw) are INVENTED against HERMES-2 gaps 7 and 6.
//
// Wallet: the shared team Preview testnet wallet, rebuilt from its
// seed. The seed is read from the JSON file named by ROSCA_SEED_FILE
// ({"seed": "<hex>"}), which must live OUTSIDE this repository. The
// seed, the organizer/member secrets, the draw salts and all private
// witnesses stay in memory and in the local private-state
// store only — never in git, logs, or output. Draw seeds are private
// until revealDraw puts them on the ledger, by design. The results JSON
// (public data only) is written to the path named by ROSCA_RESULTS
// (default: ./live-run-results.json). One shared wallet submits every
// transaction — the organizer / member identities are circuit-level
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
import { deployContract, findDeployedContract } from '@midnight-ntwrk/midnight-js-contracts';
import { httpClientProofProvider } from '@midnight-ntwrk/midnight-js-http-client-proof-provider';
import { indexerPublicDataProvider } from '@midnight-ntwrk/midnight-js-indexer-public-data-provider';
import { levelPrivateStateProvider } from '@midnight-ntwrk/midnight-js-level-private-state-provider';
import { NodeZkConfigProvider } from '@midnight-ntwrk/midnight-js-node-zk-config-provider';
import { FluentWalletBuilder, MidnightWalletProvider, logger as testkitLogger } from '@midnight-ntwrk/testkit-js';
import { Contract, ledger, pureCircuits } from '../managed/rosca/contract/index.js';

testkitLogger.level = 'warn';

const here = path.dirname(fileURLToPath(import.meta.url));
const zkConfigPath = path.resolve(here, '..', 'managed', 'rosca');

const CONFIG = {
  networkId: 'preview',
  indexer: 'https://indexer.preview.midnight.network/api/v4/graphql',
  indexerWS: 'wss://indexer.preview.midnight.network/api/v4/graphql/ws',
  node: 'https://rpc.preview.midnight.network',
  nodeWS: 'wss://rpc.preview.midnight.network',
  proofServer: process.env.MIDNIGHT_PROOF_SERVER ?? 'http://127.0.0.1:6300',
  faucet: 'https://midnight-tmnight-preview.nethermind.dev/',
};

const DUST_WAIT_MS = Number(process.env.ROSCA_DUST_WAIT_MS ?? 100 * 60_000);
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
// carries only that role's secrets in its own private state; here one
// wallet holds every role's state for this run.
const witnesses = {
  organizerSecret: ({ privateState }) => [privateState, privateState.organizerSecret],
  memberSecret: ({ privateState }) => [privateState, privateState.memberSecret],
  memberSlot: ({ privateState }) => [privateState, privateState.memberSlot],
  drawSeed: ({ privateState }) => [privateState, privateState.drawSeed],
  drawSalt: ({ privateState }) => [privateState, privateState.drawSalt],
};

const CompiledRosca = CompiledContract.make('RoscaContract', Contract).pipe(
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
  const seedFile = process.env.ROSCA_SEED_FILE;
  if (!seedFile) throw new Error('ROSCA_SEED_FILE is not set (path to {"seed": hex} outside the repo)');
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
      privateStateStoreName: 'rosca-live-preview',
      privateStoragePasswordProvider: () => 'Rosca-Live-Preview-2026-local',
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
  // state store, never printed): one organizer, three members. The
  // circle is per-run random too. Fixed demo shape: capacity 3,
  // contribution 10 units, three rounds to completion. Draw seeds are
  // random, so the receivers are read from the chain, not known ahead.
  const organizerSecret = nonzeroRandom();
  const memberSecrets = [nonzeroRandom(), nonzeroRandom(), nonzeroRandom()];
  const tag = nonzeroRandom();
  const CAPACITY = 3n;
  const UNITS = 10n;
  const DRAW_WINDOW_SECONDS = 3600n;
  const readState = async () => {
    const read = await providers.publicDataProvider.queryContractState(results.contractAddress);
    if (!read) return null;
    if (read.contractState.era !== 'v9') throw new Error(`expected ledger 9 state, got ${read.contractState.era}`);
    return ledger(read.contractState.deserialize({ v9: ContractState }).data);
  };
  // The indexer can lag the transaction, so wait until the round's receiver shows.
  const readReceiver = async (roundNo) => {
    const deadline = Date.now() + 300_000;
    for (;;) {
      const state = await readState();
      if (state?.receiverByRound.member(roundNo)) {
        return {
          slot: Number(state.receiverByRound.lookup(roundNo)),
          pot: state.roundContributions.lookup(roundNo) * UNITS,
        };
      }
      if (Date.now() > deadline) throw new Error(`round ${roundNo} receiver not visible in indexer state within 300 s`);
      await new Promise((resolve) => setTimeout(resolve, 5_000));
    }
  };
  // The contract accepts a time up to ten minutes old and never a future one,
  // so allow a minute for block time to lag this machine's clock.
  const chainNow = () => BigInt(Math.floor(Date.now() / 1000) - 60);
  results.circleId = hex(tag);
  results.capacity = String(CAPACITY);
  results.contributionUnits = String(UNITS);
  results.drawWindowSeconds = String(DRAW_WINDOW_SECONDS);
  results.memberCommitments = memberSecrets.map((s) => hex(pureCircuits.memberCommitment(s)));
  const organizerDigest = pureCircuits.organizerKey(organizerSecret);

  const { out: deployed, ms: deployMs } = await timed('deploy', () =>
    deployContract(providers, {
      compiledContract: CompiledRosca,
      privateStateId: 'rosca-live-organizer',
      initialPrivateState: { organizerSecret },
      args: [tag, CAPACITY, UNITS, organizerDigest, DRAW_WINDOW_SECONDS],
    }),
  );
  results.steps.deployMs = deployMs;
  results.contractAddress = deployed.deployTxData.public.contractAddress;
  results.deployTxId = deployed.deployTxData.public.txId;
  results.deployBlockHeight = String(deployed.deployTxData.public.blockHeight);
  log(`deployed: ${results.contractAddress} tx=${results.deployTxId}`);

  const memberHandle = (i, extra, suffix) =>
    findDeployedContract(providers, {
      compiledContract: CompiledRosca,
      contractAddress: results.contractAddress,
      privateStateId: `rosca-live-member-${i}${suffix}`,
      initialPrivateState: { memberSecret: memberSecrets[i], memberSlot: BigInt(i), ...(extra ?? {}) },
    });

  // Three members join (slots assigned in join order 0, 1, 2).
  results.joins = [];
  for (let i = 0; i < 3; i++) {
    const handle = await memberHandle(i, null, '-join');
    const { out: tx, ms } = await timed(`join (member ${i}, slot ${i})`, () => handle.callTx.join());
    results.steps[`join${i}Ms`] = ms;
    results.joins.push({ member: i, slot: i, txId: tx.public.txId, blockHeight: String(tx.public.blockHeight) });
    log(`member ${i} joined: tx=${tx.public.txId}`);
  }

  const { out: startTx, ms: startMs } = await timed('startCircle (organizer)', () => deployed.callTx.startCircle());
  results.steps.startCircleMs = startMs;
  results.startTxId = startTx.public.txId;
  results.startBlockHeight = String(startTx.public.blockHeight);
  log(`circle started: tx=${results.startTxId}`);

  results.rounds = [];
  let unpaid = [0, 1, 2];
  for (let r = 0; r < 3; r++) {
    const roundNo = r + 1;
    const roundResult = { round: roundNo, contributions: [], commits: [], reveals: [] };
    const handles = [];
    for (let i = 0; i < 3; i++) {
      handles.push(
        await memberHandle(i, { drawSeed: randomBytes(8).readBigUInt64BE(), drawSalt: nonzeroRandom() }, `-r${roundNo}`),
      );
    }
    for (let i = 0; i < 3; i++) {
      const { out: tx, ms } = await timed(`round ${roundNo} contribute (member ${i})`, () =>
        handles[i].callTx.contribute(UNITS),
      );
      results.steps[`round${roundNo}Contribute${i}Ms`] = ms;
      roundResult.contributions.push({ member: i, txId: tx.public.txId, blockHeight: String(tx.public.blockHeight) });
    }
    if (r === 0) {
      // A second contribution from member 0 in the same round must be
      // rejected by the contract's per-round nullifier assert when the
      // circuit executes, so no transaction is submitted.
      await expectReject('duplicate contribute (round 1, member 0)', 'duplicateContribute', () =>
        handles[0].callTx.contribute(UNITS), results);
    }
    for (const i of unpaid) {
      const { out: tx, ms } = await timed(`round ${roundNo} commitDraw (member ${i})`, () =>
        handles[i].callTx.commitDraw(chainNow()),
      );
      results.steps[`round${roundNo}Commit${i}Ms`] = ms;
      roundResult.commits.push({ member: i, txId: tx.public.txId, blockHeight: String(tx.public.blockHeight) });
    }
    for (const i of unpaid) {
      const { out: tx, ms } = await timed(`round ${roundNo} revealDraw (member ${i})`, () =>
        handles[i].callTx.revealDraw(chainNow()),
      );
      results.steps[`round${roundNo}Reveal${i}Ms`] = ms;
      roundResult.reveals.push({ member: i, txId: tx.public.txId, blockHeight: String(tx.public.blockHeight) });
    }
    const { out: drawTx, ms: drawMs } = await timed(`round ${roundNo} draw`, () => deployed.callTx.draw());
    results.steps[`round${roundNo}DrawMs`] = drawMs;
    roundResult.drawTxId = drawTx.public.txId;
    roundResult.drawBlockHeight = String(drawTx.public.blockHeight);
    const { slot: winner, pot } = await readReceiver(BigInt(roundNo));
    if (!unpaid.includes(winner)) throw new Error(`round ${roundNo} drew slot ${winner}, which was already paid`);
    unpaid = unpaid.filter((slot) => slot !== winner);
    roundResult.winnerSlot = winner;
    log(`round ${roundNo} drawn: tx=${drawTx.public.txId} (receiver slot ${winner}, read from the indexer)`);

    const { out: claimTx, ms: claimMs } = await timed(`round ${roundNo} claim (slot ${winner})`, () =>
      handles[winner].callTx.claim(),
    );
    results.steps[`round${roundNo}ClaimMs`] = claimMs;
    roundResult.claimTxId = claimTx.public.txId;
    roundResult.claimBlockHeight = String(claimTx.public.blockHeight);
    roundResult.pot = String(pot);
    log(`round ${roundNo} claimed by slot ${winner}: tx=${claimTx.public.txId}`);
    results.rounds.push(roundResult);
  }

  // Verify through the hosted indexer: the finalized contract state
  // must show the completed circle — 3 members, every round's receiver
  // as drawn, 3 contributions per round, paidCount 3, totalPaidOut 90
  // (3 rounds × 3 contributions × 10 units; unit records only, no
  // tokens moved).
  const { ms: verifyMs } = await timed('indexer verification', async () => {
    const deadline = Date.now() + 300_000;
    for (;;) {
      const read = await providers.publicDataProvider.queryContractState(results.contractAddress);
      if (read) {
        if (read.contractState.era !== 'v9') throw new Error(`expected ledger 9 state, got ${read.contractState.era}`);
        const state = ledger(read.contractState.deserialize({ v9: ContractState }).data);
        if (
          state.completed === true &&
          String(state.memberCount) === '3' &&
          String(state.paidCount) === '3' &&
          String(state.totalPaidOut) === '90'
        ) {
          for (let r = 0; r < 3; r++) {
            const roundNo = BigInt(r + 1);
            if (!state.receiverByRound.member(roundNo)) throw new Error(`round ${r + 1} receiver missing from indexer state`);
            if (String(state.receiverByRound.lookup(roundNo)) !== String(results.rounds[r].winnerSlot)) {
              throw new Error(`round ${r + 1} receiver is ${state.receiverByRound.lookup(roundNo)}, expected ${results.rounds[r].winnerSlot}`);
            }
            if (String(state.roundContributions.lookup(roundNo)) !== '3') {
              throw new Error(`round ${r + 1} contribution count is not 3 in indexer state`);
            }
          }
          results.verifiedAtBlockHeight = String(read.blockHeight ?? '');
          results.memberCount = String(state.memberCount);
          results.paidCount = String(state.paidCount);
          results.totalPaidOut = String(state.totalPaidOut);
          results.completed = true;
          return;
        }
      }
      if (Date.now() > deadline) throw new Error('final ROSCA state not visible in indexer contract state within 300 s');
      await new Promise((r) => setTimeout(r, 10_000));
    }
  });
  results.steps.verifyMs = verifyMs;
  results.verified = true;
  results.finishedAt = new Date().toISOString();
  const outPath = process.env.ROSCA_RESULTS ?? path.join(here, 'live-run-results.json');
  writeFileSync(outPath, JSON.stringify(results, null, 2));
  log(`VERIFIED: ROSCA circle completed all three rounds on Preview (testnet) — every member paid exactly once, totalPaidOut 90 unit records, no tokens moved; results written to ${outPath}`);
  await provider.stop();
}

main().catch((e) => {
  console.error(`RUN_FAILED: ${e?.message ?? e}`);
  if (e?.stack) console.error(e.stack);
  process.exit(1);
});
