{
  // ===========================================================================
  // ErgoScript: Rosen-Style Event Trigger Contract (event_trigger.es)
  // ===========================================================================
  // Records cross-chain events (Ergo -> Midnight locks and Midnight -> Ergo burns)
  // on Ergo once Watchers reach the 60% + 1 consensus threshold.
  //
  // Registers:
  //   R4: Coll[Byte]       -> 32-byte canonical SHA-256 eventId
  //   R5: Coll[Coll[Byte]] -> List of Watcher WIDs (Watcher IDs) who committed
  //   R6: Long             -> Creation height for fraud-proof / timeout window
  //   R7: Coll[Byte]       -> Source transaction ID (Ergo txId or Midnight txHash)
  //
  // Tokens:
  //   SELF.tokens(0)       -> RSN / Watcher Permit token collateral
  //
  // Compile-time constants:
  //   guardPubKeys         : Coll[GroupElement]
  //   guardThreshold       : Int
  //   minWatcherCount      : Int   (floor(0.60 * totalWatchers) + 1)
  //   rsnTokenId           : Coll[Byte]
  //   fraudTimeoutBlocks   : Int   (e.g., 720 blocks ~ 24 hours)
  // ===========================================================================

  val guardProps: Coll[SigmaProp] = guardPubKeys.map { (pk: GroupElement) =>
    proveDlog(pk)
  }
  val guardQuorumSigned: SigmaProp = atLeast(guardThreshold, guardProps)

  val eventIdDefined: Boolean =
    SELF.R4[Coll[Byte]].isDefined && SELF.R4[Coll[Byte]].get.size == 32

  val watcherQuorumMet: Boolean =
    SELF.R5[Coll[Coll[Byte]]].isDefined &&
    SELF.R5[Coll[Coll[Byte]]].get.size >= minWatcherCount

  val hasPermitCollateral: Boolean =
    SELF.tokens.size >= 1 && SELF.tokens(0)._1 == rsnTokenId

  // Path 1: Normal Guard execution (Guards consume the trigger after verifying
  // the event on Ergo/Midnight and distributing rewards to contributing Watchers).
  val validGuardExecution: SigmaProp =
    guardQuorumSigned && sigmaProp(eventIdDefined && watcherQuorumMet && hasPermitCollateral)

  // Path 2: Fraud Slashing / Timeout Cleanup by Guard Quorum if Watchers
  // submitted an invalid or unverifiable Midnight event.
  val triggerHeight: Long = SELF.R6[Long].getOrElse(0L)
  val timeoutElapsed: Boolean = HEIGHT.toLong >= triggerHeight + fraudTimeoutBlocks.toLong
  val fraudSlashExecution: SigmaProp =
    guardQuorumSigned && sigmaProp(timeoutElapsed)

  validGuardExecution || fraudSlashExecution
}
