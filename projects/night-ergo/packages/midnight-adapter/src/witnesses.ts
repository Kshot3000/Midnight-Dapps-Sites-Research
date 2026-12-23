/**
 * Local Private Witness Implementations for `contracts/midnight/ergo_bridge.compact`
 * Reference: https://docs.midnight.network/blog/compact
 *
 * Witnesses execute strictly off-chain on the Guard operator's or user's local
 * machine and feed private inputs to the local Proof Server (:6300).
 */

export interface BridgePrivateState {
  guardQuorumSecret: Uint8Array; // 32 bytes (used by Guard coordinator relayers)
  localViewingKey: Uint8Array;   // 32 bytes (used for selective disclosure commitments)
}

export interface WitnessContext<L, P> {
  readonly ledger: L;
  readonly privateState: P;
}

export const bridgeWitnesses = {
  guardQuorumSecret(
    context: WitnessContext<unknown, BridgePrivateState>
  ): [BridgePrivateState, Uint8Array] {
    if (context.privateState.guardQuorumSecret.length !== 32) {
      throw new Error('guardQuorumSecret must be 32 bytes');
    }
    return [context.privateState, context.privateState.guardQuorumSecret];
  },

  localViewingKey(
    context: WitnessContext<unknown, BridgePrivateState>
  ): [BridgePrivateState, Uint8Array] {
    if (context.privateState.localViewingKey.length !== 32) {
      throw new Error('localViewingKey must be 32 bytes');
    }
    return [context.privateState, context.privateState.localViewingKey];
  },
};
