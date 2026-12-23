/**
 * Midnight.js Modular Providers Assembly
 * Reference: https://docs.midnight.network/sdks/official/midnight-js
 *            https://docs.midnight.network/api-reference/midnight-js
 */

import { setNetworkId } from '@midnight-ntwrk/midnight-js-network-id';
import { indexerPublicDataProvider } from '@midnight-ntwrk/midnight-js-indexer-public-data-provider';
import { levelPrivateStateProvider } from '@midnight-ntwrk/midnight-js-level-private-state-provider';
import { httpClientProofProvider } from '@midnight-ntwrk/midnight-js-http-client-proof-provider';
import { NodeZkConfigProvider } from '@midnight-ntwrk/midnight-js-node-zk-config-provider';
import type { MidnightNetworkConfig } from './config.ts';

export interface AssembleProvidersInput {
  config: MidnightNetworkConfig;
  zkArtifactsDir: string;
  privateStatePassword: string;
  walletAccountId: string;
  walletProvider: unknown; // From @midnight-ntwrk/wallet-sdk-facade
  midnightProvider: unknown; // From @midnight-ntwrk/wallet-sdk-facade
}

export function createBridgeMidnightProviders(input: AssembleProvidersInput) {
  setNetworkId(input.config.networkId as never);

  const zkConfigProvider = new NodeZkConfigProvider(input.zkArtifactsDir);

  return {
    privateStateProvider: levelPrivateStateProvider({
      privateStoragePasswordProvider: () => input.privateStatePassword,
      accountId: input.walletAccountId,
    }),
    publicDataProvider: indexerPublicDataProvider(
      input.config.indexer,
      input.config.indexerWS
    ),
    zkConfigProvider,
    proofProvider: httpClientProofProvider(input.config.proofServer, zkConfigProvider),
    walletProvider: input.walletProvider,
    midnightProvider: input.midnightProvider,
  };
}
