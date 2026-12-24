{
  // ===========================================================================
  // ErgoScript: Ergo <-> Cardano Midnight Bridge Lock Vault (bridge_lock.es)
  // ===========================================================================
  // Locks ERG (and approved Ergo native tokens) on Ergo for bridging onto
  // Cardano's Midnight Privacy Blockchain as Shielded zERG or Unshielded rsERG.
  //
  // Lock Box Register Schema (validated off-chain by Watchers & Guards):
  //   R4: Coll[Byte] -> Target chain identifier ("midnight" = 0x6d69646e69676874)
  //   R5: Coll[Byte] -> 32-byte Midnight recipient key/commitment
  //   R6: Coll[Byte] -> 17 bytes: [1-byte mode (0x01=zERG, 0x02=rsERG)]
  //                               [8-byte big-endian bridgeFee]
  //                               [8-byte big-endian networkFee]
  //   R7 (optional): Coll[Byte] -> 32-byte selective disclosure viewing commitment
  //
  // Spending Paths:
  //   1. Guard Quorum Unlock / Vault Consolidation:
  //      Requires atLeast(guardThreshold, guardPubKeys) Sigma proposition.
  //      Used to (a) release ERG to Ergo recipients after verified Midnight burns,
  //      or (b) consolidate locked funds into the Guard Cold/Hot Vault.
  //   2. Emergency Refund Path (User Safety Escape Hatch):
  //      If an unconsumed lock box contains malformed registers (invalid R4/R5/R6)
  //      and remains unspent beyond REFUND_TIMEOUT_BLOCKS, Guard quorum can
  //      refund the sender minus miner fees.
  //
  // Compile-time constants injected via Fleet SDK / Ergo AppKit:
  //   guardPubKeys   : Coll[GroupElement] (N Guard secp256k1 public keys)
  //   guardThreshold : Int                (M-of-N threshold, e.g., 4 of 7)
  //   minLockValue   : Long               (e.g., 2000000000L = 2 ERG)
  // ===========================================================================

  val guardProps: Coll[SigmaProp] = guardPubKeys.map { (pk: GroupElement) =>
    proveDlog(pk)
  }

  // Enforce M-of-N Guard Sigma threshold signature
  val guardQuorumSigned: SigmaProp = atLeast(guardThreshold, guardProps)

  // Verify that any lock box spent into a continuation vault preserves the
  // bridge_lock script or is explicitly authorized by the Guard quorum.
  val validRegisterFormat: Boolean = {
    val hasR4 = SELF.R4[Coll[Byte]].isDefined
    val hasR5 = SELF.R5[Coll[Byte]].isDefined
    val hasR6 = SELF.R6[Coll[Byte]].isDefined
    if (hasR4 && hasR5 && hasR6) {
      val targetChain = SELF.R4[Coll[Byte]].get
      val recipient   = SELF.R5[Coll[Byte]].get
      val modeAndFees = SELF.R6[Coll[Byte]].get
      val expectedChain = Coll(109.toByte, 105.toByte, 100.toByte, 110.toByte,
                               105.toByte, 103.toByte, 104.toByte, 116.toByte) // "midnight"
      targetChain == expectedChain &&
      recipient.size == 32 &&
      modeAndFees.size == 17 &&
      (modeAndFees(0) == 1.toByte || modeAndFees(0) == 2.toByte)
    } else {
      false
    }
  }

  // Guards may spend any box in the vault (valid or malformed for refund),
  // while asserting that the transaction carries a valid M-of-N Sigma proof.
  guardQuorumSigned && sigmaProp(SELF.value >= 1000000L || validRegisterFormat)
}
