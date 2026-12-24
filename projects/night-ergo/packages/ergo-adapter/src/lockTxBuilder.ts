/**
 * Ergo Lock Transaction Builder using @fleet-sdk/core
 * Reference: https://fleet-sdk.github.io/docs/transaction-building
 *
 * Constructs an unsigned Ergo eUTXO transaction that locks ERG (or an Ergo token)
 * inside `bridge_lock.es` with R4-R6 populated for Midnight delivery.
 */

import { OutputBuilder, TransactionBuilder } from '@fleet-sdk/core';
import { SByte, SColl } from '@fleet-sdk/serializer';
import { calculateBridgeFee, encodeErgoR6 } from '../../shared-types/src/crypto.mjs';
import type { AssetMode } from '../../shared-types/src/types.ts';

export interface BuildErgoLockParams {
  creationHeight: number;
  inputs: unknown[]; // Fleet Box<Amount>[]
  changeAddress: string;
  bridgeLockAddress: string;
  grossAmountNano: bigint;
  networkFeeNano: bigint;
  midnightRecipientHex: string; // 32-byte ZswapCoinPublicKey or unshielded hash
  assetMode: AssetMode;
  viewingCommitmentHex?: string;
}

export function buildErgoToMidnightLockTx(params: BuildErgoLockParams) {
  const recipientBytes = Buffer.from(params.midnightRecipientHex, 'hex');
  if (recipientBytes.length !== 32) {
    throw new Error('midnightRecipientHex must be exactly 32 bytes (64 hex chars)');
  }

  const bridgeFeeNano = calculateBridgeFee(params.grossAmountNano);
  if (params.grossAmountNano <= bridgeFeeNano + params.networkFeeNano) {
    throw new Error('grossAmountNano must exceed bridgeFeeNano + networkFeeNano');
  }

  const r4Bytes = Buffer.from('midnight', 'utf8');
  const r6Hex = encodeErgoR6(params.assetMode, bridgeFeeNano, params.networkFeeNano);
  const r6Bytes = Buffer.from(r6Hex, 'hex');

  const registers: Record<string, string> = {
    R4: SColl(SByte, [...r4Bytes]).toHex(),
    R5: SColl(SByte, [...recipientBytes]).toHex(),
    R6: SColl(SByte, [...r6Bytes]).toHex(),
  };

  if (params.viewingCommitmentHex) {
    const viewBytes = Buffer.from(params.viewingCommitmentHex, 'hex');
    if (viewBytes.length !== 32) {
      throw new Error('viewingCommitmentHex must be 32 bytes when provided');
    }
    registers.R7 = SColl(SByte, [...viewBytes]).toHex();
  }

  const lockOutput = new OutputBuilder(params.grossAmountNano, params.bridgeLockAddress)
    .setAdditionalRegisters(registers);

  const unsignedTx = new TransactionBuilder(params.creationHeight)
    .from(params.inputs as never)
    .to(lockOutput)
    .sendChangeTo(params.changeAddress)
    .payMinFee()
    .build();

  return {
    unsignedTx,
    bridgeFeeNano,
    netAmountNano: params.grossAmountNano - bridgeFeeNano - params.networkFeeNano,
  };
}
