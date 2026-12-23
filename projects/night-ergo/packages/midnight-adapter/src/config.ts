/**
 * Midnight Network Endpoint Configuration (Late 2026)
 * Reference: https://docs.midnight.network/guides/networks-and-environments
 *
 * Midnight retired its hosted Mainnet and Preprod indexer/RPC endpoints in
 * October-November 2026. Production & Preprod connect via Blockfrost using
 * `?project_id=...`, while the Proof Server ALWAYS runs locally on port 6300.
 */

import type { MidnightNetworkId } from '../../shared-types/src/types.ts';

export interface MidnightNetworkConfig {
  networkId: MidnightNetworkId;
  indexer: string;
  indexerWS: string;
  node: string;
  proofServer: string;
}

function withBlockfrostKey(baseUrl: string, projectId: string): string {
  return `${baseUrl}?project_id=${encodeURIComponent(projectId)}`;
}

export function getMidnightConfig(
  networkId: MidnightNetworkId,
  options: { blockfrostProjectId?: string; proofServerUrl?: string } = {}
): MidnightNetworkConfig {
  const proofServer = options.proofServerUrl ?? 'http://127.0.0.1:6300';

  if (networkId === 'undeployed') {
    return {
      networkId,
      indexer: 'http://localhost:8088/api/v4/graphql',
      indexerWS: 'ws://localhost:8088/api/v4/graphql/ws',
      node: 'ws://localhost:9944',
      proofServer,
    };
  }

  const projectId = options.blockfrostProjectId ?? process.env.BLOCKFROST_PROJECT_ID;
  if (!projectId) {
    throw new Error(
      `BLOCKFROST_PROJECT_ID is required for Midnight network "${networkId}". ` +
        'See https://docs.midnight.network/guides/networks-and-environments'
    );
  }

  if (networkId === 'preprod' || networkId === 'preview') {
    return {
      networkId,
      indexer: withBlockfrostKey('https://midnight-preprod.blockfrost.io/api/v0', projectId),
      indexerWS: withBlockfrostKey('wss://midnight-preprod.blockfrost.io/api/v0/ws', projectId),
      node: withBlockfrostKey('https://rpc.midnight-preprod.blockfrost.io', projectId),
      proofServer,
    };
  }

  return {
    networkId: 'mainnet',
    indexer: withBlockfrostKey('https://midnight-mainnet.blockfrost.io/api/v0', projectId),
    indexerWS: withBlockfrostKey('wss://midnight-mainnet.blockfrost.io/api/v0/ws', projectId),
    node: withBlockfrostKey('https://rpc.midnight-mainnet.blockfrost.io', projectId),
    proofServer,
  };
}
