{
  // ===========================================================================
  // ErgoScript: Guard Federation Config & Collateral Box (guard_sign_box.es)
  // ===========================================================================
  // Anchors the active Guard Federation public keys, threshold M, and bridge
  // fee parameters on Ergo as a verifiable Data Input (read-only reference box).
  //
  // Registers:
  //   R4: Coll[Coll[Byte]] -> Serialized Guard Ed25519 public keys for Midnight
  //   R5: Int              -> Guard M-of-N signing threshold (M)
  //   R6: Long             -> Bridge fee in basis points (e.g., 50 = 0.50%)
  //   R7: Coll[Byte]       -> Midnight Bridge Contract Address (UTF-8 / hex)
  //
  // Only an M-of-N Guard supermajority can rotate this configuration box.
  // ===========================================================================

  val guardProps: Coll[SigmaProp] = guardPubKeys.map { (pk: GroupElement) =>
    proveDlog(pk)
  }

  val supermajorityThreshold: Int = guardThreshold
  val guardQuorumSigned: SigmaProp = atLeast(supermajorityThreshold, guardProps)

  // Ensure replacement config box preserves valid threshold invariants
  val preservesConfigShape: Boolean = {
    if (OUTPUTS.size > 0) {
      val nextBox = OUTPUTS(0)
      val nextKeysOk = nextBox.R4[Coll[Coll[Byte]]].isDefined &&
                       nextBox.R4[Coll[Coll[Byte]]].get.size >= supermajorityThreshold
      val nextMOk    = nextBox.R5[Int].isDefined &&
                       nextBox.R5[Int].get >= 1 &&
                       nextBox.R5[Int].get <= nextBox.R4[Coll[Coll[Byte]]].get.size
      nextKeysOk && nextMOk && nextBox.propositionBytes == SELF.propositionBytes
    } else {
      false
    }
  }

  guardQuorumSigned && sigmaProp(preservesConfigShape)
}
