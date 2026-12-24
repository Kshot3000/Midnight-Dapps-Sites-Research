export type BridgeDirection = 'ERGO_TO_MIDNIGHT' | 'MIDNIGHT_TO_ERGO';

export type AssetMode = 'shielded' | 'unshielded';

export type MidnightNetworkId = 'undeployed' | 'preview' | 'preprod' | 'mainnet';

export type ErgoNetworkId = 'ergo-testnet' | 'ergo-mainnet';

export interface CanonicalBridgeEvent {
  direction: BridgeDirection;
  sourceNetwork: string;
  targetNetwork: string;
  sourceTxId: string;
  sourceBoxOrNonce: string;
  assetId: string;
  grossAmountNano: bigint;
  bridgeFeeNano: bigint;
  networkFeeNano: bigint;
  netAmountNano: bigint;
  recipientHex: string;
  assetMode: AssetMode;
  viewingCommitmentHex?: string;
}

export interface GuardSignature {
  guardId: string;
  publicKeyPem: string;
  signatureHex: string;
}

export interface GuardQuorumBundle {
  eventIdHex: string;
  event: CanonicalBridgeEvent;
  signatures: GuardSignature[];
  thresholdM: number;
  totalGuardsN: number;
}

export interface WatcherTriggerRecord {
  eventIdHex: string;
  sourceTxId: string;
  watcherIds: string[];
  quorumReached: boolean;
  confirmations: number;
}
